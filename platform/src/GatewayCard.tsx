import { dateTime, METHOD_NAME, num, planFor, span } from "./plans.ts";
import type { Inventory, OptimiseResponse, Method, Vulnerability } from "./types.ts";

const pct = (n: number) => (n < 0.01 ? "under 1%" : `${Math.round(n * 100)}%`);

function Flaw({ id, v }: { id: string; v?: Vulnerability }) {
  if (!v) return <tr><th scope="row">{id}</th><td colSpan={3}>No evidence record supplied</td></tr>;
  return (
    <tr>
      <th scope="row">{id}</th>
      <td>{v.cvss ? v.cvss.score.toFixed(1) : "Unknown"}</td>
      <td>{v.epss ? pct(v.epss.probability_30d) : "Unknown"}</td>
      <td className={v.kev.listed ? "mark" : ""}>{v.kev.listed == null ? "Unknown" : v.kev.listed ? "Yes" : "Not listed"}</td>
    </tr>
  );
}

/** Everything the backend says about one gateway, shared by the map and the planning board. */
export function GatewayCard({ id, inv, res, method }: { id: string; inv: Inventory; res: OptimiseResponse; method: Method }) {
  const a = inv.assets.find((x) => x.id === id);
  if (!a) return <p>{id} is not in the inventory.</p>;
  const plan = planFor(res, method);
  const risk = res.gateway_risks.find((r) => r.gateway_id === id);
  const job = plan.jobs.find((j) => j.gateway_id === id);
  const deferred = plan.unscheduled.find((u) => u.gateway_id === id);
  const linked = inv.dependencies.filter((d) => d.gateway === id).map((d) => d.service);
  return (
    <div className="card">
      <header>
        <h3>{a.name ?? id}</h3>
        <p>{id}</p>
        <p>{a.product_family}<br />{a.software_version}</p>
        <p className="index"><b>{num(risk?.risk_index)}</b> risk index</p>
      </header>

      <h4>Maintenance in the {METHOD_NAME[method]} plan</h4>
      {job ? (
        <>
          <p className="when">{span(job.start, job.end)} UTC</p>
          <p>{job.engineers} engineer{job.engineers === 1 ? "" : "s"}, one update for {job.cve_ids.length} flaw{job.cve_ids.length === 1 ? "" : "s"}. The flaws stay open until it finishes.</p>
          <p><b>Why then: </b>{job.reason ?? "The backend gave no reason."}</p>
        </>
      ) : deferred ? (
        <p><b className="mark">Deferred. </b>{deferred.reason ?? "The backend gave no reason."}</p>
      ) : (
        <p>This gateway is not mentioned in the plan.</p>
      )}

      <h4>Why it has priority</h4>
      <p>{risk?.explanation ?? "The backend gave no explanation."}</p>
      {!!risk?.missing.length && <p><b>Missing evidence: </b>{risk.missing.join("; ")}</p>}

      <h4>Flaws</h4>
      <div className="scroll">
        <table>
          <thead><tr><th scope="col">CVE</th><th scope="col">CVSS</th><th scope="col">EPSS</th><th scope="col">CISA KEV</th></tr></thead>
          <tbody>{(job?.cve_ids ?? a.cve_ids).map((c) => <Flaw key={c} id={c} v={inv.vulnerabilities.find((v) => v.cve_id === c)} />)}</tbody>
        </table>
      </div>

      <h4>Services that depend on it</h4>
      <ul>{linked.map((s) => <li key={s}><b>{s}</b> {inv.services.find((x) => x.id === s)?.name}</li>)}</ul>
      <p className="fine">Contributes {a.capacity} synthetic capacity units. Update takes {a.patch_minutes} minutes. Initially available: {a.initially_available == null ? "not supplied" : a.initially_available ? "yes" : "no"}. Patch available: {a.patch_available == null ? "not supplied" : a.patch_available ? "yes" : "no"}{a.patch_available_at ? `; release ${dateTime(a.patch_available_at)} UTC` : ""}.</p>
      <h4>Declared maintenance windows</h4>
      <ul>{(a.windows ?? [a.window]).map((w, i) => <li key={i}>{span(w.start, w.end)} UTC</li>)}</ul>
      {a.windows?.length === 0 && <p>No maintenance windows supplied.</p>}
    </div>
  );
}
