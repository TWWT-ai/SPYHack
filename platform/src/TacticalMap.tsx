import type { KeyboardEvent } from "react";
import { GatewayCard } from "./GatewayCard.tsx";
import { ringLayout } from "./mapLayout.ts";
import { Panel } from "./Panel.tsx";
import { dateTime, METHOD_NAME, num, planFor } from "./plans.ts";
import { set, useStore } from "./store.ts";

const W = 1000, H = 700, CX = 500, CY = 345;

/** A rounded-rectangle perimeter, like a fence line. */
function onFence(angle: number, rx: number, ry: number) {
  const a = angle - Math.PI / 2;
  const f = (v: number) => Math.sign(v) * Math.abs(v) ** 0.62;
  return { x: CX + rx * f(Math.cos(a)), y: CY + ry * f(Math.sin(a)) };
}

// Display bands only. The team has not agreed what counts as "high", so they carry numbers, not names.
export const BANDS = [
  { max: 2, fill: "#E6BFA3", ink: "#23231C" },
  { max: 4, fill: "#D18A6C", ink: "#23231C" },
  { max: 6, fill: "#A9472F", ink: "#F3EBD3" },
  { max: Infinity, fill: "#6E1F13", ink: "#F3EBD3" },
];
const band = (n: number) => BANDS.find((b) => n < b.max)!;

const SYMBOLS: [RegExp, string][] = [
  [/EPR|RECORD/i, "M-9 -10h13l5 5v15h-18z M-5 -3h10 M-5 1h10 M-5 5h7"],
  [/CALL|STAFF/i, "M-9 -9c-2 10 8 20 18 18l1-6-6-3-3 3c-4-2-6-5-7-8l3-3-3-6z"],
  [/RADIO|IMAG/i, "M-10 -11h20v22h-20z M0 -8v16 M0 -4c-4 0-6 1-7 3 M0 -4c4 0 6 1 7 3 M0 1c-4 0-5 1-6 3 M0 1c4 0 5 1 6 3"],
  [/PATH|LAB/i, "M-4 -11h8 M-2 -11v8l-8 13h20l-8-13v-8 M-6 4h12"],
  [/AMB|EMERG/i, "M-13 -6h16v13h-16z M3 -2h6l4 5v4h-10 M-8 7a3 3 0 1 0 .1 0 M8 7a3 3 0 1 0 .1 0 M-5 -3v6 M-8 0h6"],
  [/IT|ADMIN/i, "M-11 -9h22v14h-22z M-5 10h10 M0 5v5 M-7 -5l4 3-4 3 M0 1h6"],
  [/SUPPL|MAINT/i, "M-11 -6l11-5 11 5v12l-11 5-11-5z M-11 -6l11 5 11-5 M0 -1v12"],
];
const symbol = (s: string) => SYMBOLS.find(([re]) => re.test(s))?.[1] ?? "M-8 -8h16v16h-16z";

const press = (fn: () => void) => ({
  role: "button", tabIndex: 0, onClick: fn,
  onKeyDown: (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); } },
});

export function TacticalMap() {
  const { inventory: inv, response: res, method, gateway, service } = useStore();
  if (!inv || !res) return null;
  const plan = planFor(res, method);
  const angles = ringLayout(inv.assets.map((a) => a.id), inv.services.map((s) => s.id), inv.dependencies);
  const gw = new Map(inv.assets.map((a) => [a.id, onFence(angles.gateways.get(a.id)!, 428, 275)]));
  const sv = new Map(inv.services.map((s) => [s.id, onFence(angles.services.get(s.id)!, 262, 168)]));
  const risk = (id: string) => res.gateway_risks.find((r) => r.gateway_id === id)?.risk_index;

  const picked = gateway !== null || service !== null;
  const edgeOn = (e: { gateway: string; service: string }) => e.gateway === gateway || e.service === service;
  const lit = new Set(inv.dependencies.filter(edgeOn).flatMap((e) => [e.gateway, e.service]).concat(gateway ?? [], service ?? []));
  const dim = (id: string) => (picked && !lit.has(id) ? "dim" : "");
  const ranked = [...inv.assets].sort((a, b) => (risk(b.id) ?? -1) - (risk(a.id) ?? -1) || a.id.localeCompare(b.id));
  const chosen = inv.services.find((s) => s.id === service);
  const check = plan.validation?.services.find((s) => s.service_id === service);

  return (
    <div className="map-view">
      <Panel seed={3} className="sheet" label="Hospital map">
        <h2>Tactical Map</h2>
        <p className="lead">Choose a gateway to see which services depend on it, or a service to see its gateways.</p>
        <div className="scroll">
        <svg className="map" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Map of the fictional hospital with its gateways and services">
          <defs>
            <filter id="rough" x="-5%" y="-5%" width="110%" height="110%">
              <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="2" seed="4" />
              <feDisplacementMap in="SourceGraphic" scale="6" />
            </filter>
          </defs>

          <g className="terrain" filter="url(#rough)" aria-hidden="true">
            {[0, 1, 2].map((i) => <path key={i} d={`M${-20 + i * 14} ${560 + i * 24}C120 ${500 + i * 26} 160 ${640 + i * 20} 330 ${690 + i * 12}`} />)}
            {[0, 1, 2].map((i) => <path key={i} d={`M${690 + i * 30} ${-10}C740 ${60 - i * 14} 880 ${30 - i * 8} ${1010} ${150 - i * 34}`} />)}
            <path className="road" d="M500 720L500 430 M500 260L500 -20" />
            <rect className="fence" x="72" y="70" width="856" height="550" />
            <rect className="fence inner" x="80" y="78" width="840" height="534" />
            {/* main block */}
            <path className="block" d="M415 300h170v95h-170z M415 300l18-22h170l-18 22 M585 300l18-22v95l-18 22" />
            <path d="M430 318h14v12h-14z M456 318h14v12h-14z M530 318h14v12h-14z M556 318h14v12h-14z M430 360h14v12h-14z M456 360h14v12h-14z M530 360h14v12h-14z M556 360h14v12h-14z M488 372h24v23h-24z" />
            <path className="cross" d="M494 314h12v11h11v12h-11v11h-12v-11h-11v-12h11z" />
          </g>
          <text className="block-name" x="500" y="421" textAnchor="middle">{inv.name ?? "Fictional hospital"}</text>

          <g>
            {inv.dependencies.map((e) => {
              const a = gw.get(e.gateway), b = sv.get(e.service);
              if (!a || !b) return null;
              const mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.12, my = (a.y + b.y) / 2 - (b.x - a.x) * 0.12;
              return <path key={e.gateway + e.service} className={`link ${edgeOn(e) ? "on" : picked ? "dim" : ""}`} d={`M${a.x} ${a.y}Q${mx} ${my} ${b.x} ${b.y}`} />;
            })}
          </g>

          {inv.services.map((s) => {
            const p = sv.get(s.id)!;
            const c = plan.validation?.services.find((x) => x.service_id === s.id);
            const ok = c && c.lowest_available >= c.required_capacity;
            return (
              <g key={s.id} transform={`translate(${p.x} ${p.y})`} className={`service ${dim(s.id)} ${lit.has(s.id) ? "on" : ""}`}
                {...press(() => set({ service: service === s.id ? null : s.id, gateway: null }))} aria-pressed={service === s.id}
                aria-label={`${s.name}. Needs ${s.required_capacity} synthetic capacity units. ${c ? `Lowest in this plan is ${c.lowest_available}.` : "Not checked."}`}>
                <rect className="hit" x="-62" y="-42" width="124" height="92" />
                <g filter="url(#rough)"><path className="hut" d="M-44 -18L0 -38L44 -18V20H-44z M-50 -16L0 -39L50 -16" /></g>
                <path className="symbol" d={symbol(`${s.id}`)} transform="translate(0 2)" />
                <rect className="label-bg" x="-60" y="23" width="120" height="33" />
                <text className="name" y="36" textAnchor="middle">{s.id}</text>
                <text className="sub" y="51" textAnchor="middle">{c ? `${ok ? "✓" : "✕"} ${c.lowest_available} of ${c.required_capacity}` : "not checked"}</text>
              </g>
            );
          })}

          {inv.assets.map((a) => {
            const p = gw.get(a.id)!, r = risk(a.id), b = r === undefined ? null : band(r);
            return (
              <g key={a.id} transform={`translate(${p.x} ${p.y})`} className={`gateway ${dim(a.id)} ${gateway === a.id ? "picked" : ""}`}
                {...press(() => set({ gateway: gateway === a.id ? null : a.id, service: null }))} aria-pressed={gateway === a.id}
                aria-label={`${a.id}, ${a.product_family}. Risk index ${num(r)}.`}>
                <rect className="hit" x="-36" y="-34" width="72" height="72" />
                <path className="flag" d="M-28 -28L27 -30L29 4L-27 6Z" fill={b?.fill ?? "#B9AE8B"} />
                <text className="value" y="-5" textAnchor="middle" style={{ fill: b?.ink ?? "#23231C" }}>{r === undefined ? "?" : num(r)}</text>
                <path className="barrier" d="M-27 11H27" />
                <rect className="label-bg" x="-28" y="16" width="56" height="18" />
                <text className="name" y="30" textAnchor="middle">{a.name ?? a.id}</text>
              </g>
            );
          })}

          <g className="compass" transform="translate(950 660)" aria-hidden="true"><path d="M0 -26L6 0L0 26L-6 0z M-20 0H20" /><text y="-30" textAnchor="middle">N</text></g>
        </svg>
        </div>
        <div className="legend">
          <span><b>Flag: risk index</b></span>
          {BANDS.map((b, i) => (
            <span key={b.max}><i style={{ background: b.fill }} />{i === BANDS.length - 1 ? "6 and over" : `${i ? BANDS[i - 1].max : 0} to under ${b.max}`}</span>
          ))}
          <span><b>Building: lowest synthetic capacity units available in the {METHOD_NAME[method]} plan, of those needed.</b> ✓ enough, ✕ too few</span>
        </div>
        <p className="fine">The 0/2/4/6+ colour bands display the backend's risk index only, not validated severity classes. Capacity units are synthetic, not measured sessions. The risk index does not predict the chance of an attack.</p>
      </Panel>

      <Panel seed={8} className="dossier" label="Selected record">
        {gateway ? (
          <GatewayCard id={gateway} inv={inv} res={res} method={method} />
        ) : chosen ? (
          <div className="card">
            <header><h3>{chosen.id}</h3><p>{chosen.name}</p></header>
            <h4>Capacity in the {METHOD_NAME[method]} plan</h4>
            {check ? (
              <>
                <p>It needs <b>{check.required_capacity} synthetic capacity units</b> at all times. The lowest point is <b>{check.lowest_available}</b>, from {dateTime(check.lowest_at)} UTC.</p>
                <p>{check.lowest_available >= check.required_capacity ? "The requirement is met all shift." : <b className="mark">The requirement is not met.</b>}</p>
              </>
            ) : <p>It needs {chosen.required_capacity} synthetic capacity units. The backend hasn't checked this plan.</p>}
            <h4>Gateways that support it</h4>
            <ul>
              {inv.dependencies.filter((d) => d.service === chosen.id).map((d) => (
                <li key={d.gateway}><button className="link-button" onClick={() => set({ gateway: d.gateway, service: null })}>{d.gateway}</button> contributes {inv.assets.find((a) => a.id === d.gateway)?.capacity} synthetic capacity units</li>
              ))}
            </ul>
            <p className="fine">Several gateways can still fall short if their combined capacity is below what the service needs.</p>
          </div>
        ) : (
          <div className="card">
            <header><h3>Gateway register</h3></header>
            <p>Sorted by the backend's risk index.</p>
            <table>
              <thead><tr><th scope="col">Gateway</th><th scope="col">Product</th><th scope="col">Risk</th></tr></thead>
              <tbody>
                {ranked.map((a) => (
                  <tr key={a.id}>
                    <th scope="row"><button className="link-button" onClick={() => set({ gateway: a.id, service: null })}>{a.id}</button></th>
                    <td>{a.product_family}</td><td>{num(risk(a.id))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {picked && <button className="plate small" onClick={() => set({ gateway: null, service: null })}>Back to the register</button>}
      </Panel>
    </div>
  );
}
