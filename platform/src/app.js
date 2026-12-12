import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import '@fontsource/special-elite/400.css';
import '@fontsource/stardos-stencil/700.css';
import './shell.css';
import './styles.css';
import './texture.css';
import { adaptCommandData } from '../../command-adapter.js';
import { toBriefing } from './briefing.js';
import { mount } from './stations.tsx';
import { getSelection, getState, selectEngineSelection, set, start, subscribe } from './store.ts';

const main = document.querySelector('#main');
const status = document.querySelector('#data-status');
const state = { data: null, query: null };
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const value = (v, fallback = 'Unknown') => v === null || v === undefined || v === '' ? fallback : esc(v);
const vuln = id => state.data.vulnerabilities.find(v => v.id === id);
const serviceNames = gatewayId => state.data.dependencies.filter(d => d.gateway === gatewayId).map(d => state.data.services.find(s => s.id === d.service)?.name || d.service);
const plan = () => state.data.plan;
const gatewayLink = id => `<a class="text-link" href="#/map/${encodeURIComponent(id)}">${esc(id)}</a>`;
const gatewaysWith = cve => state.data.assets.filter(a => a.cveIds.includes(cve)).map(a => gatewayLink(a.id)).join(', ') || 'None supplied';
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
const sourceFlag = () => `<div class="notice" id="source-banner"><strong>${state.data.meta.source === 'saved' ? 'Saved computed replay' : 'Live engine result'}</strong> · Fictional hospital infrastructure and cached public evidence. ${state.data.meta.source === 'saved' ? 'This is a saved engine result; it has not been reoptimised during this visit. ' : ''}Generated ${esc(plan().generatedAt)}. Review evidence dates and model assumptions.</div>`;

function acceptSelection(selection) {
  // Validate the whole public handoff before changing the authoritative store.
  adaptCommandData(selection);
  selectEngineSelection(selection);
}
window.NIGHTSHIFT = Object.freeze({
  selectEngineSelection: acceptSelection,
  getSelection: () => structuredClone(getSelection()),
  getSelectedPlan: () => structuredClone(state.data?.plan ?? null),
  getData: () => structuredClone(state.data),
});
window.addEventListener('message', event => {
  const frame = document.querySelector('#workspace-frame');
  if (!frame || event.origin !== location.origin || event.source !== frame.contentWindow ||
      event.data?.type !== 'nightshift:engine-selection') return;
  try { acceptSelection(event.data); }
  catch (error) { status.textContent = `SELECTION REJECTED · ${error.message}`; }
});

let shown = {};
function sync() {
  const s = getState();
  const alert = document.querySelector('#shell-error');
  if (alert) { alert.hidden = !s.error; alert.textContent = s.error || ''; }
  if (s.inventory && s.response && (s.response !== shown.response || s.method !== shown.method || s.scenario !== shown.scenario)) {
    const data = toBriefing();
    shown = s;
    state.data = data;
    status.textContent = data.meta.source === 'saved' ? 'SAVED COMPUTED REPLAY · SYNTHETIC INVENTORY' : 'LIVE ENGINE RESULT · SYNTHETIC INVENTORY';
    render();
  } else if (!state.data) {
    status.textContent = s.error ? 'DATA NOT LOADED' : 'LOADING…';
    render();
  }
}

function pageHeader(kicker, title, sub, size = '') { return `<div class="page-heading ${size}"><div><span class="eyebrow">${esc(kicker)}</span><h1>${esc(title)}</h1><p>${esc(sub)}</p></div><span class="header-stamp">N / 26</span></div>`; }
function bunker() {
  return `<section class="bunker-page">
    <div class="bunker-intro"><span class="eyebrow">FIELD STATION 01 / OPERATIONS ENTRANCE</span><h1>THE NIGHT<br>WATCH BEGINS.</h1><p>One fictional hospital network. Choose a station to inspect intelligence, compare maintenance plans or assemble a briefing.</p><a class="button" href="#/command">OPEN COMMAND ROOM <span>→</span></a></div>
    <div class="bunker-art" aria-label="Illustrated operations room with five navigation objects">
      <div class="wall-crack crack-one"></div><div class="wall-crack crack-two"></div><div class="wall-sign">NIGHTSHIFT<br><small>OPERATIONS / 1945</small></div>
      <a class="object object-map" href="#/map" aria-label="Hospital wall map, open Tactical Map"><span class="map-grid"></span><span class="map-cross">✚</span><span class="object-tag">03 / TACTICAL MAP</span></a>
      <a class="object object-board" href="#/strategy" aria-label="Mechanical planning board, open Strategy Room"><span class="board-lines">╳ ── ╳<br>│ ── │<br>╳ ── ╳</span><span class="object-tag">04 / STRATEGY ROOM</span></a>
      <a class="object object-cabinet" href="#/archive" aria-label="Classified filing cabinet, open Intelligence Archive"><span class="cabinet-drawer">CLASSIFIED <i></i></span><span class="cabinet-drawer">DOSSIERS <i></i></span><span class="cabinet-drawer">CVE INDEX <i></i></span><span class="object-tag">02 / INTELLIGENCE ARCHIVE</span></a>
      <div class="desk"><span class="desk-lamp">◉</span><span class="desk-radio"></span><div class="desk-edge"></div></div>
      <a class="object object-console" href="#/command" aria-label="Military control console, open Command Room"><span class="console-meter">◔ ◔ ◔</span><span class="console-buttons">● ● ● ●</span><span class="object-tag">01 / COMMAND ROOM</span></a>
      <a class="object object-typewriter" href="#/briefing" aria-label="Typewriter, open Briefing Office"><span class="paper">TOP SECRET<br>─────────</span><span class="keys">● ● ● ● ●<br> ● ● ● ● ●<br>● ● ● ● ●</span><span class="object-tag">05 / BRIEFING OFFICE</span></a>
      <span class="floor-caption">INTERACTIVE OPERATIONS ROOM · SELECT AN OBJECT</span>
    </div>
    <div class="bunker-mobile-links"><a href="#/command">01 Command Room</a><a href="#/archive">02 Intelligence Archive</a><a href="#/map">03 Tactical Map</a><a href="#/strategy">04 Strategy Room</a><a href="#/briefing">05 Briefing Office</a></div>
  </section>`;
}
function command() {
  const p = plan(), assets = state.data.assets, cves = new Set(assets.flatMap(a => a.cveIds || []));
  const scheduled = new Set(p.jobs.map(j => j.gatewayId)), deferred = new Set(p.deferred.map(d => d.gatewayId));
  const kev = state.data.vulnerabilities.filter(v => cves.has(v.id) && v.kev?.status === 'listed').length;
  const risk = p.riskMeasure;
  return `${pageHeader('01 / SITUATION OVERVIEW', 'Command Room', 'The current gateway inventory, selected maintenance plan and evidence-backed priorities.')}${sourceFlag()}
    <div class="metrics">
      <div class="metric"><span>MODELLED HOSPITAL RISK</span><strong>${risk?.value !== undefined && risk?.value !== null ? esc(Number(risk.value).toLocaleString('en-GB', { maximumFractionDigits: 2 })) : '—'}</strong><small>${risk?.label ? esc(risk.label) : 'Measure awaiting backend definition'}</small></div>
      <div class="metric"><span>VPN GATEWAYS</span><strong>${assets.length}</strong><small>${scheduled.size} scheduled · ${deferred.size} deferred</small></div>
      <div class="metric"><span>UNIQUE CVEs</span><strong>${cves.size}</strong><small>${kev} listed in supplied KEV evidence</small></div>
      <div class="metric"><span>PLAN COMPLETION</span><strong class="metric-word">${value(p.completion?.status, 'Unknown')}</strong><small>${value(p.validation?.status, 'Not checked')} availability</small></div>
    </div>
    <p class="interpretation">${risk?.definition ? esc(risk.definition) : 'The team has not agreed a definition for aggregate hospital risk.'} A modelled risk measure is not the probability of an attack on this hospital.</p>
    <div class="two-col"><section class="panel"><div class="panel-head"><span class="eyebrow">GATEWAY STATUS</span><h2>Maintenance ledger</h2></div><div class="ledger">${assets.map(a => { const job = p.jobs.find(j => j.gatewayId === a.id), d = p.deferred.find(x => x.gatewayId === a.id); return `<article class="ledger-row"><div><strong>${gatewayLink(a.id)}</strong><small>${esc(a.name || `${a.vendor || ''} ${a.product || ''}`)}</small><div class="cve-line">${cveLinks(a.cveIds)}</div></div><div>${job ? badge('SCHEDULED', 'good') : d ? badge('DEFERRED', 'warn') : badge('NO JOB SUPPLIED')}<small>${job ? `${fmt(job.start)} → ${fmt(job.end)} UTC<br>${value(job.reason, 'No timing reason supplied')}` : value(d?.reason, 'No maintenance reason supplied')}</small></div></article>`; }).join('')}</div></section>
    <section class="panel"><div class="panel-head"><span class="eyebrow">SELECTED PLAN</span><h2>Plan integrity</h2></div><div class="status-pair"><div><span>COMPLETION</span>${badge(value(p.completion?.status, 'Unknown'))}<p>${value(p.completion?.explanation, 'No explanation supplied.')}</p></div><div><span>SERVICE AVAILABILITY CHECK</span>${badge(value(p.validation?.status, 'Not checked'), p.validation?.status === 'passed' ? 'good' : 'warn')}<p>${value(p.validation?.explanation, 'No validation explanation supplied.')}</p></div></div><a class="button secondary" href="#/strategy">CHANGE THE PLAN →</a> <a class="button secondary" href="#/briefing">ASSEMBLE BRIEFING →</a></section></div>
    <section class="panel recommendations"><div class="panel-head"><span class="eyebrow">PRIORITY ACTIONS</span><h2>Recommended attention</h2></div>${(p.recommendations || []).length ? p.recommendations.map((r,i) => `<article class="recommendation"><span class="rank">${String(i+1).padStart(2,'0')}</span><div><h3>${esc(r.action || 'Review gateway')} · ${esc(r.gatewayId)}</h3><p>${value(r.reason, 'No rationale supplied.')}</p><div class="cve-line">Supporting records: ${cveLinks(r.cveIds)}</div></div><a class="arrow-link" href="#/archive?q=${encodeURIComponent(r.gatewayId)}" aria-label="Inspect ${esc(r.gatewayId)} in archive">↗</a></article>`).join('') : '<p class="empty">No priority recommendations supplied by the selected plan.</p>'}</section>`;
}
function archive(route) {
  const id = route[1] ? decodeURIComponent(route[1]) : null;
  if (id) return dossier(id);
  const query = state.query ?? new URLSearchParams((location.hash.split('?')[1] || '')).get('q') ?? '';
  const rows = state.data.vulnerabilities.filter(v => `${v.id} ${v.vendor} ${v.product} ${v.description} ${state.data.assets.filter(a => (a.cveIds || []).includes(v.id)).map(a => a.id).join(' ')}`.toLowerCase().includes(query.toLowerCase()));
  return `${pageHeader('02 / EVIDENCE INDEX', 'Intelligence Archive', 'Search public vulnerability records and trace each one to a fictional gateway.')}${sourceFlag()}<div class="archive-tools"><label for="archive-search">SEARCH DOSSIERS</label><input id="archive-search" type="search" placeholder="CVE, vendor, product or gateway ID" value="${esc(query)}" autocomplete="off"><span>${rows.length} / ${state.data.vulnerabilities.length} records</span></div><div class="archive-list">${rows.map(v => `<article class="archive-row"><div class="archive-id"><span class="eyebrow">VULNERABILITY RECORD</span><h2><a href="#/archive/${encodeURIComponent(v.id)}">${esc(v.id)}</a></h2><p>${esc(v.vendor || 'Unknown vendor')} / ${esc(v.product || 'Unknown product')}</p></div><div><span class="mini-label">ASSOCIATED GATEWAYS</span><p>${gatewaysWith(v.id)}</p></div><div><span class="mini-label">PUBLIC SIGNALS</span><p>CVSS ${v.cvss?.score == null ? 'unknown' : esc(v.cvss.score)} · EPSS ${v.epss?.score == null ? 'unknown' : esc(v.epss.score)}<br>KEV ${v.kev?.status === 'listed' ? 'listed' : v.kev?.status === 'not_listed' ? 'no match in snapshot' : 'unknown'}</p></div><a class="arrow-link" href="#/archive/${encodeURIComponent(v.id)}" aria-label="Open ${esc(v.id)} dossier">↗</a></article>`).join('') || '<p class="empty">No records match this search.</p>'}</div>`;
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
    <section class="brief-section"><span class="section-number">02</span><div><h3>Scheduled maintenance</h3><p>Planning window: ${fmt(p.window?.start)} to ${fmt(p.window?.end)}. Times shown in ${value(p.timezone, 'the supplied time zone')}.</p>${jobs.map(j => `<p><strong>${esc(j.gatewayId)}</strong> · ${fmt(j.start)} to ${fmt(j.end)} · ${esc((j.cveIds || []).join(', ') || 'CVEs not supplied')}. ${value(j.reason, 'Timing reason not supplied.')} Services: ${esc(serviceNames(j.gatewayId).join(', ') || 'not supplied')}.</p>`).join('') || '<p>No jobs supplied.</p>'}</div></section>
    <section class="brief-section"><span class="section-number">03</span><div><h3>Outstanding work and availability</h3><p><strong>Plan completion: ${value(p.completion?.status)}.</strong> ${value(p.completion?.explanation, 'No explanation supplied.')}</p>${deferred.map(d => `<p><strong>${esc(d.gatewayId)} deferred</strong> (${esc((d.cveIds || []).join(', ') || 'CVEs not supplied')}). ${value(d.reason, 'Reason not supplied.')}</p>`).join('') || '<p>No deferred gateways supplied.</p>'}<p><strong>Service availability check: ${value(p.validation?.status, 'Not checked')}.</strong> ${value(p.validation?.explanation, 'No validation result supplied.')}</p></div></section>
    <section class="brief-section"><span class="section-number">04</span><div><h3>Evidence, assumptions and limits</h3><p>Public vulnerability sources support the CVE records. Gateway assignment, hospital services, staffing and schedule are synthetic.</p><p><strong>Calculation source:</strong> ${state.data.meta.source === 'saved' ? 'Saved computed replay; not reoptimised during this visit.' : 'Live local engine calculation using cached public evidence.'}</p><p><strong>Assumptions:</strong> ${esc((p.assumptions || []).join(' ') || 'None supplied.')}</p><p><strong>Uncertainty:</strong> ${esc((p.uncertainty || []).join(' ') || 'None supplied.')}</p><p><strong>Missing or conflicting evidence:</strong> ${esc(state.data.vulnerabilities.flatMap(v => v.missing.map(m => `${v.id}: ${m}`)).join('; ') || 'No missing-data list supplied.')}</p>${state.data.illustrative ? '<p><strong>Sample plan only:</strong> a placeholder produced this schedule, not the NIGHTSHIFT engine.</p>' : ''}</div></section><div class="brief-footer">END OF BRIEF · FICTIONAL INFRASTRUCTURE · PUBLIC VULNERABILITY REFERENCES</div></article>`;
}
function briefSources(ids) { return (ids || []).map(id => { const v = vuln(id); return v ? `<span class="brief-source">${esc(id)}: ${v.sources.map(evidenceLink).join(', ') || 'no source supplied'} (retrieved ${v.retrievedAt ? esc(v.retrievedAt.slice(0, 10)) : 'unknown'})</span>` : ''; }).join(''); }
const route = () => {
  const path = (location.hash.replace(/^#\/?/, '').split('?')[0] || 'bunker').split('/');
  path[0] = ({ 'tactical-map': 'map', 'strategy-room': 'strategy' })[path[0]] || path[0];
  return path;
};
let station = null;
let workspace = null;
function render() {
  const path = route(), name = path[0];
  document.querySelectorAll('[data-route]').forEach(a => a.setAttribute('aria-current', a.dataset.route === name ? 'page' : 'false'));
  document.title = `${({ command: 'Command Room', archive: 'Intelligence Archive', map: 'Tactical Map', strategy: 'Strategy Room', briefing: 'Briefing Office', operations: 'Operations Centre', research: 'Research Centre' })[name] || 'Bunker'} · NIGHTSHIFT`;
  // Store updates keep React roots and the current Operations iframe mounted.
  if (station?.name === name || (workspace === name && document.querySelector('#workspace-frame'))) {
    const banner = document.querySelector('#source-banner');
    if (banner && state.data) banner.outerHTML = sourceFlag();
    return;
  }
  workspace = null;
  station?.root.unmount();
  station = null;
  if (name === 'operations' || name === 'research') {
    workspace = name;
    const title = name === 'operations' ? 'Operations Centre' : 'Research Centre';
    const src = name === 'operations' ? '/operations?embed=1' : '/research-centre';
    main.innerHTML = `${pageHeader(name === 'operations' ? '06 / DECISION LAB' : '07 / PUBLIC DATA INVESTIGATION', title, name === 'operations' ? 'Inspect schedule checks, test alternative decisions and review the saved studies.' : 'Investigate the separate 25-CVE VPN catalogue and its source-backed findings.', 'compact')}<iframe id="workspace-frame" class="workspace-frame" src="${src}" title="${title}"></iframe>`;
    return;
  }
  const views = { command, briefing, archive: () => archive(path), map: () => stationPage('03 / SERVICE DEPENDENCIES', 'Tactical Map', 'Choose a gateway to see which services depend on it, or a service to see its gateways.'), strategy: () => stationPage('04 / MAINTENANCE PLANNING', 'Strategy Room', 'Set the night shift, run the plan and compare it with simpler patching orders.') };
  if (!views[name]) { main.innerHTML = bunker(); return; }
  if (!state.data) { main.innerHTML = getState().error ? `<div class="notice" role="alert">${esc(getState().error)} <button class="button" id="retry" type="button">TRY AGAIN</button></div>` : '<div class="notice">Loading the plan…</div>'; return; }
  main.innerHTML = views[name]();
  if (name === 'map' || name === 'strategy') station = { name, root: mount(main.querySelector('.station'), name) };
}
const stationPage = (kicker, title, sub) => `${pageHeader(kicker, title, sub, 'compact')}${sourceFlag()}<div class="station"></div>`;
/** #/map/GW-02 opens the map with that gateway selected. */
function openLinkedGateway() { const [name, id] = route(); if (name === 'map' && id) set({ gateway: decodeURIComponent(id), service: null }); }
window.addEventListener('hashchange', () => { state.query = null; openLinkedGateway(); render(); document.querySelector('#main')?.focus({ preventScroll: true }); window.scrollTo(0, 0); });
document.addEventListener('input', e => { if (e.target?.id === 'archive-search') { state.query = e.target.value; const start = e.target.selectionStart; render(); const input = document.querySelector('#archive-search'); input?.focus(); input?.setSelectionRange(start, start); } });
document.addEventListener('click', e => { if (e.target?.id === 'print-brief') window.print(); if (e.target?.id === 'retry') start(); if (e.target?.classList?.contains('menu-toggle')) { const nav = document.querySelector('#primary-nav'), open = nav.classList.toggle('open'); e.target.setAttribute('aria-expanded', String(open)); } if (e.target?.closest('.primary-nav a')) { document.querySelector('#primary-nav').classList.remove('open'); document.querySelector('.menu-toggle').setAttribute('aria-expanded', 'false'); } });
openLinkedGateway();
subscribe(sync);
sync();
start();
