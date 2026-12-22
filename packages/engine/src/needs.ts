// Hunger and exhaustion. The engine owns every number; hosts and the narrator see named levels.
// Meals at home or at the academy are implied at breakfast, noon and supper, and the night
// between evening and morning is sleep, so the needs stay in the background unless the player
// works hard, skips rest or wants a snack or a nap.
//
// There is no daily allowance of training. A day is limited by the time things take and by how worn
// out the player is. Going on past Exhausted is allowed, but it goes badly and risks an injury.

import type { Character, DrillDef, StatId } from "./types.js";

/** What an activity wears out. */
export type Strain = "physical" | "mental" | "aether";
export const STRAINS: readonly Strain[] = ["physical", "mental", "aether"];

export interface Needs {
  /** 0 = just ate, 100 = starving. */
  hunger: number;
  /** 0 = fully rested, 100 = can't go on. */
  physical: number;
  mental: number;
  /** Absent until the player first works with aether. */
  aether?: number;
}

export const NEEDS = {
  hungerPerHour: 7, // ~40 by noon after breakfast
  awakePerHour: 2.5, // body and mind: ~40 by 10 PM on an easy day
  /** A standard two-hour session. Its own kind tires most; body and mind also wear each other down,
   *  so alternating them stretches a day without doubling it. */
  session: { main: 16, other: 10, hunger: 8 },
  restRecovery: 25, // a slot spent resting
  napMinutesPerPoint: 3, // a 60-minute nap recovers 20
  overnightHunger: 30, // you wake a little hungry; breakfast follows
  mealMinutes: 30,
  /** How far a portion brings hunger down, and how long it takes. A full meal clears it. */
  portions: { snack: { hunger: 15, minutes: 10 }, light: { hunger: 35, minutes: 15 }, meal: { hunger: 100, minutes: 30 } },
  sleep: { min: 5, max: 480 },
};

/** Working on while Exhausted: the chance of an injury per standard session, from 70 up to 100. */
export const OVEREXERTION = { from: 70, chance: 0.15, perPoint: 0.01 };

export const HUNGER_LEVELS = [[25, "Fed"], [50, "Peckish"], [75, "Hungry"], [Infinity, "Starving"]] as const;
export const EXHAUSTION_LEVELS = [[35, "Rested"], [OVEREXERTION.from, "Tired"], [Infinity, "Exhausted"]] as const;

const level = <T extends string>(value: number, levels: readonly (readonly [number, T])[]): T => levels.find(([max]) => value < max)![1];
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n * 10) / 10));

/** Saves without needs start fed and rested. */
export function needsOf(c: Character): Needs {
  return (c.needs ??= { hunger: 0, physical: 0, mental: 0 });
}

export function needLevels(c: Character) {
  const n = c.needs ?? { hunger: 0, physical: 0, mental: 0 };
  return {
    hunger: level(n.hunger, HUNGER_LEVELS),
    physical: level(n.physical, EXHAUSTION_LEVELS),
    mental: level(n.mental, EXHAUSTION_LEVELS),
    ...(n.aether === undefined ? {} : { aether: level(n.aether, EXHAUSTION_LEVELS) }),
  };
}

/** The most worn-out side of the player, for deciding whether to suggest a nap or bed. */
export function worstExhaustion(c: Character) {
  const n = c.needs;
  return level(n ? Math.max(n.physical, n.mental, n.aether ?? 0) : 0, EXHAUSTION_LEVELS);
}

/** What a drill wears out. The stat it rolls decides, unless the drill says otherwise. */
export function drillStrain(d: Pick<DrillDef, "stat" | "strain">): Strain {
  const byStat: Partial<Record<StatId, Strain>> = { body: "physical", mana: "aether" };
  return d.strain ?? byStat[d.stat] ?? "mental";
}

/** Time passing. Sleeping makes you hungrier, never more tired. */
export function passAwake(c: Character, minutes: number, asleep = false) {
  const n = needsOf(c);
  n.hunger = clamp(n.hunger + (minutes / 60) * NEEDS.hungerPerHour);
  if (asleep) return;
  const tired = (minutes / 60) * NEEDS.awakePerHour;
  n.physical = clamp(n.physical + tired);
  n.mental = clamp(n.mental + tired);
}

/**
 * Work of one or more kinds, measured in standard sessions. A drill that trains two things at once
 * splits its load between them. Endurance softens all of it, down to half at 100.
 */
export function exert(c: Character, kinds: readonly Strain[], sessions: number) {
  const n = needsOf(c);
  const load = sessions / (1 + (c.advanced.endurance ?? 0) / 100);
  for (const kind of kinds) {
    const share = load / kinds.length;
    for (const side of STRAINS) {
      if (side === "aether" && kind !== "aether") continue;
      n[side] = clamp((n[side] ?? 0) + share * (side === kind ? NEEDS.session.main : NEEDS.session.other));
    }
  }
  n.hunger = clamp(n.hunger + sessions * NEEDS.session.hunger);
}

/** Shaping aether takes concentration, so a worn-out mind limits it too. */
const wornTo = (c: Character, kind: Strain) =>
  Math.max(c.needs?.[kind] ?? 0, kind === "aether" ? c.needs?.mental ?? 0 : 0);
const worst = (c: Character, kinds: readonly Strain[]) => Math.max(0, ...kinds.map((k) => wornTo(c, k)));

/** Exhausted for this kind of work: going on is overexertion. */
export const exhausted = (c: Character, kinds: readonly Strain[]) => worst(c, kinds) >= OVEREXERTION.from;
/** Nothing left at all: this kind of work is refused until some rest. */
export const spent = (c: Character, kinds: readonly Strain[] = ["physical", "mental"]) => worst(c, kinds) >= 100;

/** The chance that this much work injures someone in this state. Zero unless already Exhausted. */
export function overexertionRisk(c: Character, kinds: readonly Strain[], sessions = 1): number {
  if (!exhausted(c, kinds)) return 0;
  return Math.min(0.9, (OVEREXERTION.chance + (worst(c, kinds) - OVEREXERTION.from) * OVEREXERTION.perPoint) * sessions);
}

export const SPENT_REASON: Record<Strain, string> = {
  physical: "Your body has nothing left. Rest or sleep first.",
  mental: "You can't hold a thought any longer. Rest or sleep first.",
  aether: "You can't draw any more aether. Rest or sleep first.",
};

export type Portion = keyof typeof NEEDS.portions;
export const PORTIONS = Object.keys(NEEDS.portions) as Portion[];

export function eat(c: Character, portion: Portion = "meal") {
  const n = needsOf(c);
  n.hunger = clamp(n.hunger - NEEDS.portions[portion].hunger);
}

function recover(n: Needs, points: number) {
  for (const side of STRAINS) if (n[side] !== undefined) n[side] = clamp(n[side]! - points);
}

export function restSlot(c: Character) {
  recover(needsOf(c), NEEDS.restRecovery);
}

export function nap(c: Character, minutes: number) {
  recover(needsOf(c), minutes / NEEDS.napMinutesPerPoint);
}

/** The night between evening and morning. */
export function sleepNight(c: Character) {
  const n = needsOf(c);
  recover(n, 100);
  n.hunger = Math.max(n.hunger, NEEDS.overnightHunger);
}

/** Training refusal when there is nothing left to give, and a roll penalty on the way there. */
export function trainingCondition(c: Character, kinds: readonly Strain[]): { refusal?: string; penalty: number } {
  const { hunger } = needLevels(c);
  const empty = kinds.find((k) => spent(c, [k]));
  if (empty) return { refusal: SPENT_REASON[empty], penalty: 0 };
  if (hunger === "Starving") return { refusal: "You're too hungry to train. Eat something first.", penalty: 0 };
  const tired = level(worst(c, kinds), EXHAUSTION_LEVELS);
  return { penalty: (tired === "Exhausted" ? 4 : tired === "Tired" ? 2 : 0) + (hunger === "Hungry" ? 2 : 0) };
}

export function sleepMinutes(requested: number | undefined) {
  const m = Number.isInteger(requested) ? requested! : 60;
  return Math.min(NEEDS.sleep.max, Math.max(NEEDS.sleep.min, m));
}
