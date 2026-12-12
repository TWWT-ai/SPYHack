# NIGHTSHIFT: updated teammate frontend

12 December 2026. Implemented on `main-challenge`, incorporating `origin/side1` through `ebe0a529` (Updated UI). The active frontend now uses that branch's combined shell and original camouflage, metal and paper textures.

## What changed

- `/` and `/platform/` serve the built teammate application. The bunker, Command Room, Intelligence Archive and Briefing Office use its shell; Tactical Map and Strategy Room mount directly as React views through `platform/src/stations.tsx`.
- Operations and Research remain available from the shared navigation and their direct URLs. Their existing controls and evidence views use companion styling with the same local paper/metal artwork and fonts.
- The active shell is `platform/src/app.js`, with `shell.css`, `styles.css` and `texture.css`. The older root frontend files remain for compatibility and their existing regression checks; the main page no longer loads that shell.
- Production assets use absolute `/platform/` paths, so textures, fonts and replay data resolve when the Vite entry is served at `/`. Development proxies forward API and companion-workspace requests to the local Python engine by default.
- The build replaces only the verified generated `nightshift/web/platform` directory to avoid retaining obsolete bundles. WebP responses have explicit MIME handling on both servers, including Windows installations without a registered WebP MIME type. Wheel package data includes the new companion assets.

## Engine integration retained

The teammate's visual implementation is connected to the existing real engine adapters, rather than its older placeholder API contract. All eleven methods, real scenario identifiers, exact saved-request matching, unknown KEV, missing evidence, independent capacity checks and raw solver status remain available.

`store.getSelection()` supplies the canonical raw response, evidence, selected method/scenario and live/saved provenance. `briefing.js` uses the existing `adaptCommandData` source adapter, so Command and Briefing display the selected policy's actual exposure and schedule. A comparison overlay does not select that comparison. The source banner updates without remounting a React station.

Operations can import a whole engine selection through a validated handoff. Messages must come from the current iframe and the same origin. Invalid methods/scenarios leave the last valid selection intact. A selection imported during initial loading also protects against a stale load response or error replacing it.

The 25-CVE Research Centre catalogue remains separate from the 9/14-CVE scheduling evidence. This update changes no saved experiments, source snapshots, risk formula, optimisation objective or clinical assumptions.

## Run

From `SPYHack/`:

```powershell
.\.venv\Scripts\python.exe -m nightshift.engine.cli serve
```

Open **http://127.0.0.1:8000** and hard-refresh an existing tab. The server was restarted for this update. Saved replay is also running at **http://127.0.0.1:4173**; start it with `node server.cjs` when needed.

For source development, run `npm.cmd --prefix platform run dev` and open `http://localhost:5173/platform/`. The default backend is `http://127.0.0.1:8000`; `VITE_API_URL` can override it. Rebuild packaged assets with `npm.cmd run build:app`.

## Verification

- Production TypeScript/Vite build passed.
- **49 relevant tests passed:** 24 platform tests (including four unified-shell workflows), nine Operations tests, eight legacy shell/source-adapter checks, five Research tests and three backend integration checks.
- Workflow tests use genuine engine captures and cover selected policy/scenario, comparison isolation, staffing changes, unmatched saved requests, source freshness, safe evidence links and validated iframe messages.
- HTTP checks passed on both ports for 30 public asset/workspace URLs per server, including local fonts and all referenced WebP textures. Private repository paths and old mock replay URLs return 404. The static server does not expose a live optimisation endpoint.
- A live expanded-evidence default calculation returned `OPTIMAL`, with 12 gateways, 10 scheduled jobs, ten comparison methods and a valid independent capacity check.

Rendered layout and print output were **not visually verified**: the browser access host remained unavailable. DOM tests and HTTP checks do not establish a visual pass. The complete backend research suite was not rerun for this UI change; the relevant integration tests were run.

The merge is local. No remote branch, deployment or competition submission was changed.
