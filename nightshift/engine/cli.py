from __future__ import annotations
import argparse
import json
from pathlib import Path

from nightshift.engine.models import OptimiseRequest, OptimiseResponse
from nightshift.engine.service import run_optimisation

ROOT = Path(__file__).resolve().parents[1]


def export_contracts():
    schemas = ROOT / "contracts" / "schemas"
    examples = ROOT / "contracts" / "examples"
    schemas.mkdir(parents=True, exist_ok=True)
    examples.mkdir(parents=True, exist_ok=True)
    for model in (OptimiseRequest, OptimiseResponse):
        (schemas / f"{model.__name__}.json").write_text(json.dumps(model.model_json_schema(), indent=2), encoding="utf-8")
    result = run_optimisation(OptimiseRequest())
    (examples / "optimise-response.json").write_text(result.model_dump_json(indent=2), encoding="utf-8")
    (ROOT / "datasets" / "synthetic").mkdir(parents=True, exist_ok=True)
    (ROOT / "datasets" / "synthetic" / "demo.json").write_text(result.inventory.model_dump_json(indent=2), encoding="utf-8")
    from nightshift.engine.api.app import app
    (schemas / "openapi.json").write_text(json.dumps(app.openapi(), indent=2), encoding="utf-8")
    print(f"Exported schemas and real computed response: {result.result.status}, {result.result.solver_status}")


def main():
    parser = argparse.ArgumentParser(description="NIGHTSHIFT offline research engine")
    sub = parser.add_subparsers(dest="command", required=True)
    opt = sub.add_parser("optimise")
    opt.add_argument("--request", type=Path)
    opt.add_argument("--output", type=Path)
    bench = sub.add_parser("benchmark")
    bench.add_argument("--seeds", nargs="+", type=int, default=[7, 42, 99])
    sub.add_parser("contracts")
    sub.add_parser("phase2-contracts")
    study = sub.add_parser("validate")
    study.add_argument("--seeds", nargs="+", type=int, default=[7, 42, 99])
    study.add_argument("--sizes", nargs="+", type=int, default=[8, 12, 20])
    study.add_argument("--worlds-per-recipe", type=int, default=8)
    study.add_argument("--dataset", choices=["original", "expanded"], default="original")
    sub.add_parser("expand-evidence")
    refresh = sub.add_parser("refresh")
    refresh.add_argument("--force", action="store_true")
    serve = sub.add_parser("serve")
    serve.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    if args.command == "optimise":
        request = OptimiseRequest.model_validate_json(args.request.read_text(encoding="utf-8")) if args.request else OptimiseRequest()
        payload = run_optimisation(request).model_dump_json(indent=2)
        if args.output:
            args.output.write_text(payload, encoding="utf-8")
        else:
            print(payload)
    elif args.command == "contracts":
        export_contracts()
    elif args.command == "phase2-contracts":
        from nightshift.engine.models import CounterfactualRequest, CounterfactualResponse
        from nightshift.engine.optimisation.counterfactual import run_counterfactual
        from nightshift.engine.api.app import app
        target = ROOT / "contracts" / "examples" / "phase2"
        target.mkdir(parents=True, exist_ok=True)
        request = OptimiseRequest.model_validate_json((target / "optimise-request.json").read_text())
        (target / "optimise-response.json").write_text(run_optimisation(request).model_dump_json(indent=2), encoding="utf-8")
        query = CounterfactualRequest.model_validate_json((target / "counterfactual-request.json").read_text())
        (target / "counterfactual-response.json").write_text(run_counterfactual(query).model_dump_json(indent=2), encoding="utf-8")
        for model in (OptimiseRequest, OptimiseResponse, CounterfactualRequest, CounterfactualResponse):
            (ROOT / "contracts" / "schemas" / f"{model.__name__}.json").write_text(json.dumps(model.model_json_schema(), indent=2), encoding="utf-8")
        (ROOT / "contracts" / "schemas" / "openapi.json").write_text(json.dumps(app.openapi(), indent=2), encoding="utf-8")
        print("Exported additive phase-2 schemas and computed fixtures")
    elif args.command == "validate":
        if args.worlds_per_recipe < 1 or any(size not in (8, 12, 16, 20) for size in args.sizes):
            parser.error("Use positive worlds-per-recipe and sizes 8, 12, 16 or 20")
        from nightshift.engine.evaluation.heldout import run_study
        run_study(args.seeds, args.sizes, args.worlds_per_recipe, args.dataset)
    elif args.command == "expand-evidence":
        from nightshift.engine.ingestion.expanded import acquire_expanded
        acquire_expanded()
    elif args.command == "benchmark":
        from nightshift.engine.evaluation.experiments import run_experiments
        run_experiments(args.seeds)
    elif args.command == "refresh":
        from nightshift.engine.ingestion.feeds import refresh_data
        print(f"Updated {len(refresh_data(force=args.force))} CVEs")
    elif args.command == "serve":
        import uvicorn
        uvicorn.run("nightshift.engine.api.app:app", host="127.0.0.1", port=args.port)


if __name__ == "__main__":
    main()
