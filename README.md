# NIGHTSHIFT

Clinical-service-aware cyber intelligence and maintenance decisions for **fictional hospital VPN gateways**. Main-track SpyHack prototype targeting [NCSC AI7](https://www.ncsc.gov.uk/collection/problem-book/ai-cyber/ai7-data-driven-methods-improve-national-resilience), with integrated intelligence, research and operations views.

The engine combines cached public CVSS, EPSS and KEV observations with a synthetic dependency graph. OR-Tools CP-SAT chooses bundled gateway update times while preserving service capacity, permitted windows and engineering limits. A separate validator reconstructs every returned schedule. No devices are scanned or modified.

## Challenge deliverables

Our submission contains three integrated challenge deliverables within NIGHTSHIFT.

**From Manchester with Love:** A working NCSC AI7-aligned research prototype, mathematical optimisation engine, independent schedule validator, counterfactual analysis, reproducible experiments and technical documentation.

**Intelligence Evolved:** An integrated intelligence application supporting evidence inspection, dependency analysis, operational decision-making and printable intelligence briefings.

**Tinker, Tailor, Analyst, Spy:** A public-data investigation of remote-access VPN vulnerabilities, interactive analytical visualisations, source-backed findings and research limitations.

Research methodology, datasets, experimental results and application startup instructions are included in the repository and supporting submission materials.

The detailed website walkthrough is available as a [Word document](output/website-review/NIGHTSHIFT_WEBSITE_REVIEW.docx) and [PDF](output/website-review/NIGHTSHIFT_WEBSITE_REVIEW.pdf), with the [original screenshots](output/website-review/NIGHTSHIFT_SCREENSHOTS.zip).

## Run locally

Python 3.11+; Windows PowerShell commands from this directory:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-lock.txt
.\.venv\Scripts\python.exe -m pip install -e . --no-deps
.\.venv\Scripts\python.exe -m nightshift.engine.cli serve
```

Open **http://127.0.0.1:8000** for the integrated application and **http://127.0.0.1:8000/docs** for the integration API. No network connection or API keys are needed after dependency installation. On macOS/Linux replace `.\.venv\Scripts\python.exe` with `.venv/bin/python`.

The root now uses the updated `side1` frontend (`ebe0a52`), including its camouflage, metal and paper artwork, with our real engine integration: bunker, Command Room, Intelligence Archive, Tactical Map, Strategy Room, Research Centre, Operations and Briefing Office. **http://127.0.0.1:8000/operations** opens the standalone Operations Centre directly. Built frontend assets are included; Node is needed only to edit/rebuild them. For a backend-free saved replay, run `node server.cjs` and open **http://127.0.0.1:4173**. Replay mode is explicitly labelled and cannot calculate arbitrary alternatives.

For a fresh dependency resolution instead of the verified lock: `python -m pip install -e ".[test]"`.

## Demonstrate

1. Open Command Room for the fictional Alder Vale Hospital Trust. Its initial expanded-evidence calculation starts automatically.
2. Open Operations to compare NIGHTSHIFT with CVSS-first, EPSS-first, KEV-first, seeded random and the stronger optimisation baselines.
3. Inspect actual maintenance intervals, remaining risk and independently checked service capacity.
4. Change engineers, risk aversion or operating conditions and calculate again. Missing-intelligence cases expose the uncertainty assumptions.
5. Select a gateway for its evidence, missing fields and deferral reason. Export the complete run as JSON.
6. Choose the separate 14-CVE evidence snapshot to inspect a broader score distribution. The integrated default is the expanded 14-CVE snapshot; the original nine-CVE snapshot remains available.
7. Click **Load disclosed research case** for a frozen example where nominal and robust decisions differ. Use the counterfactual panel to force a gateway, change staffing/windows, or change risk aversion and inspect the recomputed consequences.

Risk is an **uncalibrated model index**, not a hospital attack probability. An optimal result can be partial; deferred work never permits a service-capacity violation. Existing service deficits produce an explicit infeasible result.

## Teammate integration

- [API contract](nightshift/contracts/API.md), [request fixture](nightshift/contracts/examples/optimise-request.json), [computed response fixture](nightshift/contracts/examples/optimise-response.json).
- [Phase 2 integration guide](nightshift/contracts/PHASE2.md) and [new computed fixtures](nightshift/contracts/examples/phase2/), including counterfactual responses.
- [JSON schemas and OpenAPI](nightshift/contracts/schemas/).
- [Processed public intelligence CSV](nightshift/datasets/processed/vulnerabilities.csv) for the research teammate.
- [Synthetic inventory](nightshift/datasets/synthetic/demo.json); topology and CVE applicability are fictional assumptions.
- [Benchmark CSV](nightshift/results/benchmark.csv), [JSON](nightshift/results/benchmark.json), and full schedules in `nightshift/results/benchmark-schedules.json.gz` (gzip-compressed JSON).

The main-track work lives in `nightshift/engine`, `contracts`, `datasets`, `results`, and `docs`. `nightshift/demo` is the standalone Operations view. The teammate React components live in `platform/`, the active shell in `platform/src/app.js` (root frontend files are retained for compatibility), and the new catalogue investigation in `nightshift/research/`. CORS allows common local frontend origins; set `NIGHTSHIFT_CORS_ORIGINS` to a comma-separated allowlist for others.

**Updated frontend:** Read [the side1 UI replacement and verification](NIGHTSHIFT_FRONTEND_UPDATE.md). Map and Strategy now mount directly in the teammate shell; Operations and Research remain linked companion workspaces.

**Final integration:** Developer A (`origin/codex/dev-a`) and Developer B (`origin/side1`) are merged locally with engine adapters and a shared selected-plan bridge. The Research Centre analyses the teammate's separate 25-CVE catalogue; it does not replace the scheduler's 9/14-CVE snapshots. Read [final integration and running instructions](NIGHTSHIFT_COMPETITION_READINESS.md), [main submission](nightshift/docs/MAIN_CHALLENGE_SUBMISSION.md), [side-challenge drafts](nightshift/docs/SIDE_CHALLENGE_SUBMISSIONS.md), and [three-minute demo](nightshift/docs/THREE_MINUTE_DEMO.md).

To rebuild after frontend edits, run `npm.cmd ci --ignore-scripts`, `npm.cmd --prefix platform ci --ignore-scripts`, then `npm.cmd run build:app`. To refresh only genuine offline engine replays: `.\.venv\Scripts\python.exe scripts/capture_integration.py`, then rebuild. These commands do not refresh public feeds or rerun the research studies.

## Verify and reproduce

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m nightshift.engine.cli optimise --request nightshift/contracts/examples/optimise-request.json --output run.json
.\.venv\Scripts\python.exe -m nightshift.engine.cli benchmark --seeds 7 42 99
.\.venv\Scripts\python.exe -m nightshift.engine.cli contracts
```

Optional frontend interaction tests use Node.js 20.19+ or 22.12+: `npm.cmd ci --ignore-scripts`, then `npm.cmd run test:ui` (use `npm` on macOS/Linux). These run in an in-memory DOM and do not verify browser layout. Browser visual inspection was unavailable in the implementation environment.

The saved experiment ran **378 schedules across 63 configurations**, with **zero service-availability violations**. Mean paired improvement in the declared objective versus CVSS-first was **6.28%**; 54 configurations improved and nine tied. The uncertainty method improved over nominal-only optimisation in 17 cases and tied in 46. All 126 optimiser runs proved optimality for their rounded integer models. See [actual results and limitations](nightshift/results/RESULTS.md), [technical report](nightshift/docs/RESEARCH.md), [data methodology](nightshift/docs/DATA.md) and [frontend design notes](nightshift/docs/DESIGN.md).

The separate **phase 2 held-out studies** each froze 1,242 schedules before generating 1,728 synthetic evaluation worlds. Mean paired held-out exposure reduction versus CVSS was **13.37%** on the original evidence and **14.93%** on expanded evidence. The incremental reduction versus expected-risk optimisation was **0.24%** and **0.13%**, with losses retained. These are different metrics/configurations from the original 6.28% result. Read the [phase 2 handoff and conclusions](NIGHTSHIFT_PHASE2_VALIDATION.md), [original-evidence report](nightshift/results/phase2/REPORT.md) and [expanded-evidence report](nightshift/results/phase2-expanded/REPORT.md).

Reproduce phase 2 separately; each study overwrites its own saved outputs and takes several minutes:

```powershell
.\.venv\Scripts\python.exe -m nightshift.engine.cli validate --dataset original
.\.venv\Scripts\python.exe -m nightshift.engine.cli validate --dataset expanded
.\.venv\Scripts\python.exe -m nightshift.engine.cli phase2-contracts
```

Refresh public feeds explicitly, with network access:

```powershell
.\.venv\Scripts\python.exe -m nightshift.engine.cli refresh
```

Raw responses, retrieval timestamps and SHA-256 checksums are retained separately. Nine CVEs are deliberately curated; this is not an exhaustive or representative vulnerability dataset. Clinical failover, firmware compatibility, coefficients and staffing require real-world validation before operational use.
