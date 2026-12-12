// Typed subsets of nightshift/contracts: raw inputs and outputs remain attached for handoff.
import type { Inventory, Method, OptimiseResponse, Plan, Scenario, Vulnerability } from "./types.ts";

export interface EngineScenario {
  id: string; probability: number; missing_epss: number; missing_cvss: number;
  epss_multiplier: number; unknown_kev_urgency: number; cvss_conflict_policy: "selected" | "maximum";
}
export interface EngineRequest {
  inventory_id: string; start_time: string; horizon_slots: number; slot_minutes: number;
  engineers: number; risk_aversion: number; scenarios: EngineScenario[];
  baseline_set: string; evidence_dataset: string; include_baselines: boolean;
  [key: string]: unknown;
}
export interface EngineGateway {
  id: string; name: string; product: string; vulnerability_ids: string[];
  redundancy_group: string; capacity: number; patch_duration_slots: number; engineers_required: number;
  maintenance_windows: { start: number; end: number }[]; initially_available: boolean;
  patch_available: boolean; patch_available_slot: number;
}
export interface EngineService {
  id: string; name: string; criticality: number; minimum_capacity: number; gateway_ids: string[];
}
export interface EngineVulnerability {
  cve_id: string; product: string; description: string; cvss_score: number | null;
  cvss_source?: string | null; cvss_alternatives: { score?: number; source?: string; version?: string; [key: string]: unknown }[];
  epss_probability: number | null; epss_date: string | null; kev: boolean | null;
  kev_added_date: string | null; ransomware: string; missing_fields: string[];
  [key: string]: unknown;
}
export interface EngineResult {
  method: string; status: string; solver_status: string;
  scheduled_jobs: { gateway_id: string; start_slot: number; end_slot: number; vulnerability_ids: string[]; explanation?: string }[];
  unscheduled_jobs: { gateway_id: string; reason?: string }[];
  risks: { gateway_id: string; expected_risk: number; explanation: string[]; missing_fields: string[] }[];
  risk_trajectory: { slot: number; scenario_risks: Record<string, number>; expected_risk: number; worst_case_risk: number }[];
  metrics: { scenario_cumulative_risk: Record<string, number>; [key: string]: unknown };
  validation: { valid: boolean; violations: string[]; availability: { slot: number; service_id: string; available_capacity: number; required_capacity: number; valid: boolean }[] };
  [key: string]: unknown;
}
export interface EngineResponse {
  generated_at: string; request: EngineRequest;
  inventory: { id: string; name: string; synthetic: boolean; gateways: EngineGateway[]; services: EngineService[]; assumptions: string[] };
  result: EngineResult; baselines: EngineResult[]; assumptions: string[];
  [key: string]: unknown;
}
export interface EngineSelection {
  response: EngineResponse; vulnerabilities: EngineVulnerability[];
  method: string; scenario: string; source: "live" | "saved";
}

export const METHOD_FROM_ENGINE: Record<string, Method> = {
  nightshift: "nightshift", cvss: "cvss_first", epss: "epss_first", kev: "kev_first",
  random: "random", nominal: "nominal", nominal_greedy: "nominal_greedy",
  risk_per_duration: "risk_per_duration", expected: "expected", no_clinical: "no_clinical", no_kev: "no_kev",
};
const METHOD_TO_ENGINE: Partial<Record<Method, string>> = { cvss_first: "cvss", epss_first: "epss", kev_first: "kev" };
export const methodToEngine = (method: Method) => METHOD_TO_ENGINE[method] ?? method;
export const scenarioFromEngine = (id: string): Scenario => ({ "higher-risk": "high_risk", "high-risk-stress": "high_risk", "missing-data-stress": "missing_data" }[id] ?? id);

export const DEFAULT_REQUEST: EngineRequest = {
  inventory_id: "demo", start_time: "2026-12-12T22:00:00Z", horizon_slots: 16, slot_minutes: 30,
  engineers: 2, risk_aversion: 0.5, baseline_set: "extended", evidence_dataset: "expanded", include_baselines: true,
  scenarios: [
    { id: "nominal", probability: 0.5, missing_epss: 0.1, missing_cvss: 7, epss_multiplier: 1, unknown_kev_urgency: 0, cvss_conflict_policy: "selected" },
    { id: "higher-risk", probability: 0.3, missing_epss: 0.35, missing_cvss: 8.5, epss_multiplier: 1.25, unknown_kev_urgency: 0, cvss_conflict_policy: "maximum" },
    { id: "missing-data-stress", probability: 0.2, missing_epss: 0.8, missing_cvss: 9.5, epss_multiplier: 1, unknown_kev_urgency: 0.25, cvss_conflict_policy: "maximum" },
  ],
};

export function isEngineResponse(value: unknown): value is EngineResponse {
  const r = value as EngineResponse | undefined;
  return !!r && !!r.request && Array.isArray(r.request.scenarios) && !!r.inventory &&
    Array.isArray(r.inventory.gateways) && Array.isArray(r.inventory.services) &&
    !!r.result && Array.isArray(r.result.scheduled_jobs) && Array.isArray(r.result.risk_trajectory) && Array.isArray(r.baselines);
}

export function slotTime(request: EngineRequest, slot: number) {
  const start = Date.parse(request.start_time);
  if (!Number.isFinite(start)) throw new Error("Engine returned an invalid start_time.");
  return new Date(start + slot * request.slot_minutes * 60000).toISOString();
}

export function adaptVulnerability(v: EngineVulnerability): Vulnerability {
  return {
    cve_id: v.cve_id, product_family: v.product, description: v.description,
    cvss: v.cvss_score == null ? null : { score: v.cvss_score, all_v3_scores: v.cvss_alternatives.filter((a) => typeof a.score === "number" && a.version?.startsWith("3")).map((a) => ({ score: a.score!, scored_by: a.source ?? "Source not supplied" })) },
    epss: v.epss_probability == null ? null : { probability_30d: v.epss_probability, score_date: v.epss_date ?? "Unknown" },
    kev: { listed: v.kev, date_added: v.kev_added_date, ransomware_use: v.ransomware },
    chained_with: [], missing: v.missing_fields,
  };
}

export function inventoryFromResponse(response: OptimiseResponse): Inventory {
  const raw = response.engine_response;
  if (!raw) throw new Error("An actual engine response is required for the inventory.");
  return {
    name: raw.inventory.name,
    assets: raw.inventory.gateways.map((g) => {
      const windows = g.maintenance_windows.map((w) => ({ start: slotTime(raw.request, w.start), end: slotTime(raw.request, w.end) }));
      return { id: g.id, name: g.name, product_family: g.product, software_version: "Version not supplied",
        cve_ids: g.vulnerability_ids, redundancy_group: g.redundancy_group, capacity: g.capacity,
        patch_minutes: g.patch_duration_slots * raw.request.slot_minutes, engineers_required: g.engineers_required,
        windows, window: windows[0] ?? { start: raw.request.start_time, end: raw.request.start_time },
        initially_available: g.initially_available, patch_available: g.patch_available,
        patch_available_at: slotTime(raw.request, g.patch_available_slot) };
    }),
    services: raw.inventory.services.map((s) => ({ id: s.id, name: s.name, criticality: s.criticality, required_capacity: s.minimum_capacity })),
    dependencies: raw.inventory.services.flatMap((s) => s.gateway_ids.map((id) => ({ gateway: id, service: s.id }))),
    vulnerabilities: (response.evidence ?? []).map(adaptVulnerability),
  };
}

function adaptPlan(result: EngineResult, raw: EngineResponse): Plan {
  const method = METHOD_FROM_ENGINE[result.method];
  if (!method) throw new Error(`Unsupported engine method: ${result.method}`);
  const trajectory: Plan["trajectory"] = {}, cumulative: Plan["cumulative_risk"] = {}, residual: Plan["residual_risk"] = {};
  for (const scenario of raw.request.scenarios) {
    const alias = scenarioFromEngine(scenario.id);
    trajectory[alias] = result.risk_trajectory.map((p) => ({ time: slotTime(raw.request, p.slot), risk: p.scenario_risks[scenario.id] }));
    cumulative[alias] = result.metrics.scenario_cumulative_risk[scenario.id];
    residual[alias] = result.risk_trajectory.at(-1)?.scenario_risks[scenario.id];
  }
  const serviceRows = raw.inventory.services.flatMap((s) => {
    const rows = result.validation.availability.filter((r) => r.service_id === s.id);
    if (!rows.length) return [];
    const low = rows.reduce((a, b) => b.available_capacity < a.available_capacity ? b : a);
    return [{ service_id: s.id, required_capacity: low.required_capacity, lowest_available: low.available_capacity, lowest_at: slotTime(raw.request, low.slot) }];
  });
  const status = result.status === "unknown" ? "unknown" : result.status === "infeasible" ? "infeasible" : result.unscheduled_jobs.length ? "partial" : "complete";
  return { method, backend_method: result.method, status, solver_status: result.solver_status,
    jobs: result.scheduled_jobs.map((j) => ({ gateway_id: j.gateway_id, start: slotTime(raw.request, j.start_slot), end: slotTime(raw.request, j.end_slot),
      engineers: raw.inventory.gateways.find((g) => g.id === j.gateway_id)?.engineers_required ?? 0, cve_ids: j.vulnerability_ids, reason: j.explanation ?? null })),
    unscheduled: result.unscheduled_jobs.map((j) => ({ gateway_id: j.gateway_id, reason: j.reason ?? null })),
    trajectory, cumulative_risk: cumulative, residual_risk: residual,
    validation: { passed: result.validation.valid, violations: result.validation.violations, services: serviceRows } };
}

export function adaptResponse(raw: EngineResponse, evidence: EngineVulnerability[], mode: "live" | "saved"): OptimiseResponse {
  if (!isEngineResponse(raw)) throw new Error("Response does not match the NIGHTSHIFT engine contract.");
  return {
    ...adaptPlan(raw.result, raw), source: "engine", generated_at: raw.generated_at,
    settings: { inventory_id: raw.request.inventory_id, start: raw.request.start_time,
      horizon_minutes: raw.request.horizon_slots * raw.request.slot_minutes, slot_minutes: raw.request.slot_minutes,
      engineers: raw.request.engineers, risk_aversion: raw.request.risk_aversion, scenarios: raw.request.scenarios.map((s) => scenarioFromEngine(s.id)) },
    gateway_risks: raw.result.risks.map((r) => ({ gateway_id: r.gateway_id, risk_index: r.expected_risk, explanation: r.explanation.join(" "), missing: r.missing_fields })),
    assumptions: raw.assumptions, comparisons: raw.baselines.map((b) => adaptPlan(b, raw)),
    engine_response: raw, evidence, connection_mode: mode,
    scenario_ids: Object.fromEntries(raw.request.scenarios.map((s) => [scenarioFromEngine(s.id), s.id])),
  };
}
