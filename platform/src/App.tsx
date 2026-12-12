// Thin frame for running B's two views alone. Developer A's bunker and navigation replace it:
// mount <TacticalMap /> and <StrategyRoom /> and call start() once.
import { useEffect, useState } from "react";
import { start, useStore } from "./store.ts";
import { StrategyRoom } from "./StrategyRoom.tsx";
import { TacticalMap } from "./TacticalMap.tsx";

const route = () => (location.hash.includes("strategy-room") ? "strategy-room" : "tactical-map");

export function App() {
  const [view, setView] = useState(route);
  const { response, error, running } = useStore();
  useEffect(() => {
    start();
    const go = () => setView(route());
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  }, []);
  return (
    <>
      <header className="top">
        <h1>NIGHTSHIFT</h1>
        <nav aria-label="Views">
          <a href="#/tactical-map" aria-current={view === "tactical-map" ? "page" : undefined}>Tactical Map</a>
          <a href="#/strategy-room" aria-current={view === "strategy-room" ? "page" : undefined}>Strategy Room</a>
        </nav>
        <p className="tape">Simulation: fictional hospital, real public CVE data</p>
      </header>
      {response?.source === "illustrative_fixture" && (
        <p className="notice">Sample plans. The schedules and risk figures come from a placeholder, not the NIGHTSHIFT engine.</p>
      )}
      {error && <p className="notice error" role="alert">{error} {!response && <button className="link-button" onClick={start}>Try again</button>}</p>}
      {!response && running && <p className="notice">Loading the plan…</p>}
      <main>{view === "tactical-map" ? <TacticalMap /> : <StrategyRoom />}</main>
    </>
  );
}
