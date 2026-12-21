// XP curve and training math. All numbers are starting points to tune in playtesting
// (see reports/AI DM academy RPG design.md, "Paths cost 1x to 4x more work").

import type { Character, Difficulty, DrillDef, Gate, PathDef, StatId } from "./types.js";

export const DIFFICULTY_MULT: Record<Difficulty, number> = {
  common: 1,
  uncommon: 1.5,
  rare: 2.5,
  legendary: 4,
};

export const MAX_APTITUDE = 0.4;
export const DAILY_EFFORT = 4;
export const REPEAT_DECAY = 0.8;
export const HARD_INJURY_CHANCE = 0.08;
export const INJURY_SLOTS = 3;

/** Effective difficulty after aptitude, never below 60% of the base. */
export function effectiveDifficulty(difficulty: Difficulty, aptitude = 0): number {
  const apt = Math.min(Math.max(aptitude, 0), MAX_APTITUDE);
  return DIFFICULTY_MULT[difficulty] * (1 - apt);
}

/** XP needed to go from level L to L+1: 10 x D x L^1.6 */
export function xpToNext(level: number, d: number): number {
  return 10 * d * Math.pow(level, 1.6);
}

/** Total XP needed to reach `level` from level 1. */
export function cumulativeXp(level: number, d: number): number {
  let total = 0;
  for (let l = 1; l < level; l++) total += xpToNext(l, d);
  return total;
}

/** Highest level whose cumulative XP is <= xp, capped. */
export function levelForXp(xp: number, d: number, cap: number): number {
  let level = 1;
  while (level < cap && cumulativeXp(level + 1, d) <= xp) level++;
  return level;
}

/** Fire Emblem: Three Houses-style quality multiplier from a d20 + stat bonus. */
export function qualityMultiplier(roll: number, stat: number): { mult: number; label: string } {
  const total = roll + Math.floor(stat / 10);
  if (total >= 22) return { mult: 2, label: "perfect" };
  if (total >= 15) return { mult: 1.5, label: "great" };
  if (total >= 7) return { mult: 1, label: "good" };
  return { mult: 0.5, label: "poor" };
}

/** Drills far below your level teach little. */
export function challengeMultiplier(drill: DrillDef, level: number): number {
  return level - drill.designLevel >= 5 ? 0.25 : 1;
}

/** Ultima Online-style tax: the more total mastery you hold, the slower new gains come. */
export function masteryTax(c: Character): number {
  const totalLevels = Object.values(c.paths).reduce((s, p) => s + p.level, 0);
  return 1 / (1 + totalLevels / 100);
}

export interface TrainingXpInput {
  drill: DrillDef;
  level: number;
  repeatsToday: number;
  roll: number;
  stat: number;
  hard: boolean;
  character: Character;
  achievementBonus: number; // e.g. 0.05 = +5%
}

export function trainingXp(i: TrainingXpInput): { xp: number; quality: string } {
  const q = qualityMultiplier(i.roll, i.stat);
  const xp =
    i.drill.baseXp *
    q.mult *
    Math.pow(REPEAT_DECAY, i.repeatsToday) *
    challengeMultiplier(i.drill, i.level) *
    (i.hard ? 1.5 : 1) *
    masteryTax(i.character) *
    (1 + i.achievementBonus);
  return { xp: Math.round(xp), quality: q.label };
}

export function checkGate(c: Character, g: Gate, pathId: string): { ok: boolean; why?: string } {
  switch (g.kind) {
    case "stat":
      return c.stats[g.stat] >= g.min
        ? { ok: true }
        : { ok: false, why: `${g.stat} ${c.stats[g.stat]} below required ${g.min} (${grade(g.min)})` };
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
      return p && p.level >= g.minLevel
        ? { ok: true }
        : { ok: false, why: `${g.pathId} must reach level ${g.minLevel}` };
    }
    case "age":
      return c.age === undefined || c.age >= g.min ? { ok: true } : { ok: false, why: `must be at least ${g.min} years old` };
  }
}

export function checkGates(c: Character, gates: Gate[], pathId: string): string[] {
  return gates.map((g) => checkGate(c, g, pathId)).filter((r) => !r.ok).map((r) => r.why!);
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

export function applyStatGrowth(c: Character, path: PathDef, levelsGained: number): Partial<Record<StatId, number>> {
  const gained: Partial<Record<StatId, number>> = {};
  for (const [stat, per] of Object.entries(path.statGrowth) as [StatId, number][]) {
    const before = c.stats[stat];
    c.stats[stat] = Math.min(100, before + per * levelsGained);
    gained[stat] = c.stats[stat] - before;
  }
  return gained;
}
