// Build the teammate interface and package only public application assets.
import { cpSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const result =
  process.platform === "win32"
    ? spawnSync("cmd.exe", ["/d", "/s", "/c", "npm.cmd run build"], {
        cwd: path.join(root, "platform"),
        stdio: "inherit",
      })
    : spawnSync("npm", ["run", "build"], {
        cwd: path.join(root, "platform"),
        stdio: "inherit",
      });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
const output = path.join(root, "nightshift", "web");
mkdirSync(path.join(output, "command"), { recursive: true });
for (const name of [
  "index.html",
  "app.js",
  "styles.css",
  "command-adapter.js",
]) {
  cpSync(path.join(root, name), path.join(output, "command", name));
}
cpSync(path.join(root, "platform", "dist"), path.join(output, "platform"), {
  recursive: true,
  filter: (source) =>
    path.basename(path.dirname(source)) !== "data" ||
    path.basename(source).startsWith("engine-"),
});
cpSync(path.join(root, "integration"), path.join(output, "integration"), {
  recursive: true,
});
mkdirSync(path.join(output, "demo"), { recursive: true });
for (const name of ["index.html", "app.js", "styles.css"]) {
  cpSync(
    path.join(root, "nightshift", "demo", name),
    path.join(output, "demo", name),
  );
}
cpSync(
  path.join(root, "nightshift", "research"),
  path.join(output, "research"),
  { recursive: true, filter: (source) => !source.includes(`${path.sep}tests`) },
);
for (const study of ["phase2", "phase2-expanded"]) {
  const destination = path.join(output, "exports", study);
  mkdirSync(destination, { recursive: true });
  for (const name of [
    "study.json",
    "REPORT.md",
    "paired-baselines.svg",
    "paired-baselines.png",
    "heldout-distributions.png",
    "aversion-tradeoff.png",
    "risk-sensitivity.png",
    "continuity-progress.png",
    "heldout.csv",
  ]) {
    cpSync(
      path.join(root, "nightshift", "results", study, name),
      path.join(destination, name),
    );
  }
}
console.log(
  "Packaged Command, Tactical Map, Strategy Room and genuine offline replay assets.",
);
