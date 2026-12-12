"use strict";
(() => {
  const $ = (id) => document.getElementById(id);
  const state = {
    response: null,
    vulnerabilities: [],
    baseline: "cvss",
    view: "expected",
    evidenceDataset: "original",
    studyCaseId: null,
    mode: "live",
  };
  if (new URLSearchParams(location.search).has("embed"))
    document.body.classList.add("embedded");
  const labels = {
    cvss: "CVSS-first",
    epss: "EPSS-first",
    kev: "KEV-first",
    random: "Seeded random",
    nominal: "Nominal optimiser",
    nominal_greedy: "Nominal-risk greedy",
    risk_per_duration: "Risk per duration",
    expected: "Scenario expectation only",
    no_clinical: "Without clinical weighting",
    no_kev: "Without KEV weighting",
  };
  const number = (v, digits = 2) =>
    v == null
      ? "Unavailable"
      : Number(v).toLocaleString("en-GB", { maximumFractionDigits: digits });
  const esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const sourceLink = (s) => {
    try {
      const u = new URL(s.url);
      return ["https:", "http:"].includes(u.protocol)
        ? `<a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${esc(s.name)} ↗</a>`
        : esc(s.name);
    } catch {
      return esc(s.name);
    }
  };
  const baseline = () =>
    state.response.baselines.find((b) => b.method === state.baseline);
  const time = (slot) =>
    new Date(
      new Date(state.response.request.start_time).getTime() +
        slot * state.response.request.slot_minutes * 60000,
    ).toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    });
  async function api(path, options) {
    const response = await fetch(`/api/v1/${path}`, options);
    const body = await response.json();
    if (!response.ok)
      throw new Error(
        Array.isArray(body.detail)
          ? body.detail.map((e) => `${e.loc.join(".")}: ${e.msg}`).join("\n")
          : body.detail || `Request failed (${response.status})`,
      );
    return body;
  }
  function publishSelection() {
    if (window.parent === window || !state.response) return;
    window.parent.postMessage(
      {
        type: "nightshift:engine-selection",
        response: state.response,
        vulnerabilities: state.vulnerabilities,
        method: "nightshift",
        scenario: "nominal",
        source: state.mode,
      },
      location.origin,
    );
  }
  function showSource() {
    const saved = state.mode === "saved";
    $("result-source").className = `result-source${saved ? " saved" : ""}`;
    $("result-source").textContent = saved
      ? `Saved computed replay · ${state.response.generated_at}. These are genuine engine outputs. Live recalculation needs the local Python engine.`
      : `Engine-computed schedule · ${state.response.generated_at}. Cached public evidence; synthetic hospital, capacity and staffing assumptions.`;
    $("run").disabled = saved;
    $("cf-run").disabled = saved;
  }
  function syncControls() {
    const request = state.response.request;
    $("case").value = request.inventory_id;
    $("dataset").value = request.evidence_dataset || "original";
    $("engineers").value = request.engineers;
    $("horizon").value = request.horizon_slots;
    $("aversion").value = request.risk_aversion;
    $("aversion-value").textContent = Number(request.risk_aversion).toFixed(2);
    state.evidenceDataset = request.evidence_dataset || "original";
    state.studyCaseId = request.study_case_id || null;
  }
  function renderEstate() {
    const inventory = state.response.inventory;
    const height = Math.max(320, inventory.gateways.length * 43 + 45);
    const y = new Map(inventory.gateways.map((g, i) => [g.id, 35 + i * 43]));
    const sy = new Map(
      inventory.services.map((s, i) => [
        s.id,
        40 + (i * (height - 90)) / Math.max(1, inventory.services.length - 1),
      ]),
    );
    const edges = inventory.services
      .flatMap((s) =>
        s.gateway_ids.map(
          (id) =>
            `<path class="graph-edge" d="M310 ${y.get(id)} C430 ${y.get(id)},430 ${sy.get(s.id)},550 ${sy.get(s.id)}"/>`,
        ),
      )
      .join("");
    $("dependency-graph").innerHTML =
      `<div class="graph-scroll"><svg viewBox="0 0 900 ${height}" role="img" aria-labelledby="estate-title estate-note"><title>Actual gateway-to-service dependencies in the fictional inventory</title>${edges}${inventory.gateways.map((g) => `<g class="graph-gateway" tabindex="0" role="button" data-gateway="${esc(g.id)}" aria-label="Inspect ${esc(g.name)}"><rect class="graph-node" x="5" y="${y.get(g.id) - 17}" width="305" height="34" rx="3"/><text x="16" y="${y.get(g.id) + 4}">${esc(g.name)} · ${g.capacity} capacity</text></g>`).join("")}${inventory.services.map((s) => `<g><rect class="graph-service" x="550" y="${sy.get(s.id) - 20}" width="345" height="40" rx="3"/><text x="561" y="${sy.get(s.id) - 2}">${esc(s.name)}</text><text x="561" y="${sy.get(s.id) + 13}">Requires ${s.minimum_capacity} synthetic capacity units</text></g>`).join("")}</svg></div><details><summary>Read the exact dependency list</summary><table><thead><tr><th>Service</th><th>Supporting gateways</th><th>Minimum capacity</th></tr></thead><tbody>${inventory.services.map((s) => `<tr><td>${esc(s.name)}</td><td>${s.gateway_ids.map(esc).join(", ")}</td><td>${s.minimum_capacity}</td></tr>`).join("")}</tbody></table></details>`;
    $("dependency-graph")
      .querySelectorAll("[data-gateway]")
      .forEach((node) => {
        const select = () => selectEvidence(node.dataset.gateway);
        node.addEventListener("click", select);
        node.addEventListener("keydown", (event) => {
          if (["Enter", " "].includes(event.key)) {
            event.preventDefault();
            select();
          }
        });
      });
  }
  async function loadStudies() {
    try {
      const studies = await Promise.all(
        ["phase2", "phase2-expanded"].map(async (name) => {
          const response = await fetch(`/exports/${name}/study.json`);
          if (!response.ok) throw new Error("Saved study exports unavailable");
          const data = await response.json();
          if (!data.summary?.paired_effects)
            throw new Error("Saved study has an unexpected format");
          return data;
        }),
      );
      const original = studies[0].summary,
        expanded = studies[1].summary;
      $("research-results").innerHTML =
        `<div class="research-summary"><p><strong>Dependency-aware scheduling is the main contribution.</strong> Worst-case risk aversion added a small, conditional benefit over expected-risk optimisation. All losses remain in the exported results.</p><div class="research-counts"><span><strong>${number(original.frozen_schedule_count + expanded.frozen_schedule_count, 0)}</strong>frozen schedules</span><span><strong>${number(original.heldout_world_count + expanded.heldout_world_count, 0)}</strong>synthetic held-out worlds</span><span><strong>${number(original.evaluation_row_count + expanded.evaluation_row_count, 0)}</strong>correlated policy/world evaluations</span></div><div class="table-wrap"><table><caption>Expanded evidence study: 54 configurations, lower exposure favours NIGHTSHIFT</caption><thead><tr><th>Comparator</th><th>Mean paired exposure reduction</th><th>Wins / ties / losses</th></tr></thead><tbody>${expanded.paired_effects.map((row) => `<tr><td>${esc(labels[row.comparator])}</td><td>${number(row.mean_paired_exposure_reduction_pct, 4)}%</td><td>${row.wins} / ${row.ties} / ${row.losses}</td></tr>`).join("")}</tbody></table></div><p>${number(original.availability_violations + expanded.availability_violations)} violations of the specified capacity constraints across both studies. These correlated synthetic evaluations are not independent population samples and do not measure actual NHS risk reduction. The 95th percentile and maximum describe finite simulated worlds.</p><figure><img src="/exports/phase2-expanded/paired-baselines.svg" alt="Distribution of paired exposure reductions across all 54 expanded-study configurations. Exact means and win/tie/loss counts appear in the table above." loading="lazy"/><figcaption>All configurations, including losses. Positive reduction favours NIGHTSHIFT.</figcaption></figure><p><a href="/exports/phase2-expanded/REPORT.md">Expanded study report</a> · <a href="/exports/phase2-expanded/heldout.csv">Full per-world CSV</a> · <a href="/exports/phase2/REPORT.md">Original evidence study</a> · <a href="/#/research" target="_top">Explore the separate 25-CVE Research Centre</a></p></div>`;
    } catch (error) {
      $("research-results").innerHTML =
        `<p class="empty">${esc(error.message)}. The current maintenance result remains available.</p>`;
    }
  }
  function selectEvidence(id) {
    $("search").value = "";
    filterEvidence();
    const target = [...document.querySelectorAll(".gateway-evidence")].find(
      (e) => e.dataset.gateway === id,
    );
    if (target) {
      target.open = true;
      target.querySelector("summary").focus({ preventScroll: true });
      target.scrollIntoView({
        block: "center",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    }
  }
  function renderMetrics() {
    const r = state.response.result,
      m = r.metrics,
      b = baseline().metrics;
    $("risk").textContent = number(m.cumulative_risk);
    $("worst").textContent = number(m.worst_case_cumulative_risk);
    $("jobs").textContent = `${m.completed_jobs} / ${m.deferred_jobs}`;
    $("violations").textContent = m.availability_violations;
    const delta = b.cumulative_risk
      ? ((b.cumulative_risk - m.cumulative_risk) / b.cumulative_risk) * 100
      : null;
    $("improvement").textContent =
      delta == null
        ? "Model index-hours"
        : `${number(Math.abs(delta))}% ${delta >= 0 ? "less" : "more"} than ${labels[state.baseline]}`;
    $("improvement").className = delta >= 0 ? "positive" : "";
    $("validated").textContent = r.validation.valid
      ? "All capacity checks passed"
      : "Review initial service deficits";
    $("comparison").innerHTML =
      [r, baseline()]
        .map(
          (x) =>
            `<div class="compare-line"><span>${x.method === "nightshift" ? "NIGHTSHIFT" : esc(labels[x.method])}</span><strong>${number(x.metrics.objective)}</strong></div>`,
        )
        .join("") +
      `<div class="compare-line"><span>Risk aversion λ</span><strong>${number(state.response.request.risk_aversion)}</strong></div>`;
  }
  function riskValue(row) {
    return state.view === "expected"
      ? row.expected_risk
      : state.view === "worst"
        ? row.worst_case_risk
        : row.scenario_risks[state.view];
  }
  function renderChart() {
    const main = state.response.result.risk_trajectory,
      comparison = baseline().risk_trajectory;
    const w = 1000,
      h = 220,
      left = 53,
      right = 22,
      top = 15,
      bottom = 36;
    const high = Math.max(1, ...[...main, ...comparison].map(riskValue)) * 1.06,
      horizon = state.response.request.horizon_slots;
    const x = (slot) => left + (slot / horizon) * (w - left - right),
      y = (value) => top + (1 - value / high) * (h - top - bottom);
    const path = (rows) =>
      rows
        .map(
          (p, i) =>
            `${i ? `H${x(p.slot)}V${y(riskValue(p))}` : `M${x(p.slot)},${y(riskValue(p))}`}`,
        )
        .join(" ");
    const ticks = new Set([0, horizon]);
    for (let s = 0; s <= horizon; s += Math.max(1, Math.ceil(horizon / 8)))
      ticks.add(s);
    const grid = Array.from({ length: 5 }, (_, i) => {
      const v = (high * i) / 4;
      return `<line x1="${left}" x2="${w - right}" y1="${y(v)}" y2="${y(v)}" stroke="#e5edf1"/><text x="${left - 12}" y="${y(v) + 4}" text-anchor="end">${number(v, 1)}</text>`;
    }).join("");
    const tickLabels = [...ticks]
      .sort((a, b) => a - b)
      .map(
        (s) =>
          `<text x="${x(s)}" y="${h - 14}" text-anchor="middle">${time(s)}</text>`,
      )
      .join("");
    $("chart").innerHTML =
      `<svg viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="chart-title chart-description"><title id="chart-title">Remaining risk over the maintenance shift</title><desc id="chart-description">Stepwise model risk, NIGHTSHIFT compared with ${esc(labels[state.baseline])}. Vertical axis is model risk index. Horizontal axis is UTC time. Exact values follow in the accessible data table.</desc>${grid}${tickLabels}<path d="${path(main)} L${x(horizon)},${y(0)} L${x(0)},${y(0)} Z" fill="#e9f5f3" opacity="0.8"/><path d="${path(comparison)}" fill="none" stroke="#8299aa" stroke-width="2" stroke-dasharray="6 4"/><path d="${path(main)}" fill="none" stroke="#087c78" stroke-width="2.8" stroke-linejoin="round"/>${main.map((p) => `<circle cx="${x(p.slot)}" cy="${y(riskValue(p))}" r="2.5" fill="white" stroke="#087c78" stroke-width="1.5"><title>${time(p.slot)} UTC: ${number(riskValue(p))}</title></circle>`).join("")}</svg><details class="sr-table"><summary>View exact trajectory values</summary><div class="table-wrap"><table><thead><tr><th>UTC</th><th>NIGHTSHIFT</th><th>${esc(labels[state.baseline])}</th></tr></thead><tbody>${main.map((p, i) => `<tr><td>${time(p.slot)}</td><td>${number(riskValue(p))}</td><td>${number(riskValue(comparison[i]))}</td></tr>`).join("")}</tbody></table></div></details>`;
    $("baseline-label").textContent = labels[state.baseline];
    $("chart-note").textContent =
      state.view === "worst"
        ? "This plot shows the worst scenario at each slot. The objective uses the maximum whole-scenario cumulative total; it does not sum these slot-wise maxima."
        : "Times are UTC. Exposure is counted until each update completes. Cumulative exposure is the area under this stepwise trajectory, in model index-hours.";
  }
  function renderTimeline() {
    const r = state.response.result,
      b = baseline(),
      inv = state.response.inventory,
      horizon = state.response.request.horizon_slots;
    const jobs = new Map(r.scheduled_jobs.map((j) => [j.gateway_id, j])),
      other = new Map(b.scheduled_jobs.map((j) => [j.gateway_id, j]));
    const gateways = [...inv.gateways].sort(
      (a, b) =>
        (jobs.get(a.id)?.start_slot ?? 999) -
          (jobs.get(b.id)?.start_slot ?? 999) || a.id.localeCompare(b.id),
    );
    const step = Math.max(1, Math.ceil(horizon / 8)),
      ticks = new Set([0, horizon]);
    for (let s = 0; s <= horizon; s += step) ticks.add(s);
    const bar = (j, isBaseline) =>
      !j
        ? ""
        : `<button class="bar ${isBaseline ? "baseline-bar" : ""}" data-open="${esc(j.gateway_id)}" style="left:${(j.start_slot / horizon) * 100}%;width:${((j.end_slot - j.start_slot) / horizon) * 100}%" title="${isBaseline ? esc(labels[state.baseline]) : "NIGHTSHIFT"}: ${time(j.start_slot)}–${time(j.end_slot)} UTC" aria-label="Inspect ${esc(j.gateway_id)}, ${isBaseline ? "baseline" : "NIGHTSHIFT"} update slots ${j.start_slot} to ${j.end_slot}">${isBaseline ? "" : `${time(j.start_slot)}–${time(j.end_slot)}`}</button>`;
    $("timeline").innerHTML =
      `<div class="timeline-inner"><div class="timeline-head"><span>Gateway / group</span><div class="time-axis">${[
        ...ticks,
      ]
        .sort((a, b) => a - b)
        .map(
          (s) =>
            `<span class="tick" style="left:${(s / horizon) * 100}%">${time(s)}</span>`,
        )
        .join(
          "",
        )}</div></div>${gateways.map((g) => `<div class="timeline-row"><button class="gateway-label" data-open="${esc(g.id)}"><strong>${esc(g.name)}</strong><small>${esc(g.redundancy_group)} · ${g.patch_duration_slots * state.response.request.slot_minutes} min</small></button><div class="lane" style="--grid-width:${(step / horizon) * 100}%">${bar(jobs.get(g.id), false) || '<span class="deferred">Deferred</span>'}${bar(other.get(g.id), true)}</div></div>`).join("")}</div>`;
    $("timeline")
      .querySelectorAll("[data-open]")
      .forEach((button) =>
        button.addEventListener("click", () =>
          selectEvidence(button.dataset.open),
        ),
      );
    $("timeline-note").textContent =
      `Times UTC, update end exclusive. ${r.scheduled_jobs.length} NIGHTSHIFT updates / ${b.scheduled_jobs.length} ${labels[state.baseline]} updates. Select a gateway for evidence.`;
  }
  function renderAudit() {
    const result = state.response.result,
      rows = result.validation.availability;
    $("audit-badge").textContent = result.validation.valid
      ? "Validated"
      : "Initial deficit";
    $("audit-badge").className =
      `badge${result.validation.valid ? "" : " invalid"}`;
    $("audit").innerHTML =
      `<div class="table-wrap"><table><thead><tr><th>Clinical service</th><th class="numeric">Min / required</th><th>Check</th></tr></thead><tbody>${state.response.inventory.services
        .map((s) => {
          const capacity = Math.min(
            ...rows
              .filter((r) => r.service_id === s.id)
              .map((r) => r.available_capacity),
          );
          return `<tr><td class="service-name">${esc(s.name)}</td><td class="numeric">${capacity} / ${s.minimum_capacity}</td><td class="${capacity >= s.minimum_capacity ? "pass" : "fail"}">${capacity >= s.minimum_capacity ? "Pass" : "Deficit"}</td></tr>`;
        })
        .join("")}</tbody></table></div>${
        result.validation.violations.length
          ? `<ul class="violation-list">${result.validation.violations
              .slice(0, 10)
              .map((v) => `<li>${esc(v)}</li>`)
              .join("")}</ul>`
          : ""
      }`;
  }
  function renderEvidence() {
    const r = state.response.result,
      inv = state.response.inventory,
      vulnerabilities = new Map(
        state.vulnerabilities.map((v) => [v.cve_id, v]),
      );
    $("evidence").innerHTML = inv.gateways
      .map((g) => {
        const risk = r.risks.find((x) => x.gateway_id === g.id),
          job = r.scheduled_jobs.find((x) => x.gateway_id === g.id),
          deferred = r.unscheduled_jobs.find((x) => x.gateway_id === g.id);
        const summary = job
          ? `${time(job.start_slot)}–${time(job.end_slot)} UTC`
          : "Deferred";
        return `<details class="gateway-evidence" data-gateway="${esc(g.id)}" data-search="${esc(`${g.id} ${g.name} ${g.product} ${g.vulnerability_ids.join(" ")}`.toLowerCase())}"><summary><strong>${esc(g.name)}</strong><span class="evidence-product">${esc(g.product)}</span><span class="risk-pill">Risk ${number(risk.expected_risk)}</span><span class="decision ${job ? "" : "decision-deferred"}">${summary}</span></summary><div class="evidence-body"><div><h3>${esc(g.id)}</h3><p class="reason ${job ? "" : "unscheduled"}">${esc(job?.explanation || deferred?.reason)}</p><h3>Evidence & assumptions</h3><ul>${risk.explanation.map((e) => `<li>${esc(e)}</li>`).join("")}</ul><h3>Uncertainty scenarios</h3><table class="scenario-table"><thead><tr><th>Scenario</th><th class="numeric">Risk index</th></tr></thead><tbody>${Object.entries(
          risk.scenario_risks,
        )
          .map(
            ([name, value]) =>
              `<tr><td>${esc(name)}</td><td class="numeric">${number(value)}</td></tr>`,
          )
          .join(
            "",
          )}</tbody></table><p><strong>Missing or conflicting evidence:</strong> ${esc(risk.missing_fields.join(", ") || "None flagged")}</p></div><div><h3>Bundled vulnerability evidence</h3>${g.vulnerability_ids
          .map((id) => {
            const v = vulnerabilities.get(id);
            return `<article class="vulnerability"><h4>${esc(id)}</h4><div class="vuln-facts"><span>CVSS ${v.cvss_score ?? "missing"} (v${esc(v.cvss_version || "?")})</span><span>EPSS ${v.epss_probability == null ? "missing" : number(v.epss_probability * 100, 3) + "%"}</span><span>KEV ${v.kev === true ? "listed" : v.kev === false ? "not listed" : "unknown"}</span></div><p>${esc(v.description)}</p><p>CVSS source: ${esc(v.cvss_source || "unavailable")}. EPSS date: ${esc(v.epss_date || "unavailable")}. Ransomware association: ${esc(v.ransomware)}.</p><p>${esc(v.inclusion_reason)}</p><div class="source-links">${v.sources.map(sourceLink).join("")}</div></article>`;
          })
          .join(
            "",
          )}<p>Public observations above remain intact. The selected stress case can mask inputs used by the model; the assumptions and risk explanation show those changes.</p></div></div></details>`;
      })
      .join("");
    filterEvidence();
  }
  function filterEvidence() {
    const query = $("search").value.trim().toLowerCase();
    let count = 0;
    document.querySelectorAll(".gateway-evidence").forEach((row) => {
      row.hidden = !row.dataset.search.includes(query);
      if (!row.hidden) count++;
    });
    $("no-matches").hidden = count > 0;
  }
  function render() {
    const response = state.response;
    if (!response.baselines.some((b) => b.method === state.baseline))
      state.baseline = response.baselines[0].method;
    $("baseline").innerHTML = response.baselines
      .map((b) => `<option value="${b.method}">${labels[b.method]}</option>`)
      .join("");
    $("baseline").value = state.baseline;
    $("baseline").disabled = false;
    $("risk-view").innerHTML =
      '<option value="expected">Expected risk</option><option value="worst">Worst scenario at each slot</option>' +
      response.request.scenarios
        .map((s) => `<option value="${esc(s.id)}">${esc(s.id)}</option>`)
        .join("");
    $("risk-view").value = state.view;
    renderMetrics();
    renderChart();
    renderTimeline();
    renderAudit();
    renderEvidence();
    renderEstate();
    const unique = new Map(response.sources.map((s) => [s.url, s]));
    $("sources").innerHTML = [...unique.values()]
      .map(
        (s) =>
          `<li>${sourceLink(s)}<br>Retrieved ${esc(new Date(s.retrieved_at).toISOString())}</li>`,
      )
      .join("");
    $("assumptions").innerHTML = response.assumptions
      .map((a) => `<li>${esc(a)}</li>`)
      .join("");
    $("trust-name").innerHTML =
      `${esc(response.inventory.name)} <span>Fictional infrastructure</span>`;
    $("cf-gateway").innerHTML = response.inventory.gateways
      .map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`)
      .join("");
    $("cf-gateway").value =
      response.result.unscheduled_jobs[0]?.gateway_id ||
      response.inventory.gateways[0].id;
    $("cf-gateway").disabled = false;
    $("cf-run").disabled = false;
    $("counterfactual-result").textContent =
      "Test an alternative to this schedule. Results will show feasibility, exposure changes and moved updates.";
    const certificate = response.result.certificate;
    $("certificate").innerHTML = certificate
      ? `<p>Planning objective: ${esc(certificate.objective_type)}. Integer-model incumbent and bound below use the same objective and units.</p><div class="table-wrap"><table><thead><tr><th>Certificate quantity</th><th>Value</th></tr></thead><tbody><tr><td>Integer incumbent</td><td>${esc(certificate.integer_incumbent)}</td></tr><tr><td>Integer best bound</td><td>${esc(certificate.integer_best_bound)}</td></tr><tr><td>Integer relative gap</td><td>${number(certificate.integer_relative_gap * 100)}%</td></tr><tr><td>Rounded primary objective / bound (index-hours)</td><td>${number(certificate.primary_index_hours, 6)} / ${number(certificate.primary_bound_index_hours, 6)}</td></tr><tr><td>Unrounded common evaluation objective</td><td>${number(response.result.metrics.objective, 6)}</td></tr></tbody></table></div><p>${esc(certificate.note)}</p>`
      : "<p>This older fixture has no explicit integer certificate. Its metrics remain inspectable.</p>";
  }
  async function run(event) {
    event?.preventDefault();
    if (!$("planner").reportValidity()) return;
    $("error").hidden = true;
    $("run").disabled = true;
    $("run").textContent = "Calculating…";
    $("metrics").setAttribute("aria-busy", "true");
    $("run-status").textContent = "Calculating schedule";
    $("run-detail").textContent =
      "Evaluating uncertainty and clinical capacity constraints";
    try {
      const request = {
        ...(state.response?.request || {}),
        inventory_id: $("case").value,
        engineers: Number($("engineers").value),
        horizon_slots: Number($("horizon").value),
        risk_aversion: Number($("aversion").value),
        include_baselines: true,
        baseline_set: "extended",
        evidence_dataset: $("dataset").value,
        study_case_id: state.studyCaseId,
      };
      let nextVulnerabilities = state.vulnerabilities;
      if (state.evidenceDataset !== request.evidence_dataset) {
        const records = await api(
          `vulnerabilities?dataset=${request.evidence_dataset}`,
        );
        nextVulnerabilities = records.vulnerabilities;
      }
      state.response = await api("optimise", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      state.vulnerabilities = nextVulnerabilities;
      state.evidenceDataset = request.evidence_dataset;
      state.mode = "live";
      $("data-count").textContent =
        `${state.vulnerabilities.length} curated CVEs`;
      render();
      showSource();
      publishSelection();
      const result = state.response.result;
      $("run-status").textContent =
        `${result.status === "complete" ? "Complete schedule" : result.status === "partial" ? "Partial schedule" : "Initial state infeasible"} / ${result.solver_status}`;
      $("run-status").className =
        `status${result.status === "partial" ? " warning" : result.status === "infeasible" ? " error" : ""}`;
      $("run-detail").textContent =
        `${request.engineers} engineers · ${(request.horizon_slots * request.slot_minutes) / 60} hours · ${number(result.runtime_seconds, 3)}s solver · integer-model gap ${result.optimality_gap == null ? "unavailable" : number(result.optimality_gap * 100) + "%"}`;
      $("export").disabled = false;
      $("connection").textContent = "Offline intelligence cache ready";
      $("live").textContent =
        `Schedule calculated: ${result.metrics.completed_jobs} updates, ${result.metrics.deferred_jobs} deferred, ${result.metrics.availability_violations} service violations.`;
    } catch (error) {
      $("error").textContent = error.message;
      $("error").hidden = false;
      $("run-status").textContent = "Calculation failed";
      $("run-status").className = "status error";
      $("run-detail").textContent = state.response
        ? "Previous successful results remain visible"
        : "Review the error and retry";
    } finally {
      $("run").disabled = false;
      $("run").innerHTML =
        'Calculate schedule <span aria-hidden="true">↗</span>';
      $("metrics").setAttribute("aria-busy", "false");
    }
  }
  $("planner").addEventListener("submit", run);
  $("aversion").addEventListener("input", () => {
    $("aversion-value").textContent = Number($("aversion").value).toFixed(2);
  });
  $("case").addEventListener("change", () => {
    state.studyCaseId = null;
    $("engineers").value = $("case").value === "limited-engineers" ? 1 : 2;
  });
  $("dataset").addEventListener("change", () => {
    state.studyCaseId = null;
  });
  $("counterfactual-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!state.response || !$("counterfactual-form").reportValidity()) return;
    $("cf-run").disabled = true;
    $("counterfactual-result").textContent =
      "Solving the alternative under hard capacity constraints…";
    try {
      const query = {
        request: { ...state.response.request, include_baselines: false },
        action: $("cf-action").value,
        gateway_id: $("cf-gateway").value,
        complete_by_slot: Number($("cf-deadline").value),
        additional_engineers: Number($("cf-engineers").value),
        additional_window_slots: Number($("cf-windows").value),
        alternative_risk_aversion: Number($("cf-aversion").value),
      };
      const result = await api("counterfactual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(query),
      });
      if (!result.comparison.alternative_feasible) {
        $("counterfactual-result").textContent =
          `Alternative status: ${result.alternative.status} (${result.alternative.solver_status}). No exposure improvement is claimed for an infeasible or unknown alternative.`;
      } else if (!result.comparison.deltas) {
        $("counterfactual-result").textContent =
          "The alternative is feasible, but the reference has no feasible result for an exposure comparison. Inspect both solver statuses through the API.";
      } else {
        const change = result.comparison.deltas;
        $("counterfactual-result").innerHTML =
          `<p><strong>Alternative is feasible.</strong> Common-objective change: ${number(change.objective, 4)} index-hours; expected exposure change: ${number(change.cumulative_risk, 4)}. Negative means lower exposure. ${result.comparison.changed_jobs.length} gateway intervals changed.</p><dl class="counterfactual-metrics"><div><dt>Expected exposure</dt><dd>${number(result.reference.metrics.cumulative_risk, 4)} → ${number(result.comparison.common_alternative_metrics.cumulative_risk, 4)} index-hours</dd></div><div><dt>Completed updates</dt><dd>${result.reference.metrics.completed_jobs} → ${result.alternative.metrics.completed_jobs}</dd></div><div><dt>Capacity violations</dt><dd>${result.reference.metrics.availability_violations} → ${result.alternative.metrics.availability_violations}</dd></div></dl><div class="table-wrap"><table><thead><tr><th>Gateway</th><th>Before slots</th><th>After slots</th></tr></thead><tbody>${result.comparison.changed_jobs.map((j) => `<tr><td>${esc(j.gateway_id)}</td><td>${j.before ? esc(j.before.join("–")) : "Deferred"}</td><td>${j.after ? esc(j.after.join("–")) : "Deferred"}</td></tr>`).join("")}</tbody></table></div><p>Solver: ${esc(result.alternative.solver_status)}. ${result.binding_constraints.alternative.engineering.length} tight engineering slots and ${result.binding_constraints.alternative.services.length} tight service-capacity rows. Tightness does not establish a unique cause. Both outcomes are evaluated using original risk aversion ${number(result.comparison.common_evaluation_risk_aversion)}.</p>`;
      }
    } catch (error) {
      $("counterfactual-result").textContent = error.message;
    } finally {
      $("cf-run").disabled = false;
    }
  });
  $("research-demo").addEventListener("click", async () => {
    $("research-demo").disabled = true;
    try {
      const records = await api("vulnerabilities");
      state.vulnerabilities = records.vulnerabilities;
      state.evidenceDataset = "original";
      $("dataset").value = "original";
      state.response = await api("research-demo");
      state.baseline = "nominal";
      state.studyCaseId = "disclosed";
      $("case").value = state.response.request.inventory_id;
      $("engineers").value = state.response.request.engineers;
      $("horizon").value = state.response.request.horizon_slots;
      $("aversion").value = state.response.request.risk_aversion;
      $("aversion-value").textContent = Number(
        state.response.request.risk_aversion,
      ).toFixed(2);
      $("error").hidden = true;
      render();
      $("run-status").textContent = "Disclosed frozen research case";
      $("run-detail").textContent =
        "Selected for different nominal and robust decisions, without a held-out improvement criterion.";
      $("data-count").textContent = "9 curated CVEs";
      $("export").disabled = false;
      state.mode = "live";
      showSource();
      publishSelection();
    } catch (error) {
      $("error").textContent = error.message;
      $("error").hidden = false;
    } finally {
      $("research-demo").disabled = false;
    }
  });
  $("baseline").addEventListener("change", () => {
    state.baseline = $("baseline").value;
    renderMetrics();
    renderChart();
    renderTimeline();
  });
  $("risk-view").addEventListener("change", () => {
    state.view = $("risk-view").value;
    renderChart();
  });
  $("search").addEventListener("input", filterEvidence);
  $("export").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state.response, null, 2)], {
        type: "application/json",
      }),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = "nightshift-run.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  async function boot() {
    let inherited;
    try {
      if (window.parent !== window)
        inherited = window.parent.NIGHTSHIFT?.getSelection?.();
    } catch {
      /* different origin */
    }
    if (inherited?.response?.result && inherited?.vulnerabilities?.length) {
      state.response = inherited.response;
      state.vulnerabilities = inherited.vulnerabilities;
      state.mode = inherited.source;
      syncControls();
      render();
      showSource();
      publishSelection();
      $("data-count").textContent =
        `${state.vulnerabilities.length} curated CVEs`;
      $("score-date").textContent = [
        ...new Set(
          state.vulnerabilities.map((v) => v.epss_date).filter(Boolean),
        ),
      ].join(", ");
      $("run-status").textContent =
        `Shared engine result / ${state.response.result.solver_status}`;
      $("run-detail").textContent =
        "NIGHTSHIFT recommendation; comparison selection is an overlay only.";
      $("export").disabled = false;
      $("metrics").setAttribute("aria-busy", "false");
      return;
    }
    try {
      const [summary, records] = await Promise.all([
        api("summary"),
        api("vulnerabilities"),
      ]);
      state.vulnerabilities = records.vulnerabilities;
      $("data-count").textContent = `${summary.cached_cves} curated CVEs`;
      $("score-date").textContent = summary.epss_dates.join(", ");
      await run();
      if (!state.response) throw new Error("The initial calculation failed");
    } catch {
      const response = await fetch("/integration/offline-default.json");
      if (!response.ok)
        throw new Error(
          "Both the local engine and saved computed replay are unavailable",
        );
      const saved = await response.json();
      if (!saved.response?.result || !saved.vulnerabilities?.length)
        throw new Error("Saved replay has an unexpected format");
      state.response = saved.response;
      state.vulnerabilities = saved.vulnerabilities;
      state.mode = "saved";
      syncControls();
      render();
      showSource();
      publishSelection();
      $("data-count").textContent =
        `${state.vulnerabilities.length} curated CVEs`;
      $("score-date").textContent = [
        ...new Set(
          state.vulnerabilities.map((v) => v.epss_date).filter(Boolean),
        ),
      ].join(", ");
      $("run-status").textContent = "Saved computed replay";
      $("run-detail").textContent =
        "Live optimisation and counterfactual controls require the Python engine.";
      $("research-demo").disabled = true;
      $("error").hidden = true;
      $("export").disabled = false;
      $("metrics").setAttribute("aria-busy", "false");
    }
  }
  boot().catch((error) => {
    $("error").textContent =
      `Unable to load cached intelligence: ${error.message}. Start the local NIGHTSHIFT server and reload.`;
    $("error").hidden = false;
  });
  loadStudies();
})();
