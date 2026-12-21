// Core types for the airpg rules engine.
// The engine owns every number, date and unlock. The LLM never writes these directly.

export type StatId = "body" | "mana" | "mind" | "spirit" | "presence";
export const STAT_IDS: readonly StatId[] = ["body", "mana", "mind", "spirit", "presence"];

export type Difficulty = "common" | "uncommon" | "rare" | "legendary";

export type DaySlot = "morning" | "afternoon" | "evening";
export const DAY_SLOTS: readonly DaySlot[] = ["morning", "afternoon", "evening"];

export interface Clock {
  year: number;
  term: number; // 1-based, TERMS_PER_YEAR per year
  week: number; // 1-based, WEEKS_PER_TERM per term
  day: number; // 0 = Monday ... 6 = Sunday
  slot: number; // index into DAY_SLOTS
}

/** A condition that must hold, in addition to XP, before a tier breakthrough. */
export type Gate =
  | { kind: "stat"; stat: StatId; min: number }
  | { kind: "achievement"; id: string }
  | { kind: "exam"; id: string }
  | { kind: "mentor"; npcId: string }
  | { kind: "path"; pathId: string; minLevel: number }
  /** Bodies wait for birthdays: the character must be at least this many years old. */
  | { kind: "age"; min: number };

export interface TierDef {
  name: string;
  /** Highest path level reachable inside this tier. XP beyond it is held at the cap. */
  levelCap: number;
  /** Gates that must all pass to break through INTO the next tier. */
  breakthroughGates: Gate[];
}

export interface DrillDef {
  id: string;
  name: string;
  baseXp: number;
  /** Path level this drill is designed for. Far-too-easy drills pay less. */
  designLevel: number;
  /** Stat that drives the quality roll. */
  stat: StatId;
}

export interface PathDef {
  id: string;
  name: string;
  difficulty: Difficulty;
  tiers: TierDef[];
  drills: DrillDef[];
  /** Stat points granted per path level gained (Gifted-style milestones). */
  statGrowth: Partial<Record<StatId, number>>;
  /** Gates to unlock the path at all. Paths are earned, never declared. */
  unlockGates: Gate[];
}

export interface PathProgress {
  pathId: string;
  xp: number; // total XP ever banked (held at the tier cap while bottlenecked)
  level: number;
  tierIndex: number;
}

export interface Character {
  id: string;
  name: string;
  stats: Record<StatId, number>; // 0..100
  /** Cost reduction per path, 0..0.4. Effective difficulty never drops below 60%. */
  aptitudes: Record<string, number>;
  paths: Record<string, PathProgress>;
  achievements: string[];
  examsPassed: string[];
  mentorApprovals: string[]; // "npcId:pathId"
  effort: number; // daily training budget
  injuredSlots: number; // slots remaining before training is allowed again
  /** Clock year in which the character was born (may be <= 0). Unset = adult with no age gates. */
  bornYear?: number;
  /** Age in years, recomputed by the engine as the clock moves (everyone ages at New Year). */
  age?: number;
}

export interface ScheduledEvent {
  id: string;
  name: string;
  at: Clock;
  /** Montage training halts when it reaches a blocking event. */
  blocking: boolean;
}

export interface GameEvent {
  seq: number;
  at: Clock;
  type: string;
  payload: Record<string, unknown>;
}

export interface GameState {
  seed: number;
  rngCalls: number;
  clock: Clock;
  player: Character;
  /** Times each drill has been done today, keyed "pathId:drillId". */
  drillsToday: Record<string, number>;
  schedule: ScheduledEvent[];
  log: GameEvent[];
}

/**
 * What the player is trying to do, as parsed from free text by a small model.
 * There is deliberately no "outcome" field: players declare intent, never results.
 */
export type Intent =
  | { kind: "train"; pathId: string; drillId: string; intensity?: "normal" | "hard" }
  | { kind: "montage"; pathId: string; drillId: string; slots: number }
  | { kind: "rest" }
  | { kind: "breakthrough"; pathId: string }
  | { kind: "unlock_path"; pathId: string }
  | { kind: "free"; description: string }
  | { kind: "ooc"; text: string };

export interface TurnResult {
  state: GameState;
  events: GameEvent[];
  /** Set when the engine refused the action. Narration must respect it. */
  refusal?: string;
}
