// Core types for the airpg rules engine.
// The engine owns every number, date and unlock. The LLM never writes these directly.

export type StatId = "body" | "mana" | "mind" | "spirit" | "presence";
export const STAT_IDS: readonly StatId[] = ["body", "mana", "mind", "spirit", "presence"];

/** How rare a path is. Scales Basic thresholds and Advanced practice costs. */
export type Difficulty = "common" | "uncommon" | "rare" | "legendary";

/**
 * Basic paths: 10 tiers, unlock by doing the activity.
 * Advanced paths: 5 steeper tiers, need prerequisites, grant skill seeds.
 * Elite paths: 3 very steep tiers, unlocked by achievements, grant structural upgrades.
 */
export type PathCategory = "basic" | "advanced" | "elite";

export type AdvancedAttribute = "talent" | "endurance" | "focus" | "channelcraft";

export type DaySlot = "morning" | "afternoon" | "evening";
export const DAY_SLOTS: readonly DaySlot[] = ["morning", "afternoon", "evening"];

export interface Clock {
  year: number;
  term: number; // 1-based, TERMS_PER_YEAR per year
  week: number; // 1-based, TERM_WEEKS per term
  day: number; // 0 = Monday ... 6 = Sunday
  slot: number; // index into DAY_SLOTS
  /** Minutes already used inside the current slot. Absent means the slot has just begun. */
  minute?: number;
}

/** When each slot starts, in minutes after midnight, and how long it lasts. */
export const SLOT_START_MINUTES: readonly number[] = [6 * 60, 12 * 60, 18 * 60];
export const SLOT_LENGTH_MINUTES: readonly number[] = [6 * 60, 6 * 60, 4 * 60];

/** A condition that must hold before something unlocks or a gated tier is entered. */
export type Gate =
  | { kind: "stat"; stat: StatId; min: number }
  | { kind: "achievement"; id: string }
  | { kind: "exam"; id: string }
  | { kind: "mentor"; npcId: string }
  | { kind: "path"; pathId: string; minTier: number }
  /** Bodies wait for birthdays. Fails closed if the character's age is unknown. */
  | { kind: "age"; min: number }
  /** A story flag set by an attended scheduled event (e.g. "told_dask_truth"). */
  | { kind: "flag"; id: string };

export interface DrillDef {
  id: string;
  name: string;
  baseSteps: number;
  /** Tier this drill is designed for. Once you are 3+ tiers past it, it teaches little. */
  designTier: number;
  /** Stat that drives the quality roll. */
  stat: StatId;
  /** What it wears out, when the stat alone would guess wrong (see drillStrain). */
  strain?: import("./needs.js").Strain;
}

export interface PathDef {
  id: string;
  name: string;
  category: PathCategory;
  /** Inherited Path, present at birth and unavailable through ordinary discovery. */
  inherited?: boolean;
  /** Found by simply doing it (climbing, talking). The player finds it dormant and makes it active.
   *  "first_day" ones are found by the end of the first day in any case. */
  pickup?: true | "first_day";
  difficulty: Difficulty;
  drills: DrillDef[];
  /** Ordered fixed-stat rotation. Each entry has unit weight. */
  tierStats: Partial<Record<StatId, number>>;
  /** Gates to unlock the path. Basic paths unlock on first eligible practice. */
  unlockGates: Gate[];
  /** Gates to ENTER a given tier (1-based). Steps are held at the threshold until they pass. */
  tierGates?: Record<number, Gate[]>;
  /** Steps this path gains whenever any other path is completed (meta paths). */
  stepsPerCompletion?: number;
}

export interface PathProgress {
  pathId: string;
  steps: number;
  tier: number; // 0 = unlocked, no tier yet
  status: "active" | "dormant";
  /** Mark (achievement) steps earned while held at a gate. Paid out when the gate passes. */
  reserve?: number;
  /** Fraction of the next whole step (0 <= work < 1). Lost on drop or a held gate. */
  work?: number;
}

export const PRONOUNS = ["he", "she", "they"] as const;
export type Pronouns = (typeof PRONOUNS)[number];

export interface Character {
  id: string;
  name: string;
  /** Hunger and exhaustion (player only; absent on older saves, which start fed and rested). */
  needs?: import("./needs.js").Needs;
  /** How the narrator refers to the player (player only). */
  pronouns?: Pronouns;
  /** The language of the player's old life, e.g. English. Known fully; nobody here speaks it. */
  oldLanguage?: string;
  /** The player's family surname (NPC learners leave it unset). */
  familyName?: string;
  stats: Record<StatId, number>; // 0..100, shown as letter grades
  advanced: Partial<Record<AdvancedAttribute, number>>;
  talentOffered?: number;
  magic?: import("./magic.js").MagicState;
  economy?: import("./economy.js").EconomyState;
  affinities?: Record<string, import("./rituals.js").AffinityGrade>;
  unallocated: number;
  noviceGains?: Partial<Record<StatId, number>>;
  skillSeeds: number;
  seeds: { pathId: string; grade: "minor" | "lesser" | "greater" }[];
  paths: Record<string, PathProgress>;
  /** A separate career Path, outside the ten ordinary slots. */
  classPath?: import("./classPaths.js").ClassProgress;
  achievements: string[];
  examsPassed: string[];
  mentorApprovals: string[]; // "npcId:pathId"
  injuredSlots: number; // future slots in which training is refused
  /** What the latest injury hurt. Only meaningful while injuredSlots is above zero. */
  injury?: import("./needs.js").Strain;
  ritualRecoveryUntil?: number; // absolute expiry for offscreen ritual recovery
  /** Clock year of birth (may be <= 0). Unset only for adult demo characters. */
  bornYear?: number;
  /** Age in years, always derived from clock.year - bornYear (everyone ages at New Year). */
  age?: number;
  /** Story flags set by attended events. */
  flags: string[];
}

/** Per-practice-key counters so Marks never rescan the event log. */
export interface PracticeStat {
  days: number; // distinct days practised, ever
  yearDays: number; // distinct days since the last birthday (for earned maturation)
  streak: number; // consecutive days up to lastDay
  lastDay: number; // absolute day index of the last session
}

export interface ScheduledEvent {
  id: string;
  name: string;
  at: Clock;
  /** A blocking event stops time: decisions allow free conversation until attended. */
  blocking: boolean;
  choices?: string[];
  /** What the player reads on each choice's button, for scenes written wholly in the world's YAML. */
  labels?: Record<string, string>;
  /** Choices that only appear once the player has a story flag: choice -> flag. */
  choiceNeeds?: Record<string, string>;
  /** The button for a scene with nothing to decide. */
  attendLabel?: string;
  /** An exam: attending rolls d20 + stat/10 against dc. Failing schedules nothing; retakes are their own events. */
  exam?: { examId: string; stat: StatId; dc: number };
  /** A mentor review: attending grants "npcId:pathId" if every gate passes, else records a decline. */
  mentor?: { npcId: string; pathId: string; requires: Gate[] };
  /** Flags set or cleared when attended. */
  setFlags?: string[];
  clearFlags?: string[];
}

export interface GameEvent {
  seq: number;
  at: Clock;
  type: string;
  payload: Record<string, unknown>;
}

export interface GameState {
  /** Id and version of the ruleset this save was made with. resolve() refuses any other. */
  ruleset: string;
  /** Incremented on every committed turn; callers pass it back to detect stale or doubled commits. */
  revision: number;
  /** Set when a save from the 252-day year moved to the full-length one: earlier years were shorter,
   *  and the adult lock counts them that way. */
  shortYearsUntil?: Clock;
  seed: number;
  rngCalls: number;
  clock: Clock;
  player: Character;
  /** Times each drill has been done today, keyed "pathId:drillId". */
  drillsToday: Record<string, number>;
  schedule: ScheduledEvent[];
  /** Ids of scheduled events already reached (each fires exactly once). */
  fired: string[];
  /** A blocking event that has been reached and not yet attended. */
  pending?: string;
  creations?: import("./projects.js").Creation[];
  projectActions?: Record<string, number>;
  practice: Record<string, PracticeStat>;
  /** Real questions put to the player. Absent until the first one. */
  quiz?: import("./questions.js").Quiz;
  offscreen?: import("./worldTick.js").Offscreen;
  bonds: Record<string, import("./relationships.js").Bond>;
  /** NPC ids the player has met and can name. Absent on older saves, which treat everyone as known. */
  known?: string[];
  log: GameEvent[];
}

/** One slot of a weekly routine: train a drill, or rest. */
export type RoutineSlot = { pathId: string; drillId: string } | "rest" | "class_work";

/**
 * What the player is trying to do, as parsed from free text by a small model.
 * There is deliberately no "outcome" field: players declare intent, never results.
 */
export type Intent =
  /** minutes: how long the player said they train (clamped by the engine); absent fills the slot. */
  | { kind: "train"; pathId: string; drillId: string; intensity?: "normal" | "hard"; workId?: string; minutes?: number }
  | { kind: "montage"; pathId: string; drillId: string; slots: number }
  | { kind: "rest" }
  | { kind: "breakthrough"; pathId: string }
  | { kind: "unlock_path"; pathId: string }
  | { kind: "drop_path"; pathId: string }
  | { kind: "reactivate_path"; pathId: string }
  | { kind: "allocate"; target: StatId | AdvancedAttribute; amount: number }
  | { kind: "routine"; week: RoutineSlot[]; weeks: number }
  /** An optional time skip. focus lists what to train, most important first: a Path id or an
   *  activity such as "climbing"; empty means ordinary life. weeks 0 runs to the next scene. */
  | { kind: "skip"; focus: string[]; weeks: number }
  | { kind: "visit"; npcId: string; action: import("./relationships.js").Visit }
  | { kind: "attend"; choice?: string }
  | { kind: "attempt"; target: string; pathId: string; workId?: string }
  | { kind: "improvise"; title: string; pathId: string; purpose: import("./projects.js").ProjectKind; npcId?: string; workId?: string }
  | { kind: "choose_class"; classId: string }
  | { kind: "work" | "merit_service"; taskId: string }
  | { kind: "buy"; itemId: string }
  | { kind: "brew_elixir"; recipeId: string }
  | { kind: "perform_ritual"; recipeId: string; affinityId?: string }
  | { kind: "accept_attribute"; target: AdvancedAttribute }
  | { kind: "study_spell" | "cast_spell"; spellId: string }
  | { kind: "class_work" }
  | { kind: "practice"; activity: string; minutes?: number }
  /** A snack or a meal: about half an hour. */
  | { kind: "eat"; portion?: "snack" | "light" | "meal" }
  /** A nap or going to bed early; minutes clamped by the engine. */
  | { kind: "sleep"; minutes?: number }
  /** Minutes is the parser's estimate of how long it takes; the engine clamps it (see actionMinutes). */
  | { kind: "free"; description: string; minutes?: number; uses?: string[] }
  /** The player's own words in reply to the open question. The engine marks them. */
  | { kind: "answer"; text: string }
  | { kind: "ooc"; text: string };

export interface TurnResult {
  state: GameState;
  events: GameEvent[];
  /** Set when the engine refused the action. Narration must respect it. */
  refusal?: string;
}
