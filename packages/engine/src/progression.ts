// Step and tier math. Shape follows Gifted's step-threshold tiers; the numbers are airpg's
// own starting points to tune in playtesting.

import type { Content } from "./content.js";
import type { StatId, Character, Difficulty, DrillDef, Gate, PathCategory, PathDef } from "./types.js";

export const DIFFICULTY_MULT: Record<Difficulty, number> = {
  common: 1,
  uncommon: 1.5,
  rare: 2.5,
  legendary: 4,
};

/** Cumulative steps (index 0 = tier 1). Only Basic thresholds scale with rarity. */
export const TIER_LADDERS: Record<PathCategory, readonly number[]> = {
  basic: [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000],
  advanced: [10, 50, 200, 500, 1000],
  elite: [10, 100, 500],
};

export const MAX_ACTIVE_PATHS = 10;
export const REPEAT_DECAY = 0.8;
export const HARD_INJURY_CHANCE = 0.08;
/** An injury refuses training in exactly this many future slots (the session's own slot doesn't count). */
export const INJURY_SLOTS = 3;

export function maxTier(path: PathDef): number {
  return TIER_LADDERS[path.category].length;
}

/** Cumulative steps needed to reach `tier` (1-based) on this path. */
export function tierThreshold(path: PathDef, tier: number): number {
  if (tier <= 0) return 0;
  const ladder = path.stepsPerCompletion ? [100, 600, 2400] : TIER_LADDERS[path.category];
  const scale = path.category === "basic" ? DIFFICULTY_MULT[path.difficulty] : 1;
  return Math.round(ladder[Math.min(tier, ladder.length) - 1]! * scale);
}

/** Fire Emblem: Three Houses-style quality multiplier from a d20 + stat bonus. */
export function qualityMultiplier(roll: number, stat: number): { mult: number; label: string } {
  const total = roll + Math.floor(stat / 10);
  if (total >= 22) return { mult: 2, label: "perfect" };
  if (total >= 15) return { mult: 1.5, label: "great" };
  if (total >= 7) return { mult: 1, label: "good" };
  return { mult: 0.5, label: "poor" };
}

/** Practice you have outgrown teaches little (Gifted: steps collapse once the path matches your skill). */
export function challengeMultiplier(drill: DrillDef, tier: number): number {
  return tier - drill.designTier >= 3 ? 0.25 : 1;
}

/** The more active mastery you hold, the slower new gains come. */
export function masteryTax(c: Character): number {
  const totalTiers = Object.values(c.paths).reduce((s, p) => s + (p.status === "active" ? p.tier : 0), 0);
  return 1 / (1 + totalTiers / 50);
}

/** Talent multiplies every step gain: +1% per point. Only unallocated points raise it. */
export function talentMultiplier(c: Character): number {
  return 1 + (c.advanced.talent ?? 0) / 100;
}

export interface SessionStepsInput {
  drill: DrillDef;
  tier: number;
  repeatsToday: number;
  roll: number;
  stat: number;
  hard: boolean;
  character: Character;
  hybrid?: boolean;
  achievementBonus: number; // e.g. 0.05 = +5%
}

export function sessionSteps(i: SessionStepsInput): { steps: number; quality: string } {
  const q = qualityMultiplier(i.roll, i.stat);
  const steps =
    i.drill.baseSteps *
    (i.hybrid ? 0.65 : 1) *
    q.mult *
    Math.pow(REPEAT_DECAY, i.repeatsToday) *
    challengeMultiplier(i.drill, i.tier) *
    (i.hard ? 1.5 : 1) *
    masteryTax(i.character) *
    talentMultiplier(i.character) *
    (1 + i.achievementBonus);
  return { steps: Math.round(steps), quality: q.label };
}

export function checkGate(c: Character, g: Gate, pathId: string): { ok: boolean; why?: string } {
  switch (g.kind) {
    case "stat":
      return c.stats[g.stat] >= g.min
        ? { ok: true }
        : { ok: false, why: `${g.stat} ${grade(c.stats[g.stat])} is below the required ${grade(g.min)}` };
    case "achievement":
      return c.achievements.includes(g.id) ? { ok: true } : { ok: false, why: `missing achievement ${g.id}` };
    case "exam":
      return c.examsPassed.includes(g.id) ? { ok: true } : { ok: false, why: `exam ${g.id} not passed` };
    case "mentor":
      return c.mentorApprovals.includes(`${g.npcId}:${pathId}`)
        ? { ok: true }
        : { ok: false, why: `needs sign-off from ${g.npcId}` };
    case "path": {
      const p = c.paths[g.pathId];
      return p && p.tier >= g.minTier
        ? { ok: true }
        : { ok: false, why: `${g.pathId} must reach tier ${roman(g.minTier)}` };
    }
    case "age":
      // Fail closed: an unknown age never passes an age gate.
      return typeof c.age === "number" && Number.isFinite(c.age) && c.age >= g.min
        ? { ok: true }
        : { ok: false, why: `must be at least ${g.min} years old` };
    case "flag":
      return c.flags.includes(g.id) ? { ok: true } : { ok: false, why: `needs ${g.id}` };
    default:
      return { ok: false, why: `unknown gate ${String((g as { kind?: unknown }).kind)}` };
  }
}

export function checkGates(c: Character, gates: Gate[] | undefined, pathId: string): string[] {
  return (gates ?? []).map((g) => checkGate(c, g, pathId)).filter((r) => !r.ok).map((r) => r.why!);
}

/** Letter grade for a 0..100 stat, Lumencia-style (F, E-, E, E+ ... S). */
export function grade(value: number): string {
  if (value >= 95) return "S";
  const letters = ["F", "E", "D", "C", "B", "A"];
  const band = Math.min(Math.floor(value / 16), 5);
  const letter = letters[band]!;
  if (letter === "F") return "F";
  const within = value - band * 16;
  return letter + (within < 5 ? "-" : within >= 11 ? "+" : "");
}

/** "Path of the Bell" is what people in the story say. The interface calls the same skill "Bell". */
export const skillName = (name: string) => name.replace(/^Path of (the )?/, "");

export function roman(n: number): string {
  const table: [number, string][] = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  for (const [v, s] of table) while (n >= v) { out += s; n -= v; }
  return out || "0";
}

// The small step counts on higher Paths represent harder work. Preserve
// fractional progress between sessions rather than rounding poor rolls to zero.
export function workPerStep(path: PathDef, tier: number, c: Character): number {
  if (path.category === "elite") return Infinity; // milestones only
  if (path.category === "advanced") return Math.round((tier < 3 ? 4 : 8) * DIFFICULTY_MULT[path.difficulty]);
  if (!path.id.startsWith("everyday_") || tier >= 4) return 1;
  // A burst of easy beginner rewards slows further gains that year. This
  // history is independent of the library and cannot be erased by dropping.
  const stat = path.drills[0]!.stat;
  const recent = c.noviceGains?.[stat] ?? 0;
  return 1 + Math.floor(recent / 2) ** 2;
}

interface Reward {
  points: number;
  stat?: StatId;
  grade?: Character["seeds"][number]["grade"];
  talent?: boolean;
}

export function tierReward(path: PathDef, tier: number): Reward {
  if (path.category === "elite") {
    if (path.id === "hourglass" && tier === 1) return {points:0,talent:true};
    return {points: tier === 3 ? 5 : 3};
  }
  const rotation = Object.keys(path.tierStats) as (keyof Character["stats"])[];
  const stat = rotation[(tier - 1) % rotation.length]!;
  if (path.category === "basic") {
    return tier <= 8 ? {stat,points:0} : {points:tier===9?1:2};
  }
  if (tier <= 2) return {stat,points:2};
  return {points:0,grade:tier===3?"minor":tier===4?"lesser":"greater"};
}

/**
 * Once the old life is clear, the player has the world's Earth subjects at their authored tiers. The
 * paths' own gates are skipped, because this is remembered and not learned by this body. The tiers pay
 * no stats and take no slot, and anything already practised further is kept.
 */
export function recallEarth(c: Character, content: Content): void {
  if (!c.flags.includes("memories_clear")) return;
  for (const { pathId, tier } of content.world?.earthKnowledge ?? []) {
    const def = content.paths[pathId]!;
    const have = c.paths[pathId];
    if (have && have.tier >= tier) continue;
    const status = have && tier < maxTier(def) ? have.status : "dormant";
    c.paths[pathId] = { pathId, steps: Math.max(have?.steps ?? 0, tierThreshold(def, tier)), tier, status };
  }
}
