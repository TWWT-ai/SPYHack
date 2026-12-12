"""Frozen-policy synthetic robustness study. No test-world inputs reach planning."""
from __future__ import annotations

import gzip
import hashlib
import json
import math
import random
import subprocess
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from nightshift.engine.ingestion.feeds import load_vulnerabilities
from nightshift.engine.models import OptimiseRequest, Scenario, RiskSummary
from nightshift.engine.optimisation.scheduler import METHODS, RISK_SCALE, schedule
from nightshift.engine.optimisation.validation import evaluate_schedule
from nightshift.engine.risk import build_risks
from nightshift.engine.simulation.inventory import make_inventory

ROOT = Path(__file__).resolve().parents[2]
SENSITIVITY = {
    "exploitation_heavy": {"base_weight": .1, "epss_weight": .7, "kev_weight": .2},
    "kev_heavy": {"base_weight": .1, "epss_weight": .3, "kev_weight": .6},
    "severity_flat": {"severity_exponent": .5},
    "severity_steep": {"severity_exponent": 2},
    "clinical_half": {"clinical_weight": .5},
    "clinical_none": {"clinical_weight": 0},
    "exposure_flat": {"exposure_exponent": .5},
    "exposure_steep": {"exposure_exponent": 2},
    "capped_sum": {"aggregation": "capped_sum"},
}
WORLD_RECIPES = ("independent_signals", "family_correlated", "alternative_cvss", "concentrated_risk")


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def derived_seed(namespace, *parts):
    return int(digest([namespace, *parts])[:8], 16) % 2147483647


def protocol(seeds=(7, 42, 99), sizes=(8, 12, 20), worlds_per_recipe=8):
    return {
        "version": "2.0", "synthetic": True,
        "decision": {"inventory_seeds": list(seeds), "sizes": list(sizes),
                     "topologies": ["standard", "cross_linked", "heterogeneous"],
                     "observation_modes": ["complete", "random_missing"],
                     "methods": list(METHODS), "lambda_sensitivity": [.25, 1, 2],
                     "risk_sensitivity": SENSITIVITY, "solver_seconds": 1,
                     "mask_probabilities": {"epss": .3, "cvss": .15, "kev": .1}},
        "evaluation": {"world_recipes": list(WORLD_RECIPES), "worlds_per_recipe": worlds_per_recipe,
                       "seed_namespace": "heldout-v2", "quantile": "NumPy linear empirical 0.95 quantile",
                       "latent_signal_noise_sd": .05, "family_multiplier_sd": .1,
                       "concentration_log_sd_cycle": [0, .15, .3],
                       "risk_aversion": .5,
                       "oracle": "Per-world single-realisation expected-only CP-SAT, identical operational constraints",
                       "oracle_rounding_error": "H * hours_per_slot * gateway_count / (2 * risk_scale)",
                       "note": "Synthetic stress mixture with equal recipe counts, not observed event frequencies. Missing observations never erase latent vulnerability risk."},
        "freeze_rule": "Generate all schedules using decision inputs only; persist and hash them before generating any held-out risk realisation. No policy selection or tuning from test outcomes.",
    }


def topology_inventory(observed, seed, size, topology, expanded=False):
    inventory = make_inventory(observed, seed=seed, replicas=size // 4)
    if expanded:
        from nightshift.engine.ingestion.expanded import assign_expanded_inventory
        inventory = assign_expanded_inventory(inventory, observed, seed)
    inventory.id = f"{topology}-{size}-{seed}"
    rng = random.Random(derived_seed("topology-v2", seed, size, topology))
    if topology in ("cross_linked", "heterogeneous"):
        for service in inventory.services[:4]:
            outside = [g.id for g in inventory.gateways if g.id not in service.gateway_ids]
            service.gateway_ids.append(rng.choice(outside))
    if topology == "heterogeneous":
        for gateway in inventory.gateways:
            gateway.capacity = rng.choice([80, 100, 120])
    if topology != "standard":
        capacities = {g.id: g.capacity for g in inventory.gateways}
        for service in inventory.services:
            values = [capacities[i] for i in service.gateway_ids]
            service.minimum_capacity = sum(values) - max(values)
    return type(inventory).model_validate(inventory.model_dump())


def decision_observations(observed, seed, size, topology, mode):
    records = [v.model_copy(deep=True) for v in observed]
    if mode == "complete":
        return records
    rng = random.Random(derived_seed("observation-mask-v2", seed, size, topology))
    for v in records:
        if rng.random() < .3:
            v.epss_probability = v.epss_percentile = v.epss_date = None
            v.missing_fields = sorted(set(v.missing_fields + ["epss_probability", "epss_percentile", "epss_date"]))
        if rng.random() < .15:
            v.cvss_score = v.cvss_source = v.cvss_vector = v.cvss_version = None
            v.cvss_alternatives = []
            v.missing_fields = sorted(set(v.missing_fields + ["cvss_score", "cvss_version"]))
        if rng.random() < .1:
            v.kev = v.kev_added_date = None
            v.ransomware = "Unknown"
            v.missing_fields = sorted(set(v.missing_fields + ["kev", "kev_added_date", "ransomware_association_unknown"]))
    return records


def freeze_decisions(observed, decision_spec):
    """This function has no held-out seed, latent world, or evaluation result argument."""
    frozen = []
    for seed in decision_spec["inventory_seeds"]:
        for size in decision_spec["sizes"]:
            for topology in decision_spec["topologies"]:
                inventory = topology_inventory(observed, seed, size, topology, expanded=decision_spec.get("evidence_dataset") == "expanded")
                for mode in decision_spec["observation_modes"]:
                    observations = decision_observations(observed, seed, size, topology, mode)
                    request = OptimiseRequest(seed=derived_seed("scheduling-v2", seed, size, topology, mode),
                                              solver_seconds=decision_spec["solver_seconds"], include_baselines=False,
                                              evidence_dataset=decision_spec.get("evidence_dataset", "original"))
                    policies = {}
                    for method in decision_spec["methods"]:
                        policies[method] = {"request": request, "result": schedule(inventory, observations, request, method)}
                    for aversion in decision_spec["lambda_sensitivity"]:
                        altered = OptimiseRequest.model_validate({**request.model_dump(), "risk_aversion": aversion})
                        policies[f"lambda_{aversion:g}"] = {"request": altered, "result": schedule(inventory, observations, altered)}
                    for name, changes in decision_spec["risk_sensitivity"].items():
                        altered = OptimiseRequest.model_validate({**request.model_dump(), "risk_model": {**request.risk_model.model_dump(), **changes}})
                        policies[f"sensitivity_{name}"] = {"request": altered, "result": schedule(inventory, observations, altered)}
                    entry = {"configuration_id": f"{seed}-{size}-{topology}-{mode}", "seed": seed, "size": size,
                             "topology": topology, "observation_mode": mode, "inventory": inventory,
                             "observations": observations, "policies": policies}
                    frozen.append(entry)
                    print(f"Frozen {entry['configuration_id']} ({len(policies)} policies)", flush=True)
    return frozen


def serialise_frozen(frozen):
    return [{**{k: v for k, v in entry.items() if k not in ("inventory", "observations", "policies")},
             "inventory": entry["inventory"].model_dump(mode="json"),
             "observations": [v.model_dump(mode="json") for v in entry["observations"]],
             "policies": {name: {"request": policy["request"].model_dump(mode="json"), "result": policy["result"].model_dump(mode="json")} for name, policy in entry["policies"].items()}}
            for entry in frozen]


def heldout_world(entry, complete_observations, recipe, index, namespace="heldout-v2"):
    """Generate latent realisations after freezing; never replace missing data with zero."""
    rng = random.Random(derived_seed(namespace, entry["configuration_id"], recipe, index))
    latent = [v.model_copy(deep=True) for v in complete_observations]
    families = sorted({v.product for v in latent})
    family_factor = {f: max(.5, min(1.5, rng.gauss(1, .1))) for f in families}
    for v in latent:
        probability = v.epss_probability if v.epss_probability is not None else rng.betavariate(2, 2)
        if recipe == "family_correlated":
            probability *= family_factor[v.product]
        v.epss_probability = min(1, max(0, probability + rng.gauss(0, .05)))
        severity = v.cvss_score if v.cvss_score is not None else rng.uniform(5, 9)
        if recipe == "alternative_cvss":
            alternatives = [a["score"] for a in v.cvss_alternatives if a.get("version") == v.cvss_version]
            severity = rng.choice(alternatives) if alternatives else severity
            severity += rng.uniform(-.5, .5)
        v.cvss_score = min(10, max(0, severity))
        if v.kev is None:
            v.kev = rng.random() < .25
    request = OptimiseRequest(scenarios=[Scenario(id="realised", probability=1, missing_epss=.5, missing_cvss=7)],
                              risk_aversion=0, include_baselines=False, solver_seconds=1)
    risks = build_risks(entry["inventory"], latent, request)
    sigma = [0, .15, .3][index % 3] if recipe == "concentrated_risk" else 0
    for r in risks:
        factor = rng.lognormvariate(-sigma * sigma / 2, sigma) if sigma else 1
        r.scenario_risks["realised"] *= factor
        r.expected_risk = r.worst_case_risk = r.scenario_risks["realised"]
    audit = {"configuration_id": entry["configuration_id"], "recipe": recipe, "index": index,
             "seed": derived_seed(namespace, entry["configuration_id"], recipe, index),
             "latent_observations": [{"cve_id": v.cve_id, "epss": v.epss_probability, "cvss": v.cvss_score, "kev": v.kev} for v in latent],
             "gateway_risks": {r.gateway_id: r.expected_risk for r in risks}, "concentration_log_sd": sigma}
    return request, risks, audit


def oracle_regret_bounds(oracle, frozen_costs, horizon, slot_minutes, gateway_count):
    """An oracle feasible incumbent is an upper bound, not a proven real-valued optimum."""
    rounding_error = horizon * slot_minutes / 60 * gateway_count / (2 * RISK_SCALE)
    lower = max(0, oracle.certificate.primary_bound_index_hours - rounding_error) if oracle.certificate else 0
    upper = min([oracle.metrics["cumulative_risk"], *frozen_costs])
    if lower > upper + 1e-8:
        raise RuntimeError("Oracle bound exceeds a validated feasible cost after rounding allowance")
    return lower, upper, rounding_error


def evaluate_frozen(frozen, complete_observations, evaluation_spec):
    rows, worlds = [], []
    for entry in frozen:
        for recipe in evaluation_spec["world_recipes"]:
            for index in range(evaluation_spec["worlds_per_recipe"]):
                realised, risks, audit = heldout_world(entry, complete_observations, recipe, index, evaluation_spec["seed_namespace"])
                # Operational constraints are identical across worlds and methods in this configuration.
                first_request = next(iter(entry["policies"].values()))["request"]
                realised = OptimiseRequest.model_validate({**first_request.model_dump(), "scenarios": realised.model_dump()["scenarios"], "risk_aversion": 0, "include_baselines": False})
                metrics = {}
                for name, policy in entry["policies"].items():
                    measured, _, validation = evaluate_schedule(entry["inventory"], realised, policy["result"].scheduled_jobs, risks)
                    if not validation.valid:
                        raise RuntimeError("Frozen policy violated operational constraints")
                    metrics[name] = measured
                oracle = schedule(entry["inventory"], complete_observations, realised, "expected", risk_override=risks)
                lower, upper, tolerance = oracle_regret_bounds(oracle, [m["cumulative_risk"] for m in metrics.values()], realised.horizon_slots, realised.slot_minutes, len(entry["inventory"].gateways))
                audit.update(oracle_solver_status=oracle.solver_status, oracle_lower_bound=lower, oracle_best_feasible_cost=upper,
                             oracle_rounding_error=tolerance, oracle_schedule=[j.model_dump() for j in oracle.scheduled_jobs])
                worlds.append(audit)
                for name, measured in metrics.items():
                    cost = measured["cumulative_risk"]
                    rows.append({"configuration_id": entry["configuration_id"], "seed": entry["seed"], "gateway_count": entry["size"],
                                 "topology": entry["topology"], "observation_mode": entry["observation_mode"],
                                 "recipe": recipe, "world_index": index, "policy": name,
                                 "exposure": cost, "residual_exposure": measured["residual_risk"],
                                 "completed_jobs": measured["completed_jobs"], "deferred_jobs": measured["deferred_jobs"],
                                 "availability_violations": measured["availability_violations"],
                                 "oracle_solver_status": oracle.solver_status, "oracle_lower_bound": lower, "oracle_best_feasible_cost": upper,
                                 "regret_lower": cost - upper, "regret_upper": cost - lower,
                                 "raw_difference_from_oracle_incumbent": cost - oracle.metrics["cumulative_risk"],
                                 "oracle_rounding_error": tolerance})
        print(f"Evaluated held-out worlds for {entry['configuration_id']}", flush=True)
    return pd.DataFrame(rows), worlds


def sensitivity_rows(frozen):
    rows = []
    for entry in frozen:
        reference = entry["policies"]["nightshift"]["result"]
        reference_jobs = {j.gateway_id: (j.start_slot, j.end_slot) for j in reference.scheduled_jobs}
        reference_ranks = pd.Series({r.gateway_id: r.expected_risk for r in reference.risks}).rank()
        for name, policy in entry["policies"].items():
            if not name.startswith(("sensitivity_", "lambda_")) and name not in ("nightshift", "expected"):
                continue
            result = policy["result"]
            ranks = pd.Series({r.gateway_id: r.expected_risk for r in result.risks}).rank()
            correlation = reference_ranks.corr(ranks)
            jobs = {j.gateway_id: (j.start_slot, j.end_slot) for j in result.scheduled_jobs}
            changed = sum(reference_jobs.get(i) != jobs.get(i) for i in set(reference_jobs) | set(jobs))
            rows.append({"configuration_id": entry["configuration_id"], "policy": name,
                         "rank_spearman": None if pd.isna(correlation) else float(correlation),
                         "changed_job_intervals": changed,
                         "risk_aversion": policy["request"].risk_aversion,
                         "planning_expected_exposure": result.metrics["cumulative_risk"],
                         "planning_worst_case_exposure": result.metrics["worst_case_cumulative_risk"],
                         "solver_status": result.solver_status})
    return pd.DataFrame(rows)


def write_gzip(path, value):
    with gzip.open(path, "wt", encoding="utf-8") as stream:
        json.dump(value, stream, allow_nan=False)


def summarise(frame):
    grouped = frame.groupby(["configuration_id", "policy"])
    aggregate = grouped.agg(mean_exposure=("exposure", "mean"), observed_max_exposure=("exposure", "max"),
                            p95_exposure=("exposure", lambda x: np.quantile(x, .95, method="linear")),
                            mean_regret_lower=("regret_lower", "mean"), mean_regret_upper=("regret_upper", "mean"),
                            mean_residual_exposure=("residual_exposure", "mean"),
                            completed_jobs=("completed_jobs", "first"), availability_violations=("availability_violations", "sum")).reset_index()
    paired = aggregate.pivot(index="configuration_id", columns="policy", values="mean_exposure")
    effects = []
    for other in METHODS:
        if other == "nightshift":
            continue
        delta = paired[other] - paired["nightshift"]
        relative = delta / paired[other] * 100
        effects.append({"comparator": other, "mean_paired_exposure_reduction_pct": float(relative.mean()),
                        "mean_paired_exposure_delta": float(delta.mean()), "wins": int((delta > 1e-6).sum()),
                        "ties": int((delta.abs() <= 1e-6).sum()), "losses": int((delta < -1e-6).sum())})
    return aggregate, effects


def run_study(seeds=(7, 42, 99), sizes=(8, 12, 20), worlds_per_recipe=8, dataset="original"):
    spec = protocol(seeds, sizes, worlds_per_recipe)
    spec["decision"]["evidence_dataset"] = dataset
    output = ROOT / "results" / ("phase2-expanded" if dataset == "expanded" else "phase2")
    output.mkdir(parents=True, exist_ok=True)
    source_payloads = {p.relative_to(ROOT).as_posix(): p.read_bytes().decode("utf-8") for p in sorted((ROOT / "engine").rglob("*.py"))}
    sources = {name: hashlib.sha256(content.encode("utf-8")).hexdigest() for name, content in source_payloads.items()}
    try:
        revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT.parent, text=True).strip()
    except (OSError, subprocess.SubprocessError):
        revision = "unavailable"
    spec.update(source_sha256=sources, git_revision=revision)
    write_gzip(output / "source-snapshot.json.gz", {"source_sha256": sources, "source_utf8": source_payloads})
    (output / "protocol.json").write_text(json.dumps(spec, indent=2), encoding="utf-8")
    from nightshift.engine.ingestion.feeds import DATA
    observed = load_vulnerabilities(DATA / "expanded" if dataset == "expanded" else None)
    spec["evidence_count"] = len(observed)
    spec["evidence_sha256"] = digest([v.model_dump(mode="json") for v in observed])
    (output / "protocol.json").write_text(json.dumps(spec, indent=2), encoding="utf-8")
    frozen = freeze_decisions(observed, spec["decision"])
    payload = serialise_frozen(frozen)
    freeze_hash = digest({"protocol": spec, "decisions": payload})
    write_gzip(output / "frozen-decisions.json.gz", {"protocol": spec, "decisions": payload, "sha256": freeze_hash})
    print(f"All schedules persisted before held-out generation: {freeze_hash}", flush=True)
    frame, worlds = evaluate_frozen(frozen, observed, spec["evaluation"])
    if digest({"protocol": spec, "decisions": serialise_frozen(frozen)}) != freeze_hash:
        raise RuntimeError("Frozen decisions changed during evaluation")
    aggregate, effects = summarise(frame)
    sensitivity = sensitivity_rows(frozen)
    frame.to_csv(output / "heldout.csv", index=False, lineterminator="\n")
    aggregate.to_csv(output / "configuration-metrics.csv", index=False, lineterminator="\n")
    sensitivity.to_csv(output / "sensitivity.csv", index=False, lineterminator="\n")
    write_gzip(output / "realised-worlds.json.gz", worlds)
    summary = {"configuration_count": len(frozen), "policies_per_configuration": len(frozen[0]["policies"]),
               "frozen_schedule_count": sum(len(c["policies"]) for c in frozen),
               "heldout_world_count": len(worlds), "evaluation_row_count": len(frame),
               "availability_violations": int(frame.availability_violations.sum()),
               "oracle_status_counts": pd.Series([w["oracle_solver_status"] for w in worlds]).value_counts().to_dict(),
               "paired_effects": effects,
               "negative_raw_oracle_differences": int((frame.raw_difference_from_oracle_incumbent < -1e-8).sum())}
    demo_candidates = []
    for entry in frozen:
        a, b = entry["policies"]["nightshift"]["result"], entry["policies"]["nominal"]["result"]
        if [(j.gateway_id, j.start_slot, j.end_slot) for j in a.scheduled_jobs] != [(j.gateway_id, j.start_slot, j.end_slot) for j in b.scheduled_jobs]:
            demo_candidates.append(entry["configuration_id"])
    document = {"schema_version": "2.0", "synthetic": True, "generated_at": datetime.now(timezone.utc).isoformat(),
                "protocol": spec, "frozen_decisions_sha256": freeze_hash, "summary": summary,
                "aggregate_rows": json.loads(aggregate.to_json(orient="records")),
                "demonstration": {"selection_rule": "First configuration in the predeclared iteration order where robust and nominal schedules differ; no held-out improvement criterion.",
                                  "configuration_id": demo_candidates[0] if demo_candidates else None,
                                  "differing_configuration_count": len(demo_candidates)}}
    (output / "study.json").write_text(json.dumps(document, indent=2), encoding="utf-8")
    from .study_report import render_study
    render_study(document, frame, aggregate, sensitivity, frozen, output)
    print(json.dumps(summary, indent=2), flush=True)
    return document
