import { spent } from "./needs.js";
import { toSlotIndex, WEEKS_PER_YEAR } from "./calendar.js";
import { validateProposals } from "./proposals.js";
import type { GameState } from "./types.js";
import { STAGES, whereIs, type World, type NpcSheet } from "./world.js";
import { ROMANCE_VISITS, romanceVisit, strandRomance, type Romance, type RomanceVisit } from "./romance.js";

export const VISITS = ["talk", "promise", "help", "maintain", "confide", ...ROMANCE_VISITS] as const;
export type Visit = (typeof VISITS)[number];
type Stage = (typeof STAGES)[number];
type Axis = "familiarity" | "trust" | "respect" | "affection";
type Scores = Record<Axis, number>;
export type Emit = (type: string, payload: Record<string, unknown>) => void;

export interface Bond {
  stage: Stage;
  since: number;
  met: number;
  lastContact: number;
  mode: "active" | "maintenance";
  axes: Scores;
  modifiers: { label: string; source: number; at: number; changes: Scores; halfLife: number }[];
  /** Raised the player: known all their life, so no secret counts as earned from the starting stage alone. */
  family?: true;
  week: number;
  visits: number;
  gains: Scores;
  repeats: Record<string, number>;
  deeds: string[];
  beats: string[];
  promise?: { from: number; until: number };
  romance?: Romance;
}

const zero = (): Scores => ({ familiarity: 0, trust: 0, respect: 0, affection: 0 });
const axes = Object.keys(zero()) as Axis[];
const weekOf = (slot: number) => Math.floor(slot / 21);

/** People who raised the player (role "Your mother", "Your older sister" ...) start as close family,
 *  not strangers: they have known the child all its life. */
export const isFamily = (npc: object | undefined) => {
  const role = (npc as { role?: unknown } | undefined)?.role;
  return typeof role === "string" && /^Your (mother|father|(older |younger )?(sister|brother)|grand)/i.test(role);
};

export function seedFamilyBonds(s: GameState, world: World) {
  const now = toSlotIndex(s.clock);
  for (const [id, npc] of Object.entries(world.npcs)) {
    if (!isFamily(npc) || s.bonds[id]) continue;
    const b = bond(s, id, now);
    b.stage = "close_friend";
    b.family = true;
    // A lifetime together: a standing modifier that never fades (axes are always recomputed from modifiers).
    b.modifiers.push({ label: "family", source: -1, at: now, changes: { familiarity: 90, trust: 60, affection: 75, respect: 40 }, halfLife: 1e9 });
    project(b, now);
    b.since = b.met = now - 4 * WEEKS_PER_YEAR * 21; // known since birth, for the stage clocks
  }
}

function bond(s: GameState, id: string, now: number): Bond {
  const b = (s.bonds[id] ??= {
    stage: "stranger",
    since: now,
    met: now,
    lastContact: now,
    mode: "active",
    axes: zero(),
    modifiers: [],
    week: weekOf(now),
    visits: 0,
    gains: zero(),
    repeats: {},
    deeds: [],
    beats: [],
  } as Bond);
  if (b.week !== weekOf(now)) {
    b.week = weekOf(now);
    b.visits = 0;
    b.gains = zero();
    b.repeats = {};
  }
  return b;
}

function project(b: Bond, now: number) {
  const totals = zero();
  for (const m of b.modifiers) {
    const age = (now - m.at) / 3;
    const weight = 0.2 + 0.8 * 2 ** (-age / m.halfLife);
    // Time heals but never harms: hurts fade, good memories keep their full value however long the absence.
    for (const axis of axes) totals[axis] += m.changes[axis] * (m.changes[axis] < 0 ? weight : 1);
  }
  for (const axis of axes) {
    const cap = axis === "trust" || axis === "affection" ? Math.min(100, b.axes.familiarity + 10) : 100;
    b.axes[axis] = Math.max(axis === "familiarity" ? 0 : -cap, Math.min(cap, Math.round(totals[axis])));
  }
}

// Only called for a committed, engine-priced event. Source is the corresponding log sequence.
export function modify(s: GameState, id: string, label: string, delta: Partial<Scores>, emit: Emit, talk = false) {
  const at = toSlotIndex(s.clock);
  const b = bond(s, id, at);
  const changes = zero();
  const count = b.repeats[label] ?? 0;
  b.repeats[label] = count + 1;
  for (const axis of axes) {
    const value = (delta[axis] ?? 0) * (talk ? 0.5 ** count : 1);
    const ceiling = talk && axis === "trust" ? 20 : talk && axis === "affection" ? 30 : 100;
    changes[axis] = value <= 0 ? value : Math.max(0, Math.min(value, 8, 15 - b.gains[axis], ceiling - b.axes[axis]));
    b.gains[axis] += Math.max(0, changes[axis]);
  }
  if (!axes.some((a) => changes[a])) return;
  const source = s.log.length;
  b.modifiers.push({ label, source, at, changes, halfLife: talk ? 84 : 252 });
  project(b, at);
  emit("rel.modifier_added", { npcId: id, label, changes, source });
}

export function tickRelationships(s: GameState, emit: Emit) {
  const now = toSlotIndex(s.clock);
  for (const [id, b] of Object.entries(s.bonds)) {
    if (b.promise && now >= b.promise.until) {
      delete b.promise;
      modify(s, id, "Broke a promise to return", { trust: -25, affection: -12 }, emit);
      const previous = b.stage;
      b.stage = STAGES[Math.max(0, STAGES.indexOf(previous) - 1)]!;
      b.since = now;
      emit("rel.promise_broken", { npcId: id, previous, stage: b.stage });
    }
    if (s.clock.slot === 0) project(b, now);
    if (strandRomance(b,now)) emit("rel.romance_ended",{npcId:id,reason:"lost trust"});
  }
}

export function reachable(w: World, s: GameState, id: string) {
  const place = whereIs(w, id, s.clock);
  const region = s.player.flags.includes("enrolled") ? w.roles.school : w.roles.home;
  return !!place && (place === region || w.places[place]?.parent === region);
}

// Requirements for entering the next stage, ordered by current stage.
const gates = [
  [15, 0, 0, 0],
  [30, 10, 15, 1],
  [50, 30, 30, 2],
  [70, 55, 50, 3],
  [85, 75, 65, 4],
] as const;

function advanceBond(s: GameState, npc: NpcSheet, b: Bond, now: number, emit: Emit) {
  const rank = STAGES.indexOf(b.stage);
  const gate = gates[rank];
  if (!gate || b.visits < 2 || now - b.since < gate[3] * 21) return;
  if (rank === 4 && now - b.met < 12 * 21) return;
  const { familiarity, trust, affection } = b.axes;
  if (familiarity < gate[0] || trust < gate[1] || affection < gate[2]) return;
  const arc = npc.arc as
    | {
        id: string;
        when: { stage?: Stage; era?: string; need_active?: string; want_progress?: string };
        beat: string;
      }[]
    | undefined;
  const scene = arc?.find((a) => a.when.stage === b.stage);
  if (rank >= 2 && !b.deeds.length) return;
  if (scene) {
    if (scene.when.era === "academy" && !s.player.flags.includes("enrolled")) return;
    if (scene.when.want_progress && !b.deeds.includes("keep_scholarship")) return;
    if (!b.beats.includes(scene.id)) {
      b.beats.push(scene.id);
      emit("rel.arc", { npcId: npc.id, id: scene.id, text: scene.beat });
    }
  } else if (rank && !b.deeds[rank - 1]) return;
  b.stage = STAGES[rank + 1]!;
  b.since = now;
  emit("rel.stage_advanced", { npcId: npc.id, stage: b.stage });
}

/** What this person currently needs help with, if anything the player hasn't already done. */
export function currentNeed(s: GameState, npc: NpcSheet) {
  const era = s.player.flags.includes("enrolled") ? "academy" : "childhood";
  const needs = npc.needs as { id: string; text: string; era?: string; status: string }[] | undefined;
  const need = needs?.find((n) => (n.era ? n.era === era : n.status === "active"));
  return need && !s.bonds[npc.id]?.deeds.includes(need.id) ? need : undefined;
}

export function visit(s: GameState, w: World, id: string, action: Visit, proposals: unknown[], emit: Emit) {
  if (!Object.hasOwn(w.npcs, id) || !reachable(w, s, id) || !s.player.flags.includes("memories_clear"))
    return "That person is unavailable.";
  if (ROMANCE_VISITS.includes(action as RomanceVisit)) return romanceVisit(w,s,id,action as RomanceVisit,emit);
  const npc = w.npcs[id]!;
  const now = toSlotIndex(s.clock);
  const old = s.bonds[id];
  if (action === "confide") {
    const { npc: confidant, beat, flag } = w.roles.confidant;
    if (id !== confidant || !old?.beats.includes(beat) || !s.player.flags.includes("enrolled") ||
        s.player.flags.includes(flag)) return `There is no unanswered question from ${w.npcs[confidant]?.name.split(" ").at(-1) ?? "them"}.`;
    s.player.flags.push(flag);
    emit("rel.confided", { npcId: id });
    return;
  }
  if (action === "promise" && old?.promise) return "You already promised to return.";
  const need = currentNeed(s, npc);
  if (action === "help" && (!need || !old || STAGES.indexOf(old.stage) < 1))
    return "There is no open request you can help with.";
  if (action === "help" && (spent(s.player) || s.player.injuredSlots || old?.promise))
    return "You need a free, healthy shift to help.";
  if (action === "maintain" && (!old || old.promise)) return "No available bond to maintain.";
  const b = bond(s, id, now);
  // Talks now take minutes, not a whole slot: a bond moves at most once per person per slot.
  const again = old !== undefined && old.lastContact === now && (action === "talk" || action === "maintain");
  b.lastContact = now;
  b.mode = action === "maintain" ? "maintenance" : "active";
  emit("rel.visit", { npcId: id, action, location: whereIs(w, id, s.clock) });
  if (b.mode === "maintenance" || again) return;
  b.visits++;
  if (b.promise && now >= b.promise.from) {
    delete b.promise;
    emit("rel.promise_kept", { npcId: id });
    modify(s, id, "Returned as promised", { familiarity: 8, trust: 8, affection: 6, respect: 4 }, emit);
  } else if (action === "help" && need) {
    b.deeds.push(need.id);
    modify(s, id, "Helped with " + need.id, { familiarity: 8, trust: 8, affection: 8, respect: 8 }, emit);
  } else {
    // One talk observation per paid scene, even if rephrased or submitted repeatedly.
    const checked = validateProposals(proposals, { presentNpcIds: new Set([id]) });
    const evidence = checked.accepted.find((p) => p.type === "evidence");
    const kind = evidence?.kind ?? "conversation";
    const liked = (npc.likes as { topics?: string[] })?.topics ?? [];
    const fit = evidence?.topics?.some((t) => liked.includes(t));
    const hostile = kind === "insult" || evidence?.tone === "hostile";
    const affection = hostile ? -4 : kind === "flattery" ? -1 : fit ? 6 : 4;
    modify(s, id, kind, { familiarity: 8, trust: affection > 0 ? 3 : -2, affection }, emit, true);
  }
  if (action === "promise") {
    b.promise = { from: now + 3, until: now + 21 };
    emit("rel.promise_made", { npcId: id, ...b.promise });
  }
  advanceBond(s, npc, b, now, emit);
}
