// The one place that turns the selected plan into what the Command Room, Archive and Briefing Office read.
// It renames, counts and sorts backend values. It never calculates a risk or writes a reason of its own.
import { dateTime, METHOD_NAME, num, planFor, SCENARIO_NAME } from "./plans.ts";
import type { Inventory, Method, OptimiseResponse, Scenario, Vulnerability } from "./types.ts";

const VENDORS = ["Check Point", "Cisco", "Citrix", "Fortinet", "Ivanti", "Palo Alto", "SonicWall"];
function maker(family: string) {
  const vendor = VENDORS.find((v) => family.startsWith(v)) ?? null;
  return { vendor, product: vendor ? family.slice(vendor.length).trim() : family };
}

function dossier(v: Vulnerability) {
  const scores = v.cvss?.all_v3_scores ?? [];
  const s = v.sources;
  return {
    id: v.cve_id, ...maker(v.product_family), description: v.description, published: v.published,
    cvss: v.cvss,
    epss: v.epss && { score: v.epss.probability_30d, percentile: v.epss.percentile, date: v.epss.score_date },
    kev: { status: v.kev ? (v.kev.listed ? "listed" : "not_listed") : "unknown", dateAdded: v.kev?.date_added, snapshot: s?.kev?.retrieved },
    ransomware: v.kev?.ransomware_use,
    sources: [
      { label: "NIST NVD", ...s?.nvd }, { label: "FIRST EPSS", ...s?.epss }, { label: "CISA KEV", ...s?.kev },
      ...(s?.vendor_advisories ?? []).map((url) => ({ label: "Vendor advisory", url, retrieved: undefined })),
    ].filter((x) => x.url),
    retrievedAt: s?.nvd?.retrieved,
    missing: [
      ...v.missing.map((m) => m.replaceAll("_", " ")),
      ...(new Set(scores.map((x) => x.score)).size > 1
        ? [`CVSS scores disagree: ${scores.map((x) => `${x.score} (${x.scored_by})`).join(", ")}`] : []),
    ],
  };
}

export function toBriefing({ inventory, response, method, scenario }: {
  inventory: Inventory; response: OptimiseResponse; method: Method; scenario: Scenario;
}) {
  const plan = planFor(response, method);
  const { engineers, risk_aversion, start, horizon_minutes } = response.settings;
  const cves = (id: string) => inventory.assets.find((a) => a.id === id)?.cve_ids ?? [];
  const left = (Object.keys(SCENARIO_NAME) as Scenario[]).filter((s) => plan.residual_risk[s] !== undefined);
  const gaps = response.gateway_risks.filter((r) => r.missing.length);
  const total = plan.jobs.length + plan.unscheduled.length;
  const v = plan.validation;
  const retrieved = inventory.vulnerabilities.map((x) => x.sources?.nvd?.retrieved ?? "").sort();
  return {
    // Where the plan came from and where the evidence came from are separate facts.
    evidenceRetrieved: retrieved[0] || null,
    illustrative: response.source === "illustrative_fixture",
    assets: inventory.assets.map((a) => ({ id: a.id, ...maker(a.product_family), cveIds: a.cve_ids })),
    vulnerabilities: inventory.vulnerabilities.map(dossier),
    services: inventory.services,
    dependencies: inventory.dependencies,
    plan: {
      id: `${METHOD_NAME[method]}, ${engineers} engineer${engineers === 1 ? "" : "s"}, risk aversion ${risk_aversion}`,
      method: METHOD_NAME[method], scenario: `${SCENARIO_NAME[scenario]} scenario`,
      generatedAt: response.generated_at, timezone: "UTC",
      window: { start, end: new Date(Date.parse(start) + horizon_minutes * 60000).toISOString() },
      completion: { status: plan.status, explanation: `${plan.jobs.length} of ${total} gateways scheduled, ${plan.unscheduled.length} deferred.` },
      validation: {
        status: !v ? "not checked" : v.passed ? "passed" : "failed",
        explanation: !v ? "The backend has not checked this plan."
          : v.passed ? "Every service keeps the sessions it needs throughout the plan." : v.violations.join(" "),
      },
      jobs: plan.jobs.map((j) => ({ gatewayId: j.gateway_id, cveIds: j.cve_ids, start: j.start, end: j.end, reason: j.reason })),
      deferred: plan.unscheduled.map((u) => ({ gatewayId: u.gateway_id, cveIds: cves(u.gateway_id), reason: u.reason })),
      // The five gateways the backend scores highest, with the backend's own explanations.
      recommendations: [...response.gateway_risks]
        .sort((a, b) => b.risk_index - a.risk_index || a.gateway_id.localeCompare(b.gateway_id)).slice(0, 5)
        .map((r) => {
          const job = plan.jobs.find((j) => j.gateway_id === r.gateway_id);
          const late = plan.unscheduled.find((u) => u.gateway_id === r.gateway_id);
          return {
            gatewayId: r.gateway_id, cveIds: cves(r.gateway_id),
            action: job ? `Patch at ${dateTime(job.start)} UTC` : "Review deferred gateway",
            reason: [r.explanation, late?.reason].filter(Boolean).join(" ") || null,
          };
        }),
      // Still an open decision. Shown only if the backend supplies value, label and definition.
      riskMeasure: response.risk_measure ?? null,
      assumptions: response.assumptions,
      uncertainty: [
        ...(left.length ? [`Risk index left at the end: ${left.map((s) => `${num(plan.residual_risk[s])} (${SCENARIO_NAME[s].toLowerCase()})`).join(", ")}.`] : []),
        ...gaps.map((g) => `Evidence missing for ${g.gateway_id}: ${g.missing.join("; ")}.`),
      ],
    },
  };
}
