import type { Method, OptimiseResponse, Plan, Scenario } from "./types.ts";

export const METHOD_NAME: Record<Method, string> = {
  nightshift: "NIGHTSHIFT",
  cvss_first: "CVSS-first",
  epss_first: "EPSS-first",
  kev_first: "KEV-first",
  random: "Seeded random",
  nominal: "Nominal optimiser",
  nominal_greedy: "Nominal-risk greedy",
  risk_per_duration: "Risk per duration",
  expected: "Expected-risk optimiser",
  no_clinical: "Without clinical weighting",
  no_kev: "Without KEV",
};

export const SCENARIO_NAME: Record<Scenario, string> = {
  nominal: "Nominal",
  high_risk: "Higher risk",
  missing_data: "Missing data",
};

/** The top-level plan belongs to NIGHTSHIFT; every other method lives in comparisons. */
export const allPlans = (r: OptimiseResponse): Plan[] => [r, ...r.comparisons.filter((c) => c.method !== r.method)];
export const planFor = (r: OptimiseResponse, m: Method): Plan => {
  const plan = allPlans(r).find((p) => p.method === m);
  if (!plan) throw new Error(`The engine response contains no ${m} plan.`);
  return plan;
};

export interface PlanChange {
  moved: { gateway_id: string; from: string; to: string }[];
  dropped: string[];
  added: string[];
  same: boolean;
}

/** What differs between two schedules. */
export function diffPlans(before: Plan, after: Plan): PlanChange {
  const old = new Map(before.jobs.map((j) => [j.gateway_id, j]));
  const now = new Map(after.jobs.map((j) => [j.gateway_id, j]));
  const moved = after.jobs
    .filter((j) => old.has(j.gateway_id) && old.get(j.gateway_id)!.start !== j.start)
    .map((j) => ({ gateway_id: j.gateway_id, from: old.get(j.gateway_id)!.start, to: j.start }));
  const dropped = before.jobs.map((j) => j.gateway_id).filter((id) => !now.has(id)).sort();
  const added = after.jobs.map((j) => j.gateway_id).filter((id) => !old.has(id));
  return { moved, dropped, added, same: !moved.length && !dropped.length && !added.length };
}

const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o });
const clock = f({ hour: "2-digit", minute: "2-digit" });
const day = f({ weekday: "short", day: "numeric", month: "short" });
export const time = (iso: string) => clock.format(new Date(iso));
export const date = (iso: string) => day.format(new Date(iso));
export const dateTime = (iso: string) => `${date(iso)}, ${time(iso)}`;
/** Keeps the date on both ends when a job crosses midnight. */
export const span = (a: string, b: string) =>
  date(a) === date(b) ? `${date(a)}, ${time(a)} to ${time(b)}` : `${dateTime(a)} to ${dateTime(b)}`;
export const num = (n: number | undefined) => (n === undefined ? "Not supplied" : n.toLocaleString("en-GB", { maximumFractionDigits: 3 }));
