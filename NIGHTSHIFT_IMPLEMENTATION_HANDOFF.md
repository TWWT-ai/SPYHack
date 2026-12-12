# NIGHTSHIFT implementation handoff and review brief

> **Phase 2 update, 12 December 2026:** This document retains the original snapshot and 378-row benchmark. Read [NIGHTSHIFT_PHASE2_VALIDATION.md](NIGHTSHIFT_PHASE2_VALIDATION.md) for stronger baselines, frozen held-out studies, expanded evidence, sensitivity, counterfactuals, corrected certificates, integration contracts and current tests. Phase 2 found a small, conditional benefit from worst-case aversion; all losses are retained.

Prepared on 12 December 2026 by inspecting the repository, source code, saved API fixture and experimental results. This document is intended to be uploaded to another ChatGPT session as a self-contained account of what was built and what still needs scrutiny.

**Implementation snapshot:** local branch `main-challenge`, implementation commit `f4fe338` (`Implement NIGHTSHIFT main-track resilience engine and offline demo`). The repository originally contained only a short README. The implementation was committed locally; it was not pushed or deployed to a public service. This documentation pass adds this report and does not change application behaviour.

## 1. What we are building

NIGHTSHIFT is a research prototype that recommends when to patch hospital remote-access VPN gateways while preserving access to essential services. It combines public vulnerability intelligence with an explicitly fictional hospital inventory and a constrained mathematical maintenance scheduler.

The central question is:

> Can uncertainty-aware, dependency-constrained maintenance scheduling reduce cumulative modelled vulnerability exposure compared with conventional prioritisation, while satisfying essential service-capacity constraints?

The intended operator is a hospital infrastructure or cybersecurity team. The main-track deliverable is the analytical engine, backend, integration contract and technical evaluation. A small diagnostic interface demonstrates it. A teammate's larger intelligence application and another teammate's public-data investigation remain separate workstreams; no `platform/` or `research/` implementation was overwritten.

The approach was informed by the [NCSC AI7 research problem](https://www.ncsc.gov.uk/collection/problem-book/ai-cyber/ai7-data-driven-methods-improve-national-resilience): connected infrastructure, posture measurement, prioritisation, explainability and uncertain data. [NHS connectivity standards](https://digital.nhs.uk/services/networks-and-connectivity-support-hub/networks-and-connectivity-standards/security-and-compliance-standards/) supplied operational context. These references do not establish that our synthetic hospital or mathematical assumptions are clinically valid.

## 2. Delivery status at a glance

| Area | Implemented behaviour | Boundary |
| --- | --- | --- |
| Public intelligence | CISA KEV, FIRST EPSS and NVD ingestion; exact CVE joins; cached raw evidence; JSON/CSV exports | Nine curated historical CVEs, not a complete VPN catalogue |
| Synthetic estate | Default 12 gateways; generator supports 8, 12, 16 or 20; five services; dependency graph | No real hospital inventory or devices |
| Risk | Deterministic severity/exploitation/clinical-impact index and configurable uncertainty scenarios | Coefficients are invented, not calibrated attack or harm probabilities |
| Optimisation | OR-Tools CP-SAT start-time decisions, optional updates and hard operational constraints | One bundled update per gateway; fixed durations and demands |
| Validation | Independent reconstruction of returned schedules and remaining exposure | Checks the declared simplified model, not real-world continuity |
| Comparisons | CVSS, EPSS, KEV, seeded random, nominal-only optimiser and full NIGHTSHIFT | Stronger ablations and risk-aware heuristic baselines remain useful |
| Experiments | 378 schedules, 63 configurations, CSV/JSON/full schedules/charts | Small synthetic experiment without real clinical validation |
| Integration | FastAPI, typed schemas, OpenAPI, request/response fixtures and local CORS | Local trusted-workstation service, not a hardened hosted application |
| Demonstration | Offline HTML/CSS/JS console, timeline, chart, audit, evidence and export | Browser visual review could not be completed |
| Verification | Previously executed 49 backend tests and four frontend DOM tests passed | Tests were not rerun just to write this document |

There is no LLM making risk or scheduling decisions. There is no trained model, attack detection service, network scanner, patch deployment agent or automatic execution against a gateway.

## 3. Architecture and implementation files

The runtime flow is:

```text
Explicit public-feed refresh
  -> raw responses + source URLs + timestamps + hashes
  -> canonical CVE joins and score validation
  -> processed public vulnerability cache

CLI / HTTP request
  -> load processed cache without external network calls
  -> generate fictional estate or accept a supplied inventory
  -> apply selected synthetic stress masks to copies of observations
  -> calculate scenario-specific gateway risk indices
  -> build and solve maintenance schedule / generate baselines
  -> reconstruct validity and exposure from the returned jobs
  -> return typed JSON, explanations, provenance and assumptions
  -> display the actual results in the diagnostic interface
```

| File or directory | Responsibility |
| --- | --- |
| `pyproject.toml` | Python package, dependencies, CLI entry point and package assets |
| `requirements-lock.txt` | Dependency versions installed during verification |
| `package.json`, `package-lock.json` | Optional jsdom frontend test dependency and script |
| `.gitattributes` | Source line endings and preservation of raw feed bytes for checksum integrity |
| `nightshift/engine/models/schemas.py` | Pydantic request/response models and typed metric/trajectory/capacity rows |
| `nightshift/engine/ingestion/feeds.py` | Product allowlist, public fetches, caching, joins, validation and processed exports |
| `nightshift/engine/simulation/inventory.py` | Synthetic inventory generation, stress masks and NetworkX graph export |
| `nightshift/engine/risk/model.py` | Clinical-impact allocation, risk formula and evidence explanations |
| `nightshift/engine/optimisation/scheduler.py` | Allowed starts, feasible greedy methods, CP-SAT model and result assembly |
| `nightshift/engine/optimisation/validation.py` | Independent schedule checks and exposure/metric reconstruction |
| `nightshift/engine/service.py` | Shared orchestration used by API, CLI and fixture generation |
| `nightshift/engine/evaluation/experiments.py` | Fully crossed experiment, paired comparisons, exports and plots |
| `nightshift/engine/api/app.py` | HTTP endpoints, local CORS, concurrent-solve guard and static demo hosting |
| `nightshift/engine/cli.py` | Serve, optimise, refresh, benchmark and contract-export commands |
| `nightshift/engine/tests/` | Backend regression and correctness tests |
| `nightshift/contracts/` | Integration documentation, JSON schemas, OpenAPI and computed examples |
| `nightshift/datasets/raw/` | Actual source payloads, timestamped snapshots and manifest |
| `nightshift/datasets/processed/` | Normalised public vulnerability JSON and CSV |
| `nightshift/datasets/synthetic/demo.json` | Exported fictional default inventory |
| `nightshift/demo/` | Plain HTML/CSS/JavaScript diagnostic frontend and DOM tests |
| `nightshift/results/` | Saved experiments, summary, complete compressed schedules and PNG/SVG chart |
| `nightshift/docs/` | Data methodology, technical research report, design notes and verification record |

Python 3.11+ is required. The implementation environment used Python 3.11.15, OR-Tools 9.15.6755, FastAPI 0.168.0, Pydantic 2.14.4, NetworkX 3.6.1, NumPy 2.4.6, Pandas 2.3.3 and Matplotlib 3.11.2. The complete installed dependency snapshot is in the lock file. The UI needs no JavaScript build step or remote assets to run. Node.js/jsdom are for optional development tests.

## 4. Public intelligence: exactly what was acquired

The implementation fetched a bulk [CISA KEV mirror](https://github.com/cisagov/kev-data), one batched [FIRST EPSS API](https://api.first.org/data/v1/epss) query for selected CVEs, and individual [NVD API 2.0](https://nvd.nist.gov/developers/vulnerabilities) records.

Actual raw retrieval timestamps range from `2026-12-12T12:09:15.891098Z` to `2026-12-12T12:10:09.140438Z`. The cached EPSS observations are dated **11 December 2026**. These are historical cached observations, not a claim that the same values remain current after a refresh.

| CVE | Selected remote-access product context | Selected CVSS v3.1 | Cached EPSS | KEV | Ransomware association |
| --- | --- | ---: | ---: | --- | --- |
| CVE-2018-13379 | FortiOS SSL VPN | 9.8 | 0.99999 | Listed | Known |
| CVE-2022-42475 | FortiOS SSL VPN | 9.8 | 0.97540 | Listed | Known |
| CVE-2023-27997 | FortiOS SSL VPN | 9.8 | 0.83143 | Listed | Known |
| CVE-2024-21762 | FortiOS SSL VPN | 9.8 | 0.84251 | Listed | Known |
| CVE-2024-3400 | PAN-OS GlobalProtect gateway/portal | 10.0 | 0.99999 | Listed | Known |
| CVE-2023-46805 | Ivanti Connect Secure | 8.2 | 0.99991 | Listed | Known |
| CVE-2024-21887 | Ivanti Connect Secure | 9.1 | 0.99999 | Listed | Known |
| CVE-2020-3452 | Cisco ASA remote-access VPN | 7.5 | 0.99695 | Listed | Unknown |
| CVE-2023-20269 | Cisco ASA remote-access VPN | 9.1 | 0.22246 | Listed | Known |

Each normalised record includes CVE, vendor, product, description, publication time, CVSS score/version/source/vector/alternatives, EPSS probability/percentile/date, KEV membership/addition date, ransomware association, source URLs/retrieval timestamps, missing/conflict indicators and an inclusion explanation.

Important details:

- Inclusion is an explicit per-CVE allowlist supported by vendor or government advisories. It does not include every product from a vendor.
- Source advisories can also discuss FortiProxy, Policy Secure or FTD; the synthetic deployment labels deliberately select FortiOS, Connect Secure and ASA contexts.
- GlobalProtect gateway/portal vulnerabilities are distinguished from desktop-client vulnerabilities.
- The nine-record cache includes CVE-2018-13379, but the default estate uses the other eight CVE IDs. Repeated CVEs on different gateways represent separate synthetic exposures.
- All nine records are KEV-listed in this snapshot. There is no non-KEV control sample in the experiment.
- Missing scores stay null. Missing EPSS never becomes zero.
- KEV non-membership means not listed in a retrieved complete snapshot, not proof of no exploitation.
- Ransomware `Unknown` remains unknown and is not recoded as false.
- CVSS conflicts are flagged for CVE-2018-13379 and CVE-2023-20269. All supplied score alternatives are retained.

### Fetching, caching and failure behaviour

The fetcher uses a user agent, a 30-second request timeout, a 24-hour cache age and SHA-256 validation of fresh cached payloads. It retains timestamped raw snapshots separately from normalised JSON/CSV. NVD calls are separated by 6.2 seconds. The API itself does not refresh external feeds.

IDs are trimmed, uppercased and validated against CVE syntax. Duplicate canonical IDs, wrong NVD joins, incomplete declared feed collections and out-of-range scores are rejected. EPSS responses must report success; a response whose declared total exceeds its returned rows is rejected rather than silently treated as complete.

CVSS selection prefers version 4.0, then 3.1, 3.0 and 2.0; within a version it prefers a `Primary` metric, then source name. The actual cached selected scores are all version 3.1. Stress scenarios can choose the maximum conflicting score within that same selected version. This selection rule is deterministic but is still a policy choice, not proof that the selected source is most accurate.

CISA or EPSS fetch failures abort refresh before a new processed dataset is produced. NVD fetch failures are caught per CVE and can produce explicitly missing NVD-derived fields. There is no retry/backoff implementation, `Retry-After` handling, background scheduler or stale-NVD fallback in the current code. The JSON and CSV exports are not committed as one atomic transaction. These are improvement candidates, not completed features.

Raw bytes are protected from Git line-ending conversion. Staged raw-file hashes were checked against the manifest during the original delivery. Inclusion-advisory URLs describe the scope evidence; the pipeline does not pretend to have downloaded those advisories at the feed retrieval timestamps.

## 5. Fictional hospital estate and dependency model

The default estate is **Alder Vale Hospital Trust**, with 12 gateways in four groups of three. Every gateway has 100 synthetic capacity units. The generator supports two to five replicas per group; the experiment used two, three and five, giving 8, 12 and 20 gateways.

| Service | Default criticality | Default minimum capacity | Dependencies |
| --- | ---: | ---: | --- |
| Remote electronic patient records | 10 | 200 | Three clinical FortiOS gateways |
| Clinical staff connectivity | 8 | 200 | Three staff GlobalProtect gateways |
| Diagnostic support | 9 | 200 | Three diagnostics Connect Secure gateways |
| Hospital IT administration | 5 | 200 | Three operations ASA gateways |
| Approved third-party maintenance | 4 | 100 | Operations 01, diagnostics 03, operations 02 |

NetworkX exports a directed gateway-to-service support graph. The default graph has 17 nodes and 15 support edges. **This is a direct bipartite dependency representation; there is no multi-hop service graph, learned graph model, graph centrality scoring or attack-path simulation.** The optimiser uses the same declared dependency memberships directly in capacity constraints.

Each gateway has a stable synthetic ID, product label, CVE bundle, redundancy group, capacity, patch duration, engineer demand, permitted windows, patch availability flag/release slot, exposure factor and initial availability flag. Service dependencies are stored on each service and can be derived for a gateway.

For seeded generation, durations are two or three slots, exposure is sampled from 0.65 to 1.20, and some jobs need two engineer units. Certain gateways have a release slot of three, a delayed window opening or an earlier window closing. These are invented operational assumptions; they are not inferred from vulnerability feeds or real maintenance records.

The model assumes instantaneous failover, fixed available capacity and no contention between different services sharing a gateway. A gateway in maintenance loses its full capacity for the entire interval. Initially unavailable gateways remain unavailable and cannot be restored by the patching scheduler. Redundancy groups are descriptive; the hard availability guarantee comes from the service-capacity constraints rather than an additional blanket group exclusion.

## 6. Exact risk calculation

The output is an uncalibrated model risk index. EPSS is used as a dated global exploitation signal, CVSS as technical severity, and KEV as separate known-exploitation evidence. Neither the index nor its cumulative total is a probability that a hospital will be compromised.

For each service `v`, let `w_v` be criticality and `G_v` its distinct gateway dependencies. For gateway `g`, let `a_g` be capacity. Allocate clinical impact as:

```text
impact(g) = sum over services v supported by g:
              criticality(v) * capacity(g)
              / sum(capacity(h) for h in dependencies(v))
```

This allocates each service's full weight once across its gateways. It avoids repeating the whole service weight for every replica, but it is a chosen attribution rule and is not a measured consequence model. The denominator includes configured capacity even for an initially unavailable gateway.

For vulnerability `c` in uncertainty scenario `s`:

```text
severity(c,s) = selected CVSS or scenario missing-CVSS assumption
               optionally maximum same-version CVSS alternative

epss(c,s) = min(1, (observed EPSS or scenario missing-EPSS assumption)
                  * scenario EPSS multiplier)

kev_urgency(c,s) = 1 if KEV-listed
                   0 if not listed in the snapshot
                   scenario unknown-KEV assumption if membership is missing

vulnerability_index(c,s) = (severity(c,s) / 10)
                          * (0.15 + 0.50 * epss(c,s)
                                  + 0.35 * kev_urgency(c,s))

risk(g,s) = impact(g) * exposure(g)
            * max(vulnerability_index(c,s) for c in gateway's CVE bundle)
```

The three coefficients `0.15`, `0.50` and `0.35` are **hard-coded in `risk/model.py`**. They can be edited in code but are not request parameters. Exposure and criticality can be supplied through inventory; scenario settings and risk aversion can be supplied through the API. Earlier broad wording that all coefficients are configurable should be read with this distinction.

The maximum over bundled CVEs avoids summing overlapping attack opportunities, but it does not prove that CVEs actually overlap. It can understate independent vulnerabilities or exploit chains. Zero listed CVEs give zero vulnerability risk. A gateway without represented service dependencies gets zero clinical-impact contribution. An initially unavailable gateway still retains its configured vulnerability risk until completion; the code does not automatically set its exposure to zero.

Data completeness is reflected through score imputations, unknown KEV urgency, conflict handling and explanation flags. There is no separately calibrated confidence score, continuous staleness penalty or blanket missing-data multiplier. Missing publication dates and unknown ransomware association are flagged but do not independently increase risk. Known ransomware association is stored and explained, but it is not an additional term in the risk formula.

### Default uncertainty scenarios

| Scenario | Assumed weight | Missing EPSS | Missing CVSS | EPSS multiplier | Unknown KEV urgency | Conflict policy |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `nominal` | 0.50 | 0.10 | 7.0 | 1.00 | 0.00 | Selected CVSS |
| `higher-risk` | 0.30 | 0.35 | 8.5 | 1.25 | 0.00 | Maximum same-version CVSS |
| `missing-data-stress` | 0.20 | 0.80 | 9.5 | 1.00 | 0.25 | Maximum same-version CVSS |

These weights and imputations are assumptions, not estimated scenario frequencies. Probabilities must sum to one. The first supplied scenario is used as nominal by the nominal optimiser and by missing-score priority baselines; its meaning depends on order, not just its ID.

## 7. Exact optimisation problem

Planning uses discrete slots. Default: 16 slots, 30 minutes per slot, two engineers, risk aversion `lambda = 0.5`, seed 42, and start time `2026-12-12T22:00:00Z`.

Each gateway has **one optional non-preemptive update job**, remediating its entire listed CVE bundle on successful completion. There are no separate reboots per CVE. Multiple upgrade stages, version-specific fix coverage and partial remediation are not modelled.

For gateway `g` and permitted start `t`, CP-SAT creates a binary `x[g,t]`. A gateway has at most one selected start. Allowed starts must fit the complete duration within the horizon and one maintenance window, occur after patch release and refer to an available patch on an initially available gateway.

For horizon `H`, duration `d[g]` and selected completion `t + d[g]`:

```text
exposure_slots(g) = H - sum((H - t - d[g]) * x[g,t])

C_s = hours_per_slot * sum(risk(g,s) * exposure_slots(g))

objective = sum(scenario_weight(s) * C_s)
            + lambda * max(C_s across whole scenarios)
```

Unscheduled jobs contribute exposure for the full horizon. Risk remains during maintenance until completion. A job ending exactly at the horizon reduces residual risk at the final boundary but does not reduce cumulative exposure before that boundary.

The worst-case term is the maximum **whole-horizon scenario cumulative total**. It is not the sum of whichever scenario happens to be worst at each individual slot.

At every occupied slot, hard constraints enforce:

1. Total simultaneous engineering demand does not exceed available engineer units.
2. Every service retains its required capacity after subtracting gateways in maintenance and those initially unavailable.
3. The job keeps its full consecutive duration without interruption.

There are no individually named engineers or skill matching; engineer units are interchangeable and reserved for the full maintenance duration. There is no active patch deployment.

### Solver implementation details

The model is a time-indexed binary CP-SAT formulation, not a neural scheduler or a simple ranking function. Scenario totals are integer variables, with `AddMaxEquality` for worst-case exposure. Risk is rounded at scale 10,000; scenario weights at 10,000; lambda at 1,000. Weight rounding remainder is assigned to the largest weight.

The primary integer objective is multiplied by `gateway_count + 1` and deferred job count is added as a secondary tie-break. This favours more completions only when the rounded primary objective is equal. A safety check rejects objective bounds that approach signed-integer limits.

Search uses one worker, a fixed seed, a wall-clock limit and a deterministic-time limit. API default limit is five seconds per optimiser; the saved benchmark used one second. Solver status, runtime, lower bound and relative gap are returned. An `OPTIMAL` certificate applies to the rounded integer model, not the exact floating-point evaluation or real-world outcomes.

If the initial service state already violates minimum capacity, the engine refuses maintenance and returns `infeasible` with capacity deficits. If the state is valid but work cannot all fit, a `partial` schedule is returned with deferrals. Since all jobs are optional, the empty schedule is feasible whenever the initial service state is valid.

If CP-SAT returns `UNKNOWN`, the engine uses a validated risk-priority greedy fallback and explicitly labels `UNKNOWN_GREEDY_FALLBACK`, without an optimality gap. Unexpected infeasible/model-error statuses after a valid initial state raise an error rather than silently weakening constraints. Completion status and solver status are separate fields: an optimal schedule can be partial.

### Bound reporting caveat

The returned `objective_bound` is converted from the rounded integer objective, while `metrics.objective` uses unrounded inputs. They are not exactly the same numeric objective. In the saved default example, the bound is approximately `161.680860`, while the independently evaluated objective is `161.679919`; a zero integer-model gap is still reported. This is a units/rounding communication concern worth improving before a judge scrutinises certificates. Exposing the integer-model incumbent and scale alongside the bound would make the comparison clearer. The nominal optimiser's bound also concerns its nominal-only optimisation objective, whereas its reported evaluation objective uses the common full scenario set.

## 8. Independent checking and explanations

`validate_schedule` does not import the optimiser's feasibility helper. It reconstructs jobs and per-slot capacity from inventory and checks unknown/duplicate gateway jobs, horizon bounds, exact durations, release/patch availability, initial availability, permitted windows, CVE bundle identity, engineering demand and service capacity.

The evaluator reconstructs risk at every slot boundary from actual completion times. It calculates cumulative exposure from slots before the horizon and residual exposure at the final boundary. Availability violations count failing `(service, slot)` rows, not a percentage of real clinical uptime.

The risk evaluator shares the same declared gateway-risk values as the optimiser. Its independent exposure reconstruction checks scheduling/accounting correctness; it is not an independent validation that the risk model predicts clinical harm. Greedy baseline construction also uses the validator to reject unsafe placements.

Returned metrics include `cumulative_risk`, `worst_case_cumulative_risk`, each `scenario_cumulative_risk`, `residual_risk`, `completed_jobs`, `deferred_jobs`, `availability_violations`, `objective`, and KEV completion/deferment measures. Cumulative values are in model index-hours; residual values are model index at the horizon. `kev_mean_completion_slot` and `kev_mean_completion_hours_censored` weight each gateway by the number of KEV CVEs in its bundle and assign deferred instances the horizon as a censored completion value. `kev_deferred_instances` is also returned. This is not an uncensored average time to remediate distinct CVEs, because one CVE can affect several gateways and a deferred exposure has not actually been remediated.

Returned explanations identify contributing CVEs, observed/missing scores, KEV status, scenario imputations, allocated clinical impact, synthetic exposure and dependent services. Job explanations describe release, duration, window, engineering and service requirements. Deferral reasons distinguish no patch, unavailable gateway, insufficient engineer demand capacity, no permissible start, initial infeasibility and remaining global trade-offs.

Some explanations are broad templates rather than a proof that one particular constraint forced the chosen time. The engine does not yet compute counterfactual schedules, marginal objective gains, binding-constraint attribution or a proof that a deferred gateway could not have been placed in any alternative feasible solution.

## 9. Scheduling comparisons and what the ablation means

| Method | Selection rule |
| --- | --- |
| `cvss` | Highest gateway CVSS priority first; ties by stable gateway ID |
| `epss` | Highest gateway EPSS priority first; ties by stable gateway ID |
| `kev` | Most KEV-listed CVE instances in the bundle first; ties by stable gateway ID |
| `random` | Seeded shuffle of stable gateway IDs |
| `nominal` | Same CP-SAT constraints, first scenario only, no worst-case term |
| `nightshift` | Same CP-SAT constraints, weighted scenario expectation plus worst-case penalty |

CVSS/EPSS priorities use the maximum score over a gateway's bundled CVEs; missing values use assumptions from the first scenario. KEV priority counts listed CVEs rather than merely testing whether any are listed. Every list method places each selected gateway at its earliest feasible start after previously placed jobs and defers it if no start fits.

All six methods receive the same inventory, scenario-masked intelligence, engineer capacity, windows, patch release and durations. They are evaluated using the same full scenario set and objective. No deliberately unsafe baseline is used to inflate the reported benefit.

However, the main comparison combines a global optimiser with different risk inputs against conventional greedy ordering. It does not isolate whether benefits come from better scheduling, the clinical-impact feature, uncertainty weights or the worst-case term.

The implemented nominal ablation simultaneously removes the scenario mixture and worst-case term. A useful missing comparison is the **full scenario expectation with `lambda = 0`**, evaluated against the same common reference objective. Also missing are a nominal-risk greedy method as a reported benchmark, a risk-per-duration heuristic, and separate feature ablations. The risk-priority greedy function exists internally for fallback but is not one of the six exported benchmark methods.

## 10. Experiments actually executed

The saved benchmark was generated at `2026-12-12T12:14:22.912657+00:00`. It fully crossed:

- Seeds: 7, 42, 99.
- Estate sizes: 8, 12, 20 gateways.
- Seven operating cases.
- Six scheduling methods.

This is `3 * 3 * 7 = 63` paired configurations and `63 * 6 = 378` schedules. The two CP-SAT methods account for 126 optimiser runs. Every case used 16 half-hour slots and evaluation lambda 0.5. Staffing was two units except in the limited-engineers case, which used one.

| Case | Exact generated change |
| --- | --- |
| `demo` | Standard seeded fictional estate |
| `missing-intelligence` | Mask EPSS probability, percentile and date for even-indexed curated records in a copy |
| `uncertain-inputs` | Same EPSS masks; additionally mask CVSS and KEV on every third curated record |
| `limited-engineers` | One engineering unit |
| `reduced-windows` | All update windows become slots `[2,7)` |
| `redundancy-loss` | First clinical gateway initially unavailable; it remains unavailable |
| `high-demand` | Each of the four main services requires all configured capacity, leaving no maintenance spare |

Masks never alter the persisted public source cache. Missingness is deterministic by record position, not a fitted missing-data process or a random missingness study. Demand and staffing do not vary over time. Patch duration and failure uncertainty are not stress-tested.

### Saved numerical outcomes

| Measure | Actual saved value |
| --- | ---: |
| Schedules | 378 |
| Paired configurations | 63 |
| Availability violations across saved schedules | 0 |
| Mean paired objective reduction vs CVSS | 6.2810869903% |
| Minimum paired objective reduction vs CVSS | 0% |
| Maximum paired objective reduction vs CVSS | 15.3943910434% |
| NIGHTSHIFT better / tied / worse than CVSS | 54 / 9 / 0 |
| NIGHTSHIFT better / tied / worse than nominal-only | 17 / 46 / 0 |
| CP-SAT status counts | 126 `OPTIMAL` |

The mean reduction is the mean of the percentage improvement for each paired configuration, not the percentage difference between pooled mean objectives. Comparisons use a small numerical tolerance for classifying ties.

| Method | Mean common objective | Mean completed | Mean deferred | Mean recorded runtime, seconds |
| --- | ---: | ---: | ---: | ---: |
| CVSS-first | 217.067343 | 7.222222 | 6.111111 | 0.035129 |
| EPSS-first | 223.781550 | 7.126984 | 6.206349 | 0.033942 |
| KEV-first | 218.718242 | 7.285714 | 6.047619 | 0.033924 |
| Seeded random | 227.465412 | 7.333333 | 6.000000 | 0.034668 |
| Nominal-only CP-SAT | 204.763417 | 7.555556 | 5.777778 | 0.071227 |
| NIGHTSHIFT | 204.407303 | 7.555556 | 5.777778 | 0.083842 |

Objective units are model index-hours. Runtime is machine-dependent and was not collected through repeated timing trials; it should not be treated as a rigorous performance study. The maximum recorded NIGHTSHIFT scheduling runtime was approximately 0.392 seconds in this experiment.

Mean paired objective reduction vs CVSS by case was approximately 8.00% standard, 9.82% missing intelligence, 9.39% uncertain inputs, 8.22% limited engineers, 5.02% reduced windows, 3.53% redundancy loss and 0% high demand.

All nine high-demand configurations tie because no gateway can be removed without violating service requirements. Those ties were retained. Zero availability violations are expected from schedules constrained to satisfy availability; the result demonstrates implementation consistency with the simplified rules, not discovery of a real-world downtime rate.

### Default demonstration fixture

The checked-in seed-42, 12-gateway response is an actual computed result:

| Method | Expected cumulative exposure | Worst-case cumulative exposure | Common objective | Completed / deferred |
| --- | ---: | ---: | ---: | --- |
| NIGHTSHIFT | 107.505724 | 108.348390 | 161.679919 | 11 / 1 |
| CVSS-first | 115.586189 | 116.837068 | 174.004723 | 10 / 2 |
| EPSS-first | 127.601086 | 129.870747 | 192.536460 | 10 / 2 |
| KEV-first | 118.670268 | 119.886755 | 178.613645 | 10 / 2 |
| Seeded random | 121.129240 | 122.364685 | 182.311583 | 11 / 1 |
| Nominal-only | 107.505724 | 108.348390 | 161.679919 | 11 / 1 |

The full optimiser is `OPTIMAL` and its completion status is `partial`. Residual expected risk is `1.048879125`; service violations are zero. The nominal-only optimiser ties it in this particular default demonstration, so this default screen does not establish an uncertainty advantage.

The selected NIGHTSHIFT maintenance intervals are half-open slot indices:

| Gateway | Duration | Engineer units | Selected interval |
| --- | ---: | ---: | --- |
| `gw-clinical-01` | 3 | 1 | `[0,3)` |
| `gw-clinical-02` | 3 | 1 | `[7,10)` |
| `gw-clinical-03` | 2 | 1 | `[3,5)` |
| `gw-staff-01` | 3 | 1 | `[2,5)` |
| `gw-staff-02` | 3 | 1 | `[7,10)` |
| `gw-staff-03` | 2 | 1 | `[5,7)` |
| `gw-diagnostics-01` | 2 | 1 | `[0,2)` |
| `gw-diagnostics-02` | 3 | 1 | `[12,15)` |
| `gw-diagnostics-03` | 2 | 2 | `[10,12)` |
| `gw-operations-01` | 3 | 1 | `[12,15)` |
| `gw-operations-02` | 2 | 1 | `[5,7)` |
| `gw-operations-03` | 2 | 2 | Deferred |

Each slot is 30 minutes from the synthetic 22:00 UTC start. The deferred operations job has a broad global-trade-off explanation; the code does not claim a proof that it is individually impossible to schedule in another solution.

### Result artifacts

- `nightshift/results/benchmark.csv`: one metric row per schedule.
- `nightshift/results/benchmark.json`: methodology, aggregate summary and metric rows.
- `nightshift/results/benchmark-schedules.json.gz`: complete requests, inventories and results for all 378 schedules, stored as gzip-compressed JSON.
- `nightshift/results/RESULTS.md`: readable saved results.
- `nightshift/results/benchmark.png` and `.svg`: two-panel Matplotlib output, with aggregate case comparisons and an explicitly labelled illustrative trajectory.

The static chart was rendered and visually inspected. No unsuccessful case or tie was selectively removed. There are no confidence intervals, out-of-sample validation, statistical significance tests, expanded topology families or workloads above 20 gateways.

## 11. API and teammate integration

The service binds to `127.0.0.1` by default. Interactive documentation is `/docs`; OpenAPI JSON is `/openapi.json`. `nightshift/contracts/API.md` and the generated schema files describe the contract.

| Endpoint | Function |
| --- | --- |
| `GET /health` | Cache readiness/count and solver version |
| `GET /api/v1/vulnerabilities` | Normalised cached public observations and provenance |
| `GET /api/v1/assets?inventory_id=demo` | Synthetic gateways |
| `GET /api/v1/services?inventory_id=demo` | Synthetic clinical requirements |
| `GET /api/v1/dependencies?inventory_id=demo` | Directed support graph nodes and edges |
| `POST /api/v1/optimise` | Run NIGHTSHIFT and optionally the five comparison methods |
| `GET /api/v1/benchmark` | Read saved benchmark JSON; does not rerun experiments |
| `GET /api/v1/summary` | Synthetic estate overview and cache dates/counts |
| `GET /` | Diagnostic interface |
| `/demo/*` | Local frontend assets |
| `/exports/*` | Static experiment artifacts |

Example request:

```json
{
  "inventory_id": "demo",
  "horizon_slots": 16,
  "slot_minutes": 30,
  "engineers": 2,
  "risk_aversion": 0.5,
  "seed": 42,
  "solver_seconds": 5,
  "include_baselines": true
}
```

The API also accepts a complete inventory and custom scenario settings. Main request bounds are 1-96 horizon slots, 5-120 minutes per slot, 0-20 engineers, lambda 0-5, 1-8 risk scenarios, solver limit 0.05-30 seconds, up to 20 gateways and up to 30 services. Unknown request fields, invalid references and duplicate identifiers are rejected. Unknown CVEs referenced by a supplied inventory return 422. The service does not check real firmware versions or certify that a supplied product/CVE assignment is applicable.

The response includes schema version, synthetic indicator, generation timestamp, effective request, inventory, main result, baseline results, source metadata and model assumptions. Results include jobs, deferrals, scenario risks, explanations, trajectories, typed metrics, full per-slot validation and solver information. Slots are converted to wall-clock times using the timezone-aware request start and slot length.

Changing slot length changes the physical duration of slot-based patches and windows; those values are not automatically re-derived from real clock-time constraints. The exported default inventory has fixed windows ending at slots 12 or 16, so extending only the planning horizon does not extend those maintenance windows.

CORS defaults allow localhost/127.0.0.1 on ports 3000, 5173 and 8000, with `NIGHTSHIFT_CORS_ORIGINS` as a comma-separated override. There is no wildcard credentialed CORS. A bounded semaphore permits one optimisation request at a time within a process; a concurrent request gets 429. It is not a distributed queue, cross-worker lock, authentication control or comprehensive rate limiter.

Fixtures: `contracts/examples/optimise-request.json` and `optimise-response.json`. Schemas: `OptimiseRequest.json`, `OptimiseResponse.json`, `openapi.json`. The frontend teammate can develop against the saved response; the data-analysis teammate can use `datasets/processed/vulnerabilities.csv` and the benchmark CSV. No teammate integration deployment has been performed.

## 12. Diagnostic frontend

The frontend is plain HTML, CSS and JavaScript, served by the same FastAPI process. It starts an initial calculation automatically after loading summary and vulnerability data.

Implemented interactions:

- Select a synthetic operating case.
- Set engineer capacity, horizon slots and risk aversion.
- Calculate actual server schedules with all baselines.
- Change the displayed comparison method.
- View expected, per-scenario or slot-wise worst-case risk trajectories.
- Inspect a stepwise risk chart with an expandable exact-values table.
- Compare main and baseline maintenance bars on the same gateway rows.
- Inspect minimum service capacity across the horizon against its required value.
- Select a gateway/bar to open its evidence.
- Filter gateways by name, identifier, product or CVE.
- Read public observations, missing-data explanations, deferral reasons and source links.
- Read declared modelling assumptions.
- Export the full successful server response, which includes the effective request, as JSON.
- Receive a visible error while retaining earlier successful results after a failed request.

The UI labels public observations separately from synthetic stress masks: the source evidence panel retains the original cached values, while risk explanations identify inputs hidden in a stress case.

The design used [Anthropic's frontend-design guidance](https://raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/SKILL.md), read online during implementation. It uses a blue/slate hospital engineering palette, a resource-control rail, an aligned metric strip, a wide trajectory plot, a maintenance timeline, a capacity audit and expandable evidence. System fonts, no CDN dependencies, text labels, native controls, visible focus styles and reduced-motion handling were implemented. Prettier was used to format frontend source for handoff.

Responsive CSS exists, but actual mobile layout and rendered accessibility were not verified. The browser connector was unavailable and native Brave accessibility capture failed twice. Four jsdom tests verify DOM behaviour, not CSS layout, screenshots, contrast, screen-reader experience or real downloads. There is no React app, UI build pipeline or full teammate intelligence platform in this branch.

## 13. Verification actually performed

During the original implementation, **49 backend tests passed** and **four frontend DOM tests passed**. These are previously executed outcomes corroborated by the repository's verification record; this documentation-only pass did not rerun the suites or regenerate the experiment.

Backend coverage includes:

- Canonical CVE joins, duplicate source IDs, missing scores, wrong NVD joins, invalid EPSS and incomplete feeds.
- Cached raw checksums, source metadata and cache reuse without network access.
- Direct risk-formula checks, KEV's separate contribution, nonzero missing-score risk and same-version CVSS conflicts.
- Shared-service impact allocation and max-over-CVE aggregation.
- Unknown CVEs and duplicate/invalid inventory references.
- Seeded simulation reproducibility and estate sizes.
- Duplicate/unknown jobs, overlapping maintenance, engineer overload and service-capacity failures.
- Release times, windows, exact duration and bundled CVE identity.
- Zero engineers, absent patches, jobs that cannot fit, initial infeasibility and lost redundancy.
- Correct treatment of completion at the horizon.
- Two-job exhaustive enumeration at lambda zero and one, with a change in optimal order; risk values are injected to isolate the scheduler.
- Feasible comparison schedules and repeatability on tested instances.
- Explicit validated fallback when a solver returns `UNKNOWN`.
- API read endpoints, typed response fixture validation, invalid requests, busy response and CORS.
- Offline operation and serving the diagnostic assets.

The four frontend tests cover initial computed data, baseline/scenario selectors, timeline-to-evidence navigation/search, and contract-correct requests with error recovery.

Also performed: JavaScript syntax checking, Python dependency consistency checking, wheel construction and asset inspection, local health/OpenAPI checks, saved-schedule validation inspection, lossless compression verification for the full schedule export, staged raw-byte checksums, and Git whitespace checks. The Python suite emitted one upstream Starlette TestClient/httpx deprecation warning without failures.

The package was built and inspected during delivery. It was not installed and tested in a second clean operating-system environment. There is no CI workflow, coverage report, fuzzing suite, large-instance performance test, external solver comparison or real clinical pilot.

## 14. How to run and reproduce

From the `SPYHack` repository directory in PowerShell, using the locally installed environment:

```powershell
git switch main-challenge
.\.venv\Scripts\python.exe -m nightshift.engine.cli serve
```

Then open `http://127.0.0.1:8000` or `http://127.0.0.1:8000/docs`. The server may have been stopped since implementation; this document does not assume that a process is currently running. If port 8000 is occupied, inspect whether NIGHTSHIFT is already running or start with `serve --port 8001`.

For a fresh Python environment:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-lock.txt
.\.venv\Scripts\python.exe -m pip install -e . --no-deps
.\.venv\Scripts\python.exe -m nightshift.engine.cli serve
```

Other commands:

```powershell
# Backend verification
.\.venv\Scripts\python.exe -m pytest -q

# Save an actual optimisation response
.\.venv\Scripts\python.exe -m nightshift.engine.cli optimise --request nightshift/contracts/examples/optimise-request.json --output run.json

# Rerun and overwrite saved benchmark exports
.\.venv\Scripts\python.exe -m nightshift.engine.cli benchmark --seeds 7 42 99

# Regenerate schemas, OpenAPI, synthetic inventory and computed response fixture
.\.venv\Scripts\python.exe -m nightshift.engine.cli contracts

# Explicit network refresh; --force bypasses the normal cache age
.\.venv\Scripts\python.exe -m nightshift.engine.cli refresh

# Optional frontend DOM tests
npm.cmd ci --ignore-scripts
npm.cmd run test:ui
```

Use `.venv/bin/python` and `npm` on macOS/Linux. Frontend tests require a compatible Node.js version for the locked jsdom release. Dependency installation and explicit refresh require network access; the normal cached demo and experiments require no external APIs or model provider.

Re-running experiments changes generation timestamps and runtimes, and can produce different time-limited incumbents on a different machine. Refreshing intelligence changes the numerical experiment inputs. Preserve the original cached snapshot when comparing with the saved results.

## 15. Limitations and useful improvements, prioritised

The following are review priorities and proposed work, not claims of implemented features.

### Priority A: strengthen the scientific claim

1. **Separate sources of improvement.** Add expected-only optimisation over the full scenario mixture with lambda zero; add nominal-risk greedy and risk-per-duration methods; ablate clinical impact, KEV and uncertainty separately. This distinguishes a better scheduler from a benefit attributable specifically to uncertainty treatment.
2. **Broaden the evidence sample.** Include individually verified non-KEV and lower-EPSS VPN vulnerabilities and more varied publication dates/configurations. The current nine-CVE, KEV-heavy sample limits discrimination and generalisation.
3. **Challenge the risk formula.** Justify or vary the hard-coded coefficients, clinical-impact allocation and max-over-CVE choice. Measure whether schedule rankings and reported advantages survive plausible alternative definitions. Do not tune and evaluate on the same synthetic configurations without disclosure.
4. **Validate on held-out uncertainty and topology cases.** Current methods are evaluated using the same assumed scenario set used to construct the robust objective. Add unseen shocks, different missingness patterns and independently designed estate families.
5. **Report stronger experimental uncertainty.** Add more seeds, complete paired distributions, appropriate uncertainty intervals and repeated timing runs. Check whether robust gains remain beyond the small 17-case ablation improvement.

### Priority B: improve correctness communication and evidence handling

6. **Make solver certificates unambiguous.** Return the rounded-model incumbent, bound, scales and actual optimised objective type separately from the unrounded common evaluation objective. Document any rounding error envelope.
7. **Explain individual choices with counterfactuals.** Identify binding service/engineering intervals and the objective change from swapping or forcing a deferred job. Avoid turning generic explanatory templates into claims about causality.
8. **Harden feed refresh.** Add bounded retries/backoff and `Retry-After`, stale-data fallback with original provenance, transactional processed exports and explicit cache-age flags. Preserve prior valid observations when a temporary NVD request fails.
9. **Add applicability and patch evidence.** Check affected versions and enabled features against vendor advisories; represent which firmware update fixes which CVEs. The current synthetic product/CVE and bundle assignments are not a deployment-ready patch plan.

### Priority C: improve operational realism and demonstration

10. **Model realistic maintenance uncertainty.** Introduce variable duration, failed updates, rollback, failover delay, changing demand, engineer skills and repair jobs. Reassess whether hard availability can still be preserved under failures.
11. **Represent shared capacity consistently.** Add cross-service contention and, where justified, multi-hop dependencies. Study whether the capacity-share impact allocation captures resilience or just spreads a fixed weight over more replicas.
12. **Perform a real browser review.** Inspect desktop/mobile layout, keyboard flow, chart accessibility, contrast and export downloads. The implemented CSS and DOM tests are insufficient evidence of visual quality.
13. **Make a clearer live uncertainty demonstration.** The default nominal and robust schedules tie. Select a disclosed stress case where their trade-off differs and expose expected-only/robust comparison without cherry-picking the aggregate results.
14. **Prepare integration beyond one local process.** Add authentication, appropriate request bounds, job queues/cancellation, progress and deployment controls if the API is hosted. Add CI and a clean-environment install test. These are unnecessary for the offline proof-of-concept but matter for a shared service.

## 16. Accurate claims versus overclaims

Reasonable claims supported by the current artifacts:

- We built a working offline decision-support prototype that optimises synthetic hospital VPN maintenance under explicit hard capacity constraints.
- It uses real cached public vulnerability observations and transparent scenario assumptions.
- Its computed schedules are independently checked against the declared model.
- In the saved 63-configuration experiment, its common objective was 6.28% lower on average than a feasible CVSS-first heuristic, with zero declared availability violations.
- The full uncertainty method improved over the implemented nominal-only optimiser in 17 cases and tied in 46.

Claims the current work does not support:

- We reduced real NHS cyber risk by 6.28%, prevented attacks or measured actual hospital downtime.
- The risk index is a calibrated compromise probability or clinical-harm estimate.
- Zero violations guarantee continuity during real patch failures or non-instantaneous failover.
- We discovered a new optimisation algorithm or established national-scale performance.
- The measured improvement is entirely caused by uncertainty awareness.
- The public sample is comprehensive, representative or suitable for a vendor-risk league table.
- All frontend visuals have been browser-tested, all patches are operationally applicable, or the application is ready for production deployment.

## 17. Suggested prompt for the next ChatGPT session

Copy this document into a new chat, ideally with the original hackathon brief and relevant source files, then ask:

> Act as an independent research engineer and critical hackathon reviewer. Treat this handoff as a description to audit, not proof that every design choice is correct. Distinguish observed repository facts and computed results from modelling assumptions, recommendations and missing evidence. Evaluate how well this main-track implementation addresses NCSC AI7 and whether its technical contribution is convincing. Inspect the risk formula, shared-service impact allocation, uncertainty scenarios, CP-SAT formulation, independent validator, benchmark fairness and experimental limitations. Explain what the 6.28% result does and does not establish. Prioritise the five highest-value improvements for a hackathon, with concrete changes and verification steps, and identify which claims should be softened. Specifically assess the missing expected-only scenario-mixture ablation, the all-KEV sample, the rounded-bound versus unrounded-objective presentation, broad deferral explanations and unverified browser layout. Do not assume unimplemented features exist or recommend more interface surface before addressing the analytical weaknesses. If you need source code or evidence, name the exact files needed.

Useful source attachments for that review are `risk/model.py`, `optimisation/scheduler.py`, `optimisation/validation.py`, `simulation/inventory.py`, `evaluation/experiments.py`, `models/schemas.py`, `ingestion/feeds.py`, `results/benchmark.json`, and `contracts/examples/optimise-response.json`, all under `nightshift/` as mapped above.
