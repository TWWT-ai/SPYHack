// The only file that talks to the backend. If the engine's field names differ, map them here.
import { DEFAULTS } from "./options.ts";
import type { Inventory, OptimiseResponse, Settings } from "./types.ts";

// Requests stay on this origin. vite.config.ts forwards /api to VITE_API_URL, or the backend can host dist/ itself.
const LIVE = !!import.meta.env?.VITE_API_URL;

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`The server answered ${r.status} for ${url}.`);
  return r.json();
}

const read = <T,>(name: string) => getJson<T>(LIVE ? `/api/v1/${name}` : `data/${name}.json`);

export async function loadInventory(): Promise<Inventory> {
  const [assets, services, dependencies, vulnerabilities] = await Promise.all([
    read<Inventory["assets"]>("assets"),
    read<Inventory["services"]>("services"),
    read<Inventory["dependencies"]>("dependencies"),
    read<Inventory["vulnerabilities"]>("vulnerabilities"),
  ]);
  return { assets, services, dependencies, vulnerabilities };
}

let saved: Promise<OptimiseResponse[]> | undefined;
const savedRuns = () =>
  (saved ??= getJson<OptimiseResponse[]>("data/runs.json").catch((e) => {
    saved = undefined;
    throw e;
  }));

export type WhatIf = Pick<Settings, "engineers" | "risk_aversion">;

/** Live engine when VITE_API_URL is set, otherwise the saved run with the same inputs. */
export async function optimise(input: WhatIf): Promise<OptimiseResponse> {
  const runs = await savedRuns();
  if (LIVE) {
    const settings: Settings = { ...runs[0].settings, ...input };
    return getJson<OptimiseResponse>("/api/v1/optimise", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
  }
  const run = runs.find(
    (r) => r.settings.engineers === input.engineers && r.settings.risk_aversion === input.risk_aversion,
  );
  if (!run) throw new Error("There is no saved plan for these settings. Choose others, or connect the engine.");
  return run;
}

export const loadDefault = () => optimise(DEFAULTS);
