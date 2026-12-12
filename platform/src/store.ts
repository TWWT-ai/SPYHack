import { useSyncExternalStore } from "react";
import { loadDefault, optimise, type WhatIf } from "./api.ts";
import { adaptResponse, inventoryFromResponse, isEngineResponse, METHOD_FROM_ENGINE, methodToEngine, scenarioFromEngine, type EngineSelection } from "./engine.ts";
import { allPlans, diffPlans, planFor, type PlanChange } from "./plans.ts";
import type { Inventory, Method, OptimiseResponse, Scenario } from "./types.ts";

export interface State {
  inventory: Inventory | null; response: OptimiseResponse | null;
  method: Method; compare: Method | null; scenario: Scenario;
  gateway: string | null; service: string | null; running: boolean; error: string | null;
  change: { from: WhatIf; to: WhatIf; plan: PlanChange } | null;
}
let state: State = {
  inventory: null, response: null, method: "nightshift", compare: "cvss_first", scenario: "nominal",
  gateway: null, service: null, running: false, error: null, change: null,
};
const listeners = new Set<() => void>();
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const HANDOFF_KEY = "nightshift:selected-plan"; // Retired: never load stale adapted plans.

export function parentSelection(): EngineSelection | null {
  if (typeof window === "undefined" || window.parent === window) return null;
  try {
    if (window.parent.location.origin !== window.location.origin) return null;
    const parent = window.parent as Window & { NIGHTSHIFT?: { getSelection?: () => EngineSelection | null } };
    const value = parent.NIGHTSHIFT?.getSelection?.();
    return value && isEngineResponse(value.response) && Array.isArray(value.vulnerabilities) &&
      (value.source === "live" || value.source === "saved") ? value : null;
  } catch { return null; }
}
function publish() {
  const r = state.response;
  if (!r?.engine_response || typeof window === "undefined") return;
  const detail = {
    type: "nightshift:engine-selection", response: r.engine_response, vulnerabilities: r.evidence ?? [],
    method: methodToEngine(state.method), scenario: r.scenario_ids?.[state.scenario] ?? state.scenario,
    source: r.connection_mode ?? "live",
  };
  if (window.parent !== window) window.parent.postMessage(detail, window.location.origin);
  window.dispatchEvent(new CustomEvent("nightshift:engine-selection", { detail }));
}
export function set(patch: Partial<State>) {
  const before = state;
  state = { ...state, ...patch };
  if (state.response?.engine_response !== before.response?.engine_response || state.method !== before.method || state.scenario !== before.scenario) publish();
  listeners.forEach((l) => l());
}
export const getState = () => state;
export function getSelection(): EngineSelection | null {
  const r = state.response;
  return r?.engine_response ? {
    response: r.engine_response, vulnerabilities: r.evidence ?? [],
    method: methodToEngine(state.method), scenario: r.scenario_ids?.[state.scenario] ?? state.scenario,
    source: r.connection_mode ?? "live",
  } : null;
}

/** Import a whole engine selection; reject absent policies/scenarios before changing state. */
export function selectEngineSelection(selection: EngineSelection) {
  if (!isEngineResponse(selection?.response) || !Array.isArray(selection.vulnerabilities) ||
      !["live", "saved"].includes(selection.source)) throw new Error("Invalid engine selection.");
  const response = adaptResponse(selection.response, selection.vulnerabilities, selection.source);
  const method = METHOD_FROM_ENGINE[selection.method];
  if (!method) throw new Error(`Unknown selected method: ${selection.method}`);
  planFor(response, method);
  if (!selection.response.request.scenarios.some(s => s.id === selection.scenario))
    throw new Error(`Unknown selected scenario: ${selection.scenario}`);
  const inventory = inventoryFromResponse(response);
  latest++;
  selectionRevision++;
  set({ response, inventory, method, scenario: scenarioFromEngine(selection.scenario),
    running: false, error: null, gateway: null, service: null, change: null,
    compare: state.compare && allPlans(response).some(p => p.method === state.compare && p.method !== method) ? state.compare : null });
}
export const useStore = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), getState);
const message = (e: unknown) => e instanceof Error ? e.message : String(e);

let starting: Promise<void> | undefined;
let selectionRevision = 0;
export function start(): Promise<void> {
  if (starting) return starting;
  starting = (async () => {
    const revision = selectionRevision;
    set({ error: null, running: true });
    try {
      try { localStorage.removeItem(HANDOFF_KEY); } catch { /* Storage is optional. */ }
      const selected = parentSelection();
      const response = selected ? adaptResponse(selected.response, selected.vulnerabilities, selected.source) : await loadDefault();
      if (revision !== selectionRevision) return;
      const plans = allPlans(response);
      const selectedMethod = selected && METHOD_FROM_ENGINE[selected.method];
      const method = selectedMethod && plans.some((p) => p.method === selectedMethod) ? selectedMethod : response.method;
      const requestedScenario = selected ? scenarioFromEngine(selected.scenario) : "nominal";
      const scenario = response.settings.scenarios.includes(requestedScenario) ? requestedScenario : response.settings.scenarios[0];
      set({ inventory: inventoryFromResponse(response), response, method, scenario,
        compare: plans.some((p) => p.method === "cvss_first" && p.method !== method) ? "cvss_first" : plans.find((p) => p.method !== method)?.method ?? null,
        running: false });
    } catch (e) {
      if (revision === selectionRevision) set({ running: false, error: `The plan could not be loaded. ${message(e)}` });
    }
  })().finally(() => { starting = undefined; });
  return starting;
}

let latest = 0;
export async function run(input: WhatIf) {
  const ticket = ++latest;
  set({ running: true, error: null });
  try {
    const response = await optimise(input, state.response ?? undefined);
    if (ticket !== latest) return;
    const old = state.response;
    set({ response, inventory: inventoryFromResponse(response), running: false, method: "nightshift", gateway: null, service: null,
      compare: state.compare && allPlans(response).some((p) => p.method === state.compare && p.method !== "nightshift") ? state.compare : null,
      change: old ? { from: { engineers: old.settings.engineers, risk_aversion: old.settings.risk_aversion }, to: input,
        plan: diffPlans(planFor(old, "nightshift"), planFor(response, "nightshift")) } : null });
  } catch (e) {
    if (ticket === latest) set({ running: false, error: `The plan was not updated, so the board still shows the last one. ${message(e)}` });
  }
}
