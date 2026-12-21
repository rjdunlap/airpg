// Built-in demo content: the four academy paths with no childhood prerequisites.
// The engine tests use it as a fixture. The canonical world (childhood paths, Marks, NPCs,
// the opening) lives in content/world/*.yaml and is compiled by world.ts into the same
// Content shape, so resolve() runs either one.

import type { GameEvent, GameState, PathDef } from "./types.js";

export const PATHS: Record<string, PathDef> = {
  blade: {
    id: "blade",
    name: "Path of the Blade",
    difficulty: "common",
    statGrowth: { body: 1 },
    unlockGates: [],
    drills: [
      { id: "forms", name: "Sword forms", baseXp: 40, designLevel: 1, stat: "body" },
      { id: "sparring", name: "Sparring", baseXp: 55, designLevel: 8, stat: "body" },
    ],
    tiers: [
      { name: "Novice", levelCap: 10, breakthroughGates: [{ kind: "stat", stat: "body", min: 30 }, { kind: "exam", id: "blade_midterm" }] },
      { name: "Adept", levelCap: 20, breakthroughGates: [{ kind: "achievement", id: "iron_routine" }, { kind: "mentor", npcId: "instructor_varen" }] },
      { name: "Expert", levelCap: 30, breakthroughGates: [] },
    ],
  },
  circles: {
    id: "circles",
    name: "Path of Circles",
    difficulty: "uncommon",
    statGrowth: { mana: 1, mind: 0.5 },
    unlockGates: [],
    drills: [
      { id: "meditation", name: "Mana meditation", baseXp: 35, designLevel: 1, stat: "mana" },
      { id: "glyphs", name: "Glyph drafting", baseXp: 50, designLevel: 8, stat: "mind" },
    ],
    tiers: [
      { name: "First Circle", levelCap: 10, breakthroughGates: [{ kind: "stat", stat: "mana", min: 30 }, { kind: "exam", id: "circles_midterm" }] },
      { name: "Second Circle", levelCap: 20, breakthroughGates: [{ kind: "achievement", id: "first_light" }, { kind: "stat", stat: "mind", min: 40 }] },
      { name: "Third Circle", levelCap: 30, breakthroughGates: [] },
    ],
  },
  wards: {
    id: "wards",
    name: "Path of Wards",
    difficulty: "rare",
    statGrowth: { spirit: 1 },
    unlockGates: [{ kind: "path", pathId: "circles", minLevel: 5 }, { kind: "stat", stat: "spirit", min: 25 }],
    drills: [{ id: "warding", name: "Ward weaving", baseXp: 45, designLevel: 1, stat: "spirit" }],
    tiers: [
      { name: "Ward-Novice", levelCap: 10, breakthroughGates: [{ kind: "mentor", npcId: "sister_ilse" }] },
      { name: "Ward-Adept", levelCap: 20, breakthroughGates: [] },
    ],
  },
  hourglass: {
    id: "hourglass",
    name: "Path of the Hourglass",
    difficulty: "legendary",
    statGrowth: { mind: 1, spirit: 1 },
    unlockGates: [
      { kind: "path", pathId: "blade", minLevel: 10 },
      { kind: "path", pathId: "circles", minLevel: 10 },
      { kind: "achievement", id: "dual_foundations" },
    ],
    drills: [{ id: "stillness", name: "Moment stillness", baseXp: 40, designLevel: 1, stat: "mind" }],
    tiers: [{ name: "Seer of Moments", levelCap: 10, breakthroughGates: [] }],
  },
};

export interface AchievementDef {
  id: string;
  name: string;
  /** One-time XP payout (5-20x a training session) to this path. */
  reward?: { pathId: string; xp: number };
  /** Permanent % bonus to training XP on a path (Gifted-style). */
  bonus?: { pathId: string; pct: number };
  check: (state: GameState, latest: GameEvent) => boolean;
}

function distinctTrainingDays(state: GameState, pathId: string): number {
  const days = new Set<string>();
  for (const e of state.log) {
    if (e.type === "training" && e.payload.pathId === pathId) {
      days.add(`${e.at.year}-${e.at.term}-${e.at.week}-${e.at.day}`);
    }
  }
  return days.size;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: "first_light",
    name: "First Light",
    reward: { pathId: "circles", xp: 300 },
    bonus: { pathId: "circles", pct: 0.03 },
    check: (_s, e) => e.type === "training" && e.payload.pathId === "circles" && e.payload.quality === "perfect",
  },
  {
    id: "iron_routine",
    name: "Iron Routine",
    reward: { pathId: "blade", xp: 400 },
    bonus: { pathId: "blade", pct: 0.05 },
    check: (s, e) => e.type === "training" && e.payload.pathId === "blade" && distinctTrainingDays(s, "blade") >= 7,
  },
  {
    id: "dual_foundations",
    name: "Dual Foundations",
    check: (s) => (s.player.paths.blade?.level ?? 0) >= 10 && (s.player.paths.circles?.level ?? 0) >= 10,
  },
];

/** Everything the resolver needs to know about a ruleset. */
export interface Content {
  paths: Record<string, PathDef>;
  achievements: AchievementDef[];
}

export const DEFAULT_CONTENT: Content = { paths: PATHS, achievements: ACHIEVEMENTS };
