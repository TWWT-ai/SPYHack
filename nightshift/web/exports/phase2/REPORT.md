# Phase 2: frozen-policy synthetic validation

This is a synthetic robustness study, not predictive validation on real hospitals. All policies were generated and hashed before any held-out world was generated. All outcomes, including robust-policy losses, are retained.

Configurations: 54; policies per configuration: 23; frozen schedules: 1242; held-out worlds: 1728; evaluated policy/world rows: 39744.

Freeze SHA-256: `0e76de40bf12a2f491e74259acb92a9aa25de4acd957486faabd3b18c98577a9`. Modelled service-capacity violations: 0.

## Paired comparisons

Positive reduction favours NIGHTSHIFT. Each configuration is one comparison unit; world rows are not claimed to be independent real-world observations.

| Comparator | Mean paired exposure reduction (%) | Wins / ties / losses |
| --- | ---: | --- |
| cvss | 13.3718 | 54 / 0 / 0 |
| epss | 14.5758 | 54 / 0 / 0 |
| kev | 11.9879 | 54 / 0 / 0 |
| random | 17.2657 | 54 / 0 / 0 |
| nominal | 0.5091 | 16 / 33 / 5 |
| nominal_greedy | 4.7946 | 50 / 4 / 0 |
| risk_per_duration | 3.8400 | 46 / 8 / 0 |
| expected | 0.2379 | 7 / 43 / 4 |
| no_clinical | 4.3492 | 51 / 3 / 0 |
| no_kev | 0.1776 | 24 / 20 / 10 |

## Finite-sample held-out exposure and oracle regret

Maximum means the maximum observed in the declared finite synthetic worlds; it is not a proven worst case. p95 uses NumPy's linear empirical quantile separately within each configuration. The table averages those configuration summaries.

| Method | Mean exposure | Mean observed max | Mean p95 | Mean regret lower | Mean regret upper |
| --- | ---: | ---: | ---: | ---: | ---: |
| cvss | 116.5861 | 129.1452 | 121.3095 | 16.9800 | 16.9853 |
| epss | 118.7479 | 131.1330 | 123.4728 | 19.1418 | 19.1472 |
| kev | 114.1177 | 126.0900 | 118.4917 | 14.5116 | 14.5169 |
| random | 123.0782 | 135.9964 | 127.7610 | 23.4721 | 23.4774 |
| nominal_greedy | 106.0789 | 116.1129 | 109.8907 | 6.4728 | 6.4781 |
| risk_per_duration | 104.9122 | 114.8150 | 108.6585 | 5.3061 | 5.3114 |
| nominal | 101.1240 | 110.5030 | 104.8247 | 1.5179 | 1.5233 |
| expected | 100.8029 | 110.2152 | 104.4570 | 1.1968 | 1.2021 |
| no_clinical | 105.3511 | 115.9764 | 109.4246 | 5.7450 | 5.7503 |
| no_kev | 100.6464 | 110.1087 | 104.3987 | 1.0403 | 1.0456 |
| nightshift | 100.5526 | 109.8981 | 104.1812 | 0.9465 | 0.9518 |

The per-world oracle knows the realised gateway-risk vector and uses identical operational constraints. An integer-model optimum is not treated as an exact unrounded optimum. Regret is bounded by feasible costs and the rounded-model lower bound enlarged by `H × hours_per_slot × gateway_count / (2 × risk_scale)`. Best feasible oracle cost includes all frozen schedules as candidates. Raw negative differences from the rounded oracle incumbent are retained in the CSV instead of silently clamped away.

Oracle solver status counts: `{"OPTIMAL": 1728}`.

## Sensitivity and disclosed demonstration

Nine predeclared alternative risk configurations cover feature weights, severity/exposure exponents, clinical impact and capped-sum aggregation. `sensitivity.csv` records rank correlations and changed maintenance intervals. Lambda values 0, 0.25, 0.5, 1 and 2 were fixed before evaluation; lambda 0 uses the expected-only policy and 0.5 uses the default full policy. No best test lambda is selected for a superiority claim.

Demonstration configuration: `7-8-standard-random_missing`. Selection rule: First configuration in the predeclared iteration order where robust and nominal schedules differ; no held-out improvement criterion. There are 21 configurations with different nominal and robust schedules. The complete frozen inputs and computed comparison are in `demonstration.json`.

## Limitations

Evidence snapshot: original, with 9 curated records. The original snapshot is entirely KEV-listed; the separate expanded sample includes non-listed records but remains purposively selected. Observation masks are synthetic and applied before scheduling; latent complete evidence is retained separately and perturbed only after freezing. EPSS changes, CVSS alternatives, family correlations and risk concentration are assumed stress recipes, not fitted forecasts. Topologies vary across configurations but are known and fixed within each schedule/world comparison. Feasibility does not change across test worlds, so zero capacity violations are conditional on that declared operational model. There are no real patch failures, failover delays, shared-service contention, clinical outcomes, national-scale tests or independent operator validation. Multiple configurations share base seeds; no population-level statistical confidence claim is made. Finite-sample p95 is coarse; the exact worlds-per-recipe count is in protocol.json. Exact study sources are archived in source-snapshot.json.gz and checked by SHA-256.

![Paired comparisons](paired-baselines.png)

![Held-out distributions](heldout-distributions.png)

![Aversion trade-offs](aversion-tradeoff.png)

![Risk sensitivity](risk-sensitivity.png)

![Continuity](continuity-progress.png)
