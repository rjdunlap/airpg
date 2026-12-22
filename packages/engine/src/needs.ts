// Hunger and fatigue. The engine owns both numbers; hosts and the narrator see named levels.
// Meals at home or at the academy are implied at breakfast, noon and supper, and the night
// between evening and morning is sleep, so the needs stay in the background unless the player
// trains hard, skips rest or wants a snack or a nap.

import type { Character } from "./types.js";

export interface Needs {
  /** 0 = just ate, 100 = starving. */
  hunger: number;
  /** 0 = fully rested, 100 = collapsing. */
  fatigue: number;
}

export const NEEDS = {
  hungerPerHour: 7, // ~40 by noon after breakfast
  fatiguePerHour: 4, // ~64 by 10 PM on an easy day
  fatiguePerEffort: 8, // each effort spent training
  hungerPerEffort: 8, // hard work burns food: a full morning of drills leaves you Hungry by noon
  restRecovery: 25, // a slot spent resting
  napMinutesPerPoint: 3, // a 60-minute nap recovers 20
  overnightHunger: 30, // you wake a little hungry; breakfast follows
  mealMinutes: 30,
  /** How far a portion brings hunger down, and how long it takes. A full meal clears it. */
  portions: { snack: { hunger: 15, minutes: 10 }, light: { hunger: 35, minutes: 15 }, meal: { hunger: 100, minutes: 30 } },
  sleep: { min: 5, max: 480 },
};

export const HUNGER_LEVELS = [[25, "Fed"], [50, "Peckish"], [75, "Hungry"], [Infinity, "Starving"]] as const;
export const FATIGUE_LEVELS = [[35, "Rested"], [70, "Tired"], [Infinity, "Exhausted"]] as const;

const level = (value: number, levels: readonly (readonly [number, string])[]) => levels.find(([max]) => value < max)![1];
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n * 10) / 10));

/** Older saves have no needs yet: they start fed and rested. */
export function needsOf(c: Character): Needs {
  return (c.needs ??= { hunger: 0, fatigue: 0 });
}

export function needLevels(c: Character) {
  const n = c.needs ?? { hunger: 0, fatigue: 0 };
  return { hunger: level(n.hunger, HUNGER_LEVELS), fatigue: level(n.fatigue, FATIGUE_LEVELS) };
}

/** Time passing. Sleeping makes you hungrier, never more tired. */
export function passAwake(c: Character, minutes: number, asleep = false) {
  const n = needsOf(c);
  n.hunger = clamp(n.hunger + (minutes / 60) * NEEDS.hungerPerHour);
  if (!asleep) n.fatigue = clamp(n.fatigue + (minutes / 60) * NEEDS.fatiguePerHour);
}

export function exert(c: Character, effort: number) {
  const n = needsOf(c);
  n.fatigue = clamp(n.fatigue + effort * NEEDS.fatiguePerEffort);
  n.hunger = clamp(n.hunger + effort * NEEDS.hungerPerEffort);
}

export type Portion = keyof typeof NEEDS.portions;
export const PORTIONS = Object.keys(NEEDS.portions) as Portion[];

export function eat(c: Character, portion: Portion = "meal") {
  const n = needsOf(c);
  n.hunger = clamp(n.hunger - NEEDS.portions[portion].hunger);
}

export function restSlot(c: Character) {
  const n = needsOf(c);
  n.fatigue = clamp(n.fatigue - NEEDS.restRecovery);
}

export function nap(c: Character, minutes: number) {
  const n = needsOf(c);
  n.fatigue = clamp(n.fatigue - minutes / NEEDS.napMinutesPerPoint);
}

/** The night between evening and morning. */
export function sleepNight(c: Character) {
  const n = needsOf(c);
  n.fatigue = 0;
  n.hunger = Math.max(n.hunger, NEEDS.overnightHunger);
}

/** Training refusal when a need is too far gone, and a roll penalty when it is getting there. */
export function trainingCondition(c: Character): { refusal?: string; penalty: number } {
  const { hunger, fatigue } = needLevels(c);
  if (fatigue === "Exhausted") return { refusal: "You're too exhausted to train. Rest or sleep first.", penalty: 0 };
  if (hunger === "Starving") return { refusal: "You're too hungry to train. Eat something first.", penalty: 0 };
  return { penalty: (fatigue === "Tired" ? 2 : 0) + (hunger === "Hungry" ? 2 : 0) };
}

export function sleepMinutes(requested: number | undefined) {
  const m = Number.isInteger(requested) ? requested! : 60;
  return Math.min(NEEDS.sleep.max, Math.max(NEEDS.sleep.min, m));
}
