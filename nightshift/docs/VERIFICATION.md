# Executed verification

The backend suite passed 49 tests, covering data joins and incomplete feeds, cache integrity, uncertainty and CVSS conflict treatment, duplicated references, hard scheduling constraints, independent validator rejection of unsafe schedules, solver fallback, exhaustive small-instance optimum comparisons, offline API operation, CORS and contract fixtures.

Four JavaScript interaction tests passed in jsdom: computed metrics/capacity rows, baseline and scenario selectors, timeline evidence navigation and search, and correct request fields with recoverable error display. JavaScript syntax checking also passed.

The reproducible experiment executed 378 schedules across 63 fully crossed configurations; each schedule has independent per-slot validation and exported metrics. All 126 CP-SAT runs proved integer-model optimality. The standalone experimental chart was rendered and visually inspected. The Python dependency check found no broken requirements, and the wheel built successfully with demo files, cached data, contracts and benchmark exports present.

The local server answered `/health` and served the demo assets. A real browser screenshot review could not be completed: the browser host was unavailable and native Brave accessibility capture failed twice. Layout, mobile rendering and visual keyboard focus remain unverified. The jsdom checks do not substitute for browser layout testing.

The only test warning was an upstream Starlette deprecation notice about using its TestClient with httpx. All tests passed. Runtime comparisons depend on the machine and solver limits; fixed inputs and single-worker search do not guarantee identical time-limited incumbents on all machines.
