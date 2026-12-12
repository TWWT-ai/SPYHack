const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM, VirtualConsole } = require("jsdom");

const root = path.resolve(__dirname, "../..");
const fixture = JSON.parse(
  fs.readFileSync(
    path.join(root, "contracts/examples/optimise-response.json"),
    "utf8",
  ),
);
const vulnerabilities = JSON.parse(
  fs.readFileSync(
    path.join(root, "datasets/processed/vulnerabilities.json"),
    "utf8",
  ),
);
const html = fs.readFileSync(path.join(root, "demo/index.html"), "utf8");
const script = fs.readFileSync(path.join(root, "demo/app.js"), "utf8");
async function until(predicate) {
  for (let i = 0; i < 100; i++) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("DOM update did not complete");
}
async function boot() {
  const errors = [],
    calls = [],
    virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (e) => errors.push(e.message));
  const dom = new JSDOM(html, {
    url: "http://localhost:8000",
    runScripts: "outside-only",
    virtualConsole,
  });
  const window = dom.window;
  window.matchMedia = () => ({ matches: true });
  window.HTMLElement.prototype.scrollIntoView = function () {};
  let fail = false;
  window.fetch = async (url, options) => {
    const request = options?.body && JSON.parse(options.body);
    calls.push({ url, request });
    if (url.endsWith("summary"))
      return {
        ok: true,
        json: async () => ({ cached_cves: 9, epss_dates: ["2026-12-11"] }),
      };
    if (url.endsWith("vulnerabilities"))
      return { ok: true, json: async () => ({ vulnerabilities }) };
    if (fail)
      return {
        ok: false,
        json: async () => ({
          detail:
            "An optimisation is already running. Retry after it completes.",
        }),
      };
    return { ok: true, json: async () => structuredClone(fixture) };
  };
  window.eval(script);
  await until(() => !window.document.querySelector("#export").disabled);
  assert.deepEqual(errors, []);
  return {
    dom,
    window,
    document: window.document,
    calls,
    errors,
    failNext: () => {
      fail = true;
    },
  };
}

test("renders computed metrics, all gateways, evidence and capacity audit", async () => {
  const { dom, document, calls } = await boot();
  try {
    assert.equal(document.querySelectorAll(".timeline-row").length, 12);
    assert.equal(document.querySelectorAll(".gateway-evidence").length, 12);
    assert.match(document.querySelector("#run-status").textContent, /OPTIMAL/);
    assert.equal(document.querySelector("#violations").textContent, "0");
    assert.match(document.querySelector("#audit").textContent, /200 \/ 200/);
    assert.ok(document.querySelector("svg[role=img]"));
    assert.ok(document.querySelector("#sources a[href^=https]"));
    assert.equal(calls.at(-1).request.engineers, 2);
    assert.equal(calls.at(-1).request.include_baselines, true);
  } finally {
    dom.window.close();
  }
});

test("baseline and uncertainty selectors update the actual plot and comparison", async () => {
  const { dom, document, window } = await boot();
  try {
    const select = document.querySelector("#baseline");
    select.value = "epss";
    select.dispatchEvent(new window.Event("change"));
    assert.equal(
      document.querySelector("#baseline-label").textContent,
      "EPSS-first",
    );
    assert.match(
      document.querySelector("#comparison").textContent,
      /EPSS-first/,
    );
    const view = document.querySelector("#risk-view");
    view.value = "worst";
    view.dispatchEvent(new window.Event("change"));
    assert.match(
      document.querySelector("#chart-note").textContent,
      /does not sum/,
    );
    view.value = "missing-data-stress";
    view.dispatchEvent(new window.Event("change"));
    assert.ok(document.querySelectorAll("#chart tbody tr").length > 0);
  } finally {
    dom.window.close();
  }
});

test("timeline opens evidence and gateway/CVE search filters it", async () => {
  const { dom, document, window } = await boot();
  try {
    const button = document.querySelector(".gateway-label"),
      id = button.dataset.open;
    button.click();
    assert.ok(
      [...document.querySelectorAll(".gateway-evidence")].find(
        (e) => e.dataset.gateway === id,
      ).open,
    );
    const search = document.querySelector("#search");
    search.value = "CVE-2024-3400";
    search.dispatchEvent(new window.Event("input"));
    assert.equal(
      [...document.querySelectorAll(".gateway-evidence")].filter(
        (e) => !e.hidden,
      ).length,
      3,
    );
    search.value = "absent";
    search.dispatchEvent(new window.Event("input"));
    assert.equal(document.querySelector("#no-matches").hidden, false);
  } finally {
    dom.window.close();
  }
});

test("form sends correct contract fields and server errors preserve earlier results", async () => {
  const { dom, document, window, calls, failNext } = await boot();
  try {
    const scenario = document.querySelector("#case");
    scenario.value = "limited-engineers";
    scenario.dispatchEvent(new window.Event("change"));
    assert.equal(document.querySelector("#engineers").value, "1");
    document.querySelector("#engineers").value = "0";
    failNext();
    document
      .querySelector("#planner")
      .dispatchEvent(new window.Event("submit", { cancelable: true }));
    await until(() => !document.querySelector("#run").disabled);
    assert.equal(calls.at(-1).request.engineers, 0);
    assert.equal(calls.at(-1).request.inventory_id, "limited-engineers");
    assert.equal(document.querySelector("#error").hidden, false);
    assert.match(
      document.querySelector("#error").textContent,
      /already running/,
    );
    assert.equal(document.querySelectorAll(".timeline-row").length, 12);
  } finally {
    dom.window.close();
  }
});
