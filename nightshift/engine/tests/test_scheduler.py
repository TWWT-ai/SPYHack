from itertools import product

import pytest
from nightshift.engine.models import OptimiseRequest, RiskSummary, Scenario, ScheduledJob, Window
from nightshift.engine.optimisation import scheduler
from nightshift.engine.optimisation.validation import evaluate_schedule, validate_schedule
from nightshift.engine.simulation.inventory import make_inventory


def job(gateway="a", start=0, end=1):
    return ScheduledJob(gateway_id=gateway, start_slot=start, end_slot=end, vulnerability_ids=["CVE-2024-3400"], explanation="Test")


@pytest.mark.parametrize("jobs,fragment", [
    ([job(), job()], "Duplicate"),
    ([job("absent")], "Unknown gateway"),
    ([job(end=2)], "duration"),
    ([job(start=2, end=4)], "horizon"),
    ([job(), job("b")], "engineering"),
    ([job(), job("b")], "capacity"),
])
def test_independent_validator_rejects_invalid_schedules(tiny, request_config, jobs, fragment):
    validation = validate_schedule(tiny, request_config, jobs)
    assert not validation.valid
    assert any(fragment in v for v in validation.violations)


def test_validator_patch_release_and_window(tiny, request_config):
    tiny.gateways[0].patch_available_slot = 1
    tiny.gateways[0].maintenance_windows = [Window(start=2, end=3)]
    result = validate_schedule(tiny, request_config, [job()])
    assert any("patch unavailable" in v for v in result.violations)
    assert any("windows" in v for v in result.violations)


def test_bundled_update_exact_ids(tiny, request_config):
    bad = job().model_copy(update={"vulnerability_ids": []})
    assert not validate_schedule(tiny, request_config, [bad]).valid


def test_zero_engineers_safe_partial(tiny, request_config, simple_vulnerability):
    request_config.engineers = 0
    result = scheduler.schedule(tiny, [simple_vulnerability], request_config)
    assert result.status == "partial" and not result.scheduled_jobs and result.validation.valid
    assert result.metrics["residual_risk"] > 0


def test_initial_infeasibility_is_explicit(tiny, request_config, simple_vulnerability):
    tiny.services[0].minimum_capacity = 3
    result = scheduler.schedule(tiny, [simple_vulnerability], request_config)
    assert result.status == "infeasible" and not result.validation.valid and not result.scheduled_jobs
    assert result.solver_status == "INITIAL_STATE_INFEASIBLE"


def test_no_patch_and_duration_cannot_fit(tiny, request_config, simple_vulnerability):
    tiny.gateways[0].patch_available = False
    tiny.gateways[1].patch_duration_slots = 4
    result = scheduler.schedule(tiny, [simple_vulnerability], request_config)
    assert not result.scheduled_jobs and result.validation.valid
    assert any("No patch" in u.reason for u in result.unscheduled_jobs)
    assert any("No start" in u.reason for u in result.unscheduled_jobs)


def test_horizon_boundary_reduces_residual_not_cumulative(tiny, request_config):
    risks = [RiskSummary(gateway_id=g.id, scenario_risks={s.id: 1 for s in request_config.scenarios}, expected_risk=1, worst_case_risk=1, cvss_priority=1, epss_priority=.1, kev_count=1, missing_fields=[], explanation=[]) for g in tiny.gateways]
    empty, _, _ = evaluate_schedule(tiny, request_config, [], risks)
    end, trajectory, validation = evaluate_schedule(tiny, request_config, [job(start=2, end=3)], risks)
    assert validation.valid
    assert end["cumulative_risk"] == empty["cumulative_risk"] == 6
    assert end["residual_risk"] == 1
    assert trajectory[2]["expected_risk"] == 2


@pytest.mark.parametrize("aversion,first_gateway,expected", [(0, "a", 13), (1, "b", 33.4)])
def test_cp_sat_matches_exhaustive_enumeration_and_robust_tradeoff(tiny, monkeypatch, aversion, first_gateway, expected):
    req = OptimiseRequest(horizon_slots=3, slot_minutes=60, engineers=1, risk_aversion=aversion, include_baselines=False,
                          scenarios=[Scenario(id="nominal", probability=.8, missing_epss=.1, missing_cvss=7), Scenario(id="stress", probability=.2, missing_epss=.8, missing_cvss=9)])
    values = {"a": {"nominal": 8, "stress": 1}, "b": {"nominal": 1, "stress": 12}}
    risks = [RiskSummary(gateway_id=g.id, scenario_risks=values[g.id], expected_risk=0, worst_case_risk=0, cvss_priority=0, epss_priority=0, kev_count=0, missing_fields=[], explanation=[]) for g in tiny.gateways]
    monkeypatch.setattr(scheduler, "build_risks", lambda *args: risks)
    costs = []
    for starts in product((None, 0, 1, 2), repeat=2):
        jobs = [job(g.id, start, start + 1) for g, start in zip(tiny.gateways, starts) if start is not None]
        if validate_schedule(tiny, req, jobs).valid:
            costs.append(evaluate_schedule(tiny, req, jobs, risks)[0]["objective"])
    result = scheduler.schedule(tiny, [], req)
    assert result.solver_status == "OPTIMAL"
    assert result.metrics["objective"] == pytest.approx(min(costs)) == pytest.approx(expected)
    assert result.scheduled_jobs[0].gateway_id == first_gateway
    if aversion:
        # Worst whole-scenario cumulative risk is 17; summing slot-wise maxima would give 20.
        assert result.metrics["worst_case_cumulative_risk"] == 17


@pytest.mark.parametrize("method", scheduler.METHODS)
def test_baselines_identical_feasibility_and_reproducibility(intelligence, method):
    inventory = make_inventory(intelligence, "reduced-windows")
    req = OptimiseRequest(inventory_id="reduced-windows", solver_seconds=2)
    a = scheduler.schedule(inventory, intelligence, req, method)
    b = scheduler.schedule(inventory, intelligence, req, method)
    assert a.validation.valid and b.validation.valid
    assert a.scheduled_jobs == b.scheduled_jobs
    assert a.metrics == b.metrics


def test_lost_redundancy_preserves_service(intelligence):
    inv = make_inventory(intelligence, "redundancy-loss")
    result = scheduler.schedule(inv, intelligence, OptimiseRequest())
    assert result.validation.valid
    assert not any(j.gateway_id.startswith("gw-clinical-") for j in result.scheduled_jobs)


def test_unknown_solver_status_uses_labelled_valid_fallback(tiny, request_config, simple_vulnerability, monkeypatch):
    from types import SimpleNamespace
    class UnknownSolver:
        def __init__(self):
            self.parameters = SimpleNamespace()
        def solve(self, model):
            return scheduler.cp_model.UNKNOWN
        def status_name(self, code):
            return "UNKNOWN"
    monkeypatch.setattr(scheduler.cp_model, "CpSolver", UnknownSolver)
    result = scheduler.schedule(tiny, [simple_vulnerability], request_config)
    assert result.solver_status == "UNKNOWN_GREEDY_FALLBACK"
    assert result.validation.valid and result.scheduled_jobs
    assert result.optimality_gap is None and result.objective_bound is None
