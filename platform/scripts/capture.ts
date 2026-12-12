// Capture actual raw engine answers. Existing illustrative mock fixtures are never replaced.
import { mkdirSync, writeFileSync } from "node:fs";
import { DEFAULT_REQUEST, isEngineResponse, type EngineResponse, type EngineVulnerability } from "../src/engine.ts";
import { ENGINEERS, RISK_AVERSION } from "../src/options.ts";

const base = process.argv[2]?.replace(/\/$/, "");
if (!base || !/^https?:\/\//.test(base)) throw new Error("Supply the actual backend URL: npm run capture -- http://127.0.0.1:8000. Mock generation is not a production capture.");
const out = new URL("../public/data/", import.meta.url);
async function call(path: string, body?: unknown) {
  const r = await fetch(`${base}/api/v1/${path}`, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status} ${await r.text()}`);
  return r.json();
}
const wrapper = await call("vulnerabilities?dataset=expanded") as { vulnerabilities: EngineVulnerability[] };
if (!Array.isArray(wrapper.vulnerabilities)) throw new Error("Expected the actual vulnerabilities wrapper.");
const runs: EngineResponse[] = [];
for (const engineers of ENGINEERS) for (const risk_aversion of RISK_AVERSION) {
  const raw: unknown = await call("optimise", { ...DEFAULT_REQUEST, engineers, risk_aversion });
  if (!isEngineResponse(raw)) throw new Error("Optimisation response does not match the engine contract.");
  runs.push(raw);
}
// Write only after all captures succeeded. Sample files stay available for their legacy unit tests.
mkdirSync(out, { recursive: true });
writeFileSync(new URL("engine-runs.json", out), JSON.stringify(runs));
writeFileSync(new URL("engine-vulnerabilities.json", out), JSON.stringify(wrapper.vulnerabilities));
console.log(`Saved ${runs.length} genuine engine responses and ${wrapper.vulnerabilities.length} evidence records.`);
