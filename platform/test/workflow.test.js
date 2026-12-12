import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';

vi.mock('../src/stations.tsx', () => ({ mount: vi.fn(() => ({ unmount: vi.fn() })) }));

test('routes, dossier evidence and the selected-plan handoff', async () => {
  const listeners = new Map();
  const main = { innerHTML: '', focus() {}, querySelector: () => ({}) };
  const status = { textContent: '' };
  const on = (name, fn) => listeners.set(name, fn);
  vi.stubGlobal('location', { hash: '#/bunker' });
  vi.stubGlobal('document', {
    title: '', querySelector: s => (s === '#main' ? main : s === '#data-status' ? status : null),
    querySelectorAll: () => [], addEventListener: (name, fn) => on(`document:${name}`, fn),
  });
  vi.stubGlobal('window', { scrollTo() {}, addEventListener: on, dispatchEvent: e => listeners.get(e.type)?.(e) });
  vi.stubGlobal('fetch', async url => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL(`../public/${url}`, import.meta.url), 'utf8')) }));
  const go = hash => { location.hash = hash; listeners.get('hashchange')(); return main.innerHTML; };

  await import('../src/app.js');
  const { getState, run, set } = await import('../src/store.ts');
  const { mount } = await import('../src/stations.tsx');
  expect(main.innerHTML).toMatch(/THE NIGHT/);
  await vi.waitFor(() => expect(getState().response).toBeTruthy());
  expect(status.textContent).toMatch(/SAMPLE PLAN/);

  for (const [route, title] of [['command', 'Command Room'], ['archive', 'Intelligence Archive'], ['map', 'Tactical Map'], ['strategy', 'Strategy Room'], ['briefing', 'Briefing Office']])
    expect(go(`#/${route}`)).toMatch(title);
  expect(mount.mock.calls.map(c => c[1])).toEqual(['map', 'strategy']);
  go('#/map/GW-02');
  expect(getState().gateway).toBe('GW-02');

  // A CVE outside KEV is "no match", unknown ransomware stays unknown, and an unagreed hospital risk stays blank.
  const unlisted = getState().inventory.vulnerabilities.find(v => !v.kev.listed).cve_id;
  expect(go(`#/archive/${unlisted}`)).toMatch(/No match in the KEV snapshot of/);
  expect(main.innerHTML).toMatch(/RANSOMWARE ASSOCIATION<\/dt><dd>Unknown/);
  expect(go('#/command')).toMatch(/Measure awaiting backend definition/);
  expect(go('#/archive?q=GW-02')).toMatch(/3 \/ 25 records/);

  // Staffing, method and scenario changes all reach the briefing. A comparison overlay does not.
  await run({ engineers: 1, risk_aversion: 0.5 });
  expect(go('#/briefing')).toMatch(/NIGHTSHIFT, 1 engineer,/);
  expect(main.innerHTML).toMatch(/7 of 12 gateways scheduled, 5 deferred/);
  expect(main.innerHTML).toMatch(/CVE-2023-20269: CVSS scores disagree/);
  set({ compare: 'epss_first' });
  expect(window.NIGHTSHIFT.getSelectedPlan().method).toBe('NIGHTSHIFT');
  set({ method: 'kev_first', scenario: 'missing_data' });
  expect(main.innerHTML).toMatch(/KEV-first, 1 engineer/);
  expect(main.innerHTML).toMatch(/Missing data scenario/);

  // Failed, unchecked and infeasible results are stated plainly.
  const base = getState().response;
  set({ method: 'nightshift', response: { ...base, validation: { passed: false, violations: ['EPR drops to 0 of 300.'], services: [] } } });
  expect(main.innerHTML).toMatch(/availability check: failed\.<\/strong> EPR drops to 0/);
  set({ response: { ...base, status: 'infeasible', jobs: [], validation: null } });
  expect(main.innerHTML).toMatch(/Plan completion: infeasible/);
  expect(main.innerHTML).toMatch(/availability check: not checked/);

  expect(() => window.NIGHTSHIFT.selectPlan({ jobs: [] })).toThrow(/deferred/);
});
