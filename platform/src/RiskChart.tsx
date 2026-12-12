import { useState, type PointerEvent } from "react";
import { dateTime, METHOD_NAME, num, time } from "./plans.ts";
import type { Plan, Scenario } from "./types.ts";

const W = 640, H = 300, L = 52, R = 26, T = 18, B = 40;

export function RiskChart({ plan, other, scenario }: { plan: Plan; other: Plan | null; scenario: Scenario }) {
  const [at, setAt] = useState<number | null>(null);
  const main = plan.trajectory[scenario];
  const second = other?.trajectory[scenario];
  if (!main?.length) return <p>The backend returned no risk trajectory for this scenario.</p>;

  const t0 = Date.parse(main[0].time), t1 = Date.parse(main[main.length - 1].time);
  const peak = Math.max(...main.map((p) => p.risk), ...(second ?? []).map((p) => p.risk), 1);
  const step = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((s) => peak / s <= 5) ?? Math.ceil(peak / 5);
  const top = Math.ceil(peak / step) * step;
  const x = (iso: string) => L + ((Date.parse(iso) - t0) / (t1 - t0 || 1)) * (W - L - R);
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  // Risk only falls when an update finishes, so it is drawn as steps.
  const line = (ps: typeof main) => ps.map((p, i) => (i ? `H${x(p.time)}V${y(p.risk)}` : `M${x(p.time)} ${y(p.risk)}`)).join("");
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    setAt(main.reduce((best, p, i) => (Math.abs(x(p.time) - px) < Math.abs(x(main[best].time) - px) ? i : best), 0));
  };
  const hover = at === null ? null : main[at];
  const otherAt = hover && second?.find((p) => p.time === hover.time);

  return (
    <div className="chart">
      <div className="key">
        <span><svg width="30" height="8" aria-hidden="true"><path className="line-a" d="M0 4H30" /></svg>{METHOD_NAME[plan.method]}, on the board</span>
        {other && second && <span><svg width="30" height="8" aria-hidden="true"><path className="line-b" d="M0 4H30" /></svg>{METHOD_NAME[other.method]}, comparison</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} onPointerMove={move} onPointerLeave={() => setAt(null)} role="img"
        aria-label={`Total risk index over the shift. ${METHOD_NAME[plan.method]} ends at ${num(main[main.length - 1].risk)}${other && second ? `, ${METHOD_NAME[other.method]} at ${num(second[second.length - 1].risk)}` : ""}.`}>
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}><path className="grid" d={`M${L} ${y(v)}H${W - R}`} /><text x={L - 8} y={y(v) + 4} textAnchor="end">{num(v)}</text></g>
        ))}
        {main.filter((p) => Date.parse(p.time) % 7200000 === 0).map((p) => (
          <text key={p.time} x={x(p.time)} y={H - B + 18} textAnchor="middle">{time(p.time)}</text>
        ))}
        <text x={L} y={H - 4}>Time (UTC)</text>
        {second && <path className="line-b" d={line(second)} />}
        <path className="line-a" d={line(main)} />
        {hover && (
          <g aria-hidden="true">
            <path className="cross-hair" d={`M${x(hover.time)} ${T}V${H - B}`} />
            {otherAt && <circle className="dot-b" cx={x(hover.time)} cy={y(otherAt.risk)} r="4.5" />}
            <circle className="dot-a" cx={x(hover.time)} cy={y(hover.risk)} r="4.5" />
          </g>
        )}
      </svg>
      <p className="readout">
        {hover
          ? <>{dateTime(hover.time)} UTC: <b>{METHOD_NAME[plan.method]} {num(hover.risk)}</b>{otherAt && <>, {METHOD_NAME[other!.method]} {num(otherAt.risk)}</>}</>
          : "Total risk index still open across all gateways. Point at the chart to read values."}
      </p>
      <details>
        <summary>Show as a table</summary>
        <table>
          <thead><tr><th scope="col">Time (UTC)</th><th scope="col">{METHOD_NAME[plan.method]}</th>{second && <th scope="col">{METHOD_NAME[other!.method]}</th>}</tr></thead>
          <tbody>{main.map((p, i) => <tr key={p.time}><th scope="row">{dateTime(p.time)}</th><td>{num(p.risk)}</td>{second && <td>{num(second[i]?.risk)}</td>}</tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}
