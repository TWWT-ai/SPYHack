"""Regression checks for the actual public integration bundle, not placeholder plans."""
import json
from pathlib import Path

from fastapi.testclient import TestClient

from nightshift.engine.api.app import app
from nightshift.engine.models import OptimiseResponse
from nightshift.engine.optimisation.validation import validate_schedule

ROOT = Path(__file__).resolve().parents[2]


def test_integrated_public_assets_and_no_repository_exposure():
    client = TestClient(app)
    for path in ("/", "/operations", "/research-centre", "/app.js", "/command-adapter.js", "/platform/", "/research-assets/app.js", "/integration/offline-default.json"):
        assert client.get(path).status_code == 200, path
    assert "Research Centre" in client.get("/").text
    assert client.get("/").text == client.get("/platform/").text
    assert "/platform/assets/" in client.get("/").text
    for path in ("/demo/teammate-theme.css", "/platform/theme/paper-tile.webp", "/platform/theme/metal.webp", "/platform/theme/courier.woff2", "/platform/theme/stencil.woff2"):
        assert client.get(path).status_code == 200, path
    for image in (ROOT / "web/platform/assets").glob("*.webp"):
        result = client.get(f"/platform/assets/{image.name}")
        assert result.status_code == 200 and result.headers["content-type"] == "image/webp"
    assert "Operations Centre" in client.get("/operations").text
    for path in ("/.git/config", "/.env", "/engine/api/app.py", "/integration/../../.git/config"):
        assert client.get(path).status_code == 404, path


def test_packaged_replay_contains_real_extended_results_with_matching_evidence():
    saved = json.loads((ROOT / "web/integration/offline-default.json").read_text(encoding="utf-8"))
    response = OptimiseResponse.model_validate(saved["response"])
    ids = {v["cve_id"] for v in saved["vulnerabilities"]}
    assert len(ids) == 14 and len(response.baselines) == 10
    assert response.request.evidence_dataset == "expanded"
    assert all(set(g.vulnerability_ids) <= ids for g in response.inventory.gateways)
    assert all(validate_schedule(response.inventory, response.request, result.scheduled_jobs).valid
               for result in [response.result, *response.baselines])


def test_all_recorded_staffing_and_aversion_controls_have_valid_real_results():
    runs = json.loads((ROOT / "web/platform/data/engine-runs.json").read_text(encoding="utf-8"))
    assert {(r["request"]["engineers"], r["request"]["risk_aversion"]) for r in runs} == {(e, a) for e in (1, 2, 3, 4) for a in (0, .5, 1, 2)}
    for run in runs:
        response = OptimiseResponse.model_validate(run)
        for result in [response.result, *response.baselines]:
            assert result.validation.valid
            assert validate_schedule(response.inventory, response.request, result.scheduled_jobs).valid
