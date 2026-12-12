// STAND-IN for the main developer's engine, used only to produce fixtures (npm run fixtures).
// The app never imports this file. Its risk index and search are placeholders, not NIGHTSHIFT results.
import type {
  Asset, Dependency, GatewayRisk, Job, Method, OptimiseResponse, Plan, Point, Scenario,
  Service, Settings, Unscheduled, Validation, Vulnerability,
} from "../src/types.ts";

export interface World {
  assets: Asset[];
  services: Service[];
  dependencies: Dependency[];
  vulnerabilities: Vulnerability[];
}

export const SCENARIOS: Scenario[] = ["nominal", "high_risk", "missing_data"];
const round = (n: number) => Math.round(n * 10) / 10;

/** Chance-like weight for one flaw. Listed flaws are already exploited, so they never drop below 0.9. */
function likelihood(v: Vulnerability, s: Scenario) {
  const epss = v.epss?.probability_30d ?? 0.5;
  if (s === "high_risk") return v.kev.listed ? 1 : Math.max(epss, 0.5);
  if (s === "missing_data") return v.kev.listed ? 0.9 : 0.5;
  return v.kev.listed ? Math.max(epss, 0.9) : epss;
}

function threat(a: Asset, w: World, s: Scenario) {
  const flaws = a.cve_ids.map((id) => w.vulnerabilities.find((v) => v.cve_id === id)!);
  let best = { value: -1, cve: "", chain: [] as string[] };
  for (const v of flaws) {
    // Flaws that can be chained on the same gateway count as one route in, at its strongest link.
    const chain = flaws.filter((o) => o === v || v.chained_with.includes(o.cve_id));
    const sev = Math.max(...chain.map((o) => o.cvss?.score ?? 10)) / 10;
    const value = sev * Math.max(...chain.map((o) => likelihood(o, s)));
    if (value > best.value) best = { value, cve: v.cve_id, chain: chain.map((o) => o.cve_id) };
  }
  return best;
}

const servicesOf = (id: string, w: World) =>
  w.dependencies.filter((d) => d.gateway === id).map((d) => w.services.find((s) => s.id === d.service)!);

function riskIndex(a: Asset, w: World, s: Scenario) {
  const weight = Math.max(...servicesOf(a.id, w).map((x) => x.criticality)) / 5;
  return round(100 * threat(a, w, s).value * weight);
}

interface Placed { asset: Asset; from: number; to: number }

export function optimise(settings: Settings, w: World): OptimiseResponse {
  const t0 = Date.parse(settings.start);
  const step = settings.slot_minutes * 60000;
  const slots = settings.horizon_minutes / settings.slot_minutes;
  const iso = (slot: number) => new Date(t0 + slot * step).toISOString().replace(".000Z", "Z");
  const slotOf = (t: string) => (Date.parse(t) - t0) / step;
  const risk = Object.fromEntries(
    w.assets.map((a) => [a.id, Object.fromEntries(SCENARIOS.map((s) => [s, riskIndex(a, w, s)]))]),
  ) as Record<string, Record<Scenario, number>>;

  const available = (serviceId: string, downIds: string[]) =>
    w.dependencies
      .filter((d) => d.service === serviceId && !downIds.includes(d.gateway))
      .reduce((sum, d) => sum + w.assets.find((a) => a.id === d.gateway)!.capacity, 0);

  /** Why `a` cannot occupy the slots starting at `from`, or null if it can. */
  function blocker(a: Asset, from: number, placed: Placed[]): string | null {
    const len = a.patch_minutes / settings.slot_minutes;
    if (a.engineers_required > settings.engineers)
      return `It needs ${a.engineers_required} engineers and only ${settings.engineers} on shift.`;
    if (from < slotOf(a.window.start) || from + len > Math.min(slots, slotOf(a.window.end)))
      return "The job would fall outside its permitted maintenance window.";
    for (let t = from; t < from + len; t++) {
      const active = placed.filter((p) => p.from <= t && t < p.to);
      const down = [...active.map((p) => p.asset.id), a.id];
      for (const s of servicesOf(a.id, w)) {
        const left = available(s.id, down);
        if (left < s.required_capacity)
          return `${s.id} needs ${s.required_capacity} sessions and only ${left} would remain${active.length ? " while other gateways are down" : ""}.`;
      }
      const busy = active.reduce((n, p) => n + p.asset.engineers_required, 0);
      if (busy + a.engineers_required > settings.engineers) return "The engineers are committed to other gateways.";
    }
    return null;
  }

  function place(order: Asset[]) {
    const placed: Placed[] = [];
    const left: Asset[] = [];
    for (const a of order) {
      let from = 0;
      while (from < slots && blocker(a, from, placed)) from++;
      if (from < slots) placed.push({ asset: a, from, to: from + a.patch_minutes / settings.slot_minutes });
      else left.push(a);
    }
    return { placed, left };
  }

  const remaining = (placed: Placed[], t: number, s: Scenario) =>
    round(w.assets.reduce((sum, a) => {
      const job = placed.find((p) => p.asset.id === a.id);
      return job && job.to <= t ? sum : sum + risk[a.id][s];
    }, 0));
  const cumulative = (placed: Placed[], s: Scenario) => {
    let total = 0;
    for (let t = 0; t < slots; t++) total += remaining(placed, t, s) * (settings.slot_minutes / 60);
    return round(total);
  };

  function build(method: Method, order: Asset[]): Plan {
    const { placed, left } = place(order);
    const jobs: Job[] = [...placed].sort((a, b) => a.from - b.from || a.asset.id.localeCompare(b.asset.id)).map((p) => {
      const others = placed.filter((o) => o !== p);
      const why = p.from > 0 ? blocker(p.asset, p.from - 1, others) : null;
      return {
        gateway_id: p.asset.id,
        start: iso(p.from),
        end: iso(p.to),
        engineers: p.asset.engineers_required,
        cve_ids: p.asset.cve_ids,
        reason: why ? `It could not start 30 minutes earlier. ${why}` : "It starts as soon as the shift and its maintenance window allow.",
      };
    });
    const unscheduled: Unscheduled[] = left.map((a) => {
      const len = a.patch_minutes / settings.slot_minutes;
      let alone: string | null = "The job would fall outside its permitted maintenance window.";
      for (let t = Math.max(0, slotOf(a.window.start)); t + len <= slots && alone; t++) alone = blocker(a, t, []);
      return {
        gateway_id: a.id,
        reason: alone ?? `No free slot is left in its maintenance window with ${settings.engineers} engineer${settings.engineers === 1 ? "" : "s"} on shift.`,
      };
    }).sort((a, b) => a.gateway_id.localeCompare(b.gateway_id));
    const per = <T,>(f: (s: Scenario) => T) =>
      Object.fromEntries(settings.scenarios.map((s) => [s, f(s)])) as Partial<Record<Scenario, T>>;
    return {
      method,
      status: left.length === 0 ? "complete" : placed.length === 0 ? "infeasible" : "partial",
      jobs,
      unscheduled,
      trajectory: per((s) => Array.from({ length: slots + 1 }, (_, t): Point => ({ time: iso(t), risk: remaining(placed, t, s) }))),
      cumulative_risk: per((s) => cumulative(placed, s)),
      residual_risk: per((s) => remaining(placed, slots, s)),
      validation: validate(jobs, settings, w),
    };
  }

  // NIGHTSHIFT stand-in: start from risk per hour of work, then swap pairs while the objective improves.
  const score = (order: Asset[]) => {
    const { placed } = place(order);
    const c = SCENARIOS.map((s) => cumulative(placed, s));
    return c.reduce((a, b) => a + b, 0) / c.length + settings.risk_aversion * Math.max(...c);
  };
  let order = [...w.assets].sort((a, b) => risk[b.id].nominal / b.patch_minutes - risk[a.id].nominal / a.patch_minutes);
  let best = score(order);
  for (let improved = true; improved; ) {
    improved = false;
    for (let i = 0; i < order.length; i++)
      for (let j = i + 1; j < order.length; j++) {
        const next = [...order];
        [next[i], next[j]] = [next[j], next[i]];
        const s = score(next);
        if (s < best - 1e-6) { order = next; best = s; improved = true; }
      }
  }

  const flaw = (id: string) => w.vulnerabilities.find((v) => v.cve_id === id)!;
  const by = (f: (a: Asset) => number) => [...w.assets].sort((a, b) => f(b) - f(a) || a.id.localeCompare(b.id));
  const top = (a: Asset, f: (v: Vulnerability) => number) => Math.max(...a.cve_ids.map((id) => f(flaw(id))));

  return {
    source: "illustrative_fixture",
    generated_at: new Date().toISOString(),
    settings,
    ...build("nightshift", order),
    gateway_risks: w.assets.map((a): GatewayRisk => {
      const t = threat(a, w, "nominal");
      const v = flaw(t.cve);
      const seen = v.kev.listed ? "known to be exploited" : "not on CISA's exploited list";
      return {
        gateway_id: a.id,
        risk_index: risk[a.id].nominal,
        explanation: t.chain.length > 1
          ? `Driven by ${t.chain.length} flaws that CISA says can be chained: ${t.chain.join(", ")}.`
          : `Driven by ${t.cve}, severity ${v.cvss?.score ?? "unknown"}, ${seen}.`,
        missing: a.cve_ids.flatMap((id) => flaw(id).missing.map((m) => `${id}: ${m.replace("_", " ")}`)),
      };
    }),
    assumptions: [
      "Placeholder risk index: highest severity times likelihood on the gateway, weighted by its most critical service.",
      "Flaws on CISA's exploited list are given a likelihood of at least 0.9.",
      "A gateway's full capacity counts towards every service it supports.",
      "A gateway keeps its full risk until its update finishes.",
    ],
    comparisons: [
      build("cvss_first", by((a) => top(a, (v) => v.cvss?.score ?? 0))),
      build("epss_first", by((a) => top(a, (v) => v.epss?.probability_30d ?? 0))),
      build("kev_first", by((a) => a.cve_ids.filter((id) => flaw(id).kev.listed).length)),
    ],
  };
}

/** Checks a finished list of jobs from scratch, without using the placement code above. */
export function validate(jobs: Job[], settings: Settings, w: World): Validation {
  const violations: string[] = [];
  const t0 = Date.parse(settings.start);
  const step = settings.slot_minutes * 60000;
  for (const j of jobs) {
    const a = w.assets.find((x) => x.id === j.gateway_id)!;
    if (Date.parse(j.end) - Date.parse(j.start) !== a.patch_minutes * 60000) violations.push(`${a.id} is not given its full patch time.`);
    if (Date.parse(j.start) < Date.parse(a.window.start) || Date.parse(j.end) > Date.parse(a.window.end)) violations.push(`${a.id} is outside its maintenance window.`);
  }
  const lowest = new Map(w.services.map((s) => [s.id, { capacity: Infinity, at: settings.start }]));
  for (let t = t0; t < t0 + settings.horizon_minutes * 60000; t += step) {
    const at = new Date(t).toISOString().replace(".000Z", "Z");
    const active = jobs.filter((j) => Date.parse(j.start) <= t && t < Date.parse(j.end));
    const crew = active.reduce((n, j) => n + j.engineers, 0);
    if (crew > settings.engineers) violations.push(`${crew} engineers are needed at ${at} and only ${settings.engineers} on shift.`);
    for (const s of w.services) {
      let up = 0;
      for (const d of w.dependencies)
        if (d.service === s.id && !active.some((j) => j.gateway_id === d.gateway)) up += w.assets.find((a) => a.id === d.gateway)!.capacity;
      if (up < lowest.get(s.id)!.capacity) lowest.set(s.id, { capacity: up, at });
      if (up < s.required_capacity) violations.push(`${s.id} drops to ${up} of ${s.required_capacity} sessions at ${at}.`);
    }
  }
  return {
    passed: violations.length === 0,
    violations,
    services: w.services.map((s) => ({
      service_id: s.id, required_capacity: s.required_capacity,
      lowest_available: lowest.get(s.id)!.capacity, lowest_at: lowest.get(s.id)!.at,
    })),
  };
}
