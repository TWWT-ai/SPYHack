import { date, METHOD_NAME, span, time } from "./plans.ts";
import type { Plan, Settings } from "./types.ts";

const HOUR = 3600000;

export function Timeline({ plan, other, settings, selected, onSelect }: {
  plan: Plan; other: Plan | null; settings: Settings; selected: string | null; onSelect: (id: string) => void;
}) {
  const t0 = Date.parse(settings.start);
  const t1 = t0 + settings.horizon_minutes * 60000;
  const x = (iso: string | number) => (((typeof iso === "number" ? iso : Date.parse(iso)) - t0) / (t1 - t0)) * 100;
  const hours: number[] = [];
  for (let t = Math.ceil(t0 / HOUR) * HOUR; t <= t1; t += HOUR) hours.push(t);
  const iso = (t: number) => new Date(t).toISOString();
  const midnights = hours.filter((t) => time(iso(t)) === "00:00" && t > t0 && t < t1);
  const edges = [t0, ...midnights, t1];

  const starts = new Map([...(other?.jobs ?? []), ...plan.jobs].map((j) => [j.gateway_id, j.start]));
  const ids = [...starts.keys()].sort((a, b) => {
    const ja = plan.jobs.some((j) => j.gateway_id === a) ? 0 : 1, jb = plan.jobs.some((j) => j.gateway_id === b) ? 0 : 1;
    return ja - jb || starts.get(a)!.localeCompare(starts.get(b)!) || a.localeCompare(b);
  });

  return (
    <div className="scroll">
      <div className="board">
        <div className="days" aria-hidden="true">
          {edges.slice(0, -1).map((t, i) => (
            <span key={t} style={{ left: `${x(t)}%`, width: `${x(edges[i + 1]) - x(t)}%` }}>{date(iso(t))}</span>
          ))}
        </div>
        <div className="hours" aria-hidden="true">
          {hours.map((t) => <span key={t} style={{ left: `${x(t)}%` }}>{time(iso(t))}</span>)}
        </div>
        {ids.map((id) => {
          const job = plan.jobs.find((j) => j.gateway_id === id);
          const ghost = other?.jobs.find((j) => j.gateway_id === id);
          return (
            <div className="row" key={id}>
              <span className="row-id">{id}</span>
              <div className="track">
                {hours.map((t) => <i key={t} className={midnights.includes(t) ? "midnight" : ""} style={{ left: `${x(t)}%` }} />)}
                {ghost && (
                  <span className="ghost" style={{ left: `${x(ghost.start)}%`, width: `${x(ghost.end) - x(ghost.start)}%` }}
                    title={`${METHOD_NAME[other!.method]}: ${span(ghost.start, ghost.end)} UTC`}>
                    <span className="sr">{METHOD_NAME[other!.method]} {span(ghost.start, ghost.end)} UTC</span>
                  </span>
                )}
                {job ? (
                  <button className={`strip ${selected === id ? "picked" : ""}`} aria-pressed={selected === id} onClick={() => onSelect(id)}
                    style={{ left: `${x(job.start)}%`, width: `${x(job.end) - x(job.start)}%` }}
                    aria-label={`${id}, ${span(job.start, job.end)} UTC, ${job.cve_ids.length} flaws`}
                    title={`${span(job.start, job.end)} UTC`}>
                    {time(job.start)}{x(job.end) - x(job.start) > 12 && `–${time(job.end)}`}
                  </button>
                ) : <span className="absent">Deferred in {METHOD_NAME[plan.method]}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
