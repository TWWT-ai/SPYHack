"""Capture genuine engine responses for the integrated offline rehearsal.

No external feeds are accessed. This does not regenerate research experiments.
"""
import hashlib
import json
from pathlib import Path

from nightshift.engine.ingestion.feeds import DATA, load_vulnerabilities
from nightshift.engine.models import CounterfactualRequest, OptimiseRequest
from nightshift.engine.optimisation.counterfactual import run_counterfactual
from nightshift.engine.service import run_optimisation

ROOT = Path(__file__).resolve().parents[1]


def save(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, separators=(",", ":"), ensure_ascii=False, allow_nan=False), encoding="utf-8")


def main():
    evidence = [v.model_dump(mode="json") for v in load_vulnerabilities(DATA / "expanded")]
    runs = []
    for engineers in (1, 2, 3, 4):
        for aversion in (0, .5, 1, 2):
            request = OptimiseRequest(engineers=engineers, risk_aversion=aversion, baseline_set="extended", evidence_dataset="expanded")
            response = run_optimisation(request)
            assert response.result.validation.valid
            runs.append(response.model_dump(mode="json"))
            print(f"Captured {engineers} engineers, lambda {aversion}: {response.result.solver_status}", flush=True)
    default = next(r for r in runs if r["request"]["engineers"] == 2 and r["request"]["risk_aversion"] == .5)
    output = ROOT / "integration"
    save(output / "offline-default.json", {"response": default, "vulnerabilities": evidence})
    save(ROOT / "platform/public/data/engine-runs.json", runs)
    save(ROOT / "platform/public/data/engine-vulnerabilities.json", evidence)
    counterfactuals = {}
    for name, kwargs in {
        "force_earlier": {"action": "complete_earlier", "gateway_id": "gw-clinical-01", "complete_by_slot": 3},
        "infeasible_deadline": {"action": "complete_earlier", "gateway_id": "gw-clinical-01", "complete_by_slot": 1},
        "extra_engineer": {"action": "add_engineers", "additional_engineers": 1},
    }.items():
        query = CounterfactualRequest(request=OptimiseRequest.model_validate(default["request"]), **kwargs)
        counterfactuals[name] = {"query": query.model_dump(mode="json"), "response": run_counterfactual(query).model_dump(mode="json")}
    save(output / "counterfactual-replays.json", counterfactuals)
    copied = ROOT / "datasets/vpn_vulnerabilities.json"
    if copied.exists():
        save(output / "teammate-research-dataset.json", json.loads(copied.read_text(encoding="utf-8")))
    manifest = {str(path.relative_to(ROOT)).replace("\\", "/"): hashlib.sha256(path.read_bytes()).hexdigest()
                for path in [*(p for p in output.glob("*.json") if p.name != "manifest.json"), ROOT / "platform/public/data/engine-runs.json", ROOT / "platform/public/data/engine-vulnerabilities.json"]}
    save(output / "manifest.json", {"description": "Computed offline replay; synthetic inventory; cached real evidence. No live feed retrieval.", "sha256": manifest})


if __name__ == "__main__":
    main()
