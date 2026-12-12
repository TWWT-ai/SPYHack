# NIGHTSHIFT integration contract v1.0

Run `python -m uvicorn nightshift.engine.api.app:app --host 127.0.0.1 --port 8000` from the repository root. OpenAPI and interactive requests: `/docs`; JSON schemas and offline fixtures are in this directory. No credentials or remote calls are needed to serve the offline demo.

All infrastructure is fictional. CVE intelligence is cached public evidence. EPSS is a global 30-day exploitation signal, not a hospital compromise probability. Risk outputs are uncalibrated model indices.

| Endpoint | Response |
| --- | --- |
| `GET /health` | API, solver and cached-data readiness |
| `GET /api/v1/vulnerabilities` | `{schema_version, synthetic: false, vulnerabilities, sources}` |
| `GET /api/v1/assets?inventory_id=demo` | `{synthetic: true, inventory_id, gateways}` |
| `GET /api/v1/services?inventory_id=demo` | `{synthetic: true, inventory_id, services}` |
| `GET /api/v1/dependencies?inventory_id=demo` | `{synthetic: true, nodes, edges}` NetworkX dependency graph |
| `POST /api/v1/optimise` | `OptimiseResponse` below; identical inputs for all methods |
| `GET /api/v1/benchmark` | saved reproducible experiment results; no expensive computation |
| `GET /api/v1/summary` | cached intelligence and synthetic demo overview |

`OptimiseRequest` accepts `inventory_id` or a complete `inventory`, `horizon_slots` (1–96), `slot_minutes` (5–120), `engineers` (0–20), `risk_aversion` (0–5), `scenarios` (probabilities sum to one), timezone-aware `start_time`, `seed`, `solver_seconds` and `include_baselines`. Slot-based inventory durations and windows are interpreted at the request's slot length; changing slot length changes their physical duration. Invalid references, CVEs, or schemas return HTTP 422. Input bounds keep a local prototype tractable.

Response envelope: `schema_version`, `synthetic`, `generated_at`, `request`, `inventory`, `result`, `baselines`, `sources`, `assumptions`.

Each result contains `method`, `status` (`complete`, `partial`, `infeasible`, or `unknown`), `solver_status`, `scheduled_jobs`, `unscheduled_jobs`, `risks`, `risk_trajectory`, `metrics`, `validation`, `runtime_seconds`, `objective_bound`, `optimality_gap`. Each job has `gateway_id`, half-open `[start_slot,end_slot)`, all `vulnerability_ids` remediated by its bundled update, and deterministic `explanation`. Convert slots to ISO 8601 times using `request.start_time + slot * slot_minutes`. No real device operations are performed.

Each risk row has `scenario_risks`, `expected_risk`, `worst_case_risk`, `cvss_priority`, `epss_priority`, `kev_count`, `missing_fields`, `explanation`. Trajectories and evaluation metrics are calculated independently of the scheduling model. Every returned schedule includes independently checked engineering and service capacity at every slot. Infeasible initial service capacity is reported, never silently repaired.

Offline request/response examples and Pydantic-generated schemas are authoritative alongside `/openapi.json`. Local CORS defaults allow localhost ports 3000, 5173 and 8000; configure `NIGHTSHIFT_CORS_ORIGINS` with a comma-separated allowlist for another local UI.
