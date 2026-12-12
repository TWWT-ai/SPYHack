"""Shared orchestration for the API, fixtures, command line and experiments."""
from datetime import datetime, timezone
import json
from pathlib import Path

from nightshift.engine.ingestion.feeds import DATA, load_vulnerabilities
from nightshift.engine.models import OptimiseResponse, Inventory, Vulnerability
from nightshift.engine.optimisation.scheduler import METHODS, LEGACY_METHODS, schedule
from nightshift.engine.risk.model import RISK_ASSUMPTIONS
from nightshift.engine.simulation.inventory import make_inventory, scenario_intelligence


def resolve_inputs(request):
    if request.inventory_id == "limited-engineers" and "engineers" not in request.model_fields_set:
        request = request.model_copy(update={"engineers": 1})
    if request.study_case_id == "disclosed":
        path = Path(__file__).resolve().parents[1] / "results" / "phase2" / "demonstration.json"
        if not path.exists():
            raise ValueError("The disclosed study case is not available; run the validation study first")
        frozen = json.loads(path.read_text(encoding="utf-8"))["selection"]["frozen_inputs"]
        inventory = Inventory.model_validate(frozen["inventory"])
        observations = [Vulnerability.model_validate(v) for v in frozen["observations"]]
        return request, inventory, observations
    observed = load_vulnerabilities(DATA / "expanded" if request.evidence_dataset == "expanded" else None)
    inventory = request.inventory or make_inventory(observed, request.inventory_id, request.seed)
    if request.inventory is None and request.evidence_dataset == "expanded":
        from nightshift.engine.ingestion.expanded import assign_expanded_inventory
        inventory = assign_expanded_inventory(inventory, observed, request.seed)
    intelligence = scenario_intelligence(observed, request.inventory_id)
    return request, inventory, intelligence


def run_optimisation(request):
    request, inventory, intelligence = resolve_inputs(request)
    result = schedule(inventory, intelligence, request)
    methods = METHODS if request.baseline_set == "extended" else LEGACY_METHODS
    baselines = [schedule(inventory, intelligence, request, method) for method in methods if method != "nightshift"] if request.include_baselines else []
    sources = {(s.name, s.url, s.retrieved_at): s for v in intelligence for s in v.sources}
    assumptions = inventory.assumptions + RISK_ASSUMPTIONS + [
        "Effective risk configuration: " + request.risk_model.model_dump_json(),
        "The minimax term is the maximum of whole-horizon scenario cumulative risks, not the sum of per-slot scenario maxima.",
        "Time-limited solver status and integer-model gap are reported; a feasible result is not a proof of optimality.",
        "CVSS, EPSS and KEV baselines use stable descending priority then earliest feasible placement; all undergo the same independent evaluation.",
        "Nominal ablation optimises only the first scenario without the worst-case term; all methods are evaluated against the same full uncertainty set.",
        f"Synthetic stress case: {request.inventory_id}; masked intelligence in stress cases is an experimental assumption, never a modification of the public source cache.",
    ]
    return OptimiseResponse(generated_at=datetime.now(timezone.utc), request=request, inventory=inventory,
                            result=result, baselines=baselines, sources=list(sources.values()), assumptions=assumptions)
