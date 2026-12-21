// Starter content: original academy paths. The world (tiered Blade/Circle ladders, letter
// grades) nods to Lumencia Academy; the path structure (basic/advanced/elite, step tiers,
// slots, dormant paths, talent) nods to Gifted. Names and numbers are airpg's own.
// This moves to versioned YAML canon once the world bible exists.

import type { GameEvent, GameState, PathDef } from "./types.js";

export const PATHS: Record<string, PathDef> = {
  blade: {
    id: "blade",
    name: "Path of the Blade",
    category: "basic",
    difficulty: "common",
    tierStats: { body: 1 },
    unlockGates: [],
    tierGates: { 6: [{ kind: "exam", id: "blade_midterm" }] },
    drills: [
      { id: "forms", name: "Sword forms", baseSteps: 6, designTier: 0, stat: "body" },
      { id: "sparring", name: "Sparring", baseSteps: 9, designTier: 4, stat: "body" },
    ],
  },
  circles: {
    id: "circles",
    name: "Path of Circles",
    category: "basic",
    difficulty: "uncommon",
    tierStats: { mana: 1 },
    unlockGates: [],
    tierGates: { 6: [{ kind: "exam", id: "circles_midterm" }] },
    drills: [
      { id: "meditation", name: "Mana meditation", baseSteps: 6, designTier: 0, stat: "mana" },
      { id: "glyphs", name: "Glyph drafting", baseSteps: 9, designTier: 4, stat: "mind" },
    ],
  },
  footwork: {
    id: "footwork",
    name: "Path of Footwork",
    category: "basic",
    difficulty: "common",
    tierStats: { body: 1 },
    unlockGates: [], // unlocks the first time you practise it
    drills: [{ id: "ladder", name: "Ladder drills", baseSteps: 6, designTier: 0, stat: "body" }],
  },
  wards: {
    id: "wards",
    name: "Path of Wards",
    category: "advanced",
    difficulty: "rare",
    tierStats: { spirit: 1 },
    unlockGates: [{ kind: "path", pathId: "circles", minTier: 5 }, { kind: "stat", stat: "spirit", min: 25 }],
    tierGates: { 3: [{ kind: "mentor", npcId: "sister_ilse" }] },
    drills: [{ id: "warding", name: "Ward weaving", baseSteps: 6, designTier: 0, stat: "spirit" }],
  },
  hourglass: {
    id: "hourglass",
    name: "Path of the Hourglass",
    category: "elite",
    difficulty: "legendary",
    tierStats: { mind: 2, spirit: 2 },
    unlockGates: [
      { kind: "path", pathId: "blade", minTier: 8 },
      { kind: "path", pathId: "circles", minTier: 8 },
      { kind: "achievement", id: "dual_foundations" },
    ],
    drills: [{ id: "stillness", name: "Moment stillness", baseSteps: 6, designTier: 0, stat: "mind" }],
  },
  steadfast: {
    id: "steadfast",
    name: "Path of the Steadfast",
    category: "elite",
    difficulty: "common",
    tierStats: { spirit: 1 },
    unlockGates: [{ kind: "achievement", id: "first_completion" }],
    stepsPerCompletion: 10, // grows only when you finish other paths
    drills: [],
  },
};

export interface AchievementDef {
  id: string;
  name: string;
  /** One-time lump of steps to a path (boosted by talent). */
  reward?: { pathId: string; steps: number };
  /** Permanent % bonus to session steps on a path. */
  bonus?: { pathId: string; pct: number };
  /** Opens an advanced attribute at this value. */
  grantsAdvanced?: { attribute: "talent"; value: number };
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
    reward: { pathId: "circles", steps: 40 },
    bonus: { pathId: "circles", pct: 0.03 },
    check: (_s, e) => e.type === "training" && e.payload.pathId === "circles" && e.payload.quality === "perfect",
  },
  {
    id: "iron_routine",
    name: "Iron Routine",
    reward: { pathId: "blade", steps: 60 },
    bonus: { pathId: "blade", pct: 0.05 },
    check: (s, e) => e.type === "training" && e.payload.pathId === "blade" && distinctTrainingDays(s, "blade") >= 7,
  },
  {
    id: "early_bloom",
    name: "Early Bloom",
    grantsAdvanced: { attribute: "talent", value: 10 },
    check: (s, e) => e.type === "tier_reached" && (e.payload.tier as number) >= 7 && s.clock.year === 1 && s.clock.term === 1,
  },
  {
    id: "first_completion",
    name: "Walked to the End",
    check: (_s, e) => e.type === "path_completed",
  },
  {
    id: "dual_foundations",
    name: "Dual Foundations",
    check: (s) => (s.player.paths.blade?.tier ?? 0) >= 6 && (s.player.paths.circles?.tier ?? 0) >= 6,
  },
];
