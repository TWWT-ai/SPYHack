# Phase 2 integration: additive contract

The original nine-CVE cache, 378-row experiment and original offline response fixture are retained. Existing `/api/v1/optimise` requests still default to the five original comparison methods.

New optional request fields:

- `baseline_set: "extended"` adds `nominal_greedy`, `risk_per_duration`, `expected`, `no_clinical`, and `no_kev`. The original method IDs are unchanged.
- `risk_model` configures `base_weight`, `epss_weight`, `kev_weight` (sum to one), `severity_exponent`, `clinical_weight`, `exposure_exponent`, and `aggregation` (`max` or `capped_sum`). Defaults reproduce the original numerical model.
- `evidence_dataset: "expanded"` uses the separate 14-record snapshot and deterministic product-specific synthetic assignments. The default is `"original"`. `GET /api/v1/vulnerabilities?dataset=expanded` returns that snapshot. Use the optimisation response's `inventory` as the authority for topology and assignments; the existing assets/services/dependencies endpoints retain their original factory behaviour.
- `study_case_id: "disclosed"` recalculates the saved original-evidence research example using its frozen inventory and masked decision observations. It cannot be combined with a custom inventory or expanded evidence. `GET /api/v1/research-demo` provides the correctly populated request and computed results; retain its request fields when recalculating. Its saved comparison subset may be smaller than a freshly calculated extended comparison set.

Each result optionally includes `certificate`. Its integer incumbent and bound refer to the **same** lexicographic CP-SAT objective. The primary incumbent/bound pair excludes the deferred-job tie-break; the scaled pair is explicitly a rounded planning objective. `metrics.objective` remains the unrounded common evaluation objective and must not be compared directly to an integer-model bound. `planning_risks` exposes the different planning scores used in feature ablations. All methods still use common full-model evaluation metrics.

`POST /api/v1/counterfactual` accepts `{request: OptimiseRequest, action, ...}`. Actions: `force_gateway` with `gateway_id`; `complete_earlier` with `gateway_id` and `complete_by_slot`; `add_engineers` with `additional_engineers`; `extend_windows` with `additional_window_slots`; `change_aversion` with `alternative_risk_aversion`. Responses include reference and alternative requests/inventories/results, common-objective deltas, changed jobs and tight constraint rows. Tightness is not labelled unique causation. An infeasible/unknown alternative has no invented exposure delta. No infrastructure is modified.

`GET /api/v1/validation-study` serves the saved phase-2 experiment separately from `/benchmark`. It returns 404 until the study is generated. This preserves the original benchmark's meaning and row count.

Both studies are also available as static exports: `/exports/phase2/study.json` and `/exports/phase2-expanded/study.json`. Their neighbouring `configuration-metrics.csv`, `heldout.csv`, `sensitivity.csv`, `demonstration.json`, charts and `REPORT.md` are directly downloadable. `heldout.csv` has one row per configuration/policy/world. The independent comparison unit is the configuration, not each world row. The expanded demonstration is an offline export; the research-demo API button uses the original study.

Example request for all ten comparisons:

```json
{"baseline_set":"extended","evidence_dataset":"expanded","include_baselines":true,"risk_aversion":0.5}
```

Example read-only alternative:

```json
{"request":{"baseline_set":"extended"},"action":"force_gateway","gateway_id":"gw-operations-03"}
```

Keep the previous result visible for HTTP 422 (invalid input), 429 (another calculation is running), or a network error. A successful HTTP response can still contain `status: "infeasible"` or `"unknown"`; check those fields before describing an alternative as actionable. `comparison.deltas` is deliberately absent when an alternative cannot be assessed. Feasible alternatives use delta = alternative minus reference, so negative exposure deltas are improvements. Inspect `certificate` independently for both solves; a validated feasible result may still have an optimality gap.

Run `nightshift phase2-contracts` to regenerate additive schemas and new computed fixtures under `contracts/examples/phase2/`. Teammates may use those offline files without running a solver. No changes to teammate application files are required.

Local startup from the repository root: `.\.venv\Scripts\python.exe -m nightshift.engine.cli serve`. API: `http://127.0.0.1:8000/docs`. UI source remains a diagnostic view under `nightshift/demo`; integrate the API/fixtures into the team's interface. This branch has not been pushed or merged into teammate work.
