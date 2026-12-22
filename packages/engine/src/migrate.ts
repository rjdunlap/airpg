// Moves older saves forward one ruleset at a time.
// 10 to 11: the 252-day year became the full-length one.
// 11 to 12: the daily effort count and single fatigue number became physical and mental exhaustion.
import { oldSlotIndex, toSlotIndex } from "./calendar.js";
import type { GameState } from "./types.js";
import type { CompiledWorld } from "./world.js";

// Saved times are absolute slot, day or week numbers. Every one moves by the same amount, so "three
// weeks ago" stays three weeks ago.
const SLOTS = new Set(["since", "met", "lastContact", "lastMet", "agreedAt", "cooldownUntil", "at", "from", "until", "lightUntil", "guardUntil", "ritualRecoveryUntil"]);
const DAYS = new Set(["lastDay", "lastPracticeDay", "lastWorkDay"]);
const WEEKS = new Set(["week", "lastWeek", "lastServiceWeek"]);

function shift(value: unknown, slots: number): void {
  if (!value || typeof value !== "object") return;
  if ("term" in value && "slot" in value) return; // a calendar date, still valid as written
  for (const [key, v] of Object.entries(value)) {
    const by = SLOTS.has(key) ? slots : DAYS.has(key) ? slots / 3 : WEEKS.has(key) ? slots / 21 : 0;
    if (typeof v === "number") (value as Record<string, unknown>)[key] = v + by;
    else shift(v, slots);
  }
}

/** Returns the save ready for `compiled`, or unchanged if there is nothing to convert. */
export function migrateSave(saved: GameState, compiled: CompiledWorld): GameState {
  const { world, content } = compiled;
  if (content.id !== `${world.id}@12`) return saved;
  if (saved.ruleset === `${world.id}@10`) return exhaustion(fullYear(saved, compiled), content.id);
  if (saved.ruleset === `${world.id}@11`) return exhaustion(structuredClone(saved), content.id);
  return saved;
}

function exhaustion(s: GameState, ruleset: string): GameState {
  for (const c of [s.player, ...Object.values(s.offscreen?.learners ?? {}).map((l) => l.character)]) {
    const old = c as typeof c & { effort?: number; needs?: { fatigue?: number } };
    delete old.effort;
    if (old.needs && old.needs.fatigue !== undefined)
      c.needs = { hunger: old.needs.hunger, physical: old.needs.fatigue, mental: old.needs.fatigue };
  }
  s.ruleset = ruleset;
  return s;
}

function fullYear(saved: GameState, { world }: CompiledWorld): GameState {
  const s = structuredClone(saved);
  const slots = toSlotIndex(s.clock) - oldSlotIndex(s.clock); // always whole weeks
  for (const part of [s.player, s.practice, s.bonds, s.offscreen, s.creations]) shift(part, slots);
  const dates = new Map(world.events.map((e) => [e.id, e.at]));
  s.schedule = s.schedule.map((e) => ({ ...e, at: { ...(dates.get(e.id) ?? e.at) } }));
  s.shortYearsUntil = { ...s.clock };
  return s;
}
