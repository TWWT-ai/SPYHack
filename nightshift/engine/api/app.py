from __future__ import annotations

import json
import mimetypes
import os
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
import ortools

from nightshift.engine.ingestion.feeds import DATA, load_vulnerabilities
from nightshift.engine.models import OptimiseRequest, OptimiseResponse, CounterfactualRequest, CounterfactualResponse
from nightshift.engine.service import run_optimisation
from nightshift.engine.simulation.inventory import make_inventory, dependency_graph

ROOT = Path(__file__).resolve().parents[2]
# Windows MIME registries do not consistently recognise the teammate's textures.
mimetypes.add_type("image/webp", ".webp")
ScenarioId = Literal["demo", "missing-intelligence", "limited-engineers", "reduced-windows", "redundancy-loss", "high-demand", "uncertain-inputs"]
app = FastAPI(title="NIGHTSHIFT", version="1.0", description="Research decision support for synthetic hospital VPN maintenance. No real device operations.")
origins = os.environ.get("NIGHTSHIFT_CORS_ORIGINS", "http://localhost:3000,http://localhost:5173,http://localhost:8000,http://127.0.0.1:3000,http://127.0.0.1:5173,http://127.0.0.1:8000").split(",")
app.add_middleware(CORSMiddleware, allow_origins=[v.strip() for v in origins if v.strip()], allow_credentials=False, allow_methods=["GET", "POST"], allow_headers=["Content-Type"])
SOLVE_LOCK = threading.BoundedSemaphore(1)


@app.get("/health")
def health():
    try:
        count = len(load_vulnerabilities())
    except (OSError, ValueError) as exc:
        raise HTTPException(503, f"Cached intelligence unavailable: {exc}") from exc
    return {"status": "ok", "schema_version": "1.0", "offline_ready": True, "cached_cves": count, "solver": "OR-Tools CP-SAT", "solver_version": ortools.__version__}


@app.get("/api/v1/vulnerabilities")
def vulnerabilities(dataset: Literal["original", "expanded"] = "original"):
    try:
        records = load_vulnerabilities(DATA / "expanded" if dataset == "expanded" else None)
    except OSError as exc:
        raise HTTPException(404, "Selected evidence snapshot is not available") from exc
    sources = {(s.url, s.retrieved_at): s for v in records for s in v.sources}
    return {"schema_version": "1.0", "synthetic": False, "vulnerabilities": records, "sources": list(sources.values())}


@app.get("/api/v1/research-demo", response_model=OptimiseResponse)
def research_demo():
    path = ROOT / "results" / "phase2" / "demonstration.json"
    if not path.exists():
        raise HTTPException(404, "Generate the validation study before loading its disclosed example")
    data = json.loads(path.read_text(encoding="utf-8"))
    frozen = data["selection"]["frozen_inputs"]
    request = OptimiseRequest.model_validate({**frozen["request"], "study_case_id": "disclosed", "baseline_set": "extended"})
    from nightshift.engine.models import Inventory, Vulnerability
    records = [Vulnerability.model_validate(v) for v in frozen["observations"]]
    sources = {(s.url, s.retrieved_at): s for v in records for s in v.sources}
    return OptimiseResponse(generated_at=datetime.now(timezone.utc),
                            request=request, inventory=Inventory.model_validate(frozen["inventory"]),
                            result=data["results"]["nightshift"], baselines=[r for m, r in data["results"].items() if m != "nightshift"],
                            sources=list(sources.values()), assumptions=[data["selection"]["selection_rule"], "This is a frozen synthetic research example selected for differing decisions, not for held-out improvement. Recalculation uses the frozen decision observations through study_case_id=disclosed."])


@app.get("/api/v1/assets")
def assets(inventory_id: ScenarioId = "demo"):
    inventory = make_inventory(load_vulnerabilities(), inventory_id)
    return {"synthetic": True, "inventory_id": inventory.id, "gateways": inventory.gateways}


@app.get("/api/v1/services")
def services(inventory_id: ScenarioId = "demo"):
    inventory = make_inventory(load_vulnerabilities(), inventory_id)
    return {"synthetic": True, "inventory_id": inventory.id, "services": inventory.services}


@app.get("/api/v1/dependencies")
def dependencies(inventory_id: ScenarioId = "demo"):
    return dependency_graph(make_inventory(load_vulnerabilities(), inventory_id))


@app.post("/api/v1/optimise", response_model=OptimiseResponse)
def optimise(request: OptimiseRequest):
    if not SOLVE_LOCK.acquire(blocking=False):
        raise HTTPException(429, "An optimisation is already running. Retry after it completes.")
    try:
        return run_optimisation(request)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    finally:
        SOLVE_LOCK.release()


@app.post("/api/v1/counterfactual", response_model=CounterfactualResponse)
def counterfactual(query: CounterfactualRequest):
    if not SOLVE_LOCK.acquire(blocking=False):
        raise HTTPException(429, "An optimisation is already running. Retry after it completes.")
    try:
        from nightshift.engine.optimisation.counterfactual import run_counterfactual
        return run_counterfactual(query)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    finally:
        SOLVE_LOCK.release()


@app.get("/api/v1/benchmark")
def benchmark():
    path = ROOT / "results" / "benchmark.json"
    if not path.exists():
        raise HTTPException(404, "Run `nightshift benchmark` to generate reproducible benchmark results.")
    return json.loads(path.read_text(encoding="utf-8"))


@app.get("/api/v1/validation-study")
def validation_study():
    path = ROOT / "results" / "phase2" / "study.json"
    if not path.exists():
        raise HTTPException(404, "Run `nightshift validate` to generate the held-out study.")
    return json.loads(path.read_text(encoding="utf-8"))


@app.get("/api/v1/summary")
def summary():
    records = load_vulnerabilities()
    inventory = make_inventory(records)
    return {"schema_version": "1.0", "name": "NIGHTSHIFT", "synthetic": True, "inventory": inventory,
            "cached_cves": len(records), "kev_cves": sum(v.kev is True for v in records),
            "epss_dates": sorted({v.epss_date for v in records if v.epss_date}),
            "scenarios": ["demo", "missing-intelligence", "limited-engineers", "reduced-windows", "redundancy-loss", "high-demand", "uncertain-inputs"],
            "limitations": "Synthetic infrastructure; modelled risk indices are not hospital attack probabilities. Human review required before operational use."}


@app.get("/", include_in_schema=False)
def index():
    integrated = ROOT / "web" / "platform" / "index.html"
    if integrated.exists():
        return FileResponse(integrated)
    return FileResponse(ROOT / "demo" / "index.html")


@app.get("/operations", include_in_schema=False)
def operations():
    return FileResponse(ROOT / "demo" / "index.html")


@app.get("/research-centre", include_in_schema=False)
def research_centre():
    return FileResponse(ROOT / "research" / "index.html")


@app.get("/app.js", include_in_schema=False)
@app.get("/styles.css", include_in_schema=False)
@app.get("/command-adapter.js", include_in_schema=False)
def command_asset(request: Request):
    path = ROOT / "web" / "command" / Path(request.url.path).name
    if not path.exists():
        raise HTTPException(404, "Build the integrated interface with npm run build:app")
    return FileResponse(path)


app.mount("/demo", StaticFiles(directory=ROOT / "demo", check_dir=False), name="demo")
app.mount("/exports", StaticFiles(directory=ROOT / "results", check_dir=False), name="exports")
app.mount("/platform", StaticFiles(directory=ROOT / "web" / "platform", html=True, check_dir=False), name="platform")
app.mount("/integration", StaticFiles(directory=ROOT / "web" / "integration", check_dir=False), name="integration")
app.mount("/research-assets", StaticFiles(directory=ROOT / "research", check_dir=False), name="research-assets")
