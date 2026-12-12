"""Time-indexed CP-SAT optional maintenance jobs with hard service constraints."""
from __future__ import annotations

import random
from time import perf_counter

from ortools.sat.python import cp_model

from nightshift.engine.models import ScheduledJob, ScheduleResult, UnscheduledJob
from nightshift.engine.risk import build_risks
from .validation import evaluate_schedule, validate_schedule

METHODS = ("cvss", "epss", "kev", "random", "nominal", "nightshift")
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
        field = {"cvss": "cvss_priority", "epss": "epss_priority", "kev": "kev_count", "nightshift": "expected_risk"}.get(method, "expected_risk")
        gateways.sort(key=lambda g: (-getattr(by_id[g.id], field), g.id))
    chosen = []
    for g in gateways:
        for start in allowed_starts(g, request):
            candidate = job_record(g, start, inventory)
            if validate_schedule(inventory, request, chosen + [candidate]).valid:
                chosen.append(candidate)
                break
    return chosen


def schedule(inventory, vulnerabilities, request, method="nightshift"):
    if method not in METHODS:
        raise ValueError(f"Unknown scheduling method {method}")
    began = perf_counter()
    risks = build_risks(inventory, vulnerabilities, request)
    initial = validate_schedule(inventory, request, [])
    bound = gap = None
    solver_status = "GREEDY_FEASIBLE"
    chosen = []
    if not initial.valid:
        solver_status = "INITIAL_STATE_INFEASIBLE"
    elif method not in ("nightshift", "nominal"):
        chosen = greedy(inventory, request, risks, method)
    else:
        model = cp_model.CpModel()
        h = request.horizon_slots
        variables = {g.id: {t: model.new_bool_var(f"{g.id}@{t}") for t in allowed_starts(g, request)} for g in inventory.gateways}
        for choices in variables.values():
            model.add(sum(choices.values()) <= 1)
        for slot in range(h):
            model.add(sum(g.engineers_required * x for g in inventory.gateways for t, x in variables[g.id].items() if t <= slot < t + g.patch_duration_slots) <= request.engineers)
            for service in inventory.services:
                connected = [g for g in inventory.gateways if g.id in service.gateway_ids and g.initially_available]
                spare = sum(g.capacity for g in connected) - service.minimum_capacity
                model.add(sum(g.capacity * x for g in connected for t, x in variables[g.id].items() if t <= slot < t + g.patch_duration_slots) <= spare)
        exposure = {g.id: h - sum((h - t - g.patch_duration_slots) * x for t, x in variables[g.id].items()) for g in inventory.gateways}
        risk_index = {r.gateway_id: r for r in risks}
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
        aversion = round(request.risk_aversion * LAMBDA_SCALE) if method == "nightshift" else 0
        primary = LAMBDA_SCALE * sum(w * total for w, total in zip(weights, totals)) + aversion * WEIGHT_SCALE * worst
        n = len(inventory.gateways)
        # Lexicographic tie-break only: prefer more completed jobs at identical primary objective.
        deferred = n - sum(x for choices in variables.values() for x in choices.values())
        upper_objective = (LAMBDA_SCALE + aversion) * WEIGHT_SCALE * max_total * (n + 1) + n
        if upper_objective >= 2**62:
            raise ValueError("Objective scaling would exceed safe integer range")
        model.minimize(primary * (n + 1) + deferred)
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
            bound = max(0, (solver.best_objective_bound - n) / (n + 1) / unit_scale * hours)
            upper = solver.value(primary) / unit_scale * hours
            gap = 0.0 if code == cp_model.OPTIMAL else max(0, upper - bound) / max(1, abs(upper))
        elif code == cp_model.UNKNOWN:
            chosen = greedy(inventory, request, risks, "nightshift")
            solver_status = "UNKNOWN_GREEDY_FALLBACK"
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
    metrics["solver_objective_note"] = "Optimality applies to risk rounded to 1e-4, probabilities to 1e-4, and lambda to 1e-3; nominal optimises only the first scenario. All reported metrics use unrounded inputs and the requested common evaluation objective."
    status = "infeasible" if not initial.valid else "complete" if not unscheduled else "partial"
    return ScheduleResult(method=method, status=status, solver_status=solver_status, scheduled_jobs=chosen, unscheduled_jobs=unscheduled,
                          risks=risks, risk_trajectory=trajectory, metrics=metrics, validation=validation,
                          runtime_seconds=perf_counter() - began, objective_bound=bound, optimality_gap=gap)
