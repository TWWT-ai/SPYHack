# Phase 2: frozen-policy synthetic validation

This is a synthetic robustness study, not predictive validation on real hospitals. All policies were generated and hashed before any held-out world was generated. All outcomes, including robust-policy losses, are retained.

Configurations: 54; policies per configuration: 23; frozen schedules: 1242; held-out worlds: 1728; evaluated policy/world rows: 39744.

Freeze SHA-256: `a811014dfb42abc20d8f7e115a93b524e72a2842565226088e2663788ee41f21`. Modelled service-capacity violations: 0.

## Paired comparisons

Positive reduction favours NIGHTSHIFT. Each configuration is one comparison unit; world rows are not claimed to be independent real-world observations.

| Comparator | Mean paired exposure reduction (%) | Wins / ties / losses |
| --- | ---: | --- |
| cvss | 14.9283 | 52 / 0 / 2 |
| epss | 13.0561 | 53 / 1 / 0 |
| kev | 12.4573 | 54 / 0 / 0 |
| random | 23.2081 | 54 / 0 / 0 |
| nominal | 0.4068 | 20 / 28 / 6 |
| nominal_greedy | 5.2527 | 46 / 6 / 2 |
| risk_per_duration | 4.4777 | 47 / 5 / 2 |
| expected | 0.1301 | 8 / 43 / 3 |
| no_clinical | 3.6787 | 47 / 6 / 1 |
| no_kev | 1.0783 | 31 / 18 / 5 |

## Finite-sample held-out exposure and oracle regret

Maximum means the maximum observed in the declared finite synthetic worlds; it is not a proven worst case. p95 uses NumPy's linear empirical quantile separately within each configuration. The table averages those configuration summaries.

| Method | Mean exposure | Mean observed max | Mean p95 | Mean regret lower | Mean regret upper |
| --- | ---: | ---: | ---: | ---: | ---: |
| cvss | 86.5059 | 95.4704 | 90.2679 | 15.0914 | 15.0968 |
| epss | 83.9657 | 92.8993 | 87.5434 | 12.5512 | 12.5566 |
| kev | 83.2067 | 91.7475 | 86.5922 | 11.7922 | 11.7975 |
| random | 95.4615 | 105.1683 | 99.4104 | 24.0470 | 24.0523 |
| nominal_greedy | 76.6849 | 84.1796 | 79.5304 | 5.2704 | 5.2758 |
| risk_per_duration | 75.7124 | 82.9710 | 78.4651 | 4.2979 | 4.3032 |
| nominal | 72.5381 | 79.4845 | 75.3087 | 1.1236 | 1.1289 |
| expected | 72.2836 | 79.3056 | 75.1039 | 0.8690 | 0.8744 |
| no_clinical | 75.1820 | 82.9152 | 78.1423 | 3.7675 | 3.7729 |
| no_kev | 73.0430 | 80.3435 | 75.8880 | 1.6285 | 1.6339 |
| nightshift | 72.1608 | 79.0839 | 74.9839 | 0.7463 | 0.7516 |

The per-world oracle knows the realised gateway-risk vector and uses identical operational constraints. An integer-model optimum is not treated as an exact unrounded optimum. Regret is bounded by feasible costs and the rounded-model lower bound enlarged by `H × hours_per_slot × gateway_count / (2 × risk_scale)`. Best feasible oracle cost includes all frozen schedules as candidates. Raw negative differences from the rounded oracle incumbent are retained in the CSV instead of silently clamped away.

Oracle solver status counts: `{"OPTIMAL": 1728}`.

## Sensitivity and disclosed demonstration

Nine predeclared alternative risk configurations cover feature weights, severity/exposure exponents, clinical impact and capped-sum aggregation. `sensitivity.csv` records rank correlations and changed maintenance intervals. Lambda values 0, 0.25, 0.5, 1 and 2 were fixed before evaluation; lambda 0 uses the expected-only policy and 0.5 uses the default full policy. No best test lambda is selected for a superiority claim.

Demonstration configuration: `7-8-cross_linked-random_missing`. Selection rule: First configuration in the predeclared iteration order where robust and nominal schedules differ; no held-out improvement criterion. There are 26 configurations with different nominal and robust schedules. The complete frozen inputs and computed comparison are in `demonstration.json`.

## Limitations

Evidence snapshot: expanded, with 14 curated records. The original snapshot is entirely KEV-listed; the separate expanded sample includes non-listed records but remains purposively selected. Observation masks are synthetic and applied before scheduling; latent complete evidence is retained separately and perturbed only after freezing. EPSS changes, CVSS alternatives, family correlations and risk concentration are assumed stress recipes, not fitted forecasts. Topologies vary across configurations but are known and fixed within each schedule/world comparison. Feasibility does not change across test worlds, so zero capacity violations are conditional on that declared operational model. There are no real patch failures, failover delays, shared-service contention, clinical outcomes, national-scale tests or independent operator validation. Multiple configurations share base seeds; no population-level statistical confidence claim is made. Finite-sample p95 is coarse; the exact worlds-per-recipe count is in protocol.json. Exact study sources are archived in source-snapshot.json.gz and checked by SHA-256.

![Paired comparisons](paired-baselines.png)

![Held-out distributions](heldout-distributions.png)

![Aversion trade-offs](aversion-tradeoff.png)

![Risk sensitivity](risk-sensitivity.png)

![Continuity](continuity-progress.png)
