from __future__ import annotations

import json
import gzip
import platform
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import ortools

from nightshift.engine.ingestion.feeds import load_vulnerabilities
from nightshift.engine.models import OptimiseRequest
from nightshift.engine.optimisation.scheduler import LEGACY_METHODS as METHODS, schedule
from nightshift.engine.simulation.inventory import make_inventory, scenario_intelligence

ROOT = Path(__file__).resolve().parents[2]
CASES = ("demo", "missing-intelligence", "uncertain-inputs", "limited-engineers", "reduced-windows", "redundancy-loss", "high-demand")


def run_experiments(seeds=(7, 42, 99), sizes=(8, 12, 20), solver_seconds=1):
    observed = load_vulnerabilities()
    rows, details = [], []
    output = ROOT / "results"
    output.mkdir(parents=True, exist_ok=True)
    for seed in seeds:
        for size in sizes:
            for case in CASES:
                request = OptimiseRequest(inventory_id=case, engineers=1 if case == "limited-engineers" else 2,
                                          seed=seed, solver_seconds=solver_seconds, include_baselines=False)
                inventory = make_inventory(observed, case, seed, replicas=size // 4)
                intelligence = scenario_intelligence(observed, case)
                for method in METHODS:
                    result = schedule(inventory, intelligence, request, method)
                    row = {"case": case, "seed": seed, "gateway_count": size, "method": method,
                           "status": result.status, "solver_status": result.solver_status,
                           "runtime_seconds": result.runtime_seconds, "optimality_gap": result.optimality_gap,
                           "objective_bound": result.objective_bound,
                           **{k: v for k, v in result.metrics.items() if k not in ("scenario_cumulative_risk", "solver_objective_note")}}
                    rows.append(row)
                    details.append({"case": case, "seed": seed, "gateway_count": size, "request": request.model_dump(mode="json"),
                                    "inventory": inventory.model_dump(mode="json"), "result": result.model_dump(mode="json")})
                print(f"Evaluated seed={seed}, gateways={size}, case={case}", flush=True)
    frame = pd.DataFrame(rows)
    frame.to_csv(output / "benchmark.csv", index=False, lineterminator="\n")
    paired = frame.pivot(index=["case", "seed", "gateway_count"], columns="method", values="objective")
    reductions = (paired["cvss"] - paired["nightshift"]) / paired["cvss"] * 100
    ablation = paired["nominal"] - paired["nightshift"]
    summary = {
        "run_count": len(frame), "configuration_count": len(paired),
        "availability_violations": int(frame.availability_violations.sum()),
        "mean_objective_reduction_vs_cvss_pct": float(reductions.mean()),
        "min_objective_reduction_vs_cvss_pct": float(reductions.min()),
        "max_objective_reduction_vs_cvss_pct": float(reductions.max()),
        "nightshift_better_than_cvss": int((reductions > 1e-6).sum()),
        "nightshift_tied_cvss": int((reductions.abs() <= 1e-6).sum()),
        "nightshift_worse_than_cvss": int((reductions < -1e-6).sum()),
        "uncertainty_better_than_nominal": int((ablation > 1e-6).sum()),
        "uncertainty_tied_nominal": int((ablation.abs() <= 1e-6).sum()),
        "uncertainty_worse_than_nominal": int((ablation < -1e-6).sum()),
        "solver_status_counts": frame[frame.method.isin(["nightshift", "nominal"])].solver_status.value_counts().to_dict(),
    }
    document = {"schema_version": "1.0", "synthetic": True, "generated_at": datetime.now(timezone.utc).isoformat(),
                "methodology": {"seeds": list(seeds), "gateway_counts": list(sizes), "cases": list(CASES),
                                "solver_seconds_per_optimiser": solver_seconds,
                                "python": platform.python_version(), "ortools": ortools.__version__,
                                "note": "Fully crossed synthetic cases; all successful and unsuccessful comparisons retained. Runtime is machine dependent. Risk is uncalibrated model index-hours. High-demand cases deliberately block all updates without causing downtime."},
                "summary": summary, "rows": json.loads(frame.to_json(orient="records"))}
    (output / "benchmark.json").write_text(json.dumps(document, indent=2), encoding="utf-8")
    with gzip.open(output / "benchmark-schedules.json.gz", "wt", encoding="utf-8") as stream:
        json.dump(details, stream)
    plot_results(frame, details, output)
    write_results(summary, frame, output)
    print(json.dumps(summary, indent=2), flush=True)
    return document


def plot_results(frame, details, output):
    import os
    os.environ.setdefault("MPLCONFIGDIR", str(ROOT.parent / ".mpl-cache"))
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 10, "axes.spines.top": False, "axes.spines.right": False, "svg.fonttype": "none"})
    colors = {"cvss": "#8395a7", "epss": "#8d6a9f", "kev": "#b08040", "random": "#b9c3cb", "nominal": "#327fa8", "nightshift": "#087e81"}
    fig, axes = plt.subplots(1, 2, figsize=(13, 4.5), layout="constrained")
    means = frame.groupby(["case", "method"]).objective.mean().unstack().reindex(CASES)
    x = np.arange(len(CASES))
    width = .25
    for offset, method in enumerate(("cvss", "nominal", "nightshift")):
        axes[0].bar(x + (offset - 1) * width, means[method], width, label=method.upper() if method == "cvss" else method.title(), color=colors[method])
    axes[0].set_xticks(x, [c.replace("-", "\n") for c in CASES], fontsize=8)
    axes[0].set_ylabel("Expected + 0.5 × worst-case risk (index-hours)")
    axes[0].set_title("All seeds and inventory sizes; mean by stress case", loc="left", fontsize=11)
    axes[0].legend(frameon=False, fontsize=8)
    selected = [d for d in details if d["seed"] == frame.seed.iloc[0] and d["gateway_count"] == 12 and d["case"] == "missing-intelligence"]
    if not selected:
        selected = [d for d in details if d["case"] == "missing-intelligence"][:6]
    for item in selected:
        r = item["result"]
        axes[1].step([p["slot"] * .5 for p in r["risk_trajectory"]], [p["expected_risk"] for p in r["risk_trajectory"]], where="post", label=r["method"], color=colors[r["method"]], linewidth=2 if r["method"] == "nightshift" else 1.1)
    axes[1].set_title("One disclosed missing-intelligence configuration", loc="left", fontsize=11)
    axes[1].set_xlabel("Hours since synthetic maintenance start")
    axes[1].set_ylabel("Remaining expected model risk index")
    axes[1].legend(frameon=False, fontsize=8, ncol=2)
    for ax in axes:
        ax.set_axisbelow(True)
        ax.grid(axis="y", color="#e0e6eb", linewidth=.6)
    fig.savefig(output / "benchmark.png", dpi=220)
    fig.savefig(output / "benchmark.svg")
    svg = output / "benchmark.svg"
    svg.write_text("\n".join(line.rstrip() for line in svg.read_text(encoding="utf-8").splitlines()) + "\n", encoding="utf-8")
    plt.close(fig)


def write_results(summary, frame, output):
    per_method = frame.groupby("method").agg(objective=("objective", "mean"), completed=("completed_jobs", "mean"), deferred=("deferred_jobs", "mean"), runtime=("runtime_seconds", "mean"))
    lines = ["# Computed experimental results", "", "All infrastructure and stress cases are synthetic. Public CVE observations are cached; masked fields are experimental inputs. No result measures actual attacks or clinical downtime.", "",
             f"{summary['run_count']} schedules across {summary['configuration_count']} fully crossed configurations. Availability violations: {summary['availability_violations']}.", "",
             f"Mean paired objective reduction against CVSS: {summary['mean_objective_reduction_vs_cvss_pct']:.2f}% (range {summary['min_objective_reduction_vs_cvss_pct']:.2f}% to {summary['max_objective_reduction_vs_cvss_pct']:.2f}%). Better / tied / worse: {summary['nightshift_better_than_cvss']} / {summary['nightshift_tied_cvss']} / {summary['nightshift_worse_than_cvss']}.", "",
             f"Uncertainty ablation, robust versus nominal only, better / tied / worse: {summary['uncertainty_better_than_nominal']} / {summary['uncertainty_tied_nominal']} / {summary['uncertainty_worse_than_nominal']}. Ties and adverse results are retained.", "",
             "| Method | Mean objective (index-hours) | Mean completed | Mean deferred | Mean time (s) |", "| --- | ---: | ---: | ---: | ---: |"]
    lines += [f"| {method} | {r.objective:.3f} | {r.completed:.2f} | {r.deferred:.2f} | {r.runtime:.4f} |" for method, r in per_method.iterrows()]
    lines += ["", "Solver status counts: `" + json.dumps(summary["solver_status_counts"], sort_keys=True) + "`.", "", "The common evaluation objective is expected cumulative risk plus 0.5 times maximum whole-scenario cumulative risk. Optimality applies only to the rounded integer model when status is OPTIMAL. Each row and each full schedule is exported; no unsuccessful configuration is dropped. KEV completion times are censored at the horizon for deferred exposures. These experiments use a small hand-curated historical KEV-heavy sample and invented risk coefficients; they test scheduling behavior, not predictive validity.", "", "![Computed benchmark](benchmark.png)"]
    (output / "RESULTS.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
