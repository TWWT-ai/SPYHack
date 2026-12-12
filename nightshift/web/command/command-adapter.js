// Presentation adapter only. Risk, schedules and availability come from the engine.
export const METHOD_NAMES = Object.freeze({
  nightshift: 'NIGHTSHIFT', cvss: 'CVSS-first', epss: 'EPSS-first', kev: 'KEV-first',
  random: 'Random order', nominal: 'Nominal optimiser', nominal_greedy: 'Nominal risk-first',
  risk_per_duration: 'Risk per duration', expected: 'Expected-risk optimiser',
  no_clinical: 'Without clinical impact', no_kev: 'Without KEV signal',
});

export const SCENARIO_NAMES = Object.freeze({
  nominal: 'Nominal', 'higher-risk': 'Higher risk', 'missing-data-stress': 'Missing-data stress',
});

const array = (value, label) => {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array.`);
  return value;
};
const finite = (value, label) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${label} must be finite.`);
  return value;
};

export function slotTime(request, slot) {
  const start = Date.parse(request.start_time);
  if (!Number.isFinite(start)) throw new Error('The engine start time is invalid.');
  finite(slot, 'Slot');
  return new Date(start + slot * finite(request.slot_minutes, 'Slot minutes') * 60000).toISOString();
}

/** Select an existing method and scenario explicitly; never substitute NIGHTSHIFT. */
export function adaptCommandData(selection) {
  const { response, vulnerabilities, source } = selection;
  if (!response || response.schema_version !== '1.0' || response.synthetic !== true)
    throw new Error('A version 1.0 synthetic engine response is required.');
  if (source !== 'live' && source !== 'saved') throw new Error('Unknown engine provenance.');
  const request = response.request;
  const inventory = response.inventory;
  if (!request || !inventory) throw new Error('The engine request and inventory are required.');
  const gateways = array(inventory.gateways, 'Gateways');
  const services = array(inventory.services, 'Services');
  const records = array(vulnerabilities, 'Vulnerabilities');
  const method = selection.method ?? response.result?.method;
  const scenario = selection.scenario ?? request.scenarios?.[0]?.id;
  const methods = [response.result, ...array(response.baselines, 'Baselines')];
  const selected = methods.find(p => p?.method === method);
  if (!selected) throw new Error(`The selected method ${method} is not in this engine response.`);
  if (!array(request.scenarios, 'Scenarios').some(s => s.id === scenario))
    throw new Error(`The selected scenario ${scenario} is not in this engine response.`);
  const cumulative = finite(selected.metrics?.scenario_cumulative_risk?.[scenario], 'Selected scenario exposure');
  const risks = array(selected.risks, 'Gateway risks');
  const selectedRisk = id => risks.find(r => r.gateway_id === id);
  const missing = new Set(risks.flatMap(r => r.missing_fields || []));
  const label = METHOD_NAMES[method] || method;
  const scenarioLabel = SCENARIO_NAMES[scenario] || scenario;
  const time = slot => slotTime(request, slot);
  const assetById = new Map(gateways.map(g => [g.id, g]));
  const dependentServices = id => services.filter(s => s.gateway_ids.includes(id)).map(s => s.name);

  const jobs = array(selected.scheduled_jobs, 'Scheduled jobs').map(j => {
    const gateway = assetById.get(j.gateway_id);
    if (!gateway) throw new Error(`Scheduled gateway ${j.gateway_id} is absent from the inventory.`);
    return {
      id: `${method}:${j.gateway_id}`, gatewayId: j.gateway_id, cveIds: j.vulnerability_ids,
      start: time(j.start_slot), end: time(j.end_slot), engineers: gateway.engineers_required,
      reason: j.explanation, serviceDependencies: dependentServices(j.gateway_id),
    };
  });
  const deferred = array(selected.unscheduled_jobs, 'Unscheduled jobs').map(j => {
    const gateway = assetById.get(j.gateway_id);
    if (!gateway) throw new Error(`Deferred gateway ${j.gateway_id} is absent from the inventory.`);
    return { gatewayId: j.gateway_id, cveIds: gateway.vulnerability_ids, reason: j.reason };
  });
  const validation = selected.validation;
  const availability = array(validation?.availability, 'Availability checks');
  const validationLabel = validation.valid === true ? 'passed' : validation.valid === false ? 'failed' : 'not_checked';
  const checks = services.map(s => {
    const rows = availability.filter(row => row.service_id === s.id);
    const lowest = rows.reduce((best, row) => !best || row.available_capacity < best.available_capacity ? row : best, null);
    return {
      serviceId: s.id, requiredCapacity: s.minimum_capacity,
      lowestAvailable: lowest?.available_capacity ?? null, lowestAt: lowest ? time(lowest.slot) : null,
    };
  });
  const limitations = [
    'Synthetic infrastructure and clinical service assumptions; modelled risk is not hospital attack probability.',
    'Inspection of another scenario evaluates the selected schedule under that assumption; it does not reoptimise it.',
    'Published evidence and the decision model may have different missing fields; model-specific omissions are listed with their CVE IDs.',
    ...Array.from(missing).map(field => `Decision model missing evidence: ${field}`),
  ];
  const riskMeasure = {
    value: cumulative, label: `${scenarioLabel} exposure (index-hours)`,
    definition: `Cumulative modelled exposure over the maintenance window for the ${label} schedule under the ${scenarioLabel} scenario, in index-hours. Risk remains until patch completion. Lower is better.`,
  };
  const completion = {
    status: selected.status,
    explanation: `${jobs.length} of ${gateways.length} gateways scheduled; ${deferred.length} deferred. Engine status: ${selected.solver_status}. Completion is separate from the service availability check.`,
  };
  const plan = {
    id: `${inventory.id}:${method}:${scenario}:${response.generated_at}`,
    method: label, methodId: method, scenario: scenarioLabel, scenarioId: scenario,
    generatedAt: response.generated_at, timezone: 'UTC',
    window: { start: time(0), end: time(request.horizon_slots) },
    completion, validation: {
      status: validationLabel,
      explanation: validationLabel === 'passed'
        ? 'The independent engine validator passed the supplied schedule against modelled engineering, windows and service capacity constraints.'
        : validationLabel === 'failed'
          ? `The independent engine validator reported: ${(validation.violations || []).join('; ')}`
          : 'No independent engine validation result was supplied.',
      violations: validation.violations || [], services: checks,
    },
    jobs, deferred, riskMeasure, solverStatus: selected.solver_status,
    certificate: selected.certificate || null,
    assumptions: [...(inventory.assumptions || []), ...(response.assumptions || [])],
    uncertainty: limitations,
    recommendations: [...risks].sort((a, b) => (b.scenario_risks[scenario] ?? 0) - (a.scenario_risks[scenario] ?? 0))
      .map(r => ({
        gatewayId: r.gateway_id, cveIds: assetById.get(r.gateway_id)?.vulnerability_ids || [],
        action: jobs.some(j => j.gatewayId === r.gateway_id) ? 'Review scheduled maintenance' : 'Review deferred gateway',
        reason: `${(r.explanation || []).join(' ')} ${jobs.find(j => j.gatewayId === r.gateway_id)?.reason || deferred.find(j => j.gatewayId === r.gateway_id)?.reason || ''}`.trim(),
        missing: r.missing_fields || [],
      })),
  };

  return {
    meta: { source, inventoryId: inventory.id, inventoryName: inventory.name, generatedAt: response.generated_at, method, scenario },
    summary: { riskMeasure, synthetic: true }, plan,
    assets: gateways.map(g => ({
      id: g.id, name: g.name, product: g.product, cveIds: g.vulnerability_ids,
      services: dependentServices(g.id), capacity: g.capacity,
      patchMinutes: g.patch_duration_slots * request.slot_minutes,
      initiallyAvailable: g.initially_available, patchAvailable: g.patch_available,
      maintenanceWindows: g.maintenance_windows.map(w => ({ start: time(w.start), end: time(w.end) })),
      riskIndex: selectedRisk(g.id)?.scenario_risks?.[scenario] ?? null,
      missing: selectedRisk(g.id)?.missing_fields || [],
    })),
    services: services.map(s => ({ ...s })),
    dependencies: services.flatMap(s => s.gateway_ids.map(gatewayId => ({ gatewayId, serviceId: s.id }))),
    vulnerabilities: records.map(v => ({
      id: v.cve_id, vendor: v.vendor, product: v.product, description: v.description,
      published: v.published_at, cvss: { score: v.cvss_score, version: v.cvss_version, alternatives: v.cvss_alternatives || [] },
      epss: { score: v.epss_probability, percentile: v.epss_percentile, date: v.epss_date },
      kev: { status: v.kev === true ? 'listed' : v.kev === false ? 'not_listed' : 'unknown', dateAdded: v.kev_added_date },
      ransomware: v.ransomware,
      sources: (v.sources || []).map(s => ({ label: s.name, url: s.url, retrievedAt: s.retrieved_at })),
      retrievedAt: [...new Set((v.sources || []).map(s => s.retrieved_at))].join('; ') || null,
      missing: v.missing_fields || [],
      modelMissing: [...missing].filter(field => field.startsWith(`${v.cve_id}:`)),
    })),
  };
}
