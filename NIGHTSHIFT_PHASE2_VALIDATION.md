# NIGHTSHIFT phase 2: implementation and research handoff

> Subsequent integration is documented in [NIGHTSHIFT_COMPETITION_READINESS.md](NIGHTSHIFT_COMPETITION_READINESS.md). This file retains the phase 2 research snapshot and its original verification counts.

Completed locally on `main-challenge`, 12 December 2026. This supplements [the original handoff](NIGHTSHIFT_IMPLEMENTATION_HANDOFF.md); its original 378-row benchmark remains unchanged.

## Conclusion for the team and judges

The critique was correct: improvement over CVSS ordering did not establish the value of uncertainty-aware optimisation by itself. Dependency-aware optimisation and the selected risk model account for most of the measured advantage. The additional worst-case penalty provides a small, conditional benefit in these synthetic experiments. It is not consistently superior to expected-risk optimisation, and the evidence does not establish reduced real hospital cyber risk.

The defensible claim is that NIGHTSHIFT converts incomplete public vulnerability intelligence and explicit service dependencies into reproducible, independently validated maintenance decisions, with transparent assumptions, alternatives and measured trade-offs. This is relevant to [NCSC AI7's interest in posture measurement, graph analysis and imperfect data](https://www.ncsc.gov.uk/collection/problem-book/ai-cyber/ai7-data-driven-methods-improve-national-resilience); national-scale effectiveness has not been demonstrated.

## What changed

Paths in this table are relative to `nightshift/`.

| Area | Implemented change | Main files |
| --- | --- | --- |
| Comparators | Five additional methods; original six retained | `engine/optimisation/scheduler.py` |
| Risk assumptions | Validated weights, exponents, impact blend and aggregation | `engine/models/schemas.py`, `engine/risk/model.py` |
| Held-out study | Freeze, persist and hash decisions before generating evaluation worlds | `engine/evaluation/heldout.py` |
| Certificates | Separate integer objective/bound pairs, primary objective, scaling and common evaluator | `engine/optimisation/scheduler.py` |
| Counterfactuals | Five read-only re-optimisation actions with feasibility and common-objective deltas | `engine/optimisation/counterfactual.py` |
| Evidence | Separate 14-record snapshot retaining the original nine records | `engine/ingestion/expanded.py`, `datasets/expanded/` |
| API | Additive fields, counterfactuals, saved study and disclosed research example | `engine/api/app.py`, `engine/service.py` |
| Integration | Updated schemas/OpenAPI and computed offline fixtures | `contracts/PHASE2.md`, `contracts/examples/phase2/` |
| Diagnostic view | More comparisons, dataset selector, research case and counterfactual controls | `demo/` |
| Exports | Full schedules/worlds, per-world CSVs, metrics and PNG/SVG charts | `results/phase2/`, `results/phase2-expanded/` |

No teammate application area was overwritten. There was no major interface redesign, remote push, teammate message, merge or deployment. Integration material is prepared locally; actual teammate integration remains outstanding.

## Mathematical method and fair comparisons

The planning model remains a time-indexed optional-job CP-SAT model. A bundled update occupies engineers and takes its gateway's capacity offline for its whole duration. Starts must obey patch availability, release time, maintenance windows, shift length and service capacity. Risk persists until update completion; deferred gateways retain exposure throughout the horizon. A separate validator reconstructs schedules and rejects violations.

Configurable gateway risk is:

```text
impact_g = sum(service_criticality * gateway_capacity / connected_capacity)
cve_score = (CVSS/10)^severity_exponent
            * (base_weight + epss_weight*EPSS + kev_weight*KEV_urgency)
risk_gs = ((1-clinical_weight) + clinical_weight*impact_g)
          * exposure_g^exposure_exponent * aggregate(cve_scores)
```

Defaults preserve weights `0.15 / 0.50 / 0.35`, exponents of one, full allocated clinical impact and maximum-over-CVEs aggregation. Alternative `capped_sum` is `min(1, sum(scores))`, without assuming independent exploitation events. Coefficients are modelling choices, not learned parameters. [FIRST's EPSS](https://www.first.org/epss/) is a global exploitation signal; using it here does not calibrate an individual hospital's compromise probability.

The main objective is scenario-expected cumulative exposure plus `lambda * maximum scenario cumulative exposure`. A lexicographic tie-break prefers more completed jobs at identical rounded primary cost. Eleven core methods use identical operational constraints:

| Method | Decision rule |
| --- | --- |
| `cvss`, `epss`, `kev`, `random` | Original feasible priority-list schedulers |
| `nominal_greedy` | First-scenario risk, then earliest feasible placement |
| `risk_per_duration` | First-scenario risk divided by update duration |
| `nominal` | Global CP-SAT using the first scenario only |
| `expected` | Global CP-SAT using the full scenario mixture, lambda zero |
| `nightshift` | Full scenario mixture plus worst-case penalty |
| `no_clinical` | Main optimiser with clinical-impact weighting removed during planning |
| `no_kev` | Main optimiser with KEV removed and remaining weights renormalised during planning |

Every schedule is evaluated using the same full requested risk model. Ablations additionally expose their distinct `planning_risks`. Scoring with a model containing clinical/KEV features cannot independently establish that those features reflect real clinical harm or exploitation outcomes.

## Frozen-policy experiment

Two separate studies use original and expanded evidence. Each crosses seeds 7/42/99, 8/12/20 gateways, standard/cross-linked/heterogeneous-capacity topologies, and complete/randomly masked decision observations: 54 configurations.

Mask probabilities were fixed at EPSS 30%, CVSS 15% and KEV 10%. Related score metadata is removed with masked values. The decision generator receives no held-out world seed or realised risk. Schedules, observations, requests and inventories are persisted and SHA-256 hashed before generating any evaluation world. The hash is checked after evaluation. Archived source text has its own verified hashes.

Each configuration has 23 policies: eleven core methods, lambda 0.25/1/2 variants, and nine alternative risk configurations. Lambda zero is already `expected`, and lambda 0.5 is default `nightshift`. Sensitivity covers exploitation-heavy/KEV-heavy weights, severity/exposure exponents 0.5/2, clinical weighting 0.5/0, and capped-sum aggregation. All settings were fixed before study outcomes were observed.

Four held-out recipes generate eight worlds each: independent EPSS noise; product-family-correlated exploitation changes; same-version published CVSS alternatives plus bounded noise; and lognormal gateway-risk concentration. Complete cached evidence supplies latent risk even when decision observations were masked. Missing observations never become zero latent risk. Recipe frequencies and perturbation sizes are assumptions, not fitted forecasts.

Topology is known during planning and fixed within each configuration. Evaluation worlds change risk, not staffing, failover or service-capacity behaviour. Zero violations therefore establishes conditional model feasibility, not real hospital continuity.

Per study: **1,242 frozen schedules, 1,728 held-out worlds, 39,744 policy/world evaluations, zero modelled availability violations**. All 918 frozen CP-SAT solves and all 1,728 oracle solves were `OPTIMAL` for their rounded integer models. The other 324 frozen schedules are greedy comparisons.

## Actual results

Positive percentages favour NIGHTSHIFT. Compute `(comparator mean exposure - NIGHTSHIFT mean exposure) / comparator mean exposure` for each configuration, then average the 54 percentages. This is not a percentage change between pooled means. Wins/ties/losses also use configurations, without treating world rows as independent evidence.

| Comparator | Original reduction | W/T/L | Expanded reduction | W/T/L |
| --- | ---: | --- | ---: | --- |
| CVSS | 13.3718% | 54/0/0 | 14.9283% | 52/0/2 |
| EPSS | 14.5758% | 54/0/0 | 13.0561% | 53/1/0 |
| KEV | 11.9879% | 54/0/0 | 12.4573% | 54/0/0 |
| Random | 17.2657% | 54/0/0 | 23.2081% | 54/0/0 |
| Nominal greedy | 4.7946% | 50/4/0 | 5.2527% | 46/6/2 |
| Risk per duration | 3.8400% | 46/8/0 | 4.4777% | 47/5/2 |
| Nominal optimiser | 0.5091% | 16/33/5 | 0.4068% | 20/28/6 |
| Expected optimiser | 0.2379% | 7/43/4 | 0.1301% | 8/43/3 |
| No clinical weighting | 4.3492% | 51/3/0 | 3.6787% | 47/6/1 |
| No KEV | 0.1776% | 24/20/10 | 1.0783% | 31/18/5 |

Worst-case aversion is most useful in the masked subset. Versus expected-only optimisation, original complete observations average **-0.0132%** (0 wins/23 ties/4 losses), while masked observations average **0.4890%** (7/20/0). Expanded complete observations average **0.0073%** (2/24/1), while masking averages **0.2528%** (6/19/2). These are descriptive subgroups, not a tuned selection rule.

The original 6.28% result used a different planning objective and 63 configurations. It is not directly comparable to these held-out percentages.

## Metric definitions, tails and sensitivity

Exposure integrates remaining gateway-risk indices over time in index-hours. Mean exposure averages 32 worlds per configuration. Observed maximum is the largest finite score, not a proven worst case. p95 uses NumPy's linear empirical quantile within each configuration. Residual exposure is the remaining risk index at shift end. Completed jobs count bundled updates completed within the shift.

The oracle knows each realised risk vector and uses identical operational constraints. Integer optimality is not exact unrounded optimality. Regret is bounded using feasible costs and the rounded-model lower bound enlarged by `H * hours_per_slot * gateway_count / (2 * risk_scale)`. All frozen schedules are also feasible oracle candidates. Raw differences from the rounded oracle incumbent are retained, including negatives if encountered; none occurred here.

Values below average configuration summaries:

| Measure | Original expected | Original NIGHTSHIFT | Expanded expected | Expanded NIGHTSHIFT |
| --- | ---: | ---: | ---: | ---: |
| Mean exposure | 100.8029 | 100.5526 | 72.2836 | 72.1608 |
| Observed maximum | 110.2152 | 109.8981 | 79.3056 | 79.0839 |
| p95 | 104.4570 | 104.1812 | 75.1039 | 74.9839 |
| Mean regret interval | [1.1968, 1.2021] | [0.9465, 0.9518] | [0.8690, 0.8744] | [0.7463, 0.7516] |

Absolute values across datasets are not a treatment comparison: CVE assignments differ. Residual exposure, jobs and violations are retained in CSVs.

Rankings are relatively stable under many coefficient changes, but schedules can change appreciably. Expanded mean Spearman correlations range approximately 0.937–0.978 for recipes other than complete clinical removal, with 2.44–3.89 changed job intervals on average. Removing clinical weighting gives correlation 0.738 and 6.81 changed intervals. Original clinical removal gives correlation 0.571 and 7.44 changed intervals. This exposes material dependence on impact assumptions without validating them.

Both studies export PNG/SVG plots of all paired baselines, distributions and finite tails, lambda trade-offs, ranking/schedule sensitivity, and capacity versus maintenance progress. Charts were computed from completed experiments and visually inspected. Unfavourable outcomes remain in the exports.

## Evidence provenance

The original nine-CVE processed records and raw snapshot were preserved. A separate sample adds CVE-2024-26006, CVE-2025-25253, CVE-2024-50562, CVE-2024-0010 and CVE-2024-21888, scoped using vendor/NCSC/NHS advisories. Those five were not listed in the retrieved KEV snapshot; that is not proof that exploitation never occurred.

The 14 records span four product families, selected CVSS 4.8–10.0 and cached EPSS 0.00114–0.99999. Raw responses, dates, source/version alternatives and SHA-256 manifests are retained. See [expanded inclusion notes and primary source links](nightshift/datasets/expanded/README.md). Synthetic catalogue permutations use product labels/CVE IDs, without selecting assignments by score or test improvement. Samples remain small and purposively curated; firmware applicability is synthetic.

## Counterfactuals and certificates

`POST /api/v1/counterfactual` forces a gateway, requires completion by a slot, adds engineers, extends windows, or changes lambda. It reports feasibility, both solves, changed jobs, and alternative-minus-reference metrics under the original coefficients, horizon and lambda. Window extension does not enlarge the horizon. Infeasible/unknown alternatives have no fabricated exposure delta. Tight constraints are disclosed without claiming unique causation.

Certificates expose lexicographic integer incumbent/bound/gap, primary integer incumbent/bound/gap, primary index-hour values, scaling and tie-break. A nominal certificate describes the nominal objective; common `metrics.objective` still scores that schedule under the full requested model. These values must not be mixed. [CP-SAT's integer model and status semantics](https://developers.google.com/optimization/cp/cp_solver) motivate the distinction. Unknown forced solves do not substitute an unconstrained greedy schedule.

## Running, integration and reproducibility

From this repository with the existing environment:

```powershell
.\.venv\Scripts\python.exe -m nightshift.engine.cli serve
```

Open `http://127.0.0.1:8000` or `/docs`. The diagnostic view requests extended comparisons. Select expanded evidence or load the disclosed research case. The latter preserves frozen masked observations on recalculation.

The demo selection rule is the first configuration in the declared iteration order with different robust/nominal decisions, without a held-out gain criterion. Original case: `7-8-standard-random_missing`, with 21 differing configurations overall. Expanded offline case: `7-8-cross_linked-random_missing`, with 26 overall. The API/UI research button uses the original case.

The [integration guide](nightshift/contracts/PHASE2.md) covers fields, endpoints and errors. Original requests retain legacy baseline defaults and the original response fixture. New computed optimisation/counterfactual fixtures work offline. Actual teammate application integration has not been performed.

```powershell
.\.venv\Scripts\python.exe -m pytest -q
npm.cmd run test:ui
.\.venv\Scripts\python.exe -m nightshift.engine.cli validate --dataset original
.\.venv\Scripts\python.exe -m nightshift.engine.cli validate --dataset expanded
.\.venv\Scripts\python.exe -m nightshift.engine.cli phase2-contracts
```

Study commands overwrite their own outputs. Each output directory contains protocol, source archive, frozen schedules, realised worlds, per-world/aggregate/sensitivity CSVs, study JSON, disclosed demo, report and charts. Source archives capture study-time code; later tests/UI/docs do not rewrite frozen experiments. Frozen-decision and archived-source hashes were independently rechecked after both runs.

## Verification and remaining work

**75 backend tests and 7 frontend DOM interaction tests passed.** Coverage includes weight validation, defaults, new methods, certificate identities, forced infeasibility, unknown constrained solves, staffing/windows/aversion alternatives, API validation, separate evidence snapshots, frozen-case recalculation, held-out isolation, masking and rounding-aware oracle bounds. Interface tests also check catalogue switching, frozen-case recalculation/reset and preservation of previous results on errors. One upstream Starlette/httpx TestClient deprecation warning remains.

Live localhost checks returned HTTP 200 for health, the research example, both study exports and expanded evidence. An extended optimisation returned ten baselines and `OPTIMAL`; a forced-gateway counterfactual was feasible and `OPTIMAL`. A distributable wheel built successfully. Original processed/raw evidence, synthetic default inventory, benchmark files and legacy computed response fixture show no Git diff.

Browser access reported an unavailable host. DOM tests execute interface code but do not verify pixels, responsive layout or real browser behaviour. A manual browser pass and teammate integration remain required.

Real hospital infrastructure, patch failures, failover delays, shared service contention, firmware compatibility, clinical outcomes and operator decision quality were not validated. Three base seeds and correlated derived configurations do not support population confidence or statistical significance claims. Finite p95 samples are coarse. Held-out recipes remain close to the same assumed risk model, so this is synthetic robustness testing, not independent predictive validation. Next useful work is expert review of constraints/impact, representative applicability data, realistic failure simulation, broader independent evaluation, and an integrated demo rehearsal.
