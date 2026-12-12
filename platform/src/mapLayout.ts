import type { Dependency } from "./types.ts";

const TAU = Math.PI * 2;
const meanAngle = (xs: number[]) => Math.atan2(xs.reduce((s, a) => s + Math.sin(a), 0), xs.reduce((s, a) => s + Math.cos(a), 0));

/**
 * Places gateways on an outer ring and services on an inner one, ordered so that linked
 * items sit near each other. Works from the backend's edges, so any inventory lays out.
 */
export function ringLayout(gateways: string[], services: string[], edges: Dependency[]) {
  let ring = [...gateways];
  let inner = [...services];
  const spread = (ids: string[]) => new Map(ids.map((id, i) => [id, (i / ids.length) * TAU]));
  const sortBy = (ids: string[], other: Map<string, number>, mine: "gateway" | "service", theirs: "gateway" | "service") => {
    const now = spread(ids);
    const key = new Map(ids.map((id) => {
      const linked = edges.filter((e) => e[mine] === id && other.has(e[theirs])).map((e) => other.get(e[theirs])!);
      return [id, ((linked.length ? meanAngle(linked) : now.get(id)!) + TAU) % TAU];
    }));
    return [...ids].sort((a, b) => key.get(a)! - key.get(b)! || a.localeCompare(b));
  };
  const length = () => {
    const g = spread(ring), s = spread(inner);
    return edges.reduce((n, e) => n + (g.has(e.gateway) && s.has(e.service) ? 1 - Math.cos(g.get(e.gateway)! - s.get(e.service)!) : 0), 0);
  };
  let best = { ring, inner, cost: length() };
  for (let i = 0; i < 40; i++) {
    inner = sortBy(inner, spread(ring), "service", "gateway");
    ring = sortBy(ring, spread(inner), "gateway", "service");
    const cost = length();
    if (cost < best.cost - 1e-9) best = { ring, inner, cost };
  }
  return { gateways: spread(best.ring), services: spread(best.inner) };
}
