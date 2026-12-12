import pytest
from nightshift.engine.models import OptimiseRequest, RiskModelConfig, CounterfactualRequest, ScheduleConstraints
from nightshift.engine.optimisation.scheduler import schedule
from nightshift.engine.optimisation.counterfactual import run_counterfactual
from nightshift.engine.risk import build_risks
from nightshift.engine.simulation.inventory import make_inventory


def test_default_risk_config_preserves_formula(tiny, request_config, simple_vulnerability):
    assert build_risks(tiny, [simple_vulnerability], request_config)[0].scenario_risks["nominal"] == pytest.approx(1)
    with pytest.raises(ValueError, match="sum to one"):
        RiskModelConfig(base_weight=.9)
    with pytest.raises(ValueError):
        RiskModelConfig(severity_exponent=-1)


def test_risk_configuration_and_capped_sum(tiny, request_config, simple_vulnerability):
    duplicate = simple_vulnerability.model_copy(update={"cve_id": "CVE-2020-3452"})
    tiny.gateways[0].vulnerability_ids.append(duplicate.cve_id)
    original = build_risks(tiny, [simple_vulnerability, duplicate], request_config)
    request_config.risk_model.aggregation = "capped_sum"
    altered = build_risks(tiny, [simple_vulnerability, duplicate], request_config)
    assert altered[0].expected_risk > original[0].expected_risk
    assert altered[1].expected_risk == original[1].expected_risk


@pytest.mark.parametrize("method", ["nightshift", "nominal", "expected", "no_clinical", "no_kev"])
def test_certificate_pairs_correspond_to_same_objective(intelligence, method):
    req = OptimiseRequest(solver_seconds=2)
    result = schedule(make_inventory(intelligence), intelligence, req, method)
    certificate = result.certificate
    assert certificate.integer_best_bound <= certificate.integer_incumbent
    assert certificate.primary_integer_best_bound <= certificate.primary_integer_incumbent
    assert certificate.integer_incumbent == certificate.primary_integer_incumbent * certificate.lexicographic_multiplier + certificate.deferred_tie_break
    assert certificate.primary_bound_index_hours <= certificate.primary_index_hours
    if result.solver_status == "OPTIMAL":
        assert certificate.integer_incumbent == certificate.integer_best_bound
        assert certificate.primary_integer_incumbent == certificate.primary_integer_best_bound
        assert certificate.integer_relative_gap == result.optimality_gap == 0
    assert certificate.effective_risk_aversion == (0 if method in ("nominal", "expected") else .5)


def test_expected_only_matches_robust_at_zero_aversion(intelligence):
    req = OptimiseRequest(risk_aversion=0)
    inv = make_inventory(intelligence)
    a = schedule(inv, intelligence, req, "expected")
    b = schedule(inv, intelligence, req)
    assert a.scheduled_jobs == b.scheduled_jobs


def test_counterfactual_forced_deadline_infeasible_is_explicit(tiny, request_config, simple_vulnerability):
    tiny.gateways[0].patch_duration_slots = 2
    result = schedule(tiny, [simple_vulnerability], request_config, constraints=ScheduleConstraints(complete_by_slot={"a": 1}))
    assert result.status == "infeasible" and result.solver_status == "COUNTERFACTUAL_INFEASIBLE"
    assert result.certificate is None


def test_counterfactual_forces_deferred_gateway_without_mutating_inventory():
    result = run_counterfactual(CounterfactualRequest(action="force_gateway", gateway_id="gw-operations-03"))
    assert result.comparison["alternative_feasible"]
    assert "gw-operations-03" in {j.gateway_id for j in result.alternative.scheduled_jobs}
    assert result.reference_inventory == result.alternative_inventory
    assert result.comparison["changed_jobs"]


def test_counterfactual_extra_engineer_and_common_aversion():
    result = run_counterfactual(CounterfactualRequest(action="add_engineers"))
    assert result.alternative_request.engineers == result.reference_request.engineers + 1
    assert result.comparison["alternative_feasible"]
    assert result.comparison["deltas"]["objective"] <= 1e-3
    changed = run_counterfactual(CounterfactualRequest(action="change_aversion", alternative_risk_aversion=2))
    assert changed.comparison["common_evaluation_risk_aversion"] == .5
    assert changed.alternative_request.risk_aversion == 2


def test_counterfactual_window_extension_preserves_reference_and_horizon():
    query = CounterfactualRequest(action="extend_windows", request=OptimiseRequest(inventory_id="reduced-windows"))
    result = run_counterfactual(query)
    assert result.comparison["alternative_feasible"]
    assert result.alternative_request.horizon_slots == result.reference_request.horizon_slots
    before = result.reference_inventory.gateways[0].maintenance_windows[0].end
    after = result.alternative_inventory.gateways[0].maintenance_windows[0].end
    assert after == before + query.additional_window_slots
    assert result.comparison["deltas"]["objective"] <= 1e-3


def test_unknown_constrained_solver_does_not_substitute_unconstrained_jobs(tiny, request_config, simple_vulnerability, monkeypatch):
    from types import SimpleNamespace
    from nightshift.engine.optimisation import scheduler
    class UnknownSolver:
        def __init__(self):
            self.parameters = SimpleNamespace()
        def solve(self, model):
            return scheduler.cp_model.UNKNOWN
        def status_name(self, code):
            return "UNKNOWN"
    monkeypatch.setattr(scheduler.cp_model, "CpSolver", UnknownSolver)
    result = schedule(tiny, [simple_vulnerability], request_config, constraints=ScheduleConstraints(force_gateways=["a"]))
    assert result.status == "unknown"
    assert result.solver_status == "UNKNOWN_NO_CONSTRAINED_INCUMBENT"
    assert not result.scheduled_jobs and result.certificate is None


def test_extended_api_and_separate_evidence_cache():
    from fastapi.testclient import TestClient
    from nightshift.engine.api.app import app
    from nightshift.engine.ingestion.feeds import load_vulnerabilities, DATA
    original = load_vulnerabilities()
    expanded = load_vulnerabilities(DATA / "expanded")
    assert expanded[:len(original)] == original
    assert len(expanded) == 14 and sum(v.kev is False for v in expanded) == 5
    client = TestClient(app)
    assert len(client.get("/api/v1/vulnerabilities?dataset=expanded").json()["vulnerabilities"]) == 14
    result = client.post("/api/v1/optimise", json={"baseline_set": "extended", "evidence_dataset": "expanded"}).json()
    assert len(result["baselines"]) == 10 and result["result"]["validation"]["valid"]
    assert any(c.startswith("CVE-2025-") or c in ("CVE-2024-0010", "CVE-2024-21888", "CVE-2024-26006", "CVE-2024-50562") for g in result["inventory"]["gateways"] for c in g["vulnerability_ids"])


def test_disclosed_research_case_recalculates_from_frozen_observations():
    from fastapi.testclient import TestClient
    from nightshift.engine.api.app import app
    client = TestClient(app)
    frozen = client.get("/api/v1/research-demo").json()
    assert frozen["request"]["study_case_id"] == "disclosed"
    request = {**frozen["request"], "include_baselines": False}
    actual = client.post("/api/v1/optimise", json=request)
    assert actual.status_code == 200
    assert actual.json()["result"]["metrics"]["objective"] == pytest.approx(frozen["result"]["metrics"]["objective"])
    assert client.post("/api/v1/optimise", json={"study_case_id": "disclosed", "evidence_dataset": "expanded"}).status_code == 422


def test_counterfactual_http_infeasible_and_argument_validation():
    from fastapi.testclient import TestClient
    from nightshift.engine.api.app import app
    client = TestClient(app)
    body = {"action": "complete_earlier", "gateway_id": "gw-clinical-01", "complete_by_slot": 1}
    result = client.post("/api/v1/counterfactual", json=body)
    assert result.status_code == 200
    assert result.json()["alternative"]["status"] == "infeasible"
    assert "deltas" not in result.json()["comparison"]
    assert client.post("/api/v1/counterfactual", json={"action": "complete_earlier"}).status_code == 422
