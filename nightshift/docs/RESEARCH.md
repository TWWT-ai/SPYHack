# NIGHTSHIFT: uncertainty-aware hospital VPN maintenance

## Research question and alignment

Can uncertainty-aware, dependency-constrained scheduling reduce cumulative modelled exposure relative to conventional severity ordering while preserving clinical service capacity?

[NCSC AI7](https://www.ncsc.gov.uk/collection/problem-book/ai-cyber/ai7-data-driven-methods-improve-national-resilience), read on 12 December 2026, calls for interpretable posture measures, connected infrastructure analysis and explicit treatment of imperfect data. NIGHTSHIFT tests a focused healthcare application using a reusable graph, provenance-preserving joins, uncertainty scenarios and independently checked schedules. It does not claim national-scale validation.

[NHS connectivity standards](https://digital.nhs.uk/services/networks-and-connectivity-support-hub/networks-and-connectivity-standards/security-and-compliance-standards/) describe managed secure remote access and resilient perimeter design. They motivate the context; they do not validate our invented capacity, failover or staffing assumptions.

## Related approaches and contribution

CVSS represents technical severity; [FIRST EPSS](https://www.first.org/epss/) supplies a dated global exploitation signal; [CISA KEV](https://github.com/cisagov/kev-data) supplies known-exploitation evidence. Simple priority lists cannot alone choose safe start times around shared services and limited engineers. NIGHTSHIFT's contribution is the explicit joint scheduling formulation, scenario-aware objective, independent validator and reproducible comparison against feasible conventional schedules. [OR-Tools scheduling guidance](https://developers.google.com/optimization/scheduling/job_shop) provides the CP-SAT implementation context. This is not a claim that minimax scheduling itself is novel.

## Observations and synthetic assumptions

Nine individually curated enterprise VPN CVEs have real cached NVD, EPSS and KEV observations with source URLs, retrieval times and raw checksums. [Data methodology](DATA.md) documents exclusions and selection bias. The graph contains gateways supporting clinical services; NetworkX exports directed support edges. Synthetic estates contain 8, 12 or 20 gateways in four redundant groups and five services.

Every gateway has a capacity, one bundled update, engineer demand, release slot and permitted windows. Every service has a criticality, distinct gateway dependencies and minimum capacity. Full gateway capacity is unavailable during maintenance; failover is instantaneous. Capacity is independently reserved for each service, so contention across different services is not modelled. Initially unavailable gateways stay unavailable and cannot be repaired through routine maintenance jobs.

## Risk definition

For service criticality \(w_v\), gateway capacity \(a_g\), and distinct dependency set \(G_v\), allocate impact:

\[
I_g=\sum_{v:g\in G_v}w_v\frac{a_g}{\sum_{h\in G_v}a_h}.
\]

For CVE \(c\) on gateway \(g\), technical severity \(s_c\in[0,10]\), exploitation feature \(e_{c\omega}\in[0,1]\), KEV urgency \(k_{c\omega}\), and synthetic exposure \(z_g\):

\[
r_{g\omega}=I_gz_g\max_{c\in C_g}\left[\frac{s_{c\omega}}{10}(0.15+0.50e_{c\omega}+0.35k_{c\omega})\right].
\]

The maximum avoids adding overlapping CVEs on one gateway. Allocating each service's weight once avoids multiplying its full criticality by the number of replicas. These are attribution assumptions, not a probabilistic loss model; independent attack paths may be understated. Zero-CVE gateways have zero vulnerability risk. A gateway with CVEs but no services has zero clinical impact in this narrowly clinical index; inventory review should check that all operationally important services are represented.

Known KEV membership gives urgency one independently of EPSS. Unlisted membership gives zero for this evidence feature without asserting exploitation is absent. Unknown membership uses the configured scenario. Scenario EPSS is `min(1, observed_or_imputed × multiplier)`. CVSS remains a severity feature. There is no conversion of EPSS into hospital attack likelihood and no claim of empirical calibration.

| Scenario | Weight | Missing EPSS | Missing CVSS | EPSS multiplier | Unknown KEV urgency | CVSS conflict policy |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Nominal | 0.5 | 0.10 | 7.0 | 1.0 | 0 | Selected source |
| Higher risk | 0.3 | 0.35 | 8.5 | 1.25 | 0 | Maximum within selected version |
| Missing-data stress | 0.2 | 0.80 | 9.5 | 1.0 | 0.25 | Maximum within selected version |

All coefficients, probabilities, masks and imputations are configurable assumptions. They are separate from the public observations. The first request scenario is the nominal scenario for the ablation and missing-score baseline tie policy. There is no automatic inference of scenario semantics from arbitrary IDs.

## Scheduling formulation

Use slots \(t=0,\ldots,H-1\), duration \(d_g\), and feasible starts \(T_g\) determined by patch availability and windows. Let \(x_{gt}\in\{0,1\}\), with \(\sum_{t\in T_g}x_{gt}\le1\). A job runs over \([t,t+d_g)\), remediating its bundled CVEs at completion. Deferred exposure remains through the horizon. The exposure duration is

\[
L_g=H-\sum_{t\in T_g}(H-t-d_g)x_{gt},\qquad
C_\omega=\Delta_h\sum_g r_{g\omega}L_g,
\]

where \(\Delta_h\) is hours per slot. Risk persists during maintenance, avoiding artificial rewards for downtime. Jobs finishing at \(H\) reduce residual risk at the final boundary but have no effect on cumulative exposure before it.

Minimise

\[
\sum_\omega p_\omega C_\omega+\lambda\max_\omega C_\omega.
\]

The maximum is over entire scenario totals, not a sum of per-slot maxima. For every slot, engineer demand cannot exceed staffing, and unavailable capacity cannot exceed each service's spare capacity. Updates must fit wholly inside one permitted window and complete within the horizon. Jobs are optional; a valid initial state always admits the empty schedule. An invalid initial service state is explicitly reported as infeasible, rather than relaxed.

CP-SAT uses start binaries, integer scenario totals and `AddMaxEquality`. Risk is rounded to 1e-4, probabilities to 1e-4 with the rounding remainder assigned to the largest weight, and lambda to 1e-3. The primary integer objective is multiplied by `gateway_count + 1`, then deferred job count is added as a strict secondary tie-break. Bounds are converted to index-hours with a conservative correction for this secondary term. Gap is `(incumbent−bound)/max(1,abs(incumbent))`; optimal status reports zero for the integer model, not a certificate for exact unrounded floats. Objective size is checked before solving.

Single-worker search uses a fixed seed and both wall and deterministic time limits. Across machines, time-limited incumbents and runtime can differ. `UNKNOWN` uses a validated greedy fallback and says so explicitly. `FEASIBLE` is not labelled optimal. Every final schedule is independently reconstructed from returned jobs to check identity, bundle, duration, release, window, horizon, duplicate jobs, engineering demand and service capacity. The evaluator independently accumulates remaining risk from completion boundaries.

## Comparisons and reproducible experiments

Six methods: CVSS-first, EPSS-first, KEV-first, seeded random, nominal-only CP-SAT ablation, and full uncertainty-aware NIGHTSHIFT. List methods reserve each job's earliest feasible interval in stable priority order. They share exactly the same inventory, intelligence, durations, staffing and hard service constraints. The ablation optimises the first scenario only, with no minimax term; it is evaluated against the full common uncertainty set.

Fully cross seeds 7, 42, 99; 8, 12, 20 gateways; and seven cases: standard, missing intelligence, uncertain inputs, limited engineering, reduced windows, lost redundancy and high demand. This produces 63 configurations and 378 schedules. EPSS masks apply to alternate curated records; the uncertain-inputs case also masks selected CVSS/KEV values. High demand intentionally leaves no spare capacity. No case is discarded. Each optimiser has a one-second limit in the experiment. All evaluation uses λ=0.5 and 30-minute slots across 16 slots.

Exported metrics include expected and per-scenario cumulative exposure, worst-case exposure, final residual risk, completed/deferred jobs, availability violations, runtime, solver status and gap. KEV completion time is exposure-instance weighted and right-censored at the horizon for deferred jobs, with deferred KEV counts supplied; it is not an uncensored average remediation time.

## Actual results

The executed experiment produced zero availability violations. NIGHTSHIFT improved the common objective over CVSS-first in 54 configurations and tied in nine; mean paired reduction was 6.28% with a 0.00–15.39% range. All 126 optimiser runs proved optimality for their rounded integer models. Full uncertainty improved over nominal-only optimisation in 17 configurations and tied in 46. This modest ablation effect is material: the present sample does not demonstrate a universal benefit from uncertainty modelling.

[Complete computed results](../results/RESULTS.md), [all rows](../results/benchmark.csv), [metadata and summary](../results/benchmark.json), and the full schedules are retained. [Exportable chart](../results/benchmark.svg) includes all configurations in its aggregate panel and labels the illustrative trajectory selection. Runtime is machine-specific; all successes, ties, deferrals and partial schedules remain visible.

## Verification and limitations

The test suite verifies canonical joins, duplicates, missing scores, provenance checksums, invalid references, overlapping maintenance, engineering and service violations, release and duration rules, no-patch and infeasible cases, deterministic simulations, risk accounting and API schemas. A tiny two-job problem is exhaustively enumerated at two risk aversion settings; the optimum order changes and CP-SAT matches enumeration. A separate boundary test verifies that horizon completion reduces residual risk without reducing earlier cumulative exposure.

This is a human decision-support research prototype. Its coefficients are invented, the curated sample is small and KEV-heavy, and infrastructure is fictional. Its objective is internally measurable but not a validated proxy for real clinical harm. It assumes successful updates, instant failover, constant demand, no cross-service contention, no restarts after failure, and no repair of existing outages. It does not model release-specific upgrade paths, patch failure, exploitation containment or operational approval. The API is intended for a local trusted workstation; a deployed multi-user service needs authentication, request-size limits, job queues and operational controls. No actual attacks were prevented, NHS downtime measured, or clinical deployment validated.

Future evaluation should broaden the independently curated product sample, calibrate impact assumptions with operators, test uncertain durations and failed updates, support time-varying service demand, separate multiple firmware patch groups, and measure scaling beyond 20 gateways. Those extensions require evidence, rather than additional interface surface.
