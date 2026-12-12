# Research centre: Tinker, Tailor, Analyst, Spy

This component was added during integration because the available research branches contained a dataset but no research interface. It presents descriptive findings from the teammate's curated VPN catalogue. It adds no ingestion, experiment, fitted risk model or scheduling evidence.

## Snapshot and method

The interface reads `integration/teammate-research-dataset.json`, copied from `datasets/vpn_vulnerabilities.json`. The saved JSON reports generation at **2026-12-12T12:34:42+00:00**, KEV catalogue version **2026.12.11**, and EPSS scores dated **2026-12-11**. NVD retrieval timestamps run from **2026-12-12T12:31:49+00:00** to **2026-12-12T12:34:35+00:00**.

Dataset SHA-256: `9b1f133cc4a0b50299a507664cfaa2780fd3d1cb5304dac11173fbba01051bff`.

All counts below are computed directly from the saved 25 records. CVSS means the record's selected `cvss.score`; EPSS means `epss.probability_30d`. Missing numbers are excluded from score comparisons, never replaced with zero. A disagreement means more than one distinct numeric score in `cvss.all_v3_scores`; this does not assert that every difference is an error.

| Observation | Saved catalogue result |
|---|---:|
| Records | 25 |
| Product families | 7 |
| KEV-listed | 19 |
| Not KEV-listed | 6 |
| Missing EPSS | 0 |
| CVSS ≥ 9.0 | 12 |
| EPSS < 1% | 5 |
| CVSS ≥ 9.0 and EPSS < 1% | 1 |
| KEV-listed and EPSS < 1% | 1 |
| Records with differing retained CVSS 3.x scores | 5 |
| Records with a missing vendor advisory flag | 1 |

Families comprise Ivanti Connect Secure (5), Cisco ASA/FTD (5), Citrix NetScaler Gateway (4), Palo Alto GlobalProtect (3), Fortinet FortiOS SSL-VPN (3), SonicWall SonicOS SSLVPN (3), and Check Point Security Gateway (2).

## Findings

1. **Severity and estimated exploitation can diverge.** CVE-2025-40600 has selected CVSS **9.8**, EPSS **0.00981 = 0.981%**, and is not KEV-listed in this snapshot. The thresholds 9.0 and 1% are descriptive query choices, not an evaluated remediation policy. This example shows that these two inputs describe different properties; it establishes no causal relationship or general association.
2. **A low forward estimate does not cancel a known-exploitation observation.** CVE-2026-111357 is KEV-listed and has EPSS **0.00997 = 0.997%**, with selected CVSS **7.0**. A forward exploitation estimate and an observation of known exploitation answer different questions. Both remain visible; the interface does not combine them into a hospital attack probability.
3. **Score provenance affects interpretation.** Five CVEs retain differing CVSS 3.x base scores: CVE-2023-4966, CVE-2023-20269, CVE-2025-20362, CVE-2024-53704, and CVE-2025-22467. For example CVE-2023-20269 retains a vendor/other-source score of **5.0** and NVD **9.1**; the saved selected score is **9.1**. The interface exposes alternatives and scorer labels rather than silently averaging them. Labels such as “vendor or other CVE source” are the dataset's own coarse labels; exact provider identities are not retained there.

The sole missing vendor-advisory flag belongs to CVE-2026-121528. Its NVD, EPSS and KEV-source metadata remain available. A source URL is a pointer, not an independently verified guarantee that the remote page or historical bytes are unchanged.

## What the interface implements

`nightshift/research/index.html`, `app.js` and `styles.css` form a local, dependency-free page served at `/research-centre`, with static assets under `/research-assets/`. It includes full-catalogue metrics, three computed findings, combined text/KEV/CVSS/EPSS filters, an accessible SVG scatterplot, and an equivalent table. Every complete filtered record gets one point at its actual CVSS/EPSS coordinates on linear axes; overlapping points are disclosed. Missing scores are counted and omitted from the plot while their records remain in the table.

Plot links open the corresponding record details. Record details expose descriptions, VPN inclusion reasons, publication dates, selected/alternative scores, vectors, EPSS dates, KEV dates and summaries, ransomware-use labels, related CVEs, missing-field flags, source retrieval timestamps and advisory links. External source links allow only HTTP/HTTPS and use `noopener noreferrer`. Source text is rendered as text, not HTML. Load failures provide a visible retry action.

The page uses semantic HTML, keyboard-accessible controls, visible focus, labelled chart axes, a table alternative and responsive layouts. DOM tests verify behaviour, not a visual accessibility audit.

## Limits and relationship to NIGHTSHIFT

This is a **purposively selected sample**, including 19 known-exploited records and 6 comparison records. Counts describe this saved catalogue only. It cannot estimate the prevalence of VPN exploitation, compare vendors' overall security, demonstrate that a prioritisation method works, or support population-level statistical claims.

This catalogue is separate from the **original 9-CVE** and **expanded 14-CVE** evidence used in NIGHTSHIFT's saved scheduling studies. Viewing/filtering it changes no scheduler input, dataset selection, study result or service dependency. The page links to maintenance planning, where synthetic operational assumptions and the chosen scheduling evidence must be reviewed separately.

Not KEV-listed does not mean never exploited. `ransomware_use: "Unknown"` does not mean no ransomware use. EPSS is a worldwide estimate of exploitation in the next 30 days, not a local hospital probability. CVSS is a severity measure, not a complete operational risk measure. Product applicability requires affected-version and enabled-feature review; the related-CVE links derived from CISA summaries do not independently establish that a chain applies to any gateway.

The teammate builder stores normalised records and retrieval metadata; this 25-record snapshot does not include the original provider payloads or their hashes. It should not be described as having the same raw-source archive guarantees as the scheduling datasets. No claims in this document establish clinical validation or national-scale effectiveness.

## Reproduce the checks

From the repository root:

```powershell
node --test nightshift/research/tests/*.test.cjs
```

The tests use the actual saved 25-record JSON. They check exact counts, computed findings, combined filters, SVG/table correspondence, retained score alternatives, source dates, plot navigation, missing-score behaviour, source URL/text safety and retry. The trust-boundary test modifies a copy of one actual record to exercise missing and unsafe input handling; it does not alter the catalogue. No network or new ingestion occurs.

## Primary context

The [NCSC AI7 problem](https://www.ncsc.gov.uk/collection/problem-book/ai-cyber/ai7-data-driven-methods-improve-national-resilience) describes connected cyber evidence, data quality, provenance, uncertainty and explainable decisions; the research centre supports inspecting those properties but demonstrates no national-scale result. [FIRST EPSS](https://www.first.org/epss/) defines the 30-day exploitation estimate. [NVD CVSS](https://nvd.nist.gov/vuln-metrics/cvss) documents severity scoring. [CISA's KEV catalogue](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) is the public source for listed known exploitation; per-record links preserve the saved CISA GitHub catalogue source and retrieval date. Definitions were checked against primary online context during integration; the 25 CVE observations were read from the saved teammate snapshot, not independently re-ingested.
