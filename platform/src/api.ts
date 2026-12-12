import { DEFAULTS } from "./options.ts";
import { adaptResponse, DEFAULT_REQUEST, isEngineResponse, type EngineRequest, type EngineResponse, type EngineVulnerability } from "./engine.ts";
import type { OptimiseResponse, Settings } from "./types.ts";

const API = (import.meta.env?.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "";
const endpoint = (name: string) => `${API}/api/v1/${name}`;
const dataPath = (name: string) => `${import.meta.env?.BASE_URL ?? "./"}data/${name}.json`;

class HttpError extends Error {
  constructor(public status: number, url: string) { super(`The server answered ${status} for ${url}.`); }
}
async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  if (!r.ok) throw new HttpError(r.status, url);
  return r.json();
}
const post = (request: EngineRequest) => getJson<EngineResponse>(endpoint("optimise"), {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request),
});
async function evidenceFor(request: EngineRequest): Promise<EngineVulnerability[]> {
  // GET responses are wrappers, not Developer B's old array contract.
  const wrapper = await getJson<{ vulnerabilities: EngineVulnerability[] }>(endpoint(`vulnerabilities?dataset=${encodeURIComponent(request.evidence_dataset)}`));
  if (!Array.isArray(wrapper.vulnerabilities)) throw new Error("Engine vulnerability wrapper is invalid.");
  return wrapper.vulnerabilities;
}

let saved: Promise<EngineResponse[]> | undefined;
const savedRuns = () => (saved ??= getJson<EngineResponse[]>(dataPath("engine-runs")).then((runs) => {
  if (!Array.isArray(runs) || !runs.every(isEngineResponse)) throw new Error("Saved engine runs do not match the actual contract.");
  return runs;
}).catch((error) => { saved = undefined; throw error; }));

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  return JSON.stringify(value);
}
export const sameRequest = (a: EngineRequest, b: EngineRequest) => canonical(a) === canonical(b);
export type WhatIf = Pick<Settings, "engineers" | "risk_aversion">;

/** Live runs never inspect saved sample plans or silently fall back on calculation errors. */
export async function optimise(input: WhatIf, current?: OptimiseResponse): Promise<OptimiseResponse> {
  const request = { ...(current?.engine_response?.request ?? DEFAULT_REQUEST), ...input };
  if (current?.connection_mode === "saved") {
    const run = (await savedRuns()).find((r) => sameRequest(r.request, request));
    if (!run) throw new Error("No genuine saved result exactly matches this request. Connect the engine to calculate it.");
    return adaptResponse(run, current.evidence ?? [], "saved");
  }
  const raw = await post(request);
  return adaptResponse(raw, current?.evidence ?? await evidenceFor(raw.request), "live");
}

/** Only the initial unavailable connection can enter labelled saved replay mode. */
export async function loadDefault(): Promise<OptimiseResponse> {
  try {
    return await optimise(DEFAULTS);
  } catch (error) {
    if (error instanceof HttpError && error.status !== 404 && error.status < 500) throw error;
    if (!(error instanceof TypeError) && !(error instanceof HttpError)) throw error;
    try {
      const fallback = await getJson<{ response: EngineResponse; vulnerabilities: EngineVulnerability[] }>("/integration/offline-default.json");
      return adaptResponse(fallback.response, fallback.vulnerabilities, "saved");
    } catch {
      const [runs, evidence] = await Promise.all([savedRuns(), getJson<EngineVulnerability[]>(dataPath("engine-vulnerabilities"))]);
      const raw = runs.find((r) => r.request.engineers === DEFAULTS.engineers && r.request.risk_aversion === DEFAULTS.risk_aversion &&
        r.request.inventory_id === "demo" && r.request.evidence_dataset === "expanded" && r.request.baseline_set === "extended" &&
        r.request.start_time === DEFAULT_REQUEST.start_time && r.request.horizon_slots === DEFAULT_REQUEST.horizon_slots);
      if (!raw) throw new Error("The backend is unavailable and no genuine default engine replay is available.");
      return adaptResponse(raw, evidence, "saved");
    }
  }
}
