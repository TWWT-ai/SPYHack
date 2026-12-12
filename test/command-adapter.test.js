import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adaptCommandData, METHOD_NAMES } from '../command-adapter.js';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const response = read('../nightshift/contracts/examples/phase2/optimise-response.json');
const vulnerabilities = read('../nightshift/datasets/processed/vulnerabilities.json');
const selection = patch => ({ response, vulnerabilities, method: 'nightshift', scenario: 'nominal', source: 'saved', ...patch });

test('actual engine fixture maps without recomputing risk or losing midnight and capacity facts', () => {
  const data = adaptCommandData(selection());
  assert.equal(data.assets.length, response.inventory.gateways.length);
  assert.equal(data.plan.riskMeasure.value, response.result.metrics.scenario_cumulative_risk.nominal);
  assert.match(data.plan.riskMeasure.label, /index-hours/);
  assert.equal(data.plan.jobs.length, response.result.scheduled_jobs.length);
  assert.equal(data.plan.deferred.length, response.result.unscheduled_jobs.length);
  assert.equal(data.plan.window.start, '2026-12-12T22:00:00.000Z');
  assert.equal(data.plan.window.end, '2026-12-13T06:00:00.000Z');
  for (const check of data.plan.validation.services) {
    const rows = response.result.validation.availability.filter(row => row.service_id === check.serviceId);
    assert.equal(check.lowestAvailable, Math.min(...rows.map(row => row.available_capacity)));
  }
  assert.equal(data.meta.inventoryName, response.inventory.name);
  assert.equal(data.plan.certificate.primary_integer_incumbent, response.result.certificate.primary_integer_incumbent);
});

test('all eleven existing methods preserve their own jobs, exposure and validation', () => {
  const methods = [response.result, ...response.baselines];
  assert.equal(methods.length, 11);
  for (const result of methods) {
    const data = adaptCommandData(selection({ method: result.method, scenario: 'higher-risk' }));
    assert.equal(data.plan.methodId, result.method);
    assert.equal(data.plan.method, METHOD_NAMES[result.method]);
    assert.equal(data.plan.riskMeasure.value, result.metrics.scenario_cumulative_risk['higher-risk']);
    assert.deepEqual(data.plan.jobs.map(job => job.gatewayId), result.scheduled_jobs.map(job => job.gateway_id));
    assert.equal(data.plan.validation.status, result.validation.valid ? 'passed' : 'failed');
  }
});

test('partial completion stays distinct from a passed availability check', () => {
  const data = adaptCommandData(selection());
  assert.equal(data.plan.completion.status, 'partial');
  assert.equal(data.plan.validation.status, 'passed');
  assert.ok(data.plan.deferred.length > 0);
});

test('missing EPSS and unknown KEV remain unknown with model and published provenance', () => {
  const records = structuredClone(vulnerabilities);
  records[0].epss_probability = null;
  records[0].kev = null;
  records[0].missing_fields = ['epss_probability', 'kev'];
  const data = adaptCommandData(selection({ vulnerabilities: records }));
  assert.equal(data.vulnerabilities[0].epss.score, null);
  assert.equal(data.vulnerabilities[0].kev.status, 'unknown');
  assert.deepEqual(data.vulnerabilities[0].missing, ['epss_probability', 'kev']);
  assert.ok(data.assets.some(asset => asset.missing.length));
  assert.ok(data.vulnerabilities.some(vulnerability => vulnerability.modelMissing.length));
  assert.ok(data.plan.uncertainty.some(text => text.includes('Decision model missing evidence:')));
});

test('unknown method and unknown scenario are rejected instead of briefing NIGHTSHIFT', () => {
  assert.throws(() => adaptCommandData(selection({ method: 'fabricated-plan' })), /not in this engine response/);
  assert.throws(() => adaptCommandData(selection({ scenario: 'fabricated-world' })), /not in this engine response/);
  assert.throws(() => adaptCommandData(selection({ source: 'illustrative_fixture' })), /provenance/);
});

test('unknown solver status and multiple maintenance windows are preserved', () => {
  const altered = structuredClone(response);
  altered.result.status = 'unknown';
  altered.result.solver_status = 'UNKNOWN_NO_CONSTRAINED_INCUMBENT';
  altered.inventory.gateways[0].maintenance_windows = [{ start: 0, end: 3 }, { start: 5, end: 12 }];
  const data = adaptCommandData(selection({ response: altered }));
  assert.equal(data.plan.completion.status, 'unknown');
  assert.equal(data.plan.solverStatus, 'UNKNOWN_NO_CONSTRAINED_INCUMBENT');
  assert.equal(data.assets[0].maintenanceWindows.length, 2);
  assert.notEqual(data.assets[0].maintenanceWindows[0].end, data.assets[0].maintenanceWindows[1].end);
});
