# NIGHTSHIFT: Tactical Map and Strategy Room

Developer B's existing React views now consume the actual main-challenge FastAPI contract through `src/engine.ts`. Their visual style is retained and isolated in an iframe within Developer A's shared application. The estate is synthetic; public vulnerability observations are cached real records.

```powershell
npm.cmd ci
npm.cmd run dev
npm.cmd test
npm.cmd run build
```

Standalone development: `http://localhost:5173/#/tactical-map` and `#/strategy-room`. Live requests use the current origin by default. For a separate API host, set `VITE_API_URL=http://127.0.0.1:8000` before starting/building Vite; the backend must allow that origin. The integrated parent serves the built application with the local backend and provides navigation, so the iframe hides its duplicate header.

## Actual engine adapter

`POST /api/v1/optimise` receives `start_time`, `horizon_slots`, scenario objects, `baseline_set: "extended"` and `evidence_dataset: "expanded"`. The default is the genuine 12-gateway Alder Vale case, two engineers, sixteen half-hour slots and lambda 0.5. What-if runs preserve the currently selected raw request, changing only engineers and risk aversion. They never load illustrative plans before a live solve.

`GET /api/v1/vulnerabilities?dataset=expanded` returns `{vulnerabilities: [...]}`, not an array. The adapter uses the optimisation response's `inventory` as authority: the standalone asset/service endpoints expose the original factory inventory and must not replace expanded or disclosed-case assignments.

All eleven actual method IDs are supported. View aliases `cvss_first`, `epss_first`, `kev_first` map to backend `cvss`, `epss`, `kev`; remaining IDs are unchanged. `higher-risk` maps to `high_risk`, and `missing-data-stress` to `missing_data`, retaining original IDs in `scenario_ids`. Arbitrary other scenario IDs are preserved. `planFor` throws if the requested method is absent instead of displaying a different plan.

Times are UTC: `request.start_time + slot * slot_minutes`. Per-scenario cumulative exposure comes directly from returned metrics, and residual risk from the final trajectory point. There is no risk formula in this UI. Raw solver status and unmodified response remain available. Multiple windows, initial availability and patch release are shown. Missing firmware versions are labelled unsupplied; KEV distinguishes listed, not listed and unknown. Capacity units are synthetic, not session measurements. Map bands 0/2/4/6+ are display ranges of the backend risk index, not validated risk classes.

Adapted responses retain:

- `engine_response`: the unmodified actual API response;
- `evidence`: raw vulnerability records;
- `connection_mode`: `live` or `saved`;
- `scenario_ids`: view-alias to original-ID mapping.

## Shared selection bridge

At startup, a same-origin iframe first reads `window.parent.NIGHTSHIFT.getSelection()`. The canonical shape is `{response, vulnerabilities, method, scenario, source}`, using raw response and backend IDs. Otherwise it loads the default case.

When the selected engine response, method or scenario changes, the iframe posts:

```javascript
window.parent.postMessage({
  type: "nightshift:engine-selection",
  response: rawResponse,
  vulnerabilities: rawEvidence,
  method: backendMethodId,
  scenario: backendScenarioId,
  source: "live" // or "saved"
}, window.location.origin);
```

Changing the comparison overlay does not publish a new selected plan. The old `nightshift:selected-plan` adapted localStorage key is retired and cleared rather than loaded. The parent is responsible for checking message origin/source and retaining its canonical selection for other application views.

## Genuine offline replay

Core engine calculations work offline while the local Python backend is running. If the initial connection is unavailable, the interface uses `/integration/offline-default.json` (`{response,vulnerabilities}`) or actual captured `public/data/engine-runs.json` plus `engine-vulnerabilities.json`. It displays **Saved computed replay**. Subsequent what-if actions replay only an exactly matching saved raw request; unsupported settings produce a visible error and preserve the previous board. A live calculation error does not silently switch to replay.

Capture from a running real backend:

```powershell
npm.cmd run capture -- http://127.0.0.1:8000
```

This saves sixteen actual responses covering engineers 1/2/3/4 and lambda 0/0.5/1/2. Omitting the URL fails. It writes only `engine-runs.json` and `engine-vulnerabilities.json`; legacy illustrative `runs.json`, inventory sample files and `mock/` remain solely for their existing tests and are never production runtime sources. Rebuild after capturing to include these files in `dist/`.

Tests cover the retained illustrative planner separately and the actual adapter/API/selection behavior against genuine core fixtures. A passing DOM or unit test is not rendered browser verification; rehearse the built parent/iframe navigation, map, timeline and failure/replay modes in a real browser.
