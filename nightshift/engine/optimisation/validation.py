"""Independent direct reconstruction. Does not import solver feasibility code."""
from nightshift.engine.models import ValidationResult


def validate_schedule(inventory, request, jobs):
    gateways = {g.id: g for g in inventory.gateways}
    violations, seen, availability = [], set(), []
    for job in jobs:
        if job.gateway_id not in gateways:
            violations.append(f"Unknown gateway {job.gateway_id}")
            continue
        g = gateways[job.gateway_id]
        if g.id in seen:
            violations.append(f"Duplicate maintenance job for {g.id}")
        seen.add(g.id)
        if job.start_slot < 0 or job.end_slot > request.horizon_slots or job.end_slot <= job.start_slot:
            violations.append(f"{g.id}: outside planning horizon or invalid interval")
        if job.end_slot - job.start_slot != g.patch_duration_slots:
            violations.append(f"{g.id}: incorrect patch duration")
        if not g.patch_available or job.start_slot < g.patch_available_slot:
            violations.append(f"{g.id}: patch unavailable at start")
        if not g.initially_available:
            violations.append(f"{g.id}: initially unavailable gateway cannot enter routine maintenance")
        if not any(w.start <= job.start_slot and job.end_slot <= w.end for w in g.maintenance_windows):
            violations.append(f"{g.id}: outside permitted maintenance windows")
        if set(job.vulnerability_ids) != set(g.vulnerability_ids) or len(job.vulnerability_ids) != len(set(job.vulnerability_ids)):
            violations.append(f"{g.id}: update CVE bundle does not match inventory")
    for slot in range(request.horizon_slots):
        active = [j for j in jobs if j.gateway_id in gateways and j.start_slot <= slot < j.end_slot]
        engineers = sum(gateways[j.gateway_id].engineers_required for j in active)
        if engineers > request.engineers:
            violations.append(f"Slot {slot}: engineering demand {engineers} exceeds {request.engineers}")
        unavailable = {j.gateway_id for j in active}
        for service in inventory.services:
            capacity = sum(gateways[i].capacity for i in service.gateway_ids if gateways[i].initially_available and i not in unavailable)
            valid = capacity >= service.minimum_capacity
            availability.append({"slot": slot, "service_id": service.id, "available_capacity": capacity, "required_capacity": service.minimum_capacity, "valid": valid})
            if not valid:
                violations.append(f"Slot {slot}: {service.id} capacity {capacity} below {service.minimum_capacity}")
    return ValidationResult(valid=not violations, violations=violations, availability=availability)


def evaluate_schedule(inventory, request, jobs, risks):
    """Floating-point evaluation of exposure, independent of CP-SAT expressions."""
    validation = validate_schedule(inventory, request, jobs)
    completion = {j.gateway_id: j.end_slot for j in jobs}
    trajectory = []
    hours = request.slot_minutes / 60
    for slot in range(request.horizon_slots + 1):
        values = {s.id: sum(r.scenario_risks[s.id] for r in risks if completion.get(r.gateway_id, request.horizon_slots + 1) > slot) for s in request.scenarios}
        trajectory.append({"slot": slot, "scenario_risks": values,
                           "expected_risk": sum(s.probability * values[s.id] for s in request.scenarios),
                           "worst_case_risk": max(values.values())})
    totals = {s.id: sum(row["scenario_risks"][s.id] * hours for row in trajectory[:-1]) for s in request.scenarios}
    expected = sum(s.probability * totals[s.id] for s in request.scenarios)
    worst = max(totals.values())
    kev_weight = sum(r.kev_count for r in risks)
    kev_time = sum(r.kev_count * completion.get(r.gateway_id, request.horizon_slots) for r in risks)
    metrics = {
        "cumulative_risk": expected, "worst_case_cumulative_risk": worst,
        "scenario_cumulative_risk": totals,
        "residual_risk": trajectory[-1]["expected_risk"],
        "completed_jobs": len(jobs), "deferred_jobs": len(inventory.gateways) - len(jobs),
        "availability_violations": sum(not row["valid"] for row in validation.availability),
        "kev_mean_completion_slot": kev_time / kev_weight if kev_weight else None,
        "kev_mean_completion_hours_censored": kev_time / kev_weight * hours if kev_weight else None,
        "kev_deferred_instances": sum(r.kev_count for r in risks if r.gateway_id not in completion),
        "objective": expected + request.risk_aversion * worst,
        "risk_units": "model index-hours", "kev_time_note": "Deferred KEV instances are right-censored at the horizon; repeated CVEs on separate gateways are separate exposures.",
    }
    return metrics, trajectory, validation
