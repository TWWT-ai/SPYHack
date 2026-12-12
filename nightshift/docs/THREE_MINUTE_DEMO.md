# NIGHTSHIFT: three-minute main challenge demo

Use the **Operations Centre at `http://127.0.0.1:8000/operations`**. This sequence demonstrates existing backend computations. It does not require live vulnerability feeds or paid AI services.

## Prepare before presenting

From the repository root, start the local engine:

```powershell
.\.venv\Scripts\python.exe -m nightshift.engine.cli serve
```

Open `/operations`. Select **Standard shift** (`#case`, value `demo`) and **Expanded 14-CVE snapshot** (`#dataset`, value `expanded`). Set **2 engineers**, **16 slots** and **risk aversion 0.50**, then press **Calculate schedule** (`#run`). Each slot is 30 minutes; this is an eight-hour shift. Keep default seed 42 and the default risk coefficients. There should be 12 gateways and ten comparison methods.

Do this calculation before starting the clock. Leave **CVSS-first** selected in `#baseline`. Confirm the page labels the estate synthetic and distinguish the current calculation from saved research results. Rehearse the counterfactuals below on the same request; altering the dataset, staffing, horizon or research case changes the expected numbers.

## The timed sequence

| Time | Exact action | Suggested narration |
| --- | --- | --- |
| 0:00–0:20 | Open the estate section, `#estate`. Point to the dependency graph and gateway/service labels. | “This is Alder Vale, a fictional hospital trust with twelve remote-access VPN gateways. Taking one down can affect several services, so a severity ranking alone does not tell the team what to patch when.” |
| 0:20–0:40 | Open `#evidence`; inspect **Clinical A**, ID `gw-clinical-01`, through a gateway row or timeline label. | “The CVEs and cached public signals are real observations. The hospital, service importance and gateway applicability are declared simulation assumptions. Sources and missing evidence remain visible.” |
| 0:40–1:05 | Open `#schedule`. Use `#baseline` to show CVSS-first, then expected-risk optimisation. Point to the trajectory and `#timeline`. | “NIGHTSHIFT solves the whole shift subject to resource and service constraints. Compare actual schedules and exposure over time. In this particular case, expected-risk optimisation ties NIGHTSHIFT; uncertainty handling is not a universal improvement.” |
| 1:05–1:25 | Open `#audit` and show the service-capacity checks and solver certificate. | “A separate evaluator reconstructs the schedule and checks the stated capacity limits. Zero violations is conditional on this model, not proof of real hospital continuity. Optimality applies to the declared rounded planning objective.” |
| 1:25–1:55 | Open `#counterfactual`. Set `#cf-action` to `complete_earlier`, `#cf-gateway` to `gw-clinical-01` (**Clinical A**), `#cf-deadline` to **1**, then press `#cf-run`. If time permits, repeat with deadline **3**. | “Can Clinical A finish in the first half-hour? Its update takes ninety minutes, so the engine reports infeasible and claims no benefit. Finishing by slot three is feasible, but moving it first has a measurable cost elsewhere.” |
| 1:55–2:25 | Set `#cf-action` to `add_engineers`, `#cf-engineers` to **1**, then press `#cf-run`. | “Now test a different decision: one extra engineer. The engine re-optimises the same estate and reports the actual changed intervals and exposure. This is a separate alternative to the original schedule; counterfactual actions do not stack.” |
| 2:25–3:00 | Open `#research`; show the expanded study result and limitations. | “Across the expanded held-out synthetic study, mean paired modelled exposure was 14.93% lower than CVSS-first and 0.13% lower than expected-risk optimisation, with some losses. Both studies together contain 79,488 correlated policy/world evaluations and zero declared capacity violations. The contribution is evidence-backed, service-aware maintenance decisions; real NHS risk reduction remains unproven.” |

Collapse gateway evidence if it obscures the next section. Show the value returned on screen, including ties, infeasibility or an unchanged alternative. Do not substitute these rehearsal numbers for a failed calculation.

## Verified rehearsal checks

The existing Python engine was run directly with `inventory_id=demo`, `evidence_dataset=expanded`, `baseline_set=extended`, seed 42, two engineers, 16 half-hour slots and lambda 0.5. These are **current-case planning metrics**, not the held-out study averages.

| Check | Computed result |
| --- | --- |
| Initial NIGHTSHIFT solve | `OPTIMAL`, 10 completed jobs, 2 deferred, 0 availability violations |
| Expected cumulative exposure | NIGHTSHIFT **60.8683641**; CVSS-first **69.0211670** index-hours |
| Expected-risk optimiser | Same expected exposure and common objective as NIGHTSHIFT in this case |
| Clinical A update | Duration 3 slots; initial schedule slots 3–6 |
| Clinical A must complete by slot 1 | `COUNTERFACTUAL_INFEASIBLE`; no exposure delta |
| Optional: complete Clinical A by slot 3 | `OPTIMAL`; expected exposure **increases by 1.4571295**; common objective increases by **2.1339437** index-hours |
| Add one engineer to original request | `OPTIMAL`; 12 completed jobs; expected exposure **45.6826164**, change **−15.1857477**; common-objective change **−23.0385585** index-hours |
| Extra-engineer schedule | 9 gateway intervals changed in the verified run; 0 availability violations |

Equivalent optimal schedules can have different intervals. Judge feasibility and reported metrics rather than expecting a unique causal ordering. Negative alternative-minus-reference exposure deltas mean improvement. A higher completed-job count alone does not imply a better risk objective.

## Optional disclosed research case, after the pitch

Press **Load disclosed research case** (`#research-demo`). This loads the original-evidence eight-gateway case `7-8-standard-random_missing`, preserving its frozen observations. Its saved comparisons are nominal and expected-risk optimisation; use `#baseline` only for available methods. Do not describe this as the expanded 12-gateway case or apply the rehearsal numbers above.

The selection rule was the first configuration in the declared iteration order where nominal and NIGHTSHIFT schedules differed, without selecting on held-out improvement. The expanded study's separate disclosed example is `7-8-cross_linked-random_missing`, available in its saved exports. Returning to Standard shift and expanded evidence, then recalculating, restores the primary demo.

## Offline operation and fallback

With the local Python backend running, the optimiser and counterfactuals operate from cached evidence without external APIs. Confirm this by disconnecting external networking and repeating a calculation and the extra-engineer alternative before presenting.

Without the backend, run `node server.cjs` and open `http://127.0.0.1:4173`. The integrated application replays genuine expanded-evidence captures; Strategy supports exact saved staffing/lambda combinations, while Operations disables live calculations/counterfactuals. Command and Briefing follow the replayed selection. `integration/offline-default.json` contains the default case and `integration/counterfactual-replays.json` contains three recorded alternatives for inspection. These are saved computations, not fresh solves.

The older `nightshift/contracts/examples/phase2/optimise-response.json` and `counterfactual-response.json` remain available too. That older optimisation fixture uses the **original-evidence missing-intelligence case**; do not apply the expanded default rehearsal numbers to it. Saved study charts remain research artefacts. A replay must not pretend to recompute arbitrary counterfactuals.

If team integration fails, the known-working Phase 2 engine is preserved on local branch `nightshift-phase2-standalone` at `b413f8b`. Run it from a separate checkout/worktree to avoid replacing active team work. That version serves the original standalone interface at `/`; the integrated application serves Operations at `/operations`.

## Final manual rehearsal

Use a rendered browser, not only DOM tests. Check desktop and narrow layouts; navigation to each section; gateway inspection and close; baseline changes; chart labels; timeline scrolling; capacity rows; both counterfactual outcomes; preserved results after a network error; and clearly labelled saved replay when no backend is available. Reconnect the backend and verify a live calculation is distinguishable from replay. Current test counts and rendered-browser status should come from the final delivery report, not from a stale presentation script.
