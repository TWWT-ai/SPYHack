# NIGHTSHIFT | Developer A SPEC

**Challenge** — Intelligence Evolved, SpyHack 2026  
**Role** — Analyst application, developer 1 of 2  
**Intended user** — A hospital trust’s cybersecurity or infrastructure operations team  
**Scope** — Requirements for discussion before implementation

Developer A owns the interactive bunker, global navigation, Command Room, Intelligence Archive and Briefing Office. An analyst should be able to identify a hospital VPN gateway that needs attention, inspect the evidence behind its priority and communicate the recommended action with its limitations.

## 1. Scope and handoffs

| Owner | Responsibility |
|---|---|
| Developer A | Build the five parts named above. Present the findings and recommendations supplied by the team. |
| Developer B | Own the Tactical Map, service dependency visualisation, Strategy Room, interactive maintenance timeline, what-if simulation and comparison charts. A provides navigation to these views. |
| A and B together | Agree on the visual system and API integration. Test the combined analyst workflow and prepare the demonstration. |
| Main challenge developer | Supply the backend API, example JSON, mathematical risk model, dependency graph, scheduling algorithm and validation results. |
| Public-data investigation teammate | Investigate the research question about CVSS prioritisation and produce the separate research briefing. A’s briefing concerns the selected hospital maintenance plan. |

Use the team’s common scope of verified **hospital remote-access VPN gateway products**. Do not include every product from a vendor or extend this into general cybersecurity monitoring. The hospital, its assets, dependencies, staffing and operational assumptions are fictional. The vulnerability evidence comes from public sources. No real NHS inventory, downtime or prevented attacks may be claimed.

## 2. Developer A requirements

The priorities below follow the proposed team split. P0 covers the essential workflow, P1 covers the immersive experience and reporting, and P2 covers optional polish. These are planning priorities, not an official judging rubric.

### A1 · Global navigation · P0

Provide direct access to all five destinations. An analyst can bypass the bunker and use the dashboard directly. Both entry paths lead to the same views.

| Bunker object | Destination | View owner |
|---|---|---|
| Military control console | Command Room | A |
| Classified filing cabinet | Intelligence Archive | A |
| Hospital wall map | Tactical Map | B |
| Mechanical planning board | Strategy Room | B |
| Typewriter | Briefing Office | A |

### A2 · Command Room · P0

- Show the hospital’s overall modelled risk using the measure agreed with the backend owner. Label the measure and distinguish it from a probability of attack. Its definition is still open.
- Display gateway status, known exploited vulnerabilities, pending maintenance and priority recommendations. Keep gateway counts distinct from counts of unique CVEs.
- Show which gateways have scheduled work and which have been deferred. Preserve the supplied reasons. A partial plan can satisfy service constraints while leaving work outstanding.
- Identify the affected gateway and supporting CVEs for each priority recommendation. The same identifiers should be available in the Intelligence Archive.

### A3 · Intelligence Archive · P0

Provide searchable vulnerability records and an individual dossier for each CVE. Associate a gateway with its relevant CVE IDs. Show the following information when supplied.

| Dossier section | Information |
|---|---|
| Identification | CVE ID, vendor, product, description and publication date |
| Severity | CVSS score and version |
| Exploitation likelihood | FIRST EPSS score, percentile and score date |
| Observed exploitation | CISA KEV membership and date added, known ransomware campaign association |
| Evidence | Original source links, retrieval timestamps, missing information and uncertainty |

**Interpretation rules**

- CVSS indicates technical severity. EPSS is a global exploitation signal. Neither gives the probability of an attack on this hospital.
- Missing EPSS stays unknown. A CVE absent from KEV has no match in that snapshot. Unknown ransomware involvement remains unknown.
- Keep observed evidence separate from synthetic assignments and scenario assumptions. Preserve missing-data indicators when showing a modelled score.

### A4 · Interactive bunker · P1

Create a serious, illustrated WWII and early Cold War operations room. Use the five objects in A1 as interactive navigation. The proposed setting includes a worn wooden desk, cracked concrete walls, an old radio, a military map, classified paperwork and a desk lamp. The historical treatment applies to the interface. Keep the modern CVE identifiers and evidence dates accurate.

### A5 · Briefing Office · P1

Automatically assemble a printable, classified-style intelligence briefing from the selected plan. Support PDF output. The briefing should answer these questions using the backend’s evidence and explanations.

1. Which gateways need attention, and which vulnerabilities and sources support the recommendation?
2. What work is scheduled, when, and why do service dependencies constrain the timing?
3. What remains deferred, why, and what does the availability check show?
4. What evidence is missing, and how do uncertainty and assumptions affect the recommendation?

Carry the synthetic-hospital label into the printed output. If the selected plan is partial or infeasible, state that clearly. Do not fill gaps with invented explanations or claim an improvement that the comparison does not show.

## 3. Shared visual direction

Combine an immersive bunker entrance with practical dashboard pages. Use a serious, slightly cartoon-like wartime illustration style. Apply heavy wear to surfaces and edges while keeping numbers, evidence and controls legible.

| Element | Visual reference from the design discussion |
|---|---|
| Structure | Scratched military-green metal, chipped paint, cracks, rust, rivets and jagged edges |
| Documents | Aged paper, worn folds, stains, stamped red ink and handwritten accents |
| Headings and labels | Military stencil and typewriter lettering |
| Controls and alerts | Mechanical switches, stamped buttons and warning lamps |
| Shared artwork | Original illustrated assets, hand-drawn military maps and plotting-board graphics |

Avoid gradients, pill-shaped controls, soft rounded cards, glossy glass effects and neon styling. Object highlights, camera movements, unfolding paper, flickering lights, mechanical clicks and radio static are **optional P2 effects**.

## 4. Integration with the main developer and Developer B

The original NIGHTSHIFT prompt names the routes below. Their proposed use follows the draft example JSON. Confirm the final fields with the main developer. A does not implement these endpoints.

| Data source | Use in A’s views |
|---|---|
| `GET /api/v1/summary` | Default overview, schedule status and counts |
| `GET /api/v1/assets` | Gateway identities, product families and associated CVE IDs |
| `GET /api/v1/vulnerabilities` | Dossiers, evidence links and missing-data indicators |
| `GET /api/v1/services` and `GET /api/v1/dependencies` | Identify affected clinical services. B owns the interactive graph. |
| Result of `POST /api/v1/optimise` | Use the selected plan’s jobs, deferred work, risk summaries, evidence, explanations, assumptions and validation in the overview and briefing. |

Use consistent gateway IDs, CVE IDs and ISO 8601 timestamps. A and B must agree how the selected result reaches A’s views. After a scenario change, the briefing must reflect that result. Do not silently substitute the default summary or benchmark.

Use the backend owner’s example JSON for independent development. Clearly distinguish illustrative fixtures from computed results. The combined offline demonstration should use cached intelligence and synthetic infrastructure without requiring external APIs or paid models.

**Team timing** — Aim for the first integration test before 15:00 UK time on 12 December 2026. The team submission deadline is 18:00 UK time that day.

## 5. Proposed acceptance checks

These checks describe expected behaviour. They have not been run as part of this specification.

- [ ] **A1/A4** Enter through each bunker object and through direct navigation. Check all five destinations against the table, including B’s two views.
- [ ] **A2** Compare the displayed counts, recommendations and deferrals with the supplied plan. Check a partial plan separately from its availability result.
- [ ] **A2/A3** Follow a gateway recommendation to a matching CVE. Search for the same ID, inspect the original evidence and check the score dates.
- [ ] **A3** Check records with missing EPSS, no KEV match or unknown ransomware involvement. None is presented as evidence of zero risk.
- [ ] **A5** Change a scenario in B’s view and open the briefing. Compare the displayed and printed plan, outstanding work, evidence and uncertainty with the selected response.
- [ ] **Shared** Run the analyst workflow offline. Check that synthetic infrastructure is clearly identified and that distress effects leave critical text readable.

## 6. Open decisions before coding

- **Main developer and A** — Which backend measure represents overall hospital risk? The draft summary provides counts and status but no agreed aggregate risk field. A must not invent a formula.
- **A and B** — How will the Strategy Room share the selected plan with the Command Room and Briefing Office? Agree the handoff and use the same example response for the first integration test.

## 7. Requirement sources

| Source | Scope used here |
|---|---|
| Team’s NIGHTSHIFT role brief and later two-person correction | A and B share Intelligence Evolved. The main challenge developer owns the analytical engine. |
| Agreed combined design and the latest two-developer split in this conversation | A1–A5, bunker objects, page ownership and proposed priorities |
| User’s Option B visual brief | Serious illustrated wartime style, heavy wear, angular controls and exclusions |
| Attached NIGHTSHIFT prompt, Mission and sections 3, 5–8, 11, 13–14 and 16–17 | Product boundary, evidence semantics, synthetic-data rules, schedule status, API routes, offline demonstration, explanations and team timing |
| Draft integration examples in `contracts/examples/` | Proposed route mapping and the unresolved overall risk measure. Example counts and scores are not scope decisions. |

The earlier engine instructions apply to the main developer. The proposed technology stack, exact asset counts, scoring thresholds and a fixed number of gateways or CVEs are not requirements for Developer A.
