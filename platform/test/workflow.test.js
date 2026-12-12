import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('../src/stations.tsx', () => ({ mount: vi.fn(() => ({ unmount: vi.fn() })) }));

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const captured = read('../../integration/offline-default.json');
const runs = read('../public/data/engine-runs.json');
const origin = 'http://127.0.0.1:8000';
const json = value => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });
let dom;

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  dom = new JSDOM(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), { url: `${origin}/#/bunker` });
  dom.window.scrollTo = vi.fn();
  dom.window.print = vi.fn();
  for (const [name, value] of Object.entries({
    window: dom.window, document: dom.window.document, location: dom.window.location,
    localStorage: dom.window.localStorage, CustomEvent: dom.window.CustomEvent,
  })) vi.stubGlobal(name, value);
});

afterEach(() => {
  dom?.window.close();
  vi.unstubAllGlobals();
});

const main = () => document.querySelector('#main');
function go(hash) {
  // Avoid queuing a second, asynchronous hashchange in jsdom.
  dom.reconfigure({ url: `${origin}/${hash}` });
  window.dispatchEvent(new window.Event('hashchange'));
  return main().textContent;
}
const resultFor = (response, method) => [response.result, ...response.baselines].find(r => r.method === method);

async function boot(mode = 'saved') {
  const fetcher = vi.fn(async (url, init) => {
    const path = String(url);
    if (path.endsWith('/api/v1/optimise')) {
      if (mode === 'saved') throw new TypeError('Backend unavailable for replay test');
      const request = JSON.parse(String(init?.body));
      expect(request.evidence_dataset).toBe('expanded');
      expect(request.baseline_set).toBe('extended');
      expect(request.scenarios).toEqual(captured.response.request.scenarios);
      return json(captured.response);
    }
    if (path.includes('/api/v1/vulnerabilities?dataset=expanded')) return json({ vulnerabilities: captured.vulnerabilities });
    if (path.endsWith('/integration/offline-default.json')) return json(captured);
    if (path.endsWith('data/engine-runs.json')) return json(runs);
    if (path.endsWith('data/engine-vulnerabilities.json')) return json(captured.vulnerabilities);
    throw new Error(`Unexpected request: ${path}`);
  });
  vi.stubGlobal('fetch', fetcher);
  await import('../src/app.js');
  const store = await import('../src/store.ts');
  await vi.waitFor(() => expect(store.getState().running).toBe(false));
  expect(store.getState().error).toBeNull();
  expect(store.getState().response.engine_response).toEqual(captured.response);
  return { store, fetcher, mount: (await import('../src/stations.tsx')).mount };
}

test('genuine replay drives every room and separates the chosen method from its comparison', async () => {
  localStorage.setItem('nightshift.selectedPlan.v1', JSON.stringify({ id: 'STALE-SAMPLE', jobs: [], deferred: [] }));
  const { store, mount } = await boot();
  expect(main().textContent).toMatch(/THE NIGHT/);
  expect(document.querySelector('#data-status').textContent).toMatch(/SAVED COMPUTED REPLAY/i);
  expect(window.NIGHTSHIFT.getSelection().source).toBe('saved');
  expect(window.NIGHTSHIFT.getData().assets).toHaveLength(captured.response.inventory.gateways.length);
  for (const [route, title] of [['command', 'Command Room'], ['archive', 'Intelligence Archive'], ['map', 'Tactical Map'], ['strategy', 'Strategy Room'], ['briefing', 'Briefing Office']]) {
    expect(go(`#/${route}`)).toContain(title);
    expect(document.querySelector(`[data-route="${route}"]`).getAttribute('aria-current')).toBe('page');
  }
  expect(mount.mock.calls.map(call => call[1])).toEqual(['map', 'strategy']);
  const gateway = captured.response.inventory.gateways[0];
  go(`#/map/${gateway.id}`);
  expect(store.getState().gateway).toBe(gateway.id);
  go(`#/archive?q=${encodeURIComponent(gateway.id)}`);
  expect(document.querySelectorAll('.archive-row')).toHaveLength(gateway.vulnerability_ids.length);

  store.set({ method: 'cvss_first', scenario: 'missing_data' });
  const chosen = resultFor(captured.response, 'cvss');
  expect(go('#/command')).toMatch(/Saved computed replay/i);
  expect(main().textContent).toMatch(/CVSS-first/);
  expect(window.NIGHTSHIFT.getSelectedPlan().riskMeasure.value).toBe(chosen.metrics.scenario_cumulative_risk['missing-data-stress']);
  expect(window.NIGHTSHIFT.getSelectedPlan().jobs).toHaveLength(chosen.scheduled_jobs.length);
  const beforeOverlay = window.NIGHTSHIFT.getSelectedPlan();
  store.set({ compare: 'epss_first' });
  expect(window.NIGHTSHIFT.getSelectedPlan()).toEqual(beforeOverlay);
  expect(window.NIGHTSHIFT.getSelection()).toMatchObject({ method: 'cvss', scenario: 'missing-data-stress' });
  expect(go('#/briefing')).toMatch(/CVSS-first/);
  expect(main().textContent).toMatch(/Missing.data stress/i);
  expect(main().textContent).toContain(chosen.scheduled_jobs[0].gateway_id);
  expect(main().textContent).not.toContain('STALE-SAMPLE');
  document.querySelector('#print-brief').click();
  expect(window.print).toHaveBeenCalledOnce();
});

test('staffing replay replaces the complete result without remounting the active React room', async () => {
  const { store, mount } = await boot();
  go('#/strategy');
  const station = document.querySelector('.station');
  const mounted = mount.mock.results.at(-1).value;
  const replay = runs.find(r => r.request.engineers === 1 && r.request.risk_aversion === 0.5);
  await store.run({ engineers: 1, risk_aversion: 0.5 });
  expect(store.getState().error).toBeNull();
  expect(store.getState().response.engine_response).toEqual(replay);
  expect(document.querySelector('.station')).toBe(station);
  expect(mounted.unmount).not.toHaveBeenCalled();
  expect(main().textContent).toMatch(/Saved computed replay/i);
  expect(document.querySelector('#source-banner').textContent).toContain(replay.generated_at);
  expect(window.NIGHTSHIFT.getSelectedPlan().generatedAt).toBe(replay.generated_at);
  store.set({ method: 'expected', scenario: 'high_risk' });
  const chosen = resultFor(replay, 'expected');
  expect(go('#/command')).toMatch(/Expected-risk optimiser/);
  expect(window.NIGHTSHIFT.getSelectedPlan().riskMeasure.value).toBe(chosen.metrics.scenario_cumulative_risk['higher-risk']);
  expect(window.NIGHTSHIFT.getSelectedPlan().deferred).toHaveLength(chosen.unscheduled_jobs.length);
  expect(go('#/briefing')).toMatch(/Expected-risk optimiser/);
  expect(window.NIGHTSHIFT.getSelection().response.request.engineers).toBe(1);
  const accepted = window.NIGHTSHIFT.getSelection();
  // No captured result exists for this request; the displayed result must survive.
  await store.run({ engineers: 5, risk_aversion: 0.5 });
  expect(store.getState().error).toMatch(/exactly matches/);
  expect(window.NIGHTSHIFT.getSelection()).toEqual(accepted);
});

test('live dossiers retain provenance, unknown KEV and safe original-source links', async () => {
  const { store, fetcher } = await boot('live');
  expect(go('#/command')).toMatch(/Live engine result/i);
  expect(window.NIGHTSHIFT.getSelection().source).toBe('live');
  expect(fetcher.mock.calls.some(([url]) => String(url).includes('offline-default'))).toBe(false);
  const evidence = structuredClone(captured.vulnerabilities);
  const record = evidence[0];
  record.kev = null;
  record.sources.push({ name: 'Unsafe test URL', url: 'javascript:alert(1)', retrieved_at: record.sources[0].retrieved_at });
  record.description += ' <img src=x onerror="alert(1)">';
  store.selectEngineSelection({ response: captured.response, vulnerabilities: evidence, method: 'nightshift', scenario: 'nominal', source: 'live' });
  expect(go(`#/archive/${record.cve_id}`)).toContain(record.cve_id);
  const kevTerm = [...document.querySelectorAll('dt')].find(el => el.textContent === 'CISA KEV');
  expect(kevTerm.nextElementSibling.textContent).toBe('Unknown');
  expect(document.querySelector('.lead').textContent).toContain('<img src=x');
  expect(document.querySelector('.lead img')).toBeNull();
  expect(document.querySelector('.dossier-side').textContent).toContain(String(record.epss_probability));
  const links = [...document.querySelectorAll('.source-list a')];
  expect(links.some(link => link.href === record.sources[0].url)).toBe(true);
  for (const link of links) {
    expect(['http:', 'https:']).toContain(new URL(link.href).protocol);
    expect(link.rel).toContain('noopener');
    expect(link.rel).toContain('noreferrer');
  }
  expect(document.querySelector('.source-list').textContent).not.toContain('Unsafe test URL');
  expect(main().textContent).toMatch(/Source retrieval timestamp|Retrieved from NVD/i);
});

test('Operations accepts only its current same-origin frame and preserves the valid plan on rejection', async () => {
  const { store } = await boot();
  go('#/operations');
  const frame = document.querySelector('#workspace-frame');
  expect(frame.getAttribute('src')).toBe('/operations?embed=1');
  const selection = {
    type: 'nightshift:engine-selection', response: captured.response,
    vulnerabilities: captured.vulnerabilities, method: 'kev', scenario: 'higher-risk', source: 'saved',
  };
  const send = (data, from = frame.contentWindow, senderOrigin = origin) => window.dispatchEvent(new window.MessageEvent('message', {
    data, origin: senderOrigin, source: from,
  }));
  send(selection);
  expect(window.NIGHTSHIFT.getSelection()).toMatchObject({ method: 'kev', scenario: 'higher-risk' });
  expect(document.querySelector('#workspace-frame')).toBe(frame);
  const accepted = window.NIGHTSHIFT.getSelection();
  send({ ...selection, method: 'epss' }, frame.contentWindow, 'https://unrelated.example');
  expect(window.NIGHTSHIFT.getSelection()).toEqual(accepted);
  send({ ...selection, method: 'epss' }, window);
  expect(window.NIGHTSHIFT.getSelection()).toEqual(accepted);
  send({ ...selection, method: 'absent-method' });
  expect(window.NIGHTSHIFT.getSelection()).toEqual(accepted);
  expect(document.querySelector('#data-status').textContent).toMatch(/REJECTED/i);
  const missingComparison = structuredClone(captured.response);
  missingComparison.baselines = missingComparison.baselines.filter(result => result.method !== 'epss');
  send({ ...selection, response: missingComparison, method: 'epss' });
  expect(window.NIGHTSHIFT.getSelection()).toEqual(accepted);
  expect(() => store.selectEngineSelection({ ...selection, scenario: 'absent-scenario' })).toThrow();
  expect(window.NIGHTSHIFT.getSelection()).toEqual(accepted);
  expect(go('#/command')).toMatch(/KEV-first/);
  expect(window.NIGHTSHIFT.getSelectedPlan().riskMeasure.value).toBe(resultFor(captured.response, 'kev').metrics.scenario_cumulative_risk['higher-risk']);
  go('#/research');
  expect(document.querySelector('#workspace-frame').getAttribute('src')).toBe('/research-centre');
  // An earlier workspace is no longer an authorised sender after navigation.
  send({ ...selection, method: 'epss' });
  expect(window.NIGHTSHIFT.getSelection()).toEqual(accepted);
});
