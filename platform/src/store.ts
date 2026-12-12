import { useSyncExternalStore } from "react";
import { loadDefault, loadInventory, optimise, type WhatIf } from "./api.ts";
import { diffPlans, planFor, type PlanChange } from "./plans.ts";
import type { Inventory, Method, OptimiseResponse, Scenario } from "./types.ts";

export interface State {
  inventory: Inventory | null;
  response: OptimiseResponse | null;
  /** The plan on the board. The Command Room and Briefing Office show this one. */
  method: Method;
  /** Overlay only. Changing it never changes the selected plan. */
  compare: Method | null;
  scenario: Scenario;
  gateway: string | null;
  service: string | null;
  running: boolean;
  error: string | null;
  /** Result of the last what-if run. */
  change: { from: WhatIf; to: WhatIf; plan: PlanChange } | null;
}

let state: State = {
  inventory: null, response: null, method: "nightshift", compare: "cvss_first", scenario: "nominal",
  gateway: null, service: null, running: false, error: null, change: null,
};
const listeners = new Set<() => void>();

export function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export const getState = () => state;
export const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
export const useStore = () => useSyncExternalStore(subscribe, getState);

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function start() {
  set({ error: null, running: true });
  try {
    const [inventory, response] = await Promise.all([loadInventory(), loadDefault()]);
    set({ inventory, response, running: false });
  } catch (e) {
    set({ running: false, error: `The plan could not be loaded. ${message(e)}` });
  }
}

let latest = 0;
/** Replaces schedule, comparisons and validation together. A slower, older answer is ignored. */
export async function run(input: WhatIf) {
  const ticket = ++latest;
  set({ running: true, error: null });
  try {
    const response = await optimise(input);
    if (ticket !== latest) return;
    const old = state.response;
    set({
      response, running: false, method: "nightshift",
      compare: state.compare === "nightshift" ? "cvss_first" : state.compare,
      change: old && {
        from: { engineers: old.settings.engineers, risk_aversion: old.settings.risk_aversion },
        to: input,
        plan: diffPlans(planFor(old, "nightshift"), planFor(response, "nightshift")),
      },
    });
  } catch (e) {
    if (ticket === latest) set({ running: false, error: `The plan was not updated, so the board still shows the last one. ${message(e)}` });
  }
}
