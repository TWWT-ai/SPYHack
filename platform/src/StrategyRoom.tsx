import { useEffect, useState } from "react";
import { GatewayCard } from "./GatewayCard.tsx";
import { ENGINEERS, RISK_AVERSION } from "./options.ts";
import { Panel, Stamp } from "./Panel.tsx";
import { allPlans, date, dateTime, METHOD_NAME, num, planFor, SCENARIO_NAME, time } from "./plans.ts";
import { RiskChart } from "./RiskChart.tsx";
import { run, set, useStore, type State } from "./store.ts";
import { Timeline } from "./Timeline.tsx";
import type { Scenario } from "./types.ts";

function Plates<T extends string | number>({ name, legend, options, value, onChange }: {
  name: string; legend: string; options: [T, string][]; value: T; onChange: (v: T) => void;
}) {
  return (
    <fieldset className="plates">
      <legend>{legend}</legend>
      {options.map(([v, text]) => (
        <label key={v}><input type="radio" name={name} checked={v === value} onChange={() => onChange(v)} /><span>{text}</span></label>
      ))}
    </fieldset>
  );
}

const crew = (n: number) => `${n} engineer${n === 1 ? "" : "s"}`;
const list = (xs: string[]) => new Intl.ListFormat("en-GB").format(xs);

function ChangeReport({ change }: { change: NonNullable<State["change"]> }) {
  const { from, to, plan } = change;
  const parts = [
    from.engineers !== to.engineers && `${crew(from.engineers)} to ${crew(to.engineers)}`,
    from.risk_aversion !== to.risk_aversion && `risk aversion ${from.risk_aversion} to ${to.risk_aversion}`,
  ].filter(Boolean) as string[];
  return (
    <div className="change" role="status">
      <h4>{parts.length ? `What changed: ${list(parts)}` : "Same settings, run again"}</h4>
      {plan.same ? <p>The schedule stayed the same.</p> : (
        <ul>
          {!!plan.dropped.length && <li><b className="mark">Now deferred:</b> {list(plan.dropped)}</li>}
          {!!plan.added.length && <li><b>Now scheduled:</b> {list(plan.added)}</li>}
          {!!plan.moved.length && <li><b>Moved:</b> {plan.moved.map((m) => `${m.gateway_id} from ${time(m.from)} to ${time(m.to)}`).join("; ")}</li>}
        </ul>
      )}
    </div>
  );
}

export function StrategyRoom() {
  const { inventory: inv, response: res, method, compare, scenario, gateway, running, change } = useStore();
  const applied = res?.settings;
  const [engineers, setEngineers] = useState(applied?.engineers ?? 2);
  const [aversion, setAversion] = useState(applied?.risk_aversion ?? 0.5);
  useEffect(() => {
    if (applied) { setEngineers(applied.engineers); setAversion(applied.risk_aversion); }
  }, [applied]);
  if (!inv || !res || !applied) return null;

  const plans = allPlans(res);
  const plan = planFor(res, method);
  const other = compare && compare !== method ? planFor(res, compare) : null;
  const total = plan.jobs.length + plan.unscheduled.length;
  const pending = engineers !== applied.engineers || aversion !== applied.risk_aversion;
  const end = new Date(Date.parse(applied.start) + applied.horizon_minutes * 60000).toISOString();
  const v = plan.validation;
  const scenarios = applied.scenarios.filter((s) => plan.trajectory[s]);

  return (
    <div className="strategy-view">
      <Panel kind="metal" seed={5} className="controls" label="Plan controls">
        <h2>Strategy Room</h2>
        <div className="control-row">
          <Plates name="engineers" legend="Engineers on shift" value={engineers} onChange={setEngineers} options={ENGINEERS.map((n) => [n, String(n)])} />
          <Plates name="aversion" legend="Risk aversion (weight on the worst case)" value={aversion} onChange={setAversion} options={RISK_AVERSION.map((n) => [n, String(n)])} />
          <div className="go">
            <button className="plate big" disabled={running} onClick={() => run({ engineers, risk_aversion: aversion })}>{running ? "Running…" : "Run NIGHTSHIFT"}</button>
            <p>{pending ? `Not run yet. The board still shows ${crew(applied.engineers)}, risk aversion ${applied.risk_aversion}.` : "The board matches these settings."}</p>
          </div>
        </div>
      </Panel>

      <Panel seed={11} className="planning" label="Maintenance plan">
        <div className="plan-head">
          <div>
            <h3>{METHOD_NAME[method]} plan</h3>
            <p>{dateTime(applied.start)} to {dateTime(end)}, all times UTC. {crew(applied.engineers)}.</p>
            {plan.solver_status && <p className="fine">Backend status: {plan.solver_status}. Capacity checks apply to declared synthetic constraints.</p>}
          </div>
          <dl className="verdicts">
            <div>
              <dt>Plan completion</dt>
              <dd><Stamp tone={plan.status === "complete" ? "good" : plan.status === "partial" || plan.status === "unknown" ? "wait" : "bad"}>{plan.status === "unknown" ? "Unknown" : plan.status === "infeasible" ? "Infeasible" : `${plan.jobs.length} of ${total} scheduled`}</Stamp></dd>
            </div>
            <div>
              <dt>Service availability</dt>
              <dd><Stamp tone={!v || plan.status === "unknown" || plan.status === "infeasible" ? "wait" : v.passed ? "good" : "bad"}>{plan.status === "unknown" || plan.status === "infeasible" ? "No actionable schedule" : !v ? "Not checked" : v.passed ? "Check passed" : "Check failed"}</Stamp></dd>
            </div>
          </dl>
        </div>

        <div className="pickers">
          <label>Plan on the board <select value={method} onChange={(e) => set({ method: e.target.value as State["method"] })}>
            {plans.map((p) => <option key={p.method} value={p.method}>{METHOD_NAME[p.method]}</option>)}
          </select></label>
          <label>Compare with <select value={other ? compare! : ""} onChange={(e) => set({ compare: (e.target.value || null) as State["compare"] })}>
            <option value="">Nothing</option>
            {plans.filter((p) => p.method !== method).map((p) => <option key={p.method} value={p.method}>{METHOD_NAME[p.method]}</option>)}
          </select></label>
          <p className="fine">The plan on the board is the one passed to the Briefing Office. The comparison is not.</p>
        </div>

        {v && !v.passed && <div className="alert" role="alert"><h4>Why the check failed</h4><ul>{v.violations.map((x) => <li key={x}>{x}</li>)}</ul></div>}
        {change && method === "nightshift" && <ChangeReport change={change} />}

        {plan.jobs.length > 0 || other?.jobs.length ? (
          <>
            <Timeline plan={plan} other={other} settings={applied} selected={gateway} onSelect={(id) => set({ gateway: gateway === id ? null : id, service: null })} />
            {other && <p className="fine"><span className="ghost-key" /> Dashed outline: where {METHOD_NAME[other.method]} puts the same gateway.</p>}
          </>
        ) : <p>No job can be scheduled with these settings. The reasons are listed below.</p>}

        <h4>Deferred gateways</h4>
        {plan.unscheduled.length ? (
          <ul className="deferred">
            {plan.unscheduled.map((u) => (
              <li key={u.gateway_id}><button className="link-button" onClick={() => set({ gateway: u.gateway_id, service: null })}>{u.gateway_id}</button> {u.reason ?? "The backend gave no reason."}</li>
            ))}
          </ul>
        ) : <p>None. Every gateway has a slot.</p>}
      </Panel>

      <Panel seed={14} className="dossier" label="Selected job">
        {gateway ? (
          <>
            <GatewayCard id={gateway} inv={inv} res={res} method={method} />
            <button className="plate small" onClick={() => set({ gateway: null })}>Close this record</button>
          </>
        ) : (
          <div className="card">
            <header><h3>Service check</h3></header>
            <p>Choose a job on the board to read its record. Until then, this is how the {METHOD_NAME[method]} plan treats each service.</p>
            {v ? (
              <table>
                <thead><tr><th scope="col">Service</th><th scope="col">Needs (capacity units)</th><th scope="col">Lowest</th><th scope="col">At</th></tr></thead>
                <tbody>{v.services.map((s) => (
                  <tr key={s.service_id}><th scope="row">{s.service_id}</th><td>{s.required_capacity}</td>
                    <td className={s.lowest_available < s.required_capacity ? "mark" : ""}>{s.lowest_available}</td>
                    <td>{date(s.lowest_at)}, {time(s.lowest_at)}</td></tr>
                ))}</tbody>
              </table>
            ) : <p>The backend hasn't checked this plan.</p>}
            {!!res.assumptions.length && <><h4>Assumptions</h4><ul>{res.assumptions.map((a) => <li key={a}>{a}</li>)}</ul></>}
          </div>
        )}
      </Panel>

      <Panel seed={17} className="plot" label="Risk over the shift">
        <h3>How much risk is left</h3>
        <Plates name="scenario" legend="Inspect uncertainty" value={scenario} onChange={(s: Scenario) => set({ scenario: s })} options={scenarios.map((s) => [s, SCENARIO_NAME[s] ?? s])} />
        <p className="fine">This shows the same schedule under different assumptions. It doesn't recalculate the plan.</p>
        <RiskChart plan={plan} other={other} scenario={scenario} />
      </Panel>

      <Panel seed={21} className="ledger" label="Method comparison">
        <h3>Same night, different methods</h3>
        <p>Every method gets the same gateways, {crew(applied.engineers)}, windows and evidence. Scenario: {SCENARIO_NAME[scenario] ?? scenario}.</p>
        <div className="scroll">
          <table>
            <thead><tr><th scope="col">Method</th><th scope="col">Exposure over the shift (index-hours)</th><th scope="col">Risk left at the end</th><th scope="col">Done</th><th scope="col">Deferred</th><th scope="col">Services</th></tr></thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.method} className={p.method === method ? "current" : ""}>
                  <th scope="row">{METHOD_NAME[p.method]}</th>
                  <td>{num(p.cumulative_risk[scenario])}</td><td>{num(p.residual_risk[scenario])}</td>
                  <td>{p.jobs.length}</td><td>{p.unscheduled.length}</td>
                  <td className={p.validation && !p.validation.passed ? "mark" : ""}>{!p.validation ? "Not checked" : p.validation.passed ? "Passed" : "Failed"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="fine">Lower is better for exposure and risk left. Both are modelled figures, not the chance of an attack.</p>
      </Panel>
    </div>
  );
}
