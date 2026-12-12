# Diagnostic interface design

The main-track UI is a focused maintenance planning desk. It does not duplicate the teammates' full intelligence application. The central artifact is a real gateway maintenance timeline with a quieter baseline interval beneath each update; selecting it opens the evidence for that gateway.

I read and applied the [Anthropic frontend-design skill](https://raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/SKILL.md) on 12 December 2026. Its guidance informed a deliberate subject-specific palette, readable type hierarchy and restrained layout. No external skill was installed, and the page has no remote asset dependency.

## Design decisions

Palette: deep control-room blue `#102c3e`, ink `#17384b`, workspace `#f0f4f6`, service-blue `#216e9c`, safe-action teal `#087c78`, deferral amber `#996015`. These colours encode operational state rather than decoration. Criticality is represented by actual risk and capacity values, not an invented red/green health percentage.

System Segoe UI Variable / Segoe UI / Arial keeps the offline Windows demo readable. Quantities use tabular numerals; identifiers stay ordinary selectable text. The layout uses a fixed resource rail and flexible workspace with a broad risk plot, a dense timeline and a capacity audit. The first design pass removed a generic four-card status dashboard in favour of an aligned metric strip and actual maintenance sequence.

Native controls, visible focus, proper labels, live progress, alert errors and expandable gateway details preserve keyboard access. SVG charts use stepwise lines consistent with completion-boundary risk changes; exact values are available in an expandable table. Solid/dashed trajectories and text reinforce colour. Responsive layouts stack the rail and audit while keeping timeline cells legible through explicit scrolling. Reduced-motion preferences are respected.

Every quantitative value comes from the API or a visible arithmetic comparison of API metrics. Missing evidence remains unavailable. The interface preserves original public observations while clearly identifying synthetic stress masks used in the model. Exports contain the complete successful server request and response. Provenance and model assumptions remain inspectable without taking over the primary scheduling workflow.

## Verification boundary

JavaScript syntax and four in-memory DOM interaction tests passed, covering populated metrics, comparisons, scenario plotting, evidence navigation, filters, request fields and server error handling. The local API served the HTML, CSS and JavaScript successfully. Both the browser connector and native Brave accessibility capture failed, so screenshots, real browser layout and device-width rendering remain unverified. The experimental PNG chart was rendered and visually inspected separately.
