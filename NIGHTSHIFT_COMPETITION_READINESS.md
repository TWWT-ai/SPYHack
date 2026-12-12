# NIGHTSHIFT final integration and competition readiness

**Frontend update:** The active UI now uses the later `side1` frontend at `ebe0a52`, with Map and Strategy mounted directly. The iframe-based shell architecture described below records the earlier integration. See [the current frontend handoff](NIGHTSHIFT_FRONTEND_UPDATE.md) for the replacement and checks.

12 December 2026. Branch: `main-challenge`. Research engine, datasets and saved phase 1/2 experiments are preserved. The work in this stage connects the existing engine to teammate components, adds the missing research interface and prepares a reproducible competition demonstration.

## What was found and merged

All available remote branch heads were inspected using read-only discovery, then fetched locally. No remote branch was pushed or changed.

| Source | Observed contents | Action |
| --- | --- | --- |
| `origin/codex/dev-a`, `c892603` | Bunker, Command Room, Archive, Briefing Office; map/strategy placeholders | Merged in `dbb089a`; retained visual structure and replaced placeholder data integration |
| `origin/side1`, `a8c014f` | React Tactical Map/Strategy Room and a separate 25-CVE public catalogue | Merged in `9e6a8b0`; retained components and added actual engine adapters |
| `origin/side2` and `origin/iga`, `adfcbcc` | README only at the inspected heads | No missing application or findings could be recovered from these branches |
| Existing `main-challenge`, `b413f8b` | Complete phase 2 engine and experiments | Preserved at local backup branch `nightshift-phase2-standalone` |

The user authorised building the missing Research Centre after the branch search. It now lives in `nightshift/research/` and analyses the existing teammate dataset. That work is newly implemented here; it is not described as a recovered teammate component. README merge conflicts retained engine setup/reproduction instructions. Both teammate implementations remain in Git history. The root package retains the diagnostic tests and adds interface build/test commands.

## Run the integrated application

From `SPYHack/`, with the already installed environment:

```powershell
.\.venv\Scripts\python.exe -m nightshift.engine.cli serve
```

Open **http://127.0.0.1:8000**. Built application assets are tracked under `nightshift/web/`, including local fonts; a clean checkout needs no Node build to run the Python-hosted application. For a new environment, follow the Python installation commands in [README.md](README.md). No live public feeds, paid models or API keys are needed for core calculations.

| Area | Route | Purpose |
| --- | --- | --- |
| Bunker / Command | `/#/bunker`, `/#/command` | Entry point and selected-plan overview |
| Intelligence Archive | `/#/archive` | Search source-backed evidence and CVE dossiers |
| Tactical Map | `/#/map` | Interactive gateway/service dependency graph |
| Strategy Room | `/#/strategy` | All eleven methods, scenario inspection, staffing and aversion controls |
| Research Centre | `/#/research` or `/research-centre` | Separate 25-CVE investigation, plot, filters, source detail and findings |
| Operations Centre | `/#/operations` or `/operations` | Live schedule, independent capacity checks, counterfactuals and saved experimental evidence |
| Briefing Office | `/#/briefing` | Printable report for the selected method/scenario |
| API | `/docs` | Existing FastAPI contract plus unchanged optimisation semantics |

Default integrated case: original synthetic inventory factory, expanded 14-CVE evidence, seed 42, two engineers, sixteen 30-minute slots, lambda 0.5 and extended comparisons. It has twelve gateways and ten comparison methods. The separately disclosed research example remains an eight-gateway original-evidence case; its saved comparisons are a subset.

## How the components share data

The raw `OptimiseResponse` is authoritative for inventory, request, jobs, validation and risk. Frontend adapters translate display names and slot boundaries into UTC timestamps; they do not calculate a replacement risk model or optimiser result.

Developer A's root router mounts the companion workspaces in explicitly named same-origin iframes. This isolates the two existing teams' global styles and avoids redesigning their components. It is a deliberate local integration choice; it is not a claim that they were rewritten into one React application. `window.NIGHTSHIFT.getSelection()` supplies the current raw response, evidence, selected method/scenario and live/saved provenance to newly opened workspaces.

Workspaces publish `nightshift:engine-selection` messages containing those same canonical fields. The shell accepts a message only from its currently mounted iframe and the same origin, validates the selected policy/scenario, then replaces the whole selected state atomically. Changing a comparison overlay does not select that plan. Command and Briefing read the selected policy's own jobs, scenario exposure, validation and assumptions. Old illustrative local-storage state is not restored over current engine data.

Corrections include GET wrapper mapping, request field names, all eleven method IDs, true scenario IDs, UTC and midnight boundaries, tri-state KEV, unknown solver status, multiple windows, patch release, initial availability and synthetic capacity units. A missing policy is rejected rather than silently substituted with NIGHTSHIFT. Failed calculations preserve the last successful result. Risk colour bands are labelled display bands for raw model indices, not clinical severity thresholds.

The diagnostic Operations Centre now exposes its own actual dependency diagram and textual dependency table, clearer before/after counterfactual metrics, a source-mode banner and saved study evidence. A baseline overlay remains separate from its recommended NIGHTSHIFT schedule. Counterfactuals remain read-only alternatives; they do not execute maintenance or stack changes into subsequent alternatives.

## The missing research component

The new Research Centre provides an accessible scatterplot and table, combined filters, expandable sources/score alternatives, and descriptive findings calculated from the 25-record catalogue. It contains 19 KEV-listed and six not-listed records across seven product families, with no missing EPSS observations in that snapshot. Five records retain differing CVSS 3.x scores. Read [the actual findings and limits](nightshift/docs/RESEARCH_CENTRE_FINDINGS.md).

This purposively selected 25-CVE catalogue is separate from the original nine-CVE and expanded fourteen-CVE scheduling evidence. It is not substituted into the completed experiments or used to claim representative vendor/exploitation statistics. Not listed in KEV does not mean never exploited; EPSS is not a local hospital attack probability. Publication, retrieval and score dates remain separately labelled where supplied.

## Offline and standalone fallbacks

The preferred offline demo is the normal local Python engine with external networking disconnected: scheduling and counterfactual optimisation still execute from cached data.

For a backend-free replay:

```powershell
node server.cjs
```

Open **http://127.0.0.1:4173**. The server exposes only the packaged public web assets. Command/Briefing and Research still work from saved data. Strategy can replay the sixteen genuine engine results covering one to four engineers and lambda 0/0.5/1/2. A replay requires an exact saved request; it is not an arbitrary calculation. Operations displays a genuine saved schedule and disables its live solve/counterfactual controls. Source banners explicitly distinguish live engine calculations from saved computed replays. Genuine saved counterfactual JSON is retained in `integration/counterfactual-replays.json` for inspection; it is not presented as a fresh interactive solve.

`scripts/capture_integration.py` generated these integration captures using the existing engine and cached expanded evidence. It did not access external feeds or modify research experiments. Captures include the raw request, inventory, certificates, full comparison results and provenance. `integration/manifest.json` records SHA-256 values. The teammate mock planner and original sample fixtures remain in source/history for their original tests; production runtime reads the new `engine-*` captures, and the public build excludes obsolete sample data.

For an isolated known-working phase 2 checkout, from the repository root:

```powershell
git worktree add ..\nightshift-standalone nightshift-phase2-standalone
```

Install/run that checkout using its own README. Do not switch or overwrite a teammate's working branch. The older standalone interface is at `/`; the current standalone Operations Centre is at `/operations`.

## Rebuild and verification

```powershell
npm.cmd ci --ignore-scripts
npm.cmd --prefix platform ci --ignore-scripts
npm.cmd run build:app
.\.venv\Scripts\python.exe -m pytest -q
npm.cmd run test:ui
npm.cmd run test:command
npm.cmd --prefix platform test
npm.cmd run test:research
```

The build checks TypeScript, bundles React/local fonts and packages the shell, Operations, Research and genuine replay assets. Rebuild after changing their source files. To recapture the sixteen app replay cases and three recorded counterfactuals, run `.\.venv\Scripts\python.exe scripts/capture_integration.py` before rebuilding. This is separate from `validate`, which would overwrite saved experiments and is unnecessary for this integration.

Executed checks: **78 backend tests; 9 Operations DOM tests; 8 Command/adapter tests; 20 platform tests; 5 Research DOM tests — 120 passed.** Ten platform tests retain the teammate's original stand-in planner checks; the other ten cover the real adapter/API/bridge. DOM tests do not establish rendered visual correctness. The backend has one upstream Starlette/httpx TestClient deprecation warning.

Rendered inspection was attempted. The browser connector reported an unavailable host. Automatic approval review rejected binding the unrelated existing Brave CTF window because it could reveal private content outside this task. A dedicated app window was requested. No automated rendered inspection succeeded; native iframe navigation and printed pagination remain unverified by the agent. Follow [the exact manual browser checklist](nightshift/docs/MANUAL_BROWSER_CHECK.md) and [three-minute demo](nightshift/docs/THREE_MINUTE_DEMO.md).

The user subsequently reported that the application "looks fine". That is a user visual check, not an automated rendered-browser pass or confirmation that every navigation/printing/error/offline step was exercised.

Live HTTP smoke checks passed on both ports 8000 and 4173 for shell, map/strategy bundle, Operations, Research, evidence replay, experiment exports and built JS/CSS. Private repository paths returned 404. The live Clinical A deadline-1 counterfactual was explicitly infeasible, and one extra engineer produced `OPTIMAL` with expected-exposure delta -15.1857477 index-hours. The integration-capture SHA-256 manifest matched all captured files.

To share without pushing, a local Git bundle is prepared at `dist/nightshift-integration.bundle`. It contains `main-challenge` and the standalone backup with their history. The user can transfer that file; a teammate can run `git clone -b main-challenge <path-to-bundle> NIGHTSHIFT`, then use the startup instructions above. No file has been transmitted automatically.

## Submission material and scientific claims

Use [the main challenge submission](nightshift/docs/MAIN_CHALLENGE_SUBMISSION.md), [side-challenge drafts](nightshift/docs/SIDE_CHALLENGE_SUBMISSIONS.md), and [three-minute demonstration](nightshift/docs/THREE_MINUTE_DEMO.md). The expanded held-out study still reports 14.9283% mean paired modelled exposure reduction versus CVSS, 0.4068% versus nominal optimisation and 0.1301% versus expected-risk optimisation, with losses retained. The 79,488 combined evaluations are correlated workloads, not independent statistical samples. No actual NHS risk reduction or real clinical continuity was measured.

Integration and the new catalogue investigation do not change the phase 2 scientific conclusion or prove new operational validity. User testing, real browser review, real applicability, clinical constraints, failover/failure behaviour and independent operator validation remain future work. There is no new research expansion or LLM dependency. Nothing has been pushed, deployed, submitted to the competition or sent to teammates.
