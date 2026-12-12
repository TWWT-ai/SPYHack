const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM, VirtualConsole } = require("jsdom");

const root = path.resolve(__dirname, "../../..");
const dataset = JSON.parse(fs.readFileSync(path.join(root, "integration/teammate-research-dataset.json"), "utf8"));
const html = fs.readFileSync(path.join(root, "nightshift/research/index.html"), "utf8");
const script = fs.readFileSync(path.join(root, "nightshift/research/app.js"), "utf8");
async function until(predicate) {
  for (let step = 0; step < 100; step++) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error("Research UI did not settle");
}
async function boot(options = {}) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (error) => errors.push(error.message));
  const dom = new JSDOM(html, { url: "http://localhost:8000/research-centre", runScripts: "outside-only", virtualConsole });
  const { window } = dom;
  const document = window.document;
  const calls = [];
  window.HTMLElement.prototype.scrollIntoView = function () {};
  window.fetch = async (url) => {
    calls.push(url);
    if (options.failFirst && calls.length === 1) return { ok: false, status: 503 };
    return { ok: true, json: async () => structuredClone(options.data || dataset) };
  };
  window.eval(script);
  await until(() => !document.querySelector("#research-content").hidden || !document.querySelector("#retry").hidden);
  assert.deepEqual(errors, []);
  const input = (id, value) => {
    document.querySelector(id).value = value;
    document.querySelector(id).dispatchEvent(new window.Event("input", { bubbles: true }));
  };
  return { dom, window, document, calls, input };
}

test("renders actual saved catalogue, computed findings and one SVG point per complete record", async () => {
  const { dom, document, calls } = await boot();
  try {
    assert.deepEqual(calls, ["/integration/teammate-research-dataset.json"]);
    assert.equal(document.querySelector("#total-count").textContent, "25");
    assert.equal(document.querySelector("#kev-count").textContent, "19");
    assert.equal(document.querySelector("#not-listed-count").textContent, "6");
    assert.equal(document.querySelector("#missing-count").textContent, "0");
    assert.equal(document.querySelectorAll("#records > tr").length, dataset.vulnerabilities.length);
    assert.equal(document.querySelectorAll(".plot-point").length, 25);
    assert.equal(document.querySelectorAll(".plot-point.listed").length, 19);
    assert.match(document.querySelector("#snapshot-date").textContent, /2026-12-11.*7 product families/);
    assert.match(document.querySelector("#findings").textContent, /CVE-2025-40600: CVSS 9\.8, EPSS 0\.981%/);
    assert.match(document.querySelector("#findings").textContent, /CVE-2026-111357: CVSS 7\.0, EPSS 0\.997%/);
    assert.match(document.querySelector("#findings").textContent, /5 of 25 records/);
    assert.match(document.querySelector("svg desc").textContent, /Points may overlap/);
    assert.match(document.querySelector(".scope-note").textContent, /separate from.*9-CVE.*14-CVE/s);
  } finally { dom.window.close(); }
});

test("combines search, KEV and score filters and clears them without changing catalogue metrics", async () => {
  const { dom, document, input } = await boot();
  try {
    input("#kev-filter", "no");
    assert.equal(document.querySelectorAll("#records > tr").length, 6);
    input("#cvss-filter", "9");
    input("#epss-filter", "low");
    assert.equal(document.querySelectorAll("#records > tr").length, 1);
    assert.equal(document.querySelector("#records > tr").dataset.cve, "CVE-2025-40600");
    assert.equal(document.querySelectorAll(".plot-point").length, 1);
    input("#search", "Fortinet");
    assert.equal(document.querySelectorAll("#records > tr").length, 0);
    assert.equal(document.querySelector("#empty-state").hidden, false);
    document.querySelector("#reset").click();
    assert.equal(document.querySelectorAll("#records > tr").length, 25);
    assert.equal(document.querySelector("#total-count").textContent, "25");
    input("#search", "  globalprotect ");
    assert.equal(document.querySelectorAll("#records > tr").length, 3);
    assert.match(document.querySelector("#result-count").textContent, /^3 of 25/);
  } finally { dom.window.close(); }
});

test("retains score alternatives, dates and source provenance and navigates plot to details", async () => {
  const { dom, document, window } = await boot();
  try {
    const details = document.getElementById("CVE-2023-20269");
    assert.match(details.textContent, /9\.1 · v3\.1 · NVD/);
    assert.match(details.querySelector(".score-alternatives").textContent, /5 · v3\.1/);
    assert.match(details.querySelector(".score-alternatives").textContent, /9\.1 · v3\.1/);
    assert.match(details.textContent, /retrieved 2026-12-12/);
    assert.match(details.textContent, /Flaw in the remote access VPN feature/);
    for (const link of document.querySelectorAll(".source-links a")) {
      assert.match(link.href, /^https?:\/\//);
      assert.equal(link.target, "_blank");
      assert.match(link.rel, /noopener/);
    }
    const point = document.querySelector('.plot-point[data-cve="CVE-2023-20269"]');
    point.parentElement.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    assert.equal(details.open, true);
    assert.equal(document.activeElement, details.querySelector("summary"));
    assert.equal(document.querySelector(".action-link").getAttribute("target"), "_top");
  } finally { dom.window.close(); }
});

test("missing observations remain missing and unsafe source text cannot create executable markup", async () => {
  const data = structuredClone(dataset);
  const modified = data.vulnerabilities[0];
  modified.cvss = null;
  modified.epss = null;
  modified.sources.nvd.url = "javascript:alert(1)";
  modified.description = '<img src=x onerror="alert(1)">';
  const { dom, document, input } = await boot({ data });
  try {
    assert.equal(document.querySelector("#missing-count").textContent, "1");
    assert.equal(document.querySelectorAll(".plot-point").length, 24);
    assert.equal(document.querySelectorAll("img").length, 0);
    assert.equal(document.querySelectorAll('a[href^="javascript:"]').length, 0);
    assert.match(document.getElementById(modified.cve_id).textContent, /<img src=x/);
    input("#cvss-filter", "missing");
    input("#epss-filter", "missing");
    assert.equal(document.querySelectorAll("#records > tr").length, 1);
    const cells = document.querySelector("#records > tr").children;
    assert.equal(cells[2].textContent, "Missing");
    assert.equal(cells[3].textContent, "Missing");
    assert.match(document.querySelector("#plot-note").textContent, /1 omitted for missing scores/);
  } finally { dom.window.close(); }
});

test("failed dataset loading is visible and retry restores the saved catalogue", async () => {
  const { dom, document, calls } = await boot({ failFirst: true });
  try {
    assert.match(document.querySelector("#load-status").textContent, /could not be loaded/);
    assert.equal(document.querySelector("#research-content").hidden, true);
    document.querySelector("#retry").click();
    await until(() => !document.querySelector("#research-content").hidden);
    assert.equal(calls.length, 2);
    assert.equal(document.querySelectorAll("#records > tr").length, 25);
  } finally { dom.window.close(); }
});
