import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assets, dependencies, services } from "../mock/inventory.ts";
import { optimise, SCENARIOS, validate } from "../mock/planner.ts";
import { ringLayout } from "../src/mapLayout.ts";
import { ENGINEERS, RISK_AVERSION } from "../src/options.ts";
import { allPlans, diffPlans, planFor, span } from "../src/plans.ts";
import type { OptimiseResponse, Settings } from "../src/types.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const vulnerabilities = read("../../datasets/vpn_vulnerabilities.json").vulnerabilities;
const world = { assets, services, dependencies, vulnerabilities };
const runs: OptimiseResponse[] = read("../public/data/runs.json");
const settings = (engineers: number): Settings => ({ ...runs[0].settings, engineers, scenarios: SCENARIOS });

describe("saved runs", () => {
  it("cover every what-if combination on the board", () => {
    for (const e of ENGINEERS) for (const r of RISK_AVERSION)
      expect(runs.filter((x) => x.settings.engineers === e && x.settings.risk_aversion === r)).toHaveLength(1);
  });
  it("account for every gateway exactly once in every plan", () => {
    const all = read("../public/data/assets.json").map((a: { id: string }) => a.id).sort();
    for (const run of runs) for (const p of allPlans(run))
      expect([...p.jobs, ...p.unscheduled].map((x) => x.gateway_id).sort()).toEqual(all);
  });
  it("use identical settings for all methods and include a deferral reason", () => {
    for (const run of runs) {
      expect(allPlans(run).map((p) => p.method)).toEqual(["nightshift", "cvss_first", "epss_first", "kev_first"]);
      for (const p of allPlans(run)) for (const u of p.unscheduled) expect(u.reason).toBeTruthy();
    }
  });
});

describe("fixture inventory", () => {
  it("only references known CVEs, gateways and services, with matching product families", () => {
    for (const a of assets) for (const c of a.cve_ids)
      expect(vulnerabilities.find((v: { cve_id: string }) => v.cve_id === c)?.product_family).toBe(a.product_family);
    for (const d of dependencies) {
      expect(assets.some((a) => a.id === d.gateway)).toBe(true);
      expect(services.some((s) => s.id === d.service)).toBe(true);
    }
  });
});

describe("stand-in check", () => {
  const good = optimise(settings(2), world);
  it("passes valid plans and catches bad ones", () => {
    expect(good.validation!.passed).toBe(true);
    const ambulance = { gateway_id: "GW-11", start: "2026-12-12T20:00:00Z", end: "2026-12-12T21:30:00Z", engineers: 1, cve_ids: [], reason: null };
    expect(validate([ambulance], settings(2), world).violations[0]).toContain("AMBULANCE drops to 200 of 300");
    expect(validate([{ ...ambulance, end: "2026-12-12T20:30:00Z" }], settings(2), world).violations[0]).toContain("full patch time");
    expect(validate(good.jobs, settings(1), world).passed).toBe(false);
  });
  it("drops risk only when an update finishes", () => {
    const first = good.jobs[0];
    const at = (t: string) => good.trajectory.nominal!.find((p) => p.time === t)!.risk;
    expect(at(first.start)).toBe(at(good.settings.start));
    expect(at(first.end)).toBeLessThan(at(first.start));
  });
});

describe("plan helpers", () => {
  it("reports moved and deferred jobs, and reports no change when there is none", () => {
    const two = runs.find((r) => r.settings.engineers === 2)!, one = runs.find((r) => r.settings.engineers === 1)!;
    const d = diffPlans(two, one);
    expect(d.same).toBe(false);
    expect(d.dropped).toEqual(expect.arrayContaining(["GW-05", "GW-06"]));
    expect(diffPlans(two, two).same).toBe(true);
  });
  it("reads a baseline from comparisons, not the top level", () => {
    expect(planFor(runs[0], "cvss_first")).toBe(runs[0].comparisons[0]);
  });
  it("keeps both dates when a job crosses midnight", () => {
    expect(span("2026-12-12T23:30:00Z", "2026-12-13T01:00:00Z")).toBe("Sat 12 Dec, 23:30 to Sun 13 Dec, 01:00");
  });
  it("lays out an inventory it has never seen, including an unlinked gateway", () => {
    const l = ringLayout(["A", "B", "C"], ["S"], [{ gateway: "A", service: "S" }]);
    expect(new Set(l.gateways.values()).size).toBe(3);
    expect([...l.services.values()].every(Number.isFinite)).toBe(true);
  });
});
