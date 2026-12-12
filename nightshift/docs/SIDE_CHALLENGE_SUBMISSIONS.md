# NIGHTSHIFT side-challenge submission drafts

These are concise descriptions of implemented work. Check the organisers' submission form and exact judging criteria before submitting; these drafts do not assert that the competition has accepted or certified the entries.

## Intelligence Evolved

NIGHTSHIFT connects public VPN vulnerability intelligence to operational decisions in a fictional hospital. The Intelligence Archive exposes CVSS, EPSS and KEV observations with sources, dates, missing fields and uncertainty. Tactical Map shows which synthetic services depend on each gateway, while Strategy Room compares real engine-computed maintenance plans under the same resource and capacity limits. A shared selected-plan interface carries the chosen method and scenario into Command Room and a printable Briefing Office report.

The interface combines the teammates' bunker/command/archive/briefing and map/strategy components with the existing FastAPI engine. Evidence, synthetic applicability and modelled outcomes stay distinct. Saved computed replays support demonstrations without a backend, with explicit replay labels; they do not fabricate live calculations. The application does not scan or modify hospital systems, and no real clinical or operator validation is claimed.

Show: `/#/archive` → `/#/map` → `/#/strategy` → `/#/briefing`. Select a different policy/scenario and demonstrate that the briefing follows the selected plan rather than its comparison overlay. Actual browser/print review is still required.

## Tinker, Tailor, Analyst, Spy

The Research Centre investigates a teammate-curated catalogue of 25 remote-access VPN CVEs using public NVD, FIRST EPSS and CISA KEV observations. Its filterable table, accessible severity-versus-EPSS plot and source dossiers make it possible to investigate disagreements between technical severity and exploitation signals without collapsing them into one unsupported probability.

In this dated selected sample, 19 records are KEV-listed and six are not; all 25 have EPSS values, and five retain differing CVSS 3.x scores. Findings link specific examples to the supplied evidence and preserve source/scorer/date details. The sample spans seven product families but is purposively selected, so it does not establish representative vendor statistics or causal relationships. Absence from KEV does not prove no exploitation, and global EPSS is not an individual hospital's attack probability.

Show: `/#/research`, filter the catalogue, choose a labelled plot point, inspect retained scores and sources, and explain how those observations inform the separate Operations workflow. The catalogue does not replace the 9/14-CVE evidence used in saved scheduling experiments. See [findings and methodology](RESEARCH_CENTRE_FINDINGS.md).
