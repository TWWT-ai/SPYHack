import json
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from nightshift.engine.api.app import app, SOLVE_LOCK
from nightshift.engine.models import OptimiseResponse

client = TestClient(app)


def test_read_endpoints_and_dependency_graph():
    assert client.get("/health").json()["offline_ready"] is True
    for path in ("vulnerabilities", "assets", "services", "dependencies", "summary"):
        assert client.get(f"/api/v1/{path}").status_code == 200
    graph = client.get("/api/v1/dependencies").json()
    assert len(graph["nodes"]) == 17 and graph["edges"]
    assert client.get("/api/v1/assets?inventory_id=bad").status_code == 422


def test_optimise_actual_schema():
    response = client.post("/api/v1/optimise", json={"include_baselines": False, "engineers": 1})
    assert response.status_code == 200
    body = OptimiseResponse.model_validate(response.json())
    assert body.synthetic and body.result.validation.valid and body.request.engineers == 1


def test_schema_rejects_invalid_scenarios_and_unknown_fields():
    for payload in ({"engineers": -1}, {"engineer_count": 2}, {"horizon_slots": 1000}, {"start_time": "2026-12-12T12:00:00"},
                    {"scenarios": [{"id": "bad", "probability": .3, "missing_epss": .2, "missing_cvss": 7}]}):
        assert client.post("/api/v1/optimise", json=payload).status_code == 422


def test_unknown_custom_inventory_cve_is_422(tiny):
    tiny.gateways[0].vulnerability_ids = ["CVE-2024-99999999"]
    response = client.post("/api/v1/optimise", json={"inventory": tiny.model_dump(mode="json"), "include_baselines": False})
    assert response.status_code == 422


def test_solver_busy_is_explicit():
    SOLVE_LOCK.acquire()
    try:
        assert client.post("/api/v1/optimise", json={}).status_code == 429
    finally:
        SOLVE_LOCK.release()


def test_cors_local_frontend_and_no_untrusted_origin():
    good = client.options("/api/v1/optimise", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST"})
    assert good.headers["access-control-allow-origin"] == "http://localhost:5173"
    bad = client.options("/api/v1/optimise", headers={"Origin": "https://untrusted.example", "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in bad.headers


def test_computed_fixture_conforms_to_contract():
    fixture = Path(__file__).resolve().parents[2] / "contracts" / "examples" / "optimise-response.json"
    body = OptimiseResponse.model_validate_json(fixture.read_text(encoding="utf-8"))
    assert body.result.validation.valid and len(body.baselines) == 5
    broken = json.loads(fixture.read_text(encoding="utf-8"))
    del broken["result"]["metrics"]["cumulative_risk"]
    with pytest.raises(ValueError, match="cumulative_risk"):
        OptimiseResponse.model_validate(broken)


def test_offline_workflow_and_static_demo(monkeypatch):
    from nightshift.engine.ingestion import feeds
    def network_disabled(*args, **kwargs):
        raise AssertionError("Offline demo attempted external ingestion")
    monkeypatch.setattr(feeds, "urlopen", network_disabled)
    assert client.get("/").status_code == 200
    assert "text/css" in client.get("/demo/styles.css").headers["content-type"]
    assert client.get("/demo/app.js").status_code == 200
    assert client.get("/api/v1/benchmark").json()["summary"]["run_count"] == 378
    assert client.post("/api/v1/optimise", json={"engineers": 0, "include_baselines": False}).json()["result"]["validation"]["valid"] is True
