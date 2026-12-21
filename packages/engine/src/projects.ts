// Names describe player intent only. Effects, identities and costs come from the resolver.
import { modify, reachable, type Emit } from "./relationships.js";
import type { GameState, Intent } from "./types.js";
import type { World } from "./world.js";

export type ProjectKind = "tool" | "safeguard" | "service" | "opening";
export interface Creation {
  id: string;
  title: string;
  pathId: string;
  purpose: ProjectKind;
  npcId?: string;
  origin?: string;
}

export function parseProject(raw: Record<string, unknown>): Intent | undefined {
  const { title, pathId, purpose, npcId, workId } = raw;
  if (!["title", "pathId", "purpose"].every(k => Object.hasOwn(raw, k))) return;
  if (typeof title !== "string" || !/^[\p{L}\p{N}][\p{L}\p{N} ’'–-]{1,59}$/u.test(title.trim())) return;
  if (typeof pathId !== "string" || !/^[a-z_]{1,80}$/.test(pathId)) return;
  if (purpose !== "tool" && purpose !== "safeguard" && purpose !== "service" && purpose !== "opening") return;
  if (workId !== undefined && !validWorkId(workId)) return;
  if (purpose === "service" ? typeof npcId !== "string" || !/^[a-z_]{1,80}$/.test(npcId) : npcId !== undefined)
    return;
  return { kind: "improvise", title: title.trim(), pathId, purpose, npcId: npcId as string | undefined, workId };
}

export function validWorkId(value: unknown): value is string {
  return typeof value === "string" && /^work_[0-9]{1,16}$/.test(value);
}

export function portable(s: GameState) {
  return (s.creations ?? []).filter(w => w.purpose === "tool" || w.purpose === "safeguard");
}

export function openingAt(s: GameState, id: string) {
  return s.creations?.find(w => w.purpose === "opening" && w.origin === id);
}

export function workFor(s: GameState, workId?: string) {
  return portable(s).find(w => w.id === workId);
}

// Check every prerequisite before calling this function. An aid is spent on either result.
export function preparedRoll(s: GameState, roll: () => number, aid?: Creation) {
  const die = roll();
  const second = aid?.purpose === "safeguard" ? roll() : undefined;
  const adjusted = Math.max(die, second ?? 0) + (aid?.purpose === "tool" ? 3 : 0);
  if (aid) s.creations = s.creations!.filter(w => w.id !== aid.id);
  return { die, ...(second ? { second } : {}), ...(aid ? { used: aid.id } : {}), adjusted };
}

export function skillTest(s: GameState, pathId: string, roll: () => number, aid?: Creation) {
  const result = preparedRoll(s, roll, aid);
  return { ...result, passed: result.adjusted + Math.min(8, s.player.paths[pathId]!.tier) >= 12 };
}

export function makeProject(s: GameState, world: World, intent: Extract<Intent, {kind: "improvise"}>,
  roll: () => number, emit: Emit): string | undefined {
  const { title, pathId, purpose, npcId, workId } = intent;
  const progress = Object.hasOwn(s.player.paths, pathId) && s.player.paths[pathId];
  if (!progress || progress.status !== "active" || progress.tier < 1)
    return "Choose an active Path you have trained to at least tier I.";
  const aid = workFor(s, workId);
  if (workId && !aid) return "That preparation is unavailable.";
  if (s.player.injuredSlots || (!s.pending && s.player.effort < 1)) return "Rest before starting a project.";
  if (purpose === "opening") {
    if (!s.pending || openingAt(s, s.pending)) return "Only one opening can extend a live field encounter.";
  } else if (purpose === "service") {
    if (!npcId || !Object.hasOwn(world.npcs, npcId) || !(s.pending
      ? world.events.find(e => e.id === s.pending)?.cast.includes(npcId)
      : reachable(world, s, npcId))) return "Choose someone present for the work.";
    if (s.creations?.some(w => w.npcId === npcId)) return "You already have a standing project with them.";
  } else if (!aid && portable(s).length >= 4) return "Use one of your four preparations first.";
  const check = skillTest(s, pathId, roll, aid);
  if (!s.pending) s.player.effort--;
  const id = "work_" + s.revision;
  const creation: Creation = { id, title, pathId, purpose, ...(npcId ? { npcId } : {}), ...(s.pending ? {origin: s.pending} : {}) };
  if (check.passed) {
    (s.creations ??= []).push(creation);
    if (npcId) modify(s, npcId, "Completed a shared project", { respect: 4 }, emit);
  }
  emit("project_test", { ...creation, ...check });
}
