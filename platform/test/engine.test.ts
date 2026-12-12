import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { adaptResponse, adaptVulnerability, inventoryFromResponse, methodToEngine, scenarioFromEngine, slotTime, type EngineResponse, type EngineVulnerability } from "../src/engine.ts";
import { GatewayCard } from "../src/GatewayCard.tsx";
import { allPlans, planFor } from "../src/plans.ts";

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const raw: EngineResponse = read("../../nightshift/contracts/examples/phase2/optimise-response.json");
const evidence: EngineVulnerability[] = read("../../nightshift/datasets/processed/vulnerabilities.json");
const json = (value: unknown) => new Response(JSON.stringify(value), { headers: { "Content-Type": "application/json" } });
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe("actual engine contract adapter", () => {
  it("maps all eleven methods, actual scenario IDs and UTC slots without replacing source values", () => {
    const adapted = adaptResponse(raw, evidence, "live");
    expect(adapted.engine_response).toBe(raw);
    expect(adapted.evidence).toBe(evidence);
    expect(allPlans(adapted)).toHaveLength(11);
    for (const p of allPlans(adapted)) expect(methodToEngine(p.method)).toBe(p.backend_method);
    expect(adapted.scenario_ids).toEqual({ nominal: "nominal", high_risk: "higher-risk", missing_data: "missing-data-stress" });
    expect(scenarioFromEngine("high-risk-stress")).toBe("high_risk");
    expect(adapted.cumulative_risk.high_risk).toBe(raw.result.metrics.scenario_cumulative_risk["higher-risk"]);
    expect(adapted.residual_risk.missing_data).toBe(raw.result.risk_trajectory.at(-1)!.scenario_risks["missing-data-stress"]);
    const job = raw.result.scheduled_jobs[0];
    expect(adapted.jobs[0].start).toBe(slotTime(raw.request, job.start_slot));
    expect(slotTime({ ...raw.request, start_time: "2026-12-12T23:30:00Z" }, 3)).toBe("2026-12-13T01:00:00.000Z");
  });
  it("uses response inventory for assignments, all windows, availability and release; never invents versions", () => {
    const custom = structuredClone(raw);
    custom.inventory.name = "Distinct frozen estate";
    custom.inventory.gateways[0].maintenance_windows = [{ start: 1, end: 4 }, { start: 8, end: 12 }];
    custom.inventory.gateways[0].initially_available = false;
    custom.inventory.gateways[0].patch_available_slot = 2;
    const inv = inventoryFromResponse(adaptResponse(custom, evidence, "saved"));
    expect(inv.name).toBe("Distinct frozen estate");
    expect(inv.assets[0].cve_ids).toEqual(custom.inventory.gateways[0].vulnerability_ids);
    expect(inv.assets[0].windows).toHaveLength(2);
    expect(inv.assets[0].initially_available).toBe(false);
    expect(inv.assets[0].patch_available_at).toBe(slotTime(custom.request, 2));
    expect(inv.assets[0].software_version).toBe("Version not supplied");
    expect(inv.dependencies).toHaveLength(custom.inventory.services.reduce((n, s) => n + s.gateway_ids.length, 0));
  });
  it("preserves tri-state KEV and shows Unknown instead of Not listed", () => {
    const records = evidence.map((v) => ({ ...v, kev: null }));
    expect(adaptVulnerability(records[0]).kev.listed).toBeNull();
    const adapted = adaptResponse(raw, records, "live");
    const html = renderToStaticMarkup(createElement(GatewayCard, { id: raw.inventory.gateways[0].id, inv: inventoryFromResponse(adapted), res: adapted, method: "nightshift" }));
    expect(html).toContain("Unknown");
    expect(html).not.toContain("Not listed");
    expect(html).toContain("synthetic capacity units");
    expect(html).not.toContain("sessions");
  });
  it("retains unknown status and refuses absent comparison methods", () => {
    const changed = structuredClone(raw);
    changed.result.status = "unknown";
    changed.baselines = [];
    const adapted = adaptResponse(changed, evidence, "live");
    expect(adapted.status).toBe("unknown");
    expect(() => planFor(adapted, "cvss_first")).toThrow("no cvss_first plan");
  });
  it("uses independently validated minimum capacity rows rather than a UI capacity formula", () => {
    const adapted = adaptResponse(raw, evidence, "live");
    for (const check of adapted.validation!.services) {
      const rows = raw.result.validation.availability.filter((r) => r.service_id === check.service_id);
      expect(check.lowest_available).toBe(Math.min(...rows.map((r) => r.available_capacity)));
    }
  });
});

describe("live connection and genuine saved replay", () => {
  it("matches every captured expanded what-if to the same full default request", async () => {
    const runs: EngineResponse[] = read("../public/data/engine-runs.json");
    const captured: EngineVulnerability[] = read("../public/data/engine-vulnerabilities.json");
    const fallback = read("../../integration/offline-default.json");
    const api = await import("../src/api.ts");
    expect(runs).toHaveLength(16);
    expect(captured).toHaveLength(14);
    for (const run of runs) {
      expect(api.sameRequest({ ...fallback.response.request, engineers: run.request.engineers, risk_aversion: run.request.risk_aversion }, run.request)).toBe(true);
      const adapted = adaptResponse(run, captured, "saved");
      expect(inventoryFromResponse(adapted).assets).toHaveLength(12);
      expect(allPlans(adapted)).toHaveLength(11);
    }
  });
  it("sends the actual request and reads a GET wrapper without touching mock or saved runs", async () => {
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/optimise")) {
        const request = JSON.parse(String(init?.body));
        expect(request.start_time).toBeTruthy();
        expect(request.horizon_slots).toBe(16);
        expect(request.scenarios[0]).toHaveProperty("probability");
        expect(request.baseline_set).toBe("extended");
        expect(request.evidence_dataset).toBe("expanded");
        return json(raw);
      }
      expect(url).toContain("vulnerabilities?dataset=");
      return json({ vulnerabilities: evidence });
    });
    vi.stubGlobal("fetch", fetcher);
    const api = await import("../src/api.ts");
    const result = await api.loadDefault();
    expect(result.connection_mode).toBe("live");
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls.some(([u]) => u.includes("runs.json"))).toBe(false);
  });
  it("labels initial replay and only replays an exactly matching full request", async () => {
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith("/optimise")) throw new TypeError("offline");
      if (url.endsWith("offline-default.json")) return json({ response: raw, vulnerabilities: evidence });
      if (url.endsWith("engine-runs.json")) return json([raw]);
      throw new Error(`Unexpected request ${url}`);
    });
    vi.stubGlobal("fetch", fetcher);
    const api = await import("../src/api.ts");
    const result = await api.loadDefault();
    expect(result.connection_mode).toBe("saved");
    expect((await api.optimise({ engineers: raw.request.engineers, risk_aversion: raw.request.risk_aversion }, result)).engine_response).toEqual(raw);
    await expect(api.optimise({ engineers: 4, risk_aversion: raw.request.risk_aversion }, result)).rejects.toThrow("exactly matches");
    const altered = { ...raw.request, horizon_slots: raw.request.horizon_slots + 1 };
    expect(api.sameRequest(raw.request, altered)).toBe(false);
  });
  it("does not convert a live 422 calculation error into offline replay", async () => {
    const fetcher = vi.fn(async () => new Response("invalid", { status: 422 }));
    vi.stubGlobal("fetch", fetcher);
    const api = await import("../src/api.ts");
    await expect(api.loadDefault()).rejects.toThrow("422");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe("canonical parent bridge", () => {
  it("reuses the parent's raw selection and publishes selected IDs, never the comparison overlay", async () => {
    const postMessage = vi.fn();
    const origin = "http://127.0.0.1:8000";
    const parent = { location: { origin }, postMessage, NIGHTSHIFT: { getSelection: () => ({ response: raw, vulnerabilities: evidence, method: "cvss", scenario: "higher-risk", source: "saved" }) } };
    vi.stubGlobal("window", { location: { origin }, parent, dispatchEvent: vi.fn() });
    vi.stubGlobal("localStorage", { removeItem: vi.fn() });
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const store = await import("../src/store.ts");
    await store.start();
    expect(fetcher).not.toHaveBeenCalled();
    expect(store.getState().method).toBe("cvss_first");
    expect(store.getState().scenario).toBe("high_risk");
    expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: "nightshift:engine-selection", response: raw, method: "cvss", scenario: "higher-risk", source: "saved" }), origin);
    const calls = postMessage.mock.calls.length;
    store.set({ compare: "epss_first" });
    expect(postMessage).toHaveBeenCalledTimes(calls);
    store.set({ method: "expected" });
    expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ method: "expected" }), origin);
  });
});
