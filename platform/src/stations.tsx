// Mounts the two React views inside the shell's router.
import { createRoot } from "react-dom/client";
import { StrategyRoom } from "./StrategyRoom.tsx";
import { TacticalMap } from "./TacticalMap.tsx";

export function mount(el: Element, name: "map" | "strategy") {
  const root = createRoot(el);
  root.render(name === "map" ? <TacticalMap /> : <StrategyRoom />);
  return root;
}
