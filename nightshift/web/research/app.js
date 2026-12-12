(() => {
  "use strict";
  const DATA_URL = "/integration/teammate-research-dataset.json";
  const $ = (selector) => document.querySelector(selector);
  const svgNS = "http://www.w3.org/2000/svg";
  let catalogue = [];

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function svgElement(tag, attributes, text) {
    const node = document.createElementNS(svgNS, tag);
    Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
    if (text !== undefined) node.textContent = text;
    return node;
  }
  const score = (record) => record.cvss?.score;
  const epss = (record) => record.epss?.probability_30d;
  const known = (value) => Number.isFinite(value);
  const percent = (value) => known(value) ? `${(value * 100).toFixed(3)}%` : "Missing";
  const differingScores = (record) => new Set(
    (record.cvss?.all_v3_scores || []).map((entry) => entry.score).filter(known),
  ).size > 1;

  function safeLink(label, url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
      const link = element("a", label);
      link.href = parsed.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      return link;
    } catch {
      return null;
    }
  }

  function renderFindings(records) {
    const criticalLow = records.filter((record) => known(score(record)) && score(record) >= 9 && known(epss(record)) && epss(record) < 0.01);
    const listedLow = records.filter((record) => record.kev?.listed === true && known(epss(record)) && epss(record) < 0.01);
    const disputed = records.filter(differingScores);
    const example = (record) => `${record.cve_id}: CVSS ${score(record).toFixed(1)}, EPSS ${percent(epss(record))}`;
    const facts = [
      ["Severity and estimated threat can diverge", `${criticalLow.length} record${criticalLow.length === 1 ? " has" : "s have"} CVSS ≥ 9.0 and EPSS below 1%. ${criticalLow.length ? `${criticalLow.slice(0, 2).map(example).join("; ")}. ` : ""}These describe different properties; the threshold is descriptive, not a remediation rule.`],
      ["Low EPSS does not erase exploitation evidence", `${listedLow.length} KEV-listed record${listedLow.length === 1 ? " has" : "s have"} EPSS below 1%. ${listedLow.length ? `${listedLow.slice(0, 2).map(example).join("; ")}. ` : ""}A forward estimate and a record of known exploitation should remain visible together.`],
      ["Source disagreement remains inspectable", `${disputed.length} of ${records.length} records retain different CVSS 3.x base scores. Expand a CVE to see the selected score, scorer and alternatives. No average is substituted for the source observations.`],
    ];
    $("#findings").replaceChildren(...facts.map(([title, text], index) => {
      const card = element("article", undefined, "finding");
      card.append(element("span", `0${index + 1}`, "finding-number"), element("h3", title), element("p", text));
      return card;
    }));
  }

  function renderScatter(records) {
    const points = records.filter((record) => known(score(record)) && known(epss(record)));
    const svg = svgElement("svg", { viewBox: "0 0 860 330", role: "img", "aria-labelledby": "scatter-title scatter-description" });
    svg.append(svgElement("title", { id: "scatter-title" }, "CVSS severity and EPSS exploitation estimate"));
    svg.append(svgElement("desc", { id: "scatter-description" }, `${points.length} plotted observations. CVSS runs from 0 to 10 horizontally and EPSS from 0 to 100 percent vertically. Filled teal points are KEV-listed; outlined points are not KEV-listed. Points may overlap. The table provides every value and source.`));
    const x = (value) => 66 + value * 75;
    const y = (value) => 280 - value * 240;
    for (let tick = 0; tick <= 10; tick += 2) {
      svg.append(svgElement("line", { x1: x(tick), x2: x(tick), y1: 40, y2: 280, class: "plot-grid" }));
      svg.append(svgElement("text", { x: x(tick), y: 300, "text-anchor": "middle", class: "plot-label" }, String(tick)));
    }
    for (let tick = 0; tick <= 1; tick += 0.25) {
      svg.append(svgElement("line", { x1: 66, x2: 816, y1: y(tick), y2: y(tick), class: "plot-grid" }));
      svg.append(svgElement("text", { x: 54, y: y(tick) + 4, "text-anchor": "end", class: "plot-label" }, `${tick * 100}%`));
    }
    svg.append(svgElement("line", { x1: 66, x2: 816, y1: 280, y2: 280, class: "plot-axis" }));
    svg.append(svgElement("text", { x: 441, y: 323, "text-anchor": "middle", class: "plot-label" }, "CVSS base score"));
    svg.append(svgElement("text", { x: 66, y: 21, class: "plot-label" }, "EPSS · 30-day probability"));
    points.forEach((record) => {
      const label = `${record.cve_id}; CVSS ${score(record).toFixed(1)}; EPSS ${percent(epss(record))}; ${record.kev?.listed ? "KEV-listed" : "not KEV-listed"}`;
      const link = svgElement("a", { href: `#${record.cve_id}`, class: "plot-link", "aria-label": `Inspect ${label}`, tabindex: "0" });
      const dot = svgElement("circle", { cx: x(score(record)), cy: y(epss(record)), r: 5, class: `plot-point${record.kev?.listed ? " listed" : ""}`, "data-cve": record.cve_id });
      dot.append(svgElement("title", {}, label));
      link.append(dot);
      link.addEventListener("click", (event) => {
        event.preventDefault();
        const details = document.getElementById(record.cve_id);
        details.open = true;
        details.querySelector("summary").focus();
        details.scrollIntoView?.({ block: "center", behavior: "auto" });
      });
      svg.append(link);
    });
    $("#scatter").replaceChildren(svg);
    $("#plot-note").textContent = `${points.length} of ${records.length} filtered records plotted; ${records.length - points.length} omitted for missing scores. Points may overlap. All observations remain in the table.`;
  }

  function appendDefinition(list, title, text) {
    list.append(element("dt", title), element("dd", text || "Not recorded"));
  }
  function detailPanel(record) {
    const details = element("details");
    details.id = record.cve_id;
    details.append(element("summary", record.cve_id));
    const body = element("div", undefined, "cve-details");
    body.append(element("p", record.description));
    const definitions = element("dl");
    appendDefinition(definitions, "Inclusion", record.inclusion_reason);
    appendDefinition(definitions, "Published", record.published);
    appendDefinition(definitions, "Selected CVSS", known(score(record)) ? `${score(record).toFixed(1)} · v${record.cvss.version} · ${record.cvss.scored_by}` : "Missing");
    appendDefinition(definitions, "CVSS vector", record.cvss?.vector);
    appendDefinition(definitions, "EPSS date", record.epss?.score_date);
    appendDefinition(definitions, "KEV added", record.kev?.date_added);
    appendDefinition(definitions, "KEV due date", record.kev?.due_date ? `${record.kev.due_date} (catalogue field; not a local maintenance deadline)` : null);
    appendDefinition(definitions, "Ransomware use", record.kev?.ransomware_use || "Not recorded; no conclusion");
    appendDefinition(definitions, "Related CVEs", record.chained_with?.length ? `${record.chained_with.join(", ")} (links from saved CISA summaries; applicability requires review)` : "None recorded");
    appendDefinition(definitions, "Missing fields", record.missing?.length ? record.missing.join(", ") : "None reported by the dataset builder");
    body.append(definitions);
    if (record.kev?.summary) body.append(element("p", `CISA summary: ${record.kev.summary}`));
    if (record.cvss?.all_v3_scores?.length) {
      body.append(element("strong", "Retained CVSS 3.x scores"));
      const alternatives = element("ul", undefined, "score-alternatives");
      record.cvss.all_v3_scores.forEach((entry) => alternatives.append(element("li", `${entry.score} · v${entry.version} · ${entry.scored_by}`)));
      body.append(alternatives);
    }
    body.append(element("strong", "Sources & retrieval dates"));
    const sources = element("ul", undefined, "source-links");
    [["NVD", record.sources?.nvd], ["FIRST EPSS", record.sources?.epss], ["CISA KEV snapshot", record.sources?.kev]].forEach(([name, source]) => {
      const item = element("li");
      const link = safeLink(name, source?.url);
      item.append(link || element("span", `${name}: source URL unavailable`), document.createTextNode(` · retrieved ${source?.retrieved || "date not recorded"}`));
      sources.append(item);
    });
    (record.sources?.vendor_advisories || []).forEach((url, index) => {
      const link = safeLink(`Vendor advisory ${index + 1}`, url);
      if (link) { const item = element("li"); item.append(link); sources.append(item); }
    });
    body.append(sources);
    details.append(body);
    return details;
  }

  function renderTable(records) {
    $("#records").replaceChildren(...records.map((record) => {
      const row = element("tr");
      row.dataset.cve = record.cve_id;
      const idCell = element("td");
      idCell.append(detailPanel(record));
      const cvssCell = element("td", known(score(record)) ? score(record).toFixed(1) : "Missing", "score");
      if (differingScores(record)) cvssCell.append(element("span", "Sources differ", "cell-note"));
      const epssCell = element("td", percent(epss(record)), "score");
      const kevCell = element("td");
      const listed = record.kev?.listed === true;
      kevCell.append(element("span", listed ? "KEV-listed" : "Not KEV-listed", `kev-badge${listed ? "" : " not-listed"}`));
      if (record.kev?.date_added) kevCell.append(element("span", record.kev.date_added, "cell-note"));
      row.append(idCell, element("td", record.product_family), cvssCell, epssCell, kevCell);
      return row;
    }));
    $("#empty-state").hidden = records.length !== 0;
  }

  function filterRecords() {
    const query = $("#search").value.trim().toLowerCase();
    const kev = $("#kev-filter").value;
    const cvss = $("#cvss-filter").value;
    const threat = $("#epss-filter").value;
    const visible = catalogue.filter((record) => {
      if (query && !`${record.cve_id} ${record.product_family} ${record.description}`.toLowerCase().includes(query)) return false;
      if (kev === "yes" && record.kev?.listed !== true) return false;
      if (kev === "no" && record.kev?.listed !== false) return false;
      if (cvss === "missing" && known(score(record))) return false;
      if (cvss !== "all" && cvss !== "missing" && (!known(score(record)) || score(record) < Number(cvss))) return false;
      if (threat === "missing" && known(epss(record))) return false;
      if (threat === "low" && (!known(epss(record)) || epss(record) >= 0.01)) return false;
      if (threat === "high" && (!known(epss(record)) || epss(record) < 0.5)) return false;
      return true;
    }).sort((a, b) => (known(score(b)) ? score(b) : -1) - (known(score(a)) ? score(a) : -1) || a.cve_id.localeCompare(b.cve_id));
    $("#result-count").textContent = `${visible.length} of ${catalogue.length} records match · complete catalogue metrics above remain unchanged`;
    renderScatter(visible);
    renderTable(visible);
  }

  async function load() {
    $("#retry").hidden = true;
    $("#load-status").textContent = "Loading the saved research catalogue…";
    try {
      const response = await fetch(DATA_URL);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const snapshot = await response.json();
      if (!Array.isArray(snapshot.vulnerabilities) || !snapshot.vulnerabilities.every((record) => /^CVE-\d{4}-\d+$/.test(record.cve_id))) throw new Error("Unexpected catalogue format");
      catalogue = snapshot.vulnerabilities;
      $("#total-count").textContent = catalogue.length;
      const kevCount = catalogue.filter((record) => record.kev?.listed === true).length;
      $("#kev-count").textContent = kevCount;
      $("#not-listed-count").textContent = catalogue.filter((record) => record.kev?.listed === false).length;
      $("#missing-count").textContent = catalogue.filter((record) => !known(epss(record))).length;
      const dates = [...new Set(catalogue.map((record) => record.epss?.score_date).filter(Boolean))].sort().join(", ");
      const families = new Set(catalogue.map((record) => record.product_family)).size;
      $("#snapshot-date").textContent = `Saved ${snapshot.generated || "date not recorded"} · KEV catalogue ${snapshot.kev_catalog_version || "version not recorded"} · EPSS date${dates.includes(",") ? "s" : ""} ${dates || "not recorded"} · ${families} product families`;
      renderFindings(catalogue);
      filterRecords();
      $("#research-content").hidden = false;
      $("#load-status").textContent = "Saved public observations · no live feed or scheduling changes";
    } catch (error) {
      $("#research-content").hidden = true;
      $("#load-status").textContent = "The saved research catalogue could not be loaded. Retry or check the local server.";
      $("#retry").hidden = false;
    }
  }
  $("#filters").addEventListener("submit", (event) => event.preventDefault());
  $("#filters").addEventListener("input", filterRecords);
  $("#filters").addEventListener("change", filterRecords);
  $("#filters").addEventListener("reset", (event) => {
    event.preventDefault();
    $("#search").value = "";
    ["#kev-filter", "#cvss-filter", "#epss-filter"].forEach((selector) => { $(selector).value = "all"; });
    filterRecords();
  });
  $("#retry").addEventListener("click", load);
  load();
})();
