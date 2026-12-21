// World clock. Only the engine moves time; the narrator reads it.

import { DAY_SLOTS, SLOT_LENGTH_MINUTES, SLOT_START_MINUTES, type Clock } from "./types.js";

export const WEEKS_PER_TERM = 12;
export const TERMS_PER_YEAR = 3;
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function advance(clock: Clock, slots = 1): { clock: Clock; newDays: number } {
  const c = { ...clock };
  delete c.minute; // a new slot always starts at its first minute
  let newDays = 0;
  for (let i = 0; i < slots; i++) {
    c.slot++;
    if (c.slot >= DAY_SLOTS.length) {
      c.slot = 0;
      c.day++;
      newDays++;
      if (c.day > 6) {
        c.day = 0;
        c.week++;
        if (c.week > WEEKS_PER_TERM) {
          c.week = 1;
          c.term++;
          if (c.term > TERMS_PER_YEAR) {
            c.term = 1;
            c.year++;
          }
        }
      }
    }
  }
  return { clock: c, newDays };
}

/** Absolute slot index, for comparing and diffing clocks. */
export function toSlotIndex(c: Clock): number {
  const days = (((c.year - 1) * TERMS_PER_YEAR + (c.term - 1)) * WEEKS_PER_TERM + (c.week - 1)) * 7 + c.day;
  return days * DAY_SLOTS.length + c.slot;
}

export function compare(a: Clock, b: Clock): number {
  return toSlotIndex(a) - toSlotIndex(b);
}

/** Minutes after midnight on the clock's day. */
export function minuteOfDay(c: Clock): number {
  return (SLOT_START_MINUTES[c.slot] ?? 0) + (c.minute ?? 0);
}

/** Wall-clock time of day, e.g. "11:05 AM". */
export function formatTimeOfDay(c: Clock): string {
  const m = minuteOfDay(c);
  const h = Math.floor(m / 60) % 24;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Minutes left before the current slot ends. */
export function minutesLeftInSlot(c: Clock): number {
  return (SLOT_LENGTH_MINUTES[c.slot] ?? 0) - (c.minute ?? 0);
}

// How long short actions take, in minutes. Anything longer than its slot still ends the slot.
// Helping with a need and romance visits are a real shift and still take the whole slot.
export const MINUTE_VISITS: Record<string, number> = { talk: 15, promise: 10, maintain: 15, confide: 45 };
export const FREE_MINUTES = { min: 5, default: 15, max: 120 };

/** Engine-owned duration of a short action; the parser's estimate for free actions is clamped. */
export function actionMinutes(intent: { kind: string; action?: string; minutes?: number }): number {
  if (intent.kind === "visit") return MINUTE_VISITS[intent.action ?? "talk"] ?? 15;
  const m = Number.isInteger(intent.minutes) ? intent.minutes! : FREE_MINUTES.default;
  return Math.min(FREE_MINUTES.max, Math.max(FREE_MINUTES.min, m));
}

/** Lumencia-style status header line shown at the top of each turn. */
export function formatClock(c: Clock): string {
  return `Year ${c.year}, Term ${c.term}, Week ${c.week}, ${DAY_NAMES[c.day]} ${DAY_SLOTS[c.slot]}`;
}
