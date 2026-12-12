# NIGHTSHIFT: main challenge submission

**Track:** From Manchester With Love — NCSC AI7

**Scope:** Hospital remote-access VPN intelligence and maintenance decisions

**Application:** Operations Centre at `/operations`

## Three-sentence pitch

NIGHTSHIFT turns fragmented vulnerability intelligence into maintenance decisions for hospital remote-access VPN gateways. It combines public vulnerability evidence with an explicit hospital dependency model to calculate schedules that respect engineering resources, maintenance windows and declared service-capacity requirements. Operators can compare alternative schedules, test decisions such as adding an engineer, and inspect the evidence, assumptions and independently checked consequences.

## The operational problem

A vulnerability ranking does not answer when a gateway can be taken offline, which clinical services depend on it, or what other remediation work must move. NIGHTSHIFT addresses that planning problem in a fictional hospital trust: reduce cumulative modelled exposure during a maintenance shift while preserving explicitly specified service capacity. An operator reviews the result; the application does not execute gateway changes.

## Alignment with NCSC AI7

[NCSC AI7](https://www.ncsc.gov.uk/collection/problem-book/ai-cyber/ai7-data-driven-methods-improve-national-resilience) identifies connected cyber data, imperfect evidence, transparent prioritisation and reusable analysis as research needs. NIGHTSHIFT demonstrates these ideas within one bounded operational setting. Its dependency graph connects public vulnerability observations to gateways and synthetic services, with provenance and explicit assumptions supporting each decision. This is a hospital-scale prototype; national-scale effectiveness is untested.

## What the main challenge delivers

- **Evidence with provenance:** Cached CVSS, FIRST EPSS and CISA KEV observations, retained source metadata, missing observations and alternative scores. The expanded snapshot has 14 actual CVEs across four product families; the hospital estate and CVE-to-gateway applicability are synthetic.
- **Explicit risk modelling:** A configurable risk index combines severity, exploitation signals, exposure and allocated service importance. Scenario assumptions represent incomplete intelligence. These indices are not calibrated compromise probabilities or estimates of patient harm.
- **Dependency-constrained optimisation:** A time-indexed CP-SAT model selects bundled gateway updates and start times. Engineer limits, update durations, patch release, maintenance windows and service-capacity requirements are hard constraints. Exposure persists until update completion. The objective combines expected cumulative exposure with an optional worst-scenario penalty.
- **Independent validation:** A separate evaluator reconstructs engineering use, service capacity and exposure from each returned schedule. Solver certificates distinguish the rounded integer planning objective from common unrounded evaluation metrics.
- **Decision support:** A timeline, risk trajectory, conventional comparisons and read-only counterfactuals show the consequences of prioritising a gateway, adding engineers, extending windows or changing risk aversion. Infeasible alternatives receive no fabricated improvement.
- **Reproducibility:** Frozen decisions, held-out synthetic evaluation worlds, source archives, hashes, full exports and sensitivity analysis support scrutiny. Core calculations use local cached evidence without live feeds or paid AI services.

## Actual experimental evidence

The expanded Phase 2 study contains **54 configurations, 1,242 frozen schedules, 1,728 held-out worlds and 39,744 policy/world evaluations**. Eleven core scheduling methods are compared; additional parameter variants bring the total to 23 policies per configuration. Schedules were persisted and hashed before held-out worlds were generated.

| Comparator | Mean paired reduction in modelled exposure | Configuration wins / ties / losses |
| --- | ---: | ---: |
| CVSS-first | 14.9283% | 52 / 0 / 2 |
| EPSS-first | 13.0561% | 53 / 1 / 0 |
| KEV-first | 12.4573% | 54 / 0 / 0 |
| Nominal optimiser | 0.4068% | 20 / 28 / 6 |
| Expected-risk optimiser | 0.1301% | 8 / 43 / 3 |

For each configuration, reduction is `(comparator mean exposure − NIGHTSHIFT mean exposure) / comparator mean exposure`; the table averages those 54 percentages. These are not changes between pooled means. Dependency-aware scheduling and the chosen risk model account for most of the measured advantage. Additional worst-case aversion has a small, conditional benefit and sometimes loses to expected-risk optimisation.

Across both separate evidence studies there are **2,484 frozen schedules, 3,456 held-out worlds and 79,488 policy/world evaluations**, with **zero violations of the specified modelled service-capacity constraints**. Derived configurations and world evaluations are correlated; these totals are workload counts, not independent statistical samples. They do not establish actual NHS cyber-risk reduction or real service continuity.

Source of all figures: [expanded saved study](../results/phase2-expanded/study.json), [original saved study](../results/phase2/study.json) and [full validation report](../../NIGHTSHIFT_PHASE2_VALIDATION.md). The original Phase 1 benchmark is a different experiment and is not combined with these percentages.

## Limitations and next development

No real hospital topology, firmware applicability, operational failover, patch failure, clinical outcome or operator decision quality has been validated. Fourteen purposively curated CVEs and three base inventory seeds are small samples. Held-out perturbations remain synthetic and close to the assumed risk model; they test robustness, not independent predictive accuracy. Capacity feasibility is conditional on correct inputs and fixed declared operational behaviour.

The next useful development is expert validation of service constraints and impact assumptions, representative asset-to-CVE applicability, realistic failure and recovery simulation, and operator evaluation. Wider deployment would require operational governance and validated integrations. The immediate competition objective is a reliable demonstration of the existing engine rather than another research expansion.

## Demonstration and review

Follow the [three-minute demo](THREE_MINUTE_DEMO.md) in the Operations Centre. The default expanded 12-gateway case supports all ten comparisons. The separately disclosed original-evidence research case has eight gateways and a smaller saved comparison subset; it is labelled accordingly.

The standalone Phase 2 engine is preserved at local branch `nightshift-phase2-standalone` (`b413f8b`) as an integration fallback. Genuine computed fixtures and study exports also support a replay demonstration, with no live re-optimisation claim when the backend is absent. See [the API integration guide](../contracts/PHASE2.md) for request fields and fixture locations.
