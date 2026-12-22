import {
  romanceEligible,
  sexualContentAllowed,
  adultNpcEligible,
  npcCompletedAdult,
  bondCallbacks,
  currentNeed,
  isFamily,
  knows,
  npcAge,
  STAGES,
  formatWorldDate,
  npcCompany,
  toSlotIndex,
  type World,
  type GameState,
} from "@airpg/engine";
import type { Request, Tool } from "./claude.js";

const list = <T>(v: unknown) => (Array.isArray(v) ? v : []) as T[];

/** What drives this person: for the narrator to act on, never to announce. Anything that would give
 *  away a secret stays out until the friendship has earned it. `present` is everyone in the scene. */
function inner(world: World, s: GameState, id: string, present: string[]) {
  const npc = world.npcs[id]!;
  const bond = s.bonds[id];
  const stage = STAGES.indexOf(bond?.stage ?? "stranger");
  const secrets = new Map(list<{ id: string; reveal_at?: { stage?: (typeof STAGES)[number] } }>(npc.secrets)
    .map((x) => [x.id, STAGES.indexOf(x.reveal_at?.stage ?? "stranger")]));
  const open = (secret?: string) => !secret || (!isFamily(npc) && stage >= (secrets.get(secret) ?? Infinity));
  const need = currentNeed(s, npc);
  const values = Object.entries((npc.values ?? {}) as Record<string, number>)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 2)
    .map(([value, weight]) => `${weight < 0 ? "dislikes" : "cares about"} ${value.replaceAll("_", " ")}`);
  return {
    wants: list<{ text: string }>(npc.wants).map((x) => x.text),
    ...(need ? { need: need.text, mayAskForHelp: stage >= 1 } : {}),
    fears: list<string | { text: string; secret?: string }>(npc.fears)
      .flatMap((x) => typeof x === "string" ? [x] : open(x.secret) ? [x.text] : []),
    values,
    boundaries: list<string>(npc.boundaries),
    ties: list<{ npc: string; kind: string; note?: string; secret?: string }>(npc.ties).flatMap((t) => {
      const other = world.npcs[t.npc] ?? world.minorNpcs[t.npc];
      const here = present.includes(t.npc);
      if (!other || (!here && !knows(s, t.npc))) return [];
      return [{ name: String(other.name), kind: t.kind.replaceAll("_", " "), ...(here ? { here } : {}),
        ...(t.note && open(t.secret) ? { note: t.note } : {}) }];
    }),
  };
}

export function card(world: World, s: GameState, id: string, present: string[] = []) {
  if (!Object.hasOwn(world.npcs, id)) return;
  const npc = world.npcs[id]!;
  const { name, traits, voice } = npc;
  const age = npcAge(world, id, s.clock);
  const role = typeof npc.role === "string" ? npc.role : undefined;
  const bond = s.bonds[id];
  const company = npcCompany(s, id).flatMap((pair) => {
    const otherId = pair.people.find((person) => person !== id);
    const other = otherId && world.npcs[otherId];
    if (!other || pair.meetings < 3 || pair.rapport < 12) return [];
    const adult = sexualContentAllowed(world, s, id) && adultNpcEligible(world, s.clock, other.id).ok && npcCompletedAdult(world, s, other.id);
    return [{
      name: other.name,
      ...(adult && pair.romance && pair.romance.stage !== "none" ? { romanceStage: pair.romance.stage } : {}),
    }];
  });
  return {
    name,
    age,
    // First sentence only: the rest of a role often tells the future.
    role: role?.split(isFamily(npc) ? /[.,]/ : /\.\s|\.$/)[0],
    traits,
    voice,
    ...(age !== undefined && age < 14 && npc.childhood ? { childhood: npc.childhood } : {}),
    private: inner(world, s, id, present),
    sharedProject: s.creations?.find(w => w.npcId === id)?.title,
    stage: bond?.stage ?? "stranger",
    ...(company.length ? { regularCompany: company } : {}),
    reasons: bond?.modifiers.slice(-3).map((m) => m.label),
    callbacks: bondCallbacks(s, id).map((callback) => ({
      ...callback,
      daysAgo: Math.floor(Math.max(0, toSlotIndex(s.clock) - callback.at) / 3),
      date: s.log[callback.source] ? formatWorldDate(world, s.log[callback.source]!.at) : undefined,
    })),
    restriction: !romanceEligible(world, s, id)
      ? "Relationship type: platonic only."
      : !sexualContentAllowed(world, s, id)
        ? "Relationship type: young romance between age-mates; innocent only, nothing sexual."
        : undefined,
    ...(romanceEligible(world, s, id)
      ? {
          relationshipPreference: world.npcs[id]!.relationship_preference ?? "exclusive",
          ...(bond?.romance?.nonexclusive
            ? {
                nonexclusiveAgreement: true,
                disclosedPartners: bond.romance.nonexclusive.disclosedPartners
                  .map((otherId) => world.npcs[otherId]?.name)
                  .filter(Boolean),
              }
            : {}),
        }
      : {}),
    ...(romanceEligible(world, s, id) && bond?.romance && bond.romance.stage !== "none"
      ? { romanceStage: bond.romance.stage }
      : {}),
  };
}

export interface Recall {
  /** Where the player is and the public facts that bear on this turn (setting.ts). */
  world?: import("./setting.js").Setting;
  recap?: string;
  recent?: string[];
  snippets?: string[];
  /** The opening scene's text, while the story is still young enough that it matters. */
  opening?: string;
  /** Authored direction for the first day: where the day is heading and how people behave. */
  direction?: string[];
  /** The running scene record from the last turn: who is where, objects, things under way. */
  continuity?: string[];
}

// Conservative UTF-8 bound, followed by the provider's exact token check.
// Optional context yields to mandatory state and tools. Never truncate an action.
export function assemble(system: string, tool: Tool, core: object, memory: Recall = {}): Request {
  const recent: string[] = [];
  const snippets: string[] = [];
  let recap = "";
  let opening = "";
  const continuity = memory.continuity ?? [];
  const direction = memory.direction ?? [];
  let world = memory.world;
  const pack = () => ({ system, tool, data: JSON.stringify({ core, ...(world ? { world } : {}), continuity, direction, opening, recent, recap, snippets }) });
  const fits = () => Buffer.byteLength(JSON.stringify(pack())) <= 40_000;
  if (!fits()) world = undefined;
  if (!fits()) throw new Error("Mandatory context exceeds budget");
  opening = memory.opening ?? "";
  if (!fits()) opening = "";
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
