// Starter content: original academy paths. The world and social simulation draw inspiration from Lumencia Academy;
// the path structure (basic/advanced/elite, step tiers,
// slots, dormant paths, talent) nods to Gifted. Names and numbers are airpg's own.
//
// This is the DEMO ruleset used by the engine tests. The canonical world (the Bellreach) is
// compiled from content/world/*.yaml by world.ts into the same Content shape, with its own id,
// and every save is bound to the ruleset that created it.

import type { GameEvent, GameState, PathDef, StatId } from "./types.js";

export const PATHS: Record<string, PathDef> = {
  blade: {
    id: "blade",
    name: "Path of Swordsmanship",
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
    name: "Path of Aether Shaping",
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
    drills: [
      { id: "ladder", name: "Ladder drills", baseSteps: 6, designTier: 0, stat: "body" },
      { id: "agility_course", name: "Agility course", baseSteps: 9, designTier: 3, stat: "body" },
    ],
  },
  wards: {
    id: "wards",
    name: "Path of Wards",
    category: "advanced",
    difficulty: "rare",
    tierStats: { spirit: 1 },
    unlockGates: [{ kind: "path", pathId: "circles", minTier: 5 }, { kind: "stat", stat: "spirit", min: 25 }],
    tierGates: { 3: [{ kind: "mentor", npcId: "sister_ilse" }] },
    drills: [{ id: "warding", name: "Ward weaving", baseSteps: 6, designTier: 0, stat: "spirit", strain: "aether" }],
  },
  hourglass: {
    id: "hourglass",
    name: "Path of the Hourglass",
    category: "elite",
    difficulty: "legendary",
    tierStats: {},
    unlockGates: [
      { kind: "path", pathId: "blade", minTier: 8 },
      { kind: "path", pathId: "circles", minTier: 8 },
      { kind: "achievement", id: "dual_foundations" },
    ],
    drills: [],
  },
  steadfast: {
    id: "steadfast",
    name: "Path of the Steadfast",
    category: "elite",
    difficulty: "common",
    tierStats: {},
    unlockGates: [{ kind: "achievement", id: "first_completion" }],
    stepsPerCompletion: 100, // grows only when you finish other paths: I at 1, II at 6, III at 24 completions
    drills: [],
  },
};

export interface AchievementDef {
  id: string;
  name: string;
  /** What the player did to earn it, shown under the name. */
  text?: string;
  /** A required drill can still count toward a discipline Mark after mastery. */
  practiceDrill?: string;
  /** One-time lump of steps to a path (boosted by talent). */
  reward?: { pathId: string; steps: number };
  /** Permanent % bonus to session steps on a path. */
  bonus?: { pathId: string; pct: number };
  /** Opens an advanced attribute at this value. */
  grantsAdvanced?: { attribute: "talent"; value: number };
  check: (state: GameState, latest: GameEvent) => boolean;
}

/** Practice index key: a path, optionally narrowed to one drill and/or one day slot. */
export function practiceKey(pathId: string, drillId?: string, slot?: string): string {
  return `${pathId}${drillId ? `:${drillId}` : ""}${slot ? `@${slot}` : ""}`;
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
    // Seven consecutive days of forms (not any seven days of any Swordsmanship drill).
    check: (s, e) => e.type === "training" && e.payload.pathId === "blade" && (s.practice[practiceKey("blade", "forms")]?.streak ?? 0) >= 7,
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

/** Yearly growth applied at each birthday between fromAge and toAge (inclusive). */
export interface Maturation {
  fromAge: number;
  toAge: number;
  perYear: Partial<Record<StatId, number>>;
  /** Extra growth if the character practised a path on at least `days` distinct days that year. */
  earned: { pathIds: string[]; days: number; bonus: Partial<Record<StatId, number>> }[];
}

/** Everything the resolver needs to know about a ruleset. */
export interface Content {
  /** "name@version". Saves record it; resolve() refuses a save made with a different ruleset. */
  id: string;
  paths: Record<string, PathDef>;
  classPaths?: import("./classPaths.js").ClassDef[];
  attributeOffers?: import("./attributes.js").AttributeDef[];
  spells?: import("./magic.js").SpellDef[];
  economy?: import("./economy.js").EconomyDef;
  affinities?: import("./rituals.js").AffinityDef[];
  rituals?: import("./rituals.js").RitualDef[];
  achievements: AchievementDef[];
  hybrids?: { id: string; name: string; parts: { pathId: string; drillId: string }[] }[];
  world?: import("./world.js").World;
  maturation?: Maturation;
  /** Real questions by Path. `sums` lists Paths whose questions are made up as needed. */
  questions?: { sums: string[]; items: import("./questions.js").QuestionDef[] };
}

export const DEMO_CONTENT: Content = { id: "demo@2", paths: PATHS, achievements: ACHIEVEMENTS };
