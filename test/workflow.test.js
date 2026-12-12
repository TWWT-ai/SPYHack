import test from 'node:test';
import assert from 'node:assert/strict';

test('direct routes, dossier evidence and selected-plan handoff', async () => {
  const listeners = new Map();
  const main = { innerHTML: '', focus() {} };
  const status = { textContent: '' };
  const links = ['bunker', 'command', 'archive', 'map', 'strategy', 'briefing'].map(route => ({ dataset: { route }, setAttribute() {} }));
  globalThis.location = { hash: '#/bunker' };
  globalThis.document = {
    title: '', querySelector: selector => selector === '#main' ? main : selector === '#data-status' ? status : null,
    querySelectorAll: () => links,
    addEventListener(name, fn) { listeners.set(`document:${name}`, fn); }
  };
  globalThis.window = {
    NIGHTSHIFT: null, scrollTo() {},
    addEventListener(name, fn) { listeners.set(name, fn); },
    dispatchEvent(event) { listeners.get(event.type)?.(event); },
    print() {}
  };
  const storage = new Map();
  globalThis.localStorage = { getItem: key => storage.get(key) || null, setItem: (key, val) => storage.set(key, val) };
  globalThis.fetch = async () => { throw new Error('offline'); };
  await import('../app.js');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(main.innerHTML, /THE NIGHT/);
  assert.match(status.textContent, /ILLUSTRATIVE/);

  for (const [route, expected] of [['command', 'Command Room'], ['archive', 'Intelligence Archive'], ['map', 'Tactical Map'], ['strategy', 'Strategy Room'], ['briefing', 'Briefing Office']]) {
    location.hash = `#/${route}`;
    listeners.get('hashchange')();
    assert.match(main.innerHTML, new RegExp(expected));
  }

  location.hash = '#/archive/CVE-2023-4966';
  listeners.get('hashchange')();
  assert.match(main.innerHTML, /CVSS/);
  assert.match(main.innerHTML, /EPSS/);
  assert.match(main.innerHTML, /Unknown/);

  location.hash = '#/archive?q=VPN-GW-01';
  listeners.get('hashchange')();
  assert.match(main.innerHTML, /CVE-2024-21887/);
  assert.doesNotMatch(main.innerHTML, /CVE-2023-4966/);
  listeners.get('document:input')({ target: { id: 'archive-search', value: 'CVE-2023-4966', selectionStart: 13 } });
  assert.match(main.innerHTML, /CVE-2023-4966/);
  assert.doesNotMatch(main.innerHTML, /CVE-2024-21887/);

  const revised = {
    id: 'BACKEND-PLAN-2', method: 'NIGHTSHIFT', timezone: 'Europe/London', jobs: [],
    deferred: [{ gatewayId: 'VPN-GW-01', cveIds: ['CVE-2024-21887'], reason: 'Crew unavailable' }],
    recommendations: [], completion: { status: 'partial', explanation: 'One gateway deferred' },
    validation: { status: 'passed', explanation: 'Required capacity retained' }
  };
  window.NIGHTSHIFT.selectPlan(revised);
  location.hash = '#/briefing';
  listeners.get('hashchange')();
  assert.match(main.innerHTML, /BACKEND-PLAN-2/);
  assert.match(main.innerHTML, /Crew unavailable/);
  assert.match(main.innerHTML, /Required capacity retained/);
  assert.doesNotMatch(main.innerHTML, /JOB-01/);
  assert.equal(window.NIGHTSHIFT.getSelectedPlan().id, 'BACKEND-PLAN-2');
});
