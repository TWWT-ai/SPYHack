"""Read-only synthetic counterfactuals with explicit common evaluation."""
from nightshift.engine.models import CounterfactualResponse, OptimiseRequest, ScheduleConstraints
from nightshift.engine.service import resolve_inputs
from nightshift.engine.risk import build_risks
from .scheduler import schedule
from .validation import evaluate_schedule


def tight_constraints(inventory, request, result):
    """Report tight rows, never assert these uniquely caused a decision."""
    gateways = {g.id: g for g in inventory.gateways}
    engineering = []
    for slot in range(request.horizon_slots):
        active = [j for j in result.scheduled_jobs if j.start_slot <= slot < j.end_slot]
        used = sum(gateways[j.gateway_id].engineers_required for j in active)
        if used == request.engineers and active:
            engineering.append({"slot": slot, "used": used, "available": request.engineers, "gateway_ids": [j.gateway_id for j in active]})
    return {"engineering": engineering,
            "services": [r for r in result.validation.availability if r["available_capacity"] == r["required_capacity"]],
            "interpretation": "These constraints are tight in this returned schedule. Tightness alone is not a proof of unique causation."}


def run_counterfactual(query):
    request, inventory, intelligence = resolve_inputs(query.request)
    if query.gateway_id and query.gateway_id not in {g.id for g in inventory.gateways}:
        raise ValueError("Unknown gateway in counterfactual")
    request = OptimiseRequest.model_validate({**request.model_dump(), "include_baselines": False})
    reference = schedule(inventory, intelligence, request)
    alternative_inventory = inventory.model_copy(deep=True)
    payload = request.model_dump()
    constraints = None
    if query.action == "force_gateway":
        constraints = ScheduleConstraints(force_gateways=[query.gateway_id])
    elif query.action == "complete_earlier":
        constraints = ScheduleConstraints(complete_by_slot={query.gateway_id: query.complete_by_slot})
    elif query.action == "add_engineers":
        payload["engineers"] = request.engineers + query.additional_engineers
    elif query.action == "extend_windows":
        for g in alternative_inventory.gateways:
            for window in g.maintenance_windows:
                window.end = min(336, window.end + query.additional_window_slots)
    elif query.action == "change_aversion":
        payload["risk_aversion"] = query.alternative_risk_aversion
    alternative_request = OptimiseRequest.model_validate(payload)
    alternative = schedule(alternative_inventory, intelligence, alternative_request, constraints=constraints)
    comparison = {"alternative_feasible": alternative.status not in ("infeasible", "unknown") and alternative.validation.valid,
                  "common_evaluation_risk_aversion": request.risk_aversion,
                  "note": "Delta is alternative minus reference under original risk coefficients, horizon and risk aversion; operational capacity/window changes are intentional."}
    if comparison["alternative_feasible"] and reference.status not in ("infeasible", "unknown"):
        common_request = OptimiseRequest.model_validate({**alternative_request.model_dump(), "risk_aversion": request.risk_aversion})
        risks = build_risks(inventory, intelligence, request)
        metrics, _, _ = evaluate_schedule(alternative_inventory, common_request, alternative.scheduled_jobs, risks)
        comparison["common_alternative_metrics"] = metrics
        comparison["deltas"] = {key: metrics[key] - reference.metrics[key] for key in ("objective", "cumulative_risk", "worst_case_cumulative_risk", "residual_risk", "completed_jobs", "deferred_jobs")}
        before = {j.gateway_id: [j.start_slot, j.end_slot] for j in reference.scheduled_jobs}
        after = {j.gateway_id: [j.start_slot, j.end_slot] for j in alternative.scheduled_jobs}
        comparison["changed_jobs"] = [{"gateway_id": identifier, "before": before.get(identifier), "after": after.get(identifier)} for identifier in sorted(set(before) | set(after)) if before.get(identifier) != after.get(identifier)]
    return CounterfactualResponse(action=query.action, reference=reference, alternative=alternative,
                                  reference_request=request, alternative_request=alternative_request,
                                  reference_inventory=inventory, alternative_inventory=alternative_inventory,
                                  comparison=comparison,
                                  binding_constraints={"reference": tight_constraints(inventory, request, reference), "alternative": tight_constraints(alternative_inventory, alternative_request, alternative)},
                                  limitations=["Read-only synthetic analysis; no gateway operations are executed.",
                                               "A time-limited feasible result does not prove the counterfactual's optimum or a unique causal explanation.",
                                               "Extending a window does not extend the fixed planning horizon.",
                                               "Infeasible and unknown alternatives have no meaningful exposure delta; no empty-schedule delta is substituted."])
