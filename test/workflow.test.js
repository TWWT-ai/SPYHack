import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const computed = read('../nightshift/contracts/examples/phase2/optimise-response.json');
const evidence = read('../nightshift/datasets/processed/vulnerabilities.json');

test('computed fallback, real workspace routes and validated selected-plan handoff', async () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, { url: 'http://localhost:8000/#/bunker' });
  const win = dom.window;
  win.scrollTo = () => {};
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.location = win.location;
  globalThis.CustomEvent = win.CustomEvent;
  win.localStorage.setItem('nightshift.selectedPlan.v1', JSON.stringify({ jobs: [], deferred: [], id: 'STALE-ILLUSTRATIVE-PLAN' }));
  const calls = [];
  globalThis.fetch = async (path, init) => {
    calls.push({ path, init });
    if (path === '/integration/offline-default.json') return { ok: true, json: async () => ({ response: computed, vulnerabilities: evidence }) };
    throw new Error('Simulated engine unavailable');
  };
  await import('../app.js');
  await new Promise(resolve => setTimeout(resolve, 0));
  const main = document.querySelector('#main');
  assert.match(main.textContent, /THE NIGHT/);
  assert.match(document.querySelector('#data-status').textContent, /SAVED COMPUTED REPLAY/);
  const request = JSON.parse(calls.find(call => call.path === '/api/v1/optimise').init.body);
  assert.deepEqual(request, { baseline_set: 'extended', evidence_dataset: 'expanded', engineers: 2, risk_aversion: 0.5 });
  assert.ok(calls.some(call => call.path === '/api/v1/vulnerabilities?dataset=expanded'));
  assert.notEqual(win.NIGHTSHIFT.getSelectedPlan().id, 'STALE-ILLUSTRATIVE-PLAN');

  const route = name => {
    win.location.hash = `#/${name}`;
    win.dispatchEvent(new win.Event('hashchange'));
  };
  for (const [name, url, title] of [
    ['map', '/platform/#/tactical-map', 'Tactical Map'],
    ['strategy', '/platform/#/strategy-room', 'Strategy Room'],
    ['operations', '/operations?embed=1', 'Operations'],
    ['research', '/research-centre', 'Research Centre'],
  ]) {
    route(name);
    assert.equal(document.querySelector('#workspace-frame').getAttribute('src'), url);
    assert.match(document.querySelector('#workspace-frame').title, new RegExp(title));
    assert.doesNotMatch(main.textContent, /station reserved|will connect|illustrative fixture/i);
  }

  route('strategy');
  const frame = document.querySelector('#workspace-frame');
  const selected = { type: 'nightshift:engine-selection', response: computed, vulnerabilities: evidence, method: 'cvss', scenario: 'higher-risk', source: 'saved' };
  win.dispatchEvent(new win.MessageEvent('message', { data: selected, origin: win.location.origin, source: frame.contentWindow }));
  assert.equal(win.NIGHTSHIFT.getSelection().method, 'cvss');
  assert.equal(win.NIGHTSHIFT.getSelection().scenario, 'higher-risk');
  assert.equal(document.querySelector('#workspace-frame'), frame, 'A selected result must not destroy the sending workspace.');
  for (const [origin, sender] of [['https://unrelated.example', frame.contentWindow], [win.location.origin, win]]) {
    win.dispatchEvent(new win.MessageEvent('message', { data: { ...selected, method: 'epss' }, origin, source: sender }));
    assert.equal(win.NIGHTSHIFT.getSelection().method, 'cvss');
  }
  win.dispatchEvent(new win.MessageEvent('message', { data: { ...selected, method: 'absent-method' }, origin: win.location.origin, source: frame.contentWindow }));
  assert.equal(win.NIGHTSHIFT.getSelection().method, 'cvss');
  assert.match(document.querySelector('#data-status').textContent, /SELECTION REJECTED/);

  route('command');
  assert.match(main.textContent, /Saved computed replay/);
  assert.match(main.textContent, /Higher risk exposure \(index-hours\)/);
  assert.match(main.textContent, /CVSS-first schedule/);
  assert.match(main.textContent, /Missing model evidence/);
  assert.match(main.textContent, /passed availability/);
  route('briefing');
  assert.match(main.textContent, /CVSS-first/);
  assert.match(main.textContent, /Higher risk/);
  assert.match(main.textContent, /Saved computed replay; not reoptimised/);
  assert.match(main.textContent, /retrieved 2026-/);
  assert.doesNotMatch(main.textContent, /STALE-ILLUSTRATIVE-PLAN/);
  assert.equal(win.NIGHTSHIFT.getSelectedPlan().riskMeasure.value, computed.baselines.find(result => result.method === 'cvss').metrics.scenario_cumulative_risk['higher-risk']);

  route(`archive/${evidence[0].cve_id}`);
  assert.match(main.textContent, /FIRST EPSS/);
  assert.match(main.textContent, /Source retrieval timestamp/);
  assert.ok(document.querySelector('.source-list a').href.startsWith('https://'));
  assert.equal(win.NIGHTSHIFT.getData().assets.length, computed.inventory.gateways.length);
  dom.window.close();
});

test('live engine data is labelled live and does not request the saved replay', async () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, { url: 'http://localhost:8000/#/command' });
  const win = dom.window;
  win.scrollTo = () => {};
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.location = win.location;
  globalThis.CustomEvent = win.CustomEvent;
  const calls = [];
  globalThis.fetch = async path => {
    calls.push(path);
    if (path === '/api/v1/optimise') return { ok: true, json: async () => computed };
    if (path === '/api/v1/vulnerabilities?dataset=expanded') return { ok: true, json: async () => ({ vulnerabilities: evidence }) };
    throw new Error(`Unexpected request ${path}`);
  };
  await import('../app.js?live-workflow');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(document.querySelector('#main').textContent, /Live engine result/);
  assert.equal(win.NIGHTSHIFT.getSelection().source, 'live');
  assert.ok(!calls.includes('/integration/offline-default.json'));
  dom.window.close();
});
