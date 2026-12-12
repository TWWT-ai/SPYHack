// Shapes the two views consume. Only api.ts knows how the backend spells things.

export type Scenario = "nominal" | "high_risk" | "missing_data";
export type Method = "nightshift" | "cvss_first" | "epss_first" | "kev_first";

export interface Asset {
  id: string;
  product_family: string;
  software_version: string;
  cve_ids: string[];
  redundancy_group: string;
  capacity: number;
  patch_minutes: number;
  engineers_required: number;
  window: { start: string; end: string };
}

export interface Service {
  id: string;
  name: string;
  criticality: number;
  required_capacity: number;
}

export interface Dependency {
  gateway: string;
  service: string;
}

export interface Vulnerability {
  cve_id: string;
  product_family: string;
  description: string;
  cvss: { score: number; all_v3_scores: { score: number; scored_by: string }[] } | null;
  epss: { probability_30d: number; score_date: string } | null;
  kev: { listed: boolean; date_added: string | null; ransomware_use: string | null };
  chained_with: string[];
  missing: string[];
}

export interface Settings {
  inventory_id: string;
  start: string;
  horizon_minutes: number;
  slot_minutes: number;
  engineers: number;
  risk_aversion: number;
  scenarios: Scenario[];
}

export interface Job {
  gateway_id: string;
  start: string;
  end: string;
  engineers: number;
  cve_ids: string[];
  reason: string | null;
}

export interface Unscheduled {
  gateway_id: string;
  reason: string | null;
}

export interface ServiceCheck {
  service_id: string;
  required_capacity: number;
  lowest_available: number;
  lowest_at: string;
}

export interface Validation {
  passed: boolean;
  violations: string[];
  services: ServiceCheck[];
}

export interface Point {
  time: string;
  risk: number;
}

export type PlanStatus = "complete" | "partial" | "infeasible";

export interface Plan {
  method: Method;
  status: PlanStatus;
  jobs: Job[];
  unscheduled: Unscheduled[];
  trajectory: Partial<Record<Scenario, Point[]>>;
  cumulative_risk: Partial<Record<Scenario, number>>;
  residual_risk: Partial<Record<Scenario, number>>;
  /** null means the backend did not check this plan. */
  validation: Validation | null;
}

export interface GatewayRisk {
  gateway_id: string;
  risk_index: number;
  explanation: string | null;
  missing: string[];
}

/** POST /optimise. The top-level plan is NIGHTSHIFT's; comparisons hold the other methods. */
export interface OptimiseResponse extends Plan {
  source: "illustrative_fixture" | "engine";
  generated_at: string;
  settings: Settings;
  gateway_risks: GatewayRisk[];
  assumptions: string[];
  comparisons: Plan[];
}

export interface Inventory {
  assets: Asset[];
  services: Service[];
  dependencies: Dependency[];
  vulnerabilities: Vulnerability[];
}
