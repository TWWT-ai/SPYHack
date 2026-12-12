# NIGHTSHIFT: Tactical Map and Strategy Room

Developer B's two views for Intelligence Evolved. The hospital is fictional. The CVE data is real and comes from
[`../datasets`](../datasets/README.md).

```
npm install
npm run dev        # http://localhost:5173/#/tactical-map and #/strategy-room
npm test
npm run build      # dist/ works offline from any static server
```

**The plans shown today are samples.** `mock/` is a placeholder that stands in for the engine. The app never imports
it, calculates no risk itself, and shows a "Sample plans" notice while that data is in use.

## Main developer: connecting the engine

Either route works. Nothing else in the app changes.

1. **Live:** `VITE_API_URL=http://localhost:8000 npm run dev`. Allow this origin through CORS.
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
where you have no explanation. The app then says so. `GET /benchmark` is not used: the first plan comes from
`/optimise` with the default settings.

## Developer A: mounting the views and reading the selected plan

Call `start()` from `src/store.ts` once, then render `<TacticalMap />` and `<StrategyRoom />`. `src/App.tsx` is only a
thin frame for running them alone. Replace it with the bunker and global navigation.

The selected plan is shared in two ways, so it also works if your views aren't in React:

```js
const { response, method, scenario } = JSON.parse(localStorage.getItem("nightshift:selected-plan"));
window.addEventListener("nightshift:plan", (e) => render(e.detail)); // same shape, on every change
```

If `method` is `"nightshift"`, read the plan from the top level of `response`. Otherwise use the entry in
`response.comparisons` with that `method`. Changing "Compare with" never changes the selected plan.

## Still to agree

- Names for the risk bands. The map shows number ranges only (`BANDS` in `src/TacticalMap.tsx`).
- The final response field names, once the engine's own examples are shared.
