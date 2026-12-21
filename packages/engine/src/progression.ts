// Step and tier math. Shape follows Gifted's step-threshold tiers; the numbers are airpg's
// own starting points to tune in playtesting.

import type { Character, Difficulty, DrillDef, Gate, PathCategory, PathDef } from "./types.js";

export const DIFFICULTY_MULT: Record<Difficulty, number> = {
  common: 1,
  uncommon: 1.5,
  rare: 2.5,
  legendary: 4,
};

/** Cumulative steps needed to reach each tier (index 0 = tier 1), before the difficulty multiplier. */
export const TIER_LADDERS: Record<PathCategory, readonly number[]> = {
  basic: [10, 25, 50, 100, 200, 400, 800, 1500, 2500, 4000],
  // Advanced and elite ladders are steep enough that a rare or legendary path always costs
  // more in total than an uncommon basic one (Astra review: Wards and Hourglass were cheaper than Circles).
  advanced: [50, 200, 600, 1400, 3000],
  elite: [100, 600, 2400],
};

export const MAX_ACTIVE_PATHS = 10;
export const DAILY_EFFORT = 4;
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
  const ladder = TIER_LADDERS[path.category];
  return Math.round(ladder[Math.min(tier, ladder.length) - 1]! * DIFFICULTY_MULT[path.difficulty]);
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

/** The more total mastery you hold, the slower new gains come. */
export function masteryTax(c: Character): number {
  const totalTiers = Object.values(c.paths).reduce((s, p) => s + p.tier, 0);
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

export function roman(n: number): string {
  const table: [number, string][] = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  for (const [v, s] of table) while (n >= v) { out += s; n -= v; }
  return out || "0";
}
