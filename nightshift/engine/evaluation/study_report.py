"""Charts and honest results generated exclusively from completed study outputs."""
from __future__ import annotations

import json
import os
import numpy as np
import pandas as pd


def render_study(document, frame, aggregate, sensitivity, frozen, output):
    os.environ.setdefault("MPLCONFIGDIR", str(output.parents[2] / ".mpl-cache"))
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 9, "axes.spines.top": False, "axes.spines.right": False, "svg.fonttype": "none"})
    methods = ["cvss", "epss", "kev", "random", "nominal_greedy", "risk_per_duration", "nominal", "expected", "no_clinical", "no_kev", "nightshift"]
    colors = ["#087e81" if m == "nightshift" else "#327fa8" if m in ("nominal", "expected") else "#8395a7" for m in methods]

    def save(fig, name):
        fig.savefig(output / f"{name}.png", dpi=190, bbox_inches="tight")
        svg = output / f"{name}.svg"
        fig.savefig(svg, bbox_inches="tight")
        svg.write_text("\n".join(line.rstrip() for line in svg.read_text(encoding="utf-8").splitlines()) + "\n", encoding="utf-8")
        plt.close(fig)

    paired = aggregate.pivot(index="configuration_id", columns="policy", values="mean_exposure")
    relative = (paired[methods].subtract(paired.nightshift, axis=0)).divide(paired[methods]) * 100
    fig, ax = plt.subplots(figsize=(11, 5), layout="constrained")
    ax.boxplot([relative[m] for m in methods[:-1]], tick_labels=methods[:-1], orientation="horizontal", showmeans=True)
    ax.axvline(0, color="#b86c36", linewidth=1)
    ax.set_xlabel("Paired held-out mean exposure reduction by NIGHTSHIFT (%)")
    ax.set_title(f"All {len(paired)} configurations; positive favours NIGHTSHIFT", loc="left")
    ax.grid(axis="x", color="#e3e9ee")
    save(fig, "paired-baselines")

    fig, axes = plt.subplots(1, 2, figsize=(12, 4.6), layout="constrained")
    selected = ["cvss", "nominal_greedy", "nominal", "expected", "nightshift"]
    axes[0].boxplot([frame[frame.policy == m].exposure for m in selected], tick_labels=selected, showfliers=False)
    axes[0].set_ylabel("Realised cumulative model exposure (index-hours)")
    axes[0].set_title("All held-out world scores; descriptive distribution", loc="left")
    tail = aggregate.groupby("policy")[["observed_max_exposure", "p95_exposure"]].mean().reindex(selected)
    x = np.arange(len(selected))
    axes[1].bar(x - .18, tail.p95_exposure, .36, label="Mean configuration p95", color="#327fa8")
    axes[1].bar(x + .18, tail.observed_max_exposure, .36, label="Mean configuration observed max", color="#8395a7")
    axes[1].set_xticks(x, selected)
    axes[1].set_ylabel("Realised cumulative model exposure (index-hours)")
    axes[1].set_title("Finite synthetic tail samples, not a worst-case proof", loc="left")
    axes[1].legend(fontsize=8, frameon=False)
    for ax in axes:
        ax.tick_params(axis="x", labelrotation=20)
        ax.grid(axis="y", color="#e3e9ee")
        ax.set_axisbelow(True)
    save(fig, "heldout-distributions")

    curves = {"expected": 0, "lambda_0.25": .25, "nightshift": .5, "lambda_1": 1, "lambda_2": 2}
    curve = aggregate[aggregate.policy.isin(curves)].groupby("policy").agg(mean_exposure=("mean_exposure", "mean"), observed_tail=("p95_exposure", "mean")).reset_index()
    curve["lambda"] = curve.policy.map(curves)
    curve = curve.sort_values("lambda")
    fig, ax = plt.subplots(figsize=(7, 4), layout="constrained")
    ax.plot(curve["lambda"], curve.mean_exposure, "o-", label="Mean exposure", color="#087e81")
    ax.plot(curve["lambda"], curve.observed_tail, "s--", label="Mean configuration p95", color="#327fa8")
    ax.set(xlabel="Predeclared planning risk-aversion parameter λ", ylabel="Held-out exposure (index-hours)", title="Trade-off grid; no lambda selected using test outcomes")
    ax.legend(frameon=False)
    ax.grid(color="#e3e9ee")
    save(fig, "aversion-tradeoff")

    changes = sensitivity[sensitivity.policy.str.startswith("sensitivity_")].groupby("policy").agg(changed=("changed_job_intervals", "mean"), rank=("rank_spearman", "mean"))
    fig, axes = plt.subplots(1, 2, figsize=(12, 4), layout="constrained")
    names = [i.removeprefix("sensitivity_") for i in changes.index]
    axes[0].barh(names, changes.changed, color="#327fa8")
    axes[0].set_xlabel("Mean gateway maintenance intervals changed")
    axes[0].set_title("Schedule sensitivity relative to default policy", loc="left")
    axes[1].barh(names, changes["rank"], color="#087e81")
    axes[1].set_xlabel("Mean Spearman gateway-risk rank correlation")
    axes[1].set_xlim(-1, 1)
    axes[1].set_title("Ranking sensitivity; assumptions are not learned", loc="left")
    save(fig, "risk-sensitivity")

    selected_id = document["demonstration"]["configuration_id"]
    example = next((e for e in frozen if e["configuration_id"] == selected_id), frozen[0])
    document["demonstration"]["frozen_inputs"] = {
        "request": example["policies"]["nightshift"]["request"].model_dump(mode="json"),
        "inventory": example["inventory"].model_dump(mode="json"),
        "observations": [v.model_dump(mode="json") for v in example["observations"]],
    }
    # Keep the API fixture explicitly computed from the frozen inputs, not a new tuned case.
    example_result = {m: example["policies"][m]["result"].model_dump(mode="json") for m in methods}
    (output / "demonstration.json").write_text(json.dumps({"selection": document["demonstration"], "results": example_result}, indent=2), encoding="utf-8")
    fig, axes = plt.subplots(1, 2, figsize=(12, 4), layout="constrained")
    result = example["policies"]["nightshift"]["result"]
    for service in example["inventory"].services:
        rows = [r for r in result.validation.availability if r["service_id"] == service.id]
        axes[0].step([r["slot"] * .5 for r in rows], [r["available_capacity"] / max(1, r["required_capacity"]) for r in rows], where="post", label=service.id)
    axes[0].axhline(1, color="#a53039", linestyle="--", label="Required capacity")
    axes[0].set(xlabel="Hours into synthetic shift", ylabel="Available / required capacity", title=f"Continuity in disclosed example {example['configuration_id']}")
    axes[0].legend(fontsize=7, frameon=False)
    for method, color in (("nominal", "#8395a7"), ("expected", "#327fa8"), ("nightshift", "#087e81")):
        r = example["policies"][method]["result"]
        boundaries = list(range(17))
        completed = [sum(j.end_slot <= t for j in r.scheduled_jobs) for t in boundaries]
        axes[1].step(np.array(boundaries) * .5, completed, where="post", label=method, color=color)
    axes[1].set(xlabel="Hours into synthetic shift", ylabel="Completed bundled updates", title="Maintenance progress under the same operational constraints")
    axes[1].legend(frameon=False)
    save(fig, "continuity-progress")

    summary = document["summary"]
    means = aggregate.groupby("policy")[["mean_exposure", "observed_max_exposure", "p95_exposure", "mean_regret_lower", "mean_regret_upper"]].mean()
    lines = ["# Phase 2: frozen-policy synthetic validation", "",
             "This is a synthetic robustness study, not predictive validation on real hospitals. All policies were generated and hashed before any held-out world was generated. All outcomes, including robust-policy losses, are retained.", "",
             f"Configurations: {summary['configuration_count']}; policies per configuration: {summary['policies_per_configuration']}; frozen schedules: {summary['frozen_schedule_count']}; held-out worlds: {summary['heldout_world_count']}; evaluated policy/world rows: {summary['evaluation_row_count']}.", "",
             f"Freeze SHA-256: `{document['frozen_decisions_sha256']}`. Modelled service-capacity violations: {summary['availability_violations']}.", "",
             "## Paired comparisons", "", "Positive reduction favours NIGHTSHIFT. Each configuration is one comparison unit; world rows are not claimed to be independent real-world observations.", "",
             "| Comparator | Mean paired exposure reduction (%) | Wins / ties / losses |", "| --- | ---: | --- |"]
    for effect in summary["paired_effects"]:
        lines.append(f"| {effect['comparator']} | {effect['mean_paired_exposure_reduction_pct']:.4f} | {effect['wins']} / {effect['ties']} / {effect['losses']} |")
    lines += ["", "## Finite-sample held-out exposure and oracle regret", "",
              "Maximum means the maximum observed in the declared finite synthetic worlds; it is not a proven worst case. p95 uses NumPy's linear empirical quantile separately within each configuration. The table averages those configuration summaries.", "",
              "| Method | Mean exposure | Mean observed max | Mean p95 | Mean regret lower | Mean regret upper |", "| --- | ---: | ---: | ---: | ---: | ---: |"]
    for method in methods:
        row = means.loc[method]
        lines.append(f"| {method} | {row.mean_exposure:.4f} | {row.observed_max_exposure:.4f} | {row.p95_exposure:.4f} | {row.mean_regret_lower:.4f} | {row.mean_regret_upper:.4f} |")
    lines += ["", "The per-world oracle knows the realised gateway-risk vector and uses identical operational constraints. An integer-model optimum is not treated as an exact unrounded optimum. Regret is bounded by feasible costs and the rounded-model lower bound enlarged by `H × hours_per_slot × gateway_count / (2 × risk_scale)`. Best feasible oracle cost includes all frozen schedules as candidates. Raw negative differences from the rounded oracle incumbent are retained in the CSV instead of silently clamped away.", "",
              "Oracle solver status counts: `" + json.dumps(summary["oracle_status_counts"], sort_keys=True) + "`.", "",
              "## Sensitivity and disclosed demonstration", "",
              "Nine predeclared alternative risk configurations cover feature weights, severity/exposure exponents, clinical impact and capped-sum aggregation. `sensitivity.csv` records rank correlations and changed maintenance intervals. Lambda values 0, 0.25, 0.5, 1 and 2 were fixed before evaluation; lambda 0 uses the expected-only policy and 0.5 uses the default full policy. No best test lambda is selected for a superiority claim.", "",
              f"Demonstration configuration: `{selected_id}`. Selection rule: {document['demonstration']['selection_rule']} There are {document['demonstration']['differing_configuration_count']} configurations with different nominal and robust schedules. The complete frozen inputs and computed comparison are in `demonstration.json`.", "",
              "## Limitations", "",
              f"Evidence snapshot: {document['protocol']['decision'].get('evidence_dataset', 'original')}, with {document['protocol'].get('evidence_count', 9)} curated records. The original snapshot is entirely KEV-listed; the separate expanded sample includes non-listed records but remains purposively selected. Observation masks are synthetic and applied before scheduling; latent complete evidence is retained separately and perturbed only after freezing. EPSS changes, CVSS alternatives, family correlations and risk concentration are assumed stress recipes, not fitted forecasts. Topologies vary across configurations but are known and fixed within each schedule/world comparison. Feasibility does not change across test worlds, so zero capacity violations are conditional on that declared operational model. There are no real patch failures, failover delays, shared-service contention, clinical outcomes, national-scale tests or independent operator validation. Multiple configurations share base seeds; no population-level statistical confidence claim is made. Finite-sample p95 is coarse; the exact worlds-per-recipe count is in protocol.json. Exact study sources are archived in source-snapshot.json.gz and checked by SHA-256.", "",
              "![Paired comparisons](paired-baselines.png)", "", "![Held-out distributions](heldout-distributions.png)", "",
              "![Aversion trade-offs](aversion-tradeoff.png)", "", "![Risk sensitivity](risk-sensitivity.png)", "", "![Continuity](continuity-progress.png)"]
    (output / "REPORT.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
