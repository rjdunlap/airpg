// Moves a save made on the old 252-day year (ruleset 10) to the full-length one (ruleset 11).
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
  if (saved.ruleset !== `${world.id}@10` || content.id !== `${world.id}@11`) return saved;
  const s = structuredClone(saved);
  const slots = toSlotIndex(s.clock) - oldSlotIndex(s.clock); // always whole weeks
  for (const part of [s.player, s.practice, s.bonds, s.offscreen, s.creations]) shift(part, slots);
  const dates = new Map(world.events.map((e) => [e.id, e.at]));
  s.schedule = s.schedule.map((e) => ({ ...e, at: { ...(dates.get(e.id) ?? e.at) } }));
  s.shortYearsUntil = { ...s.clock };
  s.ruleset = content.id;
  return s;
}
