// Saves backend responses to public/data so the demo runs offline.
//   npm run fixtures                          illustrative results from mock/
//   npm run capture -- http://localhost:8000  real results from the engine
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { assets, dependencies, services } from "../mock/inventory.ts";
import { optimise, SCENARIOS } from "../mock/planner.ts";
import { ENGINEERS, RISK_AVERSION } from "../src/options.ts";
import type { Settings } from "../src/types.ts";

const out = new URL("../public/data/", import.meta.url);
const base = process.argv[2]?.replace(/\/$/, "");
mkdirSync(out, { recursive: true });
const save = (name: string, data: unknown) => writeFileSync(new URL(`${name}.json`, out), JSON.stringify(data));

async function call(path: string, body?: unknown) {
  const r = await fetch(`${base}/api/v1/${path}`, body
    ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    : undefined);
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status} ${await r.text()}`);
  return r.json();
}

const vulnerabilities = JSON.parse(
  readFileSync(new URL("../../datasets/vpn_vulnerabilities.json", import.meta.url), "utf8"),
).vulnerabilities;
const world = { assets, services, dependencies, vulnerabilities };

for (const name of ["assets", "services", "dependencies", "vulnerabilities"] as const)
  save(name, base ? await call(name) : world[name]);

const runs = [];
for (const engineers of ENGINEERS)
  for (const risk_aversion of RISK_AVERSION) {
    const settings: Settings = {
      inventory_id: "northmoor-demo", start: "2026-12-12T20:00:00Z", horizon_minutes: 600,
      slot_minutes: 30, engineers, risk_aversion, scenarios: SCENARIOS,
    };
    runs.push(base ? await call("optimise", settings) : optimise(settings, world));
  }
save("runs", runs);
console.log(`Saved ${runs.length} ${base ? "engine" : "illustrative"} runs.`);
