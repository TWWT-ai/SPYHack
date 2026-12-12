import type { CSSProperties, ReactNode } from "react";

/** Repeatable pseudo-random numbers, so torn edges stay put between renders. */
export function rng(seed: number) {
  let s = seed * 9301 + 49297;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
}

/** A torn (paper) or chipped (metal) outline as a CSS polygon. */
function edge(seed: number, depth: number, steps: number) {
  const r = rng(seed);
  const d = () => (r() * depth).toFixed(1);
  const at = (i: number) => ((i / steps) * 100 + (i > 0 && i < steps ? (r() - 0.5) * (60 / steps) : 0)).toFixed(2);
  const p: string[] = [];
  for (let i = 0; i <= steps; i++) p.push(`${at(i)}% ${d()}px`);
  for (let i = 1; i <= steps; i++) p.push(`calc(100% - ${d()}px) ${at(i)}%`);
  for (let i = 1; i <= steps; i++) p.push(`${(100 - Number(at(i))).toFixed(2)}% calc(100% - ${d()}px)`);
  for (let i = 1; i < steps; i++) p.push(`${d()}px ${(100 - Number(at(i))).toFixed(2)}%`);
  return `polygon(${p.join(",")})`;
}

const CRACK = "M0 4 L16 11 L24 7 L41 22 L52 20 L63 37 M41 22 L38 35 L45 46 M24 7 L31 0 M52 20 L66 16";

export function Panel({ kind = "paper", seed = 1, className = "", style, children, label }: {
  kind?: "paper" | "metal"; seed?: number; className?: string; style?: CSSProperties; children: ReactNode; label?: string;
}) {
  return (
    <section
      className={`panel ${kind} ${className}`} aria-label={label}
      style={{ clipPath: edge(seed, kind === "paper" ? 5 : 3, kind === "paper" ? 34 : 14), ...style }}
    >
      {kind === "metal" && (
        <svg className="crack" viewBox="0 0 70 50" aria-hidden="true"><path d={CRACK} /></svg>
      )}
      {children}
    </section>
  );
}

export function Stamp({ tone, children }: { tone: "good" | "bad" | "wait"; children: ReactNode }) {
  return <strong className={`stamp ${tone}`}>{children}</strong>;
}
