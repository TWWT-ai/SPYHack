// SYNTHETIC. A fictional hospital used until the backend supplies its own inventory.
// Versions are ones NVD lists as affected by the CVEs shown, so the evidence stays consistent.
import type { Asset, Dependency, Service } from "../src/types.ts";

const win = (from: string, to: string) => ({ start: from, end: to });
const EVE = "2026-12-12T";
const MORN = "2026-12-13T";

const IVANTI = ["CVE-2026-104935", "CVE-2026-111357", "CVE-2026-118527"];
const CHECKPOINT = ["CVE-2024-24919", "CVE-2026-50751"];
const PALO = ["CVE-2026-0257", "CVE-2024-2550"];

export const assets: Asset[] = [
  { id: "GW-01", product_family: "Ivanti Connect Secure", software_version: "22.8R2.4", cve_ids: IVANTI, redundancy_group: "records", capacity: 300, patch_minutes: 90, engineers_required: 1, window: win(EVE + "22:00:00Z", MORN + "05:00:00Z") },
  { id: "GW-02", product_family: "Ivanti Connect Secure", software_version: "22.8R2.4", cve_ids: IVANTI, redundancy_group: "records", capacity: 300, patch_minutes: 90, engineers_required: 1, window: win(EVE + "22:00:00Z", MORN + "05:00:00Z") },
  { id: "GW-03", product_family: "Citrix NetScaler Gateway", software_version: "14.1-43.50", cve_ids: ["CVE-2025-5777", "CVE-2025-7776", "CVE-2026-8452"], redundancy_group: "staff", capacity: 250, patch_minutes: 60, engineers_required: 1, window: win(EVE + "21:00:00Z", MORN + "05:00:00Z") },
  { id: "GW-04", product_family: "Citrix NetScaler Gateway", software_version: "14.1-47.46", cve_ids: ["CVE-2025-7776", "CVE-2026-8452"], redundancy_group: "staff", capacity: 250, patch_minutes: 60, engineers_required: 1, window: win(EVE + "21:00:00Z", MORN + "05:00:00Z") },
  { id: "GW-05", product_family: "Cisco ASA/FTD", software_version: "9.20.4.10", cve_ids: ["CVE-2026-76418"], redundancy_group: "imaging", capacity: 200, patch_minutes: 120, engineers_required: 2, window: win(EVE + "23:00:00Z", MORN + "05:00:00Z") },
  { id: "GW-06", product_family: "Cisco ASA/FTD", software_version: "9.20.3.4", cve_ids: ["CVE-2025-20333", "CVE-2025-20362", "CVE-2026-76418", "CVE-2026-20103"], redundancy_group: "imaging", capacity: 200, patch_minutes: 120, engineers_required: 2, window: win(EVE + "23:00:00Z", MORN + "05:00:00Z") },
  { id: "GW-07", product_family: "Palo Alto GlobalProtect", software_version: "10.2.8", cve_ids: PALO, redundancy_group: "labs", capacity: 150, patch_minutes: 90, engineers_required: 1, window: win(EVE + "22:00:00Z", MORN + "04:00:00Z") },
  { id: "GW-08", product_family: "Palo Alto GlobalProtect", software_version: "10.2.8", cve_ids: PALO, redundancy_group: "operations", capacity: 120, patch_minutes: 90, engineers_required: 1, window: win(EVE + "20:00:00Z", MORN + "06:00:00Z") },
  { id: "GW-09", product_family: "Fortinet FortiOS SSL-VPN", software_version: "7.2.4", cve_ids: ["CVE-2023-27997", "CVE-2026-121528"], redundancy_group: "operations", capacity: 120, patch_minutes: 60, engineers_required: 1, window: win(EVE + "20:00:00Z", MORN + "06:00:00Z") },
  { id: "GW-10", product_family: "SonicWall SonicOS SSLVPN", software_version: "7.1.1-7058", cve_ids: ["CVE-2024-53704", "CVE-2026-19868", "CVE-2025-40600"], redundancy_group: "suppliers", capacity: 100, patch_minutes: 60, engineers_required: 1, window: win(EVE + "20:00:00Z", MORN + "06:00:00Z") },
  { id: "GW-11", product_family: "Check Point Security Gateway", software_version: "R81.20", cve_ids: CHECKPOINT, redundancy_group: "emergency", capacity: 200, patch_minutes: 90, engineers_required: 1, window: win(EVE + "20:00:00Z", MORN + "06:00:00Z") },
  { id: "GW-12", product_family: "Check Point Security Gateway", software_version: "R81.20", cve_ids: CHECKPOINT, redundancy_group: "emergency", capacity: 200, patch_minutes: 90, engineers_required: 1, window: win(EVE + "20:00:00Z", MORN + "06:00:00Z") },
];

export const services: Service[] = [
  { id: "EPR", name: "Electronic patient records", criticality: 5, required_capacity: 300 },
  { id: "ONCALL", name: "On-call clinical staff", criticality: 4, required_capacity: 500 },
  { id: "PATHOLOGY", name: "Pathology results", criticality: 3, required_capacity: 300 },
  { id: "RADIOLOGY", name: "Out-of-hours radiology", criticality: 4, required_capacity: 200 },
  { id: "AMBULANCE", name: "Ambulance handover", criticality: 5, required_capacity: 300 },
  { id: "ITADMIN", name: "IT administration", criticality: 3, required_capacity: 120 },
  { id: "SUPPLIER", name: "Supplier maintenance access", criticality: 2, required_capacity: 100 },
];

const edges: Record<string, string[]> = {
  "GW-01": ["EPR"],
  "GW-02": ["EPR", "ONCALL"],
  "GW-03": ["ONCALL"],
  "GW-04": ["ONCALL", "PATHOLOGY"],
  "GW-05": ["RADIOLOGY"],
  "GW-06": ["RADIOLOGY", "PATHOLOGY"],
  "GW-07": ["PATHOLOGY"],
  "GW-08": ["ITADMIN"],
  "GW-09": ["ITADMIN", "SUPPLIER"],
  "GW-10": ["SUPPLIER"],
  "GW-11": ["AMBULANCE"],
  "GW-12": ["AMBULANCE"],
};

export const dependencies: Dependency[] = Object.entries(edges).flatMap(([gateway, list]) =>
  list.map((service) => ({ gateway, service })),
);
