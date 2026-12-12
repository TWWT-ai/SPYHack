# NIGHTSHIFT analyst app

```
npm install
npm run dev        # http://localhost:5173
npm test
npm run build      # then: npm run preview. Works offline.
```

**The plans shown today are samples.** `mock/` is a placeholder that stands in for the engine. The app never imports
it, calculates no risk itself, and shows a "Sample plans" notice while that data is in use.

## Main developer: connecting the engine

Either route works. Nothing else in the app changes.

1. **Live:** `VITE_API_URL=http://localhost:8000 npm run dev`. In PowerShell: `$env:VITE_API_URL='http://localhost:8000'; npm run dev`. `/api` is forwarded
   to that address, so CORS isn't needed. For a built app, host `dist/` from the backend.
2. **Saved for the offline demo:** `npm run capture -- http://localhost:8000` replaces `public/data/` with your real
   answers for 1 to 4 engineers and risk aversion 0, 0.5, 1 and 2.

Set `"source": "engine"` in your response and the sample notice disappears. `src/types.ts` holds every shape, and
`public/data/` has a full example of each. If your names differ, map them in `src/api.ts`.

| Route | Returns |
|---|---|
| `GET /api/v1/assets` | `Asset[]` |
| `GET /api/v1/services` | `Service[]` |
| `GET /api/v1/dependencies` | `{ gateway, service }[]` |
| `GET /api/v1/vulnerabilities` | `Vulnerability[]`, same records as `datasets/vpn_vulnerabilities.json` |
| `POST /api/v1/optimise` | `OptimiseResponse` |

In `OptimiseResponse` the top-level `jobs`, `unscheduled`, `trajectory` and `validation` belong to NIGHTSHIFT. Each
baseline has its own in `comparisons[]`. Use `validation: null` for a plan you have not checked and `reason: null`
where you have no explanation. The app then says so. `GET /summary` and `/benchmark` are not used: the
first plan comes from `/optimise` with the default settings.

The Command Room's overall hospital risk stays blank until you send `risk_measure: { value, label, definition }`.

## How the two halves fit together

```
store.ts (one response, method and scenario)
   |-- TacticalMap.tsx, StrategyRoom.tsx      Developer B, React
   `-- briefing.ts -> selectPlan() -> app.js  Developer A: bunker, navigation, Command Room, Archive, Briefing Office
```

- `index.html` and `src/app.js` own the page and the routes. `src/stations.tsx` mounts the map and the planning board.
- `src/briefing.ts` is the single normalisation layer the handoff asks for. It renames fields, maps `unscheduled` to
  `deferred`, and carries the method, scenario, validation, evidence and assumptions.
- `window.NIGHTSHIFT.selectPlan(plan)`, `getSelectedPlan()`, `getData()` and the `nightshift:plan-selected` event work
  as Developer A defined them. Plans are no longer kept in `localStorage`, so an old plan can't reappear.
- "Compare with" never changes the selected plan.
- Priority actions are the five gateways with the highest backend risk index, with the backend's own explanations.
- `#/map/GW-02` opens the map on that gateway.
- `src/shell.css` styles Developer A's pages and stops at `.station`. `src/styles.css` applies only inside it.

## Still to agree

- The overall hospital risk measure and its definition.
- Names for the risk bands. The map shows number ranges only (`BANDS` in `src/TacticalMap.tsx`).
- The final response field names, once the engine's own examples are shared.
