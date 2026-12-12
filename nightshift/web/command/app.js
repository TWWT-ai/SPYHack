import { adaptCommandData } from './command-adapter.js';

const main = document.querySelector('#main');
const status = document.querySelector('#data-status');
const state = { data: { assets: [], vulnerabilities: [], services: [], dependencies: [], summary: {}, plan: null }, source: 'loading', selection: null, query: null, error: null };
let selectionVersion = 0;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const value = (v, fallback = 'Unknown') => v === null || v === undefined || v === '' ? fallback : esc(v);
const gateway = id => state.data.assets.find(a => a.id === id);
const vuln = id => state.data.vulnerabilities.find(v => v.id === id);
const serviceNames = gatewayId => {
  const linked = (state.data.dependencies || []).filter(d => (d.gatewayId || d.assetId) === gatewayId).map(d => {
    const id = d.serviceId || d.targetServiceId;
    return (state.data.services || []).find(s => s.id === id)?.name || id;
  }).filter(Boolean);
  return linked.length ? linked : (gateway(gatewayId)?.services || []);
};
const emptyPlan = { id: 'NO-PLAN-SELECTED', method: 'No selected plan', jobs: [], deferred: [], recommendations: [], completion: { status: 'unknown', explanation: 'No selected optimiser result was supplied.' }, validation: { status: 'not_checked', explanation: 'No availability result was supplied.' }, assumptions: [], uncertainty: [] };
const plan = () => state.data.plan || emptyPlan;
const fmt = iso => {
  if (!iso) return 'Unknown';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? esc(iso) : new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: plan().timezone || 'Europe/London' }).format(date);
};
const badge = (text, tone = '') => `<span class="badge ${tone}">${esc(text)}</span>`;
const cveLinks = ids => (ids || []).map(id => `<a class="text-link" href="#/archive/${encodeURIComponent(id)}">${esc(id)}</a>`).join(' · ') || 'None supplied';
const evidenceLink = source => {
  try { const url = new URL(source.url); if (!['https:', 'http:'].includes(url.protocol)) return ''; return `<a class="text-link" href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${esc(source.label || url.hostname)} ↗</a>`; }
  catch { return ''; }
};
const sourceFlag = () => `<div class="notice"><strong>${state.source === 'live' ? 'Live engine result' : state.source === 'saved' ? 'Saved computed replay' : 'Engine data pending'}</strong> - Fictional hospital infrastructure, computed maintenance plan and cached public evidence. ${state.source === 'saved' ? 'This is a saved engine result; it has not been reoptimised during this visit. ' : ''}Generated: ${esc(plan().generatedAt || 'not available')}. Review model assumptions and evidence dates.</div>`;

function updateStatus() {
  status.textContent = state.source === 'live' ? 'LIVE ENGINE RESULT · SYNTHETIC INVENTORY'
    : state.source === 'saved' ? 'SAVED COMPUTED REPLAY · SYNTHETIC INVENTORY'
      : state.source === 'loading' ? 'LOADING ENGINE RESULT…' : 'ENGINE DATA UNAVAILABLE';
}

function selectEngineSelection(selection) {
  // Construct the entire view before publishing it: a rejected selection leaves the old result intact.
  const data = adaptCommandData(selection);
  state.data = data;
  state.selection = structuredClone({
    response: selection.response, vulnerabilities: selection.vulnerabilities,
    method: data.meta.method, scenario: data.meta.scenario, source: selection.source,
  });
  state.source = selection.source;
  state.error = null;
  selectionVersion++;
  updateStatus();
  // Replacing an iframe here would destroy the workspace that just published the result.
  if (!document.querySelector('#workspace-frame')) render();
}
window.NIGHTSHIFT = Object.freeze({
  selectEngineSelection,
  getSelection: () => structuredClone(state.selection),
  getSelectedPlan: () => structuredClone(plan()),
  getData: () => structuredClone(state.data),
});
window.addEventListener('message', event => {
  const frame = document.querySelector('#workspace-frame');
  if (event.origin !== location.origin || !frame || event.source !== frame.contentWindow) return;
  if (event.data?.type !== 'nightshift:engine-selection') return;
  try { selectEngineSelection(event.data); }
  catch (error) { status.textContent = `SELECTION REJECTED · ${error.message}`; }
});

async function json(path, init) {
  const response = await fetch(path, init);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

async function loadData() {
  const version = selectionVersion;
  try {
    const [response, intelligence] = await Promise.all([
      json('/api/v1/optimise', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ baseline_set: 'extended', evidence_dataset: 'expanded', engineers: 2, risk_aversion: 0.5 }),
      }),
      json('/api/v1/vulnerabilities?dataset=expanded'),
    ]);
    if (version !== selectionVersion) return;
    selectEngineSelection({ response, vulnerabilities: intelligence.vulnerabilities, source: 'live' });
  } catch (error) {
    if (version !== selectionVersion) return;
    try {
      const saved = await json('/integration/offline-default.json');
      if (version !== selectionVersion) return;
      selectEngineSelection({ response: saved.response, vulnerabilities: saved.vulnerabilities, source: 'saved' });
    } catch (savedError) {
      if (version !== selectionVersion) return;
      state.source = 'unavailable';
      state.error = `The live engine and saved computed replay could not be loaded. ${savedError.message}`;
      updateStatus();
      render();
    }
  }
}

function pageHeader(kicker, title, sub) { return `<div class="page-heading"><div><span class="eyebrow">${esc(kicker)}</span><h1>${esc(title)}</h1><p>${esc(sub)}</p></div><span class="header-stamp">N / 26</span></div>`; }
function bunker() {
  return `<section class="bunker-page">
    <div class="bunker-intro"><span class="eyebrow">FIELD STATION 01 / OPERATIONS ENTRANCE</span><h1>THE NIGHT<br>WATCH BEGINS.</h1><p>Five stations. One fictional hospital network. Choose an object in the room or go straight to a dashboard view.</p><a class="button" href="#/command">OPEN COMMAND ROOM <span>→</span></a></div>
    <div class="bunker-art" aria-label="Illustrated operations room with five navigation objects">
      <div class="wall-crack crack-one"></div><div class="wall-crack crack-two"></div><div class="wall-sign">NIGHTSHIFT<br><small>OPERATIONS / 1945</small></div>
      <a class="object object-map" href="#/map" aria-label="Hospital wall map, open Tactical Map"><span class="map-grid"></span><span class="map-cross">✚</span><span class="object-tag">01 / TACTICAL MAP</span></a>
      <a class="object object-board" href="#/strategy" aria-label="Mechanical planning board, open Strategy Room"><span class="board-lines">╳ ── ╳<br>│ ── │<br>╳ ── ╳</span><span class="object-tag">02 / STRATEGY ROOM</span></a>
      <a class="object object-cabinet" href="#/archive" aria-label="Classified filing cabinet, open Intelligence Archive"><span class="cabinet-drawer">CLASSIFIED <i></i></span><span class="cabinet-drawer">DOSSIERS <i></i></span><span class="cabinet-drawer">CVE INDEX <i></i></span><span class="object-tag">03 / INTELLIGENCE ARCHIVE</span></a>
      <div class="desk"><span class="desk-lamp">◉</span><div class="desk-edge"></div></div>
      <a class="object object-console" href="#/command" aria-label="Military control console, open Command Room"><span class="console-meter">◔ ◔ ◔</span><span class="console-buttons">● ● ● ●</span><span class="object-tag">04 / COMMAND ROOM</span></a>
      <a class="object object-typewriter" href="#/briefing" aria-label="Typewriter, open Briefing Office"><span class="paper">TOP SECRET<br>─────────</span><span class="keys">● ● ● ● ●<br> ● ● ● ● ●<br>● ● ● ● ●</span><span class="object-tag">05 / BRIEFING OFFICE</span></a>
      <span class="floor-caption">INTERACTIVE OPERATIONS ROOM · SELECT AN OBJECT</span>
    </div>
    <div class="bunker-mobile-links"><a href="#/map">01 Tactical Map</a><a href="#/strategy">02 Strategy Room</a><a href="#/archive">03 Intelligence Archive</a><a href="#/command">04 Command Room</a><a href="#/briefing">05 Briefing Office</a></div>
  </section>`;
}
function command() {
  const p = plan(), assets = state.data.assets, cves = new Set(assets.flatMap(a => a.cveIds || []));
  const scheduled = new Set(p.jobs.map(j => j.gatewayId)), deferred = new Set(p.deferred.map(d => d.gatewayId));
  const kev = state.data.vulnerabilities.filter(v => cves.has(v.id) && v.kev?.status === 'listed').length;
  const risk = p.riskMeasure || state.data.summary?.riskMeasure;
  return `${pageHeader('01 / SITUATION OVERVIEW', 'Command Room', 'The current gateway inventory, selected maintenance plan and evidence-backed priorities.')}${sourceFlag()}
    <div class="metrics">
      <div class="metric"><span>MODELLED HOSPITAL RISK</span><strong>${risk?.value !== undefined && risk?.value !== null ? esc(risk.value) : '—'}</strong><small>${risk?.label ? esc(risk.label) : 'Measure awaiting backend definition'}</small></div>
      <div class="metric"><span>VPN GATEWAYS</span><strong>${assets.length}</strong><small>${scheduled.size} scheduled · ${deferred.size} deferred</small></div>
      <div class="metric"><span>UNIQUE CVEs</span><strong>${cves.size}</strong><small>${kev} listed in supplied KEV evidence</small></div>
      <div class="metric"><span>PLAN COMPLETION</span><strong class="metric-word">${value(p.completion?.status, 'Unknown')}</strong><small>${value(p.validation?.status, 'Not checked')} availability</small></div>
    </div>
    <p class="interpretation">${risk?.definition ? esc(risk.definition) : 'The team has not agreed a definition for aggregate hospital risk.'} A modelled risk measure is not the probability of an attack on this hospital.</p>
    <div class="two-col"><section class="panel"><div class="panel-head"><span class="eyebrow">GATEWAY STATUS</span><h2>Maintenance ledger</h2></div><div class="ledger">${assets.map(a => { const job = p.jobs.find(j => j.gatewayId === a.id), d = p.deferred.find(x => x.gatewayId === a.id); return `<article class="ledger-row"><div><strong>${esc(a.id)}</strong><small>${esc(a.name || `${a.vendor || ''} ${a.product || ''}`)}</small><div class="cve-line">${cveLinks(a.cveIds)}</div></div><div>${job ? badge('SCHEDULED', 'good') : d ? badge('DEFERRED', 'warn') : badge('NO JOB SUPPLIED')}<small>${job ? `${fmt(job.start)} → ${fmt(job.end)}. ${esc(job.reason || 'No timing rationale supplied.')}` : value(d?.reason, 'No maintenance reason supplied')}</small>${a.missing?.length ? `<small class="missing-evidence">Missing model evidence: ${esc(a.missing.join('; '))}</small>` : ''}</div></article>`; }).join('')}</div></section>
    <section class="panel"><div class="panel-head"><span class="eyebrow">SELECTED PLAN</span><h2>Plan integrity</h2></div><div class="status-pair"><div><span>COMPLETION</span>${badge(value(p.completion?.status, 'Unknown'))}<p>${value(p.completion?.explanation, 'No explanation supplied.')}</p></div><div><span>SERVICE AVAILABILITY CHECK</span>${badge(value(p.validation?.status, 'Not checked'), p.validation?.status === 'passed' ? 'good' : 'warn')}<p>${value(p.validation?.explanation, 'No validation explanation supplied.')}</p></div></div><a class="button secondary" href="#/briefing">ASSEMBLE BRIEFING →</a></section></div>
    <section class="panel recommendations"><div class="panel-head"><span class="eyebrow">PRIORITY ACTIONS</span><h2>Recommended attention</h2></div>${(p.recommendations || []).length ? p.recommendations.map((r,i) => `<article class="recommendation"><span class="rank">${String(i+1).padStart(2,'0')}</span><div><h3>${esc(r.action || 'Review gateway')} · ${esc(r.gatewayId)}</h3><p>${value(r.reason, 'No rationale supplied.')}</p><div class="cve-line">Supporting records: ${cveLinks(r.cveIds)}</div></div><a class="arrow-link" href="#/archive?q=${encodeURIComponent(r.gatewayId)}" aria-label="Inspect ${esc(r.gatewayId)} in archive">↗</a></article>`).join('') : '<p class="empty">No priority recommendations supplied by the selected plan.</p>'}</section>`;
}
function archive(route) {
  const id = route[1] ? decodeURIComponent(route[1]) : null;
  if (id) return dossier(id);
  const query = state.query ?? new URLSearchParams((location.hash.split('?')[1] || '')).get('q') ?? '';
  const rows = state.data.vulnerabilities.filter(v => `${v.id} ${v.vendor} ${v.product} ${v.description} ${state.data.assets.filter(a => (a.cveIds || []).includes(v.id)).map(a => a.id).join(' ')}`.toLowerCase().includes(query.toLowerCase()));
  return `${pageHeader('02 / EVIDENCE INDEX', 'Intelligence Archive', 'Search public vulnerability records and trace each one to a fictional gateway.')}${sourceFlag()}<div class="archive-tools"><label for="archive-search">SEARCH DOSSIERS</label><input id="archive-search" type="search" placeholder="CVE, vendor, product or gateway ID" value="${esc(query)}" autocomplete="off"><span>${rows.length} / ${state.data.vulnerabilities.length} records</span></div><div class="archive-list">${rows.map(v => `<article class="archive-row"><div class="archive-id"><span class="eyebrow">VULNERABILITY RECORD</span><h2><a href="#/archive/${encodeURIComponent(v.id)}">${esc(v.id)}</a></h2><p>${esc(v.vendor || 'Unknown vendor')} / ${esc(v.product || 'Unknown product')}</p></div><div><span class="mini-label">ASSOCIATED GATEWAYS</span><p>${state.data.assets.filter(a => (a.cveIds || []).includes(v.id)).map(a => esc(a.id)).join(', ') || 'None supplied'}</p></div><div><span class="mini-label">PUBLIC SIGNALS</span><p>CVSS ${v.cvss?.score == null ? 'unknown' : esc(v.cvss.score)} · EPSS ${v.epss?.score == null ? 'unknown' : esc(v.epss.score)}<br>KEV ${v.kev?.status === 'listed' ? 'listed' : v.kev?.status === 'not_listed' ? 'no match in snapshot' : 'unknown'}</p></div><a class="arrow-link" href="#/archive/${encodeURIComponent(v.id)}" aria-label="Open ${esc(v.id)} dossier">↗</a></article>`).join('') || '<p class="empty">No records match this search.</p>'}</div>`;
}
function dossier(id) {
  const v = vuln(id);
  if (!v) return `${pageHeader('02 / EVIDENCE INDEX', 'Dossier unavailable', id)}<p class="empty">No supplied record matches this CVE ID.</p><a class="button" href="#/archive">BACK TO ARCHIVE</a>`;
  const associated = state.data.assets.filter(a => (a.cveIds || []).includes(v.id));
  const kevText = v.kev?.status === 'listed' ? `Listed${v.kev.dateAdded ? ` · added ${esc(v.kev.dateAdded)}` : ' · date unknown'}` : v.kev?.status === 'not_listed' ? 'No match in supplied KEV snapshot' : 'Unknown';
  return `${pageHeader('02 / INDIVIDUAL DOSSIER', v.id, `${v.vendor || 'Unknown vendor'} / ${v.product || 'Unknown product'}`)}${sourceFlag()}<a class="back-link" href="#/archive">← BACK TO INDEX</a><div class="dossier-grid"><section class="paper-panel"><span class="red-stamp">EVIDENCE FILE</span><h2>Identification</h2><p class="lead">${value(v.description)}</p><dl><dt>VENDOR</dt><dd>${value(v.vendor)}</dd><dt>PRODUCT</dt><dd>${value(v.product)}</dd><dt>PUBLICATION DATE</dt><dd>${value(v.published)}</dd><dt>ASSOCIATED GATEWAYS</dt><dd>${associated.map(a => esc(a.id)).join(', ') || 'None supplied'}</dd></dl><h2>Original sources</h2><div class="source-list">${(v.sources || []).map(evidenceLink).join('') || 'None supplied'}</div><p class="tiny">Source retrieval timestamp: ${value(v.retrievedAt)}. Links open the original public record.</p></section><div class="dossier-side"><section class="panel"><span class="eyebrow">TECHNICAL SEVERITY</span><h2>CVSS</h2><strong class="big-reading">${value(v.cvss?.score)}</strong><p>Version ${value(v.cvss?.version)}. CVSS describes technical severity, not local attack probability.</p></section><section class="panel"><span class="eyebrow">GLOBAL EXPLOITATION SIGNAL</span><h2>FIRST EPSS</h2><dl><dt>SCORE</dt><dd>${value(v.epss?.score)}</dd><dt>PERCENTILE</dt><dd>${value(v.epss?.percentile)}</dd><dt>SCORE DATE</dt><dd>${value(v.epss?.date)}</dd></dl><p>EPSS is a global signal. It is not the probability of an attack on this hospital.</p></section><section class="panel"><span class="eyebrow">OBSERVED EXPLOITATION</span><h2>Public evidence</h2><dl><dt>CISA KEV</dt><dd>${kevText}</dd><dt>RANSOMWARE ASSOCIATION</dt><dd>${value(v.ransomware)}</dd></dl><p>Absence from a KEV snapshot means no match in that snapshot. Unknown ransomware involvement stays unknown.</p></section><section class="panel"><span class="eyebrow">DATA QUALITY</span><h2>Missing and uncertain</h2><ul class="plain-list">${[...(v.missing || []).map(m => `Published record: ${m}`), ...(v.modelMissing || []).map(m => `Decision model: ${m}`)].map(m => `<li>${esc(m)}</li>`).join('') || '<li>No missing fields reported in the supplied record or decision model.</li>'}</ul></section></div></div>`;
}
function briefing() {
  const p = plan(), deferred = p.deferred || [], jobs = p.jobs || [];
  return `${pageHeader('05 / OPERATIONS REPORT', 'Briefing Office', 'A printable intelligence briefing assembled from the currently selected plan.')}${sourceFlag()}<div class="brief-actions"><span>SELECTED PLAN: <strong>${esc(p.id || p.method || 'Unnamed')}</strong></span><button class="button" id="print-brief" type="button">PRINT / SAVE PDF ↗</button></div><article class="brief-paper" id="printable-brief"><div class="brief-topline">NIGHTSHIFT / INTELLIGENCE EVOLVED <span>CLASSIFIED STYLE · DEMONSTRATION</span></div><div class="brief-title"><span class="red-stamp">SYNTHETIC HOSPITAL</span><h2>MAINTENANCE<br>INTELLIGENCE BRIEF</h2><p>${esc(p.scenario || 'Scenario not supplied')} · ${esc(p.method || 'Method not supplied')}</p></div><div class="brief-meta"><span>PLAN ID <strong>${value(p.id)}</strong></span><span>GENERATED <strong>${fmt(p.generatedAt)}</strong></span><span>ZONE <strong>${value(p.timezone, 'Not supplied')}</strong></span></div>
    <section class="brief-section"><span class="section-number">01</span><div><h3>Assessment and recommended attention</h3><p>${p.riskMeasure?.definition ? esc(p.riskMeasure.definition) : 'An aggregate hospital risk measure and definition have not been supplied.'} Modelled risk is not attack probability.</p>${(p.recommendations || []).map(r => `<p><strong>${esc(r.gatewayId)} — ${esc(r.action || 'Review')}</strong> (${esc((r.cveIds || []).join(', ') || 'CVE IDs not supplied')}). ${value(r.reason, 'No recommendation rationale supplied.')} ${briefSources(r.cveIds)}</p>`).join('') || '<p>No recommendations supplied.</p>'}</div></section>
    <section class="brief-section"><span class="section-number">02</span><div><h3>Scheduled maintenance</h3><p>Planning window: ${fmt(p.window?.start)} to ${fmt(p.window?.end)}. Times shown in ${value(p.timezone, 'the supplied time zone')}.</p>${jobs.map(j => `<p><strong>${esc(j.gatewayId)}</strong> · ${fmt(j.start)} to ${fmt(j.end)} · ${esc((j.cveIds || []).join(', ') || 'CVEs not supplied')}. ${value(j.reason, 'Timing reason not supplied.')} Services: ${esc((j.serviceDependencies || serviceNames(j.gatewayId)).join(', ') || 'not supplied')}.</p>`).join('') || '<p>No jobs supplied.</p>'}</div></section>
    <section class="brief-section"><span class="section-number">03</span><div><h3>Outstanding work and availability</h3><p><strong>Plan completion: ${value(p.completion?.status)}.</strong> ${value(p.completion?.explanation, 'No explanation supplied.')}</p>${deferred.map(d => `<p><strong>${esc(d.gatewayId)} deferred</strong> (${esc((d.cveIds || []).join(', ') || 'CVEs not supplied')}). ${value(d.reason, 'Reason not supplied.')}</p>`).join('') || '<p>No deferred gateways supplied.</p>'}<p><strong>Service availability check: ${value(p.validation?.status, 'Not checked')}.</strong> ${value(p.validation?.explanation, 'No validation result supplied.')}</p></div></section>
    <section class="brief-section"><span class="section-number">04</span><div><h3>Evidence, assumptions and limits</h3><p>Public vulnerability sources support the CVE records. Gateway assignment, hospital services, staffing and schedule are synthetic.</p><p><strong>Assumptions:</strong> ${esc((p.assumptions || []).join(' ') || 'None supplied.')}</p><p><strong>Uncertainty:</strong> ${esc((p.uncertainty || []).join(' ') || 'None supplied.')}</p><p><strong>Missing evidence:</strong> ${esc([...new Set(state.data.vulnerabilities.flatMap(v => v.missing || []))].join('; ') || 'No missing-data list supplied.')}</p><p><strong>Plan provenance:</strong> ${state.source === 'saved' ? 'Saved computed replay; not reoptimised during this visit.' : state.source === 'live' ? 'Live engine result.' : 'No computed result loaded.'} Generated ${fmt(p.generatedAt)}.</p></div></section><div class="brief-footer">END OF BRIEF · FICTIONAL INFRASTRUCTURE · PUBLIC VULNERABILITY REFERENCES</div></article>`;
}
function briefSources(ids) { return (ids || []).map(id => { const v = vuln(id); return v ? (v.sources || []).map(s => `<span class="brief-source">${evidenceLink(s)} (retrieved ${esc(s.retrievedAt || 'unknown')})</span>`).join(' ') : ''; }).join(' '); }
function workspace(which) {
  const views = {
    map: ['Tactical Map', '/platform/#/tactical-map', 'Explore gateways and the services that depend on them.'],
    strategy: ['Strategy Room', '/platform/#/strategy-room', 'Recompute the schedule and select the method and scenario passed to the briefing.'],
    operations: ['Operations', '/operations?embed=1', 'Inspect certificates, constraints, counterfactuals and the disclosed research case.'],
    research: ['Research Centre', '/research-centre', 'Explore the curated public vulnerability evidence and trace each record to its sources.'],
  };
  const [title, url, description] = views[which];
  return `${pageHeader('ENGINE WORKSPACE', title, description)}<section class="workspace"><p class="workspace-context">The selected computed plan is shared with Command Room and Briefing Office. Live results and saved replays are labelled inside each workspace. <a href="${url}" target="_blank" rel="noopener noreferrer">Open ${title} separately &nearr;</a></p><iframe id="workspace-frame" class="workspace-frame" title="${title} workspace" src="${url}"></iframe></section>`;
}
function render() {
  const route = (location.hash.replace(/^#\/?/, '').split('?')[0] || 'bunker').split('/');
  const name = route[0];
  document.querySelectorAll('[data-route]').forEach(a => a.setAttribute('aria-current', a.dataset.route === name ? 'page' : 'false'));
  main.innerHTML = name === 'command' ? command() : name === 'archive' ? archive(route) : name === 'briefing' ? briefing() : ['map', 'strategy', 'operations', 'research'].includes(name) ? workspace(name) : bunker();
  if (state.error) main.innerHTML = `<p class="notice" role="alert">${esc(state.error)}</p>` + main.innerHTML;
  document.title = `${({ command: 'Command Room', archive: 'Intelligence Archive', map: 'Tactical Map', strategy: 'Strategy Room', briefing: 'Briefing Office', operations: 'Operations', research: 'Research Centre' })[name] || 'Bunker'} · NIGHTSHIFT`;
}
window.addEventListener('hashchange', () => { state.query = null; render(); document.querySelector('#main').focus({ preventScroll: true }); window.scrollTo(0, 0); });
document.addEventListener('input', e => { if (e.target?.id === 'archive-search') { state.query = e.target.value; const start = e.target.selectionStart; render(); const input = document.querySelector('#archive-search'); input?.focus(); input?.setSelectionRange(start, start); } });
document.addEventListener('click', e => { if (e.target?.id === 'print-brief') window.print(); if (e.target?.classList?.contains('menu-toggle')) { const nav = document.querySelector('#primary-nav'), open = nav.classList.toggle('open'); e.target.setAttribute('aria-expanded', String(open)); } if (e.target?.closest('.primary-nav a')) { document.querySelector('#primary-nav').classList.remove('open'); document.querySelector('.menu-toggle').setAttribute('aria-expanded', 'false'); } });
render();
updateStatus();
loadData();
