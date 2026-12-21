import { romanceAllowed, type World, type GameState } from "@airpg/engine";
import type { Request, Tool } from "./claude.js";

export function card(world: World, s: GameState, id: string) {
  if (!Object.hasOwn(world.npcs, id)) return;
  const { name, traits, voice } = world.npcs[id]!;
  const bond = s.bonds[id];
  return {
    name,
    traits,
    voice,
    practice: Object.values(s.offscreen?.learners[id]?.character.paths ?? {}).map((p) => [p.pathId, p.tier]),
    stage: bond?.stage ?? "stranger",
    reasons: bond?.modifiers.slice(-3).map((m) => m.label),
    restriction: romanceAllowed(world, s, id).ok ? undefined : "Relationship type: platonic only.",
  };
}

export interface Recall {
  recap?: string;
  recent?: string[];
  snippets?: string[];
}

// Conservative UTF-8 bound, followed by the provider's exact token check.
// Optional context yields to mandatory state and tools. Never truncate an action.
export function assemble(system: string, tool: Tool, core: object, memory: Recall = {}): Request {
  const recent: string[] = [];
  const snippets: string[] = [];
  let recap = "";
  const pack = () => ({ system, tool, data: JSON.stringify({ core, recent, recap, snippets }) });
  const fits = () => Buffer.byteLength(JSON.stringify(pack())) <= 15_000;
  if (!fits()) throw new Error("Mandatory context exceeds budget");
  for (const turn of (memory.recent ?? []).slice(-8).reverse()) {
    recent.unshift(turn);
    if (!fits()) {
      recent.shift();
      break;
    }
  }
  recap = memory.recap ?? "";
  if (!fits()) recap = "";
  for (const item of new Set(memory.snippets)) {
    if (recent.includes(item)) continue;
    snippets.push(item);
    if (!fits()) snippets.pop();
  }
  return pack();
}
