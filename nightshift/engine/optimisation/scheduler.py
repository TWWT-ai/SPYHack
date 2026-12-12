"""Time-indexed CP-SAT optional maintenance jobs with hard service constraints."""
from __future__ import annotations

import random
import math
from time import perf_counter

from ortools.sat.python import cp_model

from nightshift.engine.models import ScheduledJob, ScheduleResult, UnscheduledJob, SolverCertificate
from nightshift.engine.risk import build_risks
from .validation import evaluate_schedule, validate_schedule

LEGACY_METHODS = ("cvss", "epss", "kev", "random", "nominal", "nightshift")
METHODS = LEGACY_METHODS + ("nominal_greedy", "risk_per_duration", "expected", "no_clinical", "no_kev")
OPTIMISERS = ("nightshift", "nominal", "expected", "no_clinical", "no_kev")
RISK_SCALE = 10000
WEIGHT_SCALE = 10000
LAMBDA_SCALE = 1000


def allowed_starts(gateway, request):
    if not gateway.patch_available or not gateway.initially_available:
        return []
    return [t for t in range(request.horizon_slots - gateway.patch_duration_slots + 1)
            if t >= gateway.patch_available_slot and any(w.start <= t and t + gateway.patch_duration_slots <= w.end for w in gateway.maintenance_windows)]


def job_record(gateway, start, inventory):
    dependencies = [s for s in inventory.services if gateway.id in s.gateway_ids]
    return ScheduledJob(gateway_id=gateway.id, start_slot=start, end_slot=start + gateway.patch_duration_slots,
                        vulnerability_ids=gateway.vulnerability_ids,
                        explanation=f"One bundled update completes at slot {start + gateway.patch_duration_slots}; risk remains until completion. Start slot {start} satisfies patch release, window, and engineering constraints. " + "; ".join(f"{s.name} retains at least {s.minimum_capacity} capacity units" for s in dependencies) + ". This is a globally selected feasible schedule, not a unique causal ordering; later jobs can reflect shared capacity, duration or objective trade-offs.")


def greedy(inventory, request, risks, method):
    by_id = {r.gateway_id: r for r in risks}
    gateways = sorted(inventory.gateways, key=lambda g: g.id)
    if method == "random":
        random.Random(request.seed).shuffle(gateways)
    else:
        if method in ("nominal_greedy", "risk_per_duration"):
            gateways.sort(key=lambda g: (-by_id[g.id].scenario_risks[request.scenarios[0].id] / (g.patch_duration_slots if method == "risk_per_duration" else 1), g.id))
            field = None
        else:
            field = {"cvss": "cvss_priority", "epss": "epss_priority", "kev": "kev_count", "nightshift": "expected_risk"}.get(method, "expected_risk")
        if field:
            gateways.sort(key=lambda g: (-getattr(by_id[g.id], field), g.id))
    chosen = []
    for g in gateways:
        for start in allowed_starts(g, request):
            candidate = job_record(g, start, inventory)
            if validate_schedule(inventory, request, chosen + [candidate]).valid:
                chosen.append(candidate)
                break
    return chosen


def schedule(inventory, vulnerabilities, request, method="nightshift", constraints=None, risk_override=None):
    if method not in METHODS:
        raise ValueError(f"Unknown scheduling method {method}")
    began = perf_counter()
    risks = risk_override if risk_override is not None else build_risks(inventory, vulnerabilities, request)
    planning_risks = risks
    if method in ("no_clinical", "no_kev"):
        config = request.risk_model.model_dump()
        if method == "no_clinical":
            config["clinical_weight"] = 0
        else:
            remaining = config["base_weight"] + config["epss_weight"]
            config.update(base_weight=config["base_weight"] / remaining if remaining else 1, epss_weight=config["epss_weight"] / remaining if remaining else 0, kev_weight=0)
        planning_request = type(request).model_validate({**request.model_dump(), "risk_model": config})
        planning_risks = build_risks(inventory, vulnerabilities, planning_request)
    if constraints:
        referenced = set(constraints.force_gateways) | set(constraints.complete_by_slot)
        if not referenced <= {g.id for g in inventory.gateways}:
            raise ValueError("Counterfactual references an unknown gateway")
        if any(not 1 <= v <= request.horizon_slots for v in constraints.complete_by_slot.values()):
            raise ValueError("Counterfactual deadline must lie inside the planning horizon")
        if method not in OPTIMISERS:
            raise ValueError("Forced decisions require an optimisation method")
    initial = validate_schedule(inventory, request, [])
    bound = gap = None
    certificate = None
    solver_status = "GREEDY_FEASIBLE"
    chosen = []
    if not initial.valid:
        solver_status = "INITIAL_STATE_INFEASIBLE"
    elif method not in OPTIMISERS:
        chosen = greedy(inventory, request, planning_risks, method)
    else:
        model = cp_model.CpModel()
        h = request.horizon_slots
        variables = {g.id: {t: model.new_bool_var(f"{g.id}@{t}") for t in allowed_starts(g, request)} for g in inventory.gateways}
        for choices in variables.values():
            model.add(sum(choices.values()) <= 1)
        if constraints:
            for identifier in set(constraints.force_gateways) | set(constraints.complete_by_slot):
                model.add(sum(variables[identifier].values()) == 1)
            for identifier, deadline in constraints.complete_by_slot.items():
                gateway = next(g for g in inventory.gateways if g.id == identifier)
                for t, x in variables[identifier].items():
                    if t + gateway.patch_duration_slots > deadline:
                        model.add(x == 0)
        for slot in range(h):
            model.add(sum(g.engineers_required * x for g in inventory.gateways for t, x in variables[g.id].items() if t <= slot < t + g.patch_duration_slots) <= request.engineers)
            for service in inventory.services:
                connected = [g for g in inventory.gateways if g.id in service.gateway_ids and g.initially_available]
                spare = sum(g.capacity for g in connected) - service.minimum_capacity
                model.add(sum(g.capacity * x for g in connected for t, x in variables[g.id].items() if t <= slot < t + g.patch_duration_slots) <= spare)
        exposure = {g.id: h - sum((h - t - g.patch_duration_slots) * x for t, x in variables[g.id].items()) for g in inventory.gateways}
        risk_index = {r.gateway_id: r for r in planning_risks}
        totals, max_total = [], 0
        for scenario in request.scenarios:
            coefficients = {g.id: round(risk_index[g.id].scenario_risks[scenario.id] * RISK_SCALE) for g in inventory.gateways}
            upper = h * sum(coefficients.values())
            max_total = max(max_total, upper)
            total = model.new_int_var(0, upper, f"risk_{scenario.id}")
            model.add(total == sum(coefficients[g.id] * exposure[g.id] for g in inventory.gateways))
            totals.append(total)
        worst = model.new_int_var(0, max_total, "worst_case_cumulative")
        model.add_max_equality(worst, totals)
        weights = [round(s.probability * WEIGHT_SCALE) for s in request.scenarios]
        weights[max(range(len(weights)), key=weights.__getitem__)] += WEIGHT_SCALE - sum(weights)
        if method == "nominal":
            # Single nominal scenario, no robust penalty: uncertainty ablation.
            weights = [WEIGHT_SCALE] + [0] * (len(weights) - 1)
        aversion = round(request.risk_aversion * LAMBDA_SCALE) if method not in ("nominal", "expected") else 0
        primary = LAMBDA_SCALE * sum(w * total for w, total in zip(weights, totals)) + aversion * WEIGHT_SCALE * worst
        n = len(inventory.gateways)
        # Lexicographic tie-break only: prefer more completed jobs at identical primary objective.
        deferred = n - sum(x for choices in variables.values() for x in choices.values())
        upper_objective = (LAMBDA_SCALE + aversion) * WEIGHT_SCALE * max_total * (n + 1) + n
        if upper_objective >= 2**62:
            raise ValueError("Objective scaling would exceed safe integer range")
        lexicographic = primary * (n + 1) + deferred
        model.minimize(lexicographic)
        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = request.solver_seconds
        solver.parameters.max_deterministic_time = request.solver_seconds
        solver.parameters.num_search_workers = 1
        solver.parameters.random_seed = request.seed
        code = solver.solve(model)
        solver_status = solver.status_name(code)
        if code in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            chosen = [job_record(g, t, inventory) for g in inventory.gateways for t, x in variables[g.id].items() if solver.value(x)]
            unit_scale = RISK_SCALE * WEIGHT_SCALE * LAMBDA_SCALE
            hours = request.slot_minutes / 60
            incumbent = solver.value(lexicographic)
            bound_float = solver.best_objective_bound
            best_bound = incumbent if code == cp_model.OPTIMAL else min(incumbent, math.floor(bound_float - math.ulp(bound_float)))
            primary_incumbent = solver.value(primary)
            primary_bound = primary_incumbent if code == cp_model.OPTIMAL else max(0, best_bound // (n + 1))
            gap = max(0, primary_incumbent - primary_bound) / max(1, abs(primary_incumbent))
            bound = primary_bound / unit_scale * hours
            certificate = SolverCertificate(
                objective_type="nominal_only" if method == "nominal" else "scenario_expectation" if method == "expected" else "mean_plus_worst_case",
                integer_incumbent=incumbent, integer_best_bound=best_bound,
                integer_relative_gap=max(0, incumbent - best_bound) / max(1, abs(incumbent)),
                primary_integer_incumbent=primary_incumbent, primary_integer_best_bound=primary_bound,
                primary_relative_gap=gap, primary_index_hours=primary_incumbent / unit_scale * hours,
                primary_bound_index_hours=bound, risk_scale=RISK_SCALE, probability_scale=WEIGHT_SCALE,
                aversion_scale=LAMBDA_SCALE, lexicographic_multiplier=n + 1,
                deferred_tie_break=solver.value(deferred), effective_risk_aversion=aversion / LAMBDA_SCALE,
                note="Integer incumbent and integer bound refer to the same lexicographic objective. The primary pair removes the completion tie-break. Index-hour pairs use rounded planning risks and weights, not metrics.objective, which uses unrounded common evaluation inputs.",
            )
        elif code == cp_model.UNKNOWN:
            if constraints:
                solver_status = "UNKNOWN_NO_CONSTRAINED_INCUMBENT"
            else:
                chosen = greedy(inventory, request, planning_risks, "nightshift")
                solver_status = "UNKNOWN_GREEDY_FALLBACK"
        elif code == cp_model.INFEASIBLE and constraints:
            solver_status = "COUNTERFACTUAL_INFEASIBLE"
        else:
            # Optional jobs and valid initial capacity imply feasibility. Do not conceal model errors.
            raise RuntimeError(f"Unexpected solver status for optional maintenance jobs: {solver_status}")
    chosen.sort(key=lambda j: (j.start_slot, j.gateway_id))
    chosen_ids = {j.gateway_id for j in chosen}
    unscheduled = []
    for g in inventory.gateways:
        if g.id in chosen_ids:
            continue
        reason = ("Initial service capacity is infeasible; maintenance refused" if not initial.valid else
                  "Gateway initially unavailable; restore redundancy before maintenance" if not g.initially_available else
                  "No patch available" if not g.patch_available else
                  "Job engineering demand exceeds available engineers" if g.engineers_required > request.engineers else
                  "No start fits patch release, duration, windows and horizon" if not allowed_starts(g, request) else
                  "Deferred under shared service capacity, engineering capacity and the global risk objective; not a proof that this individual job can never fit")
        unscheduled.append(UnscheduledJob(gateway_id=g.id, reason=reason))
    metrics, trajectory, validation = evaluate_schedule(inventory, request, chosen, risks)
    if initial.valid and not validation.valid:
        raise RuntimeError("Independent validation rejected generated schedule: " + "; ".join(validation.violations))
    if constraints and solver_status not in ("COUNTERFACTUAL_INFEASIBLE", "UNKNOWN_NO_CONSTRAINED_INCUMBENT", "INITIAL_STATE_INFEASIBLE"):
        for identifier in set(constraints.force_gateways) | set(constraints.complete_by_slot):
            j = next((j for j in chosen if j.gateway_id == identifier), None)
            if j is None or j.end_slot > constraints.complete_by_slot.get(identifier, request.horizon_slots):
                raise RuntimeError("Independent counterfactual constraint validation failed")
    metrics["solver_objective_note"] = "Compare certificate incumbent/bound pairs only within their declared rounded planning objective. metrics.objective always uses the requested unrounded common evaluation model, including for nominal, expected-only and feature ablations."
    status = "infeasible" if not initial.valid or solver_status == "COUNTERFACTUAL_INFEASIBLE" else "unknown" if solver_status == "UNKNOWN_NO_CONSTRAINED_INCUMBENT" else "complete" if not unscheduled else "partial"
    return ScheduleResult(method=method, status=status, solver_status=solver_status, scheduled_jobs=chosen, unscheduled_jobs=unscheduled,
                          risks=risks, risk_trajectory=trajectory, metrics=metrics, validation=validation,
                          runtime_seconds=perf_counter() - began, objective_bound=bound, optimality_gap=gap,
                          certificate=certificate, planning_risks=planning_risks if method in ("no_clinical", "no_kev") else None,
                          decision_constraints=constraints)
