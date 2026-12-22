// World clock. Only the engine moves time; the narrator reads it.

import { DAY_SLOTS, SLOT_LENGTH_MINUTES, SLOT_START_MINUTES, type Clock } from "./types.js";

/** Weeks in each term. 52 weeks make a year of 364 days, as close to 365 as whole weeks allow,
 *  so every year starts on the first weekday. */
export const TERM_WEEKS: readonly number[] = [17, 17, 18];
export const TERMS_PER_YEAR = TERM_WEEKS.length;
export const WEEKS_PER_YEAR = TERM_WEEKS.reduce((a, b) => a + b, 0);
/** The longest season, and so the longest stretch one routine can cover. */
export const LONGEST_TERM_WEEKS = Math.max(...TERM_WEEKS);
export const weeksInTerm = (term: number) => TERM_WEEKS[term - 1] ?? 0;
const termStart = (term: number) => TERM_WEEKS.slice(0, term - 1).reduce((a, b) => a + b, 0);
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
        if (c.week > weeksInTerm(c.term)) {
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
  const days = ((c.year - 1) * WEEKS_PER_YEAR + termStart(c.term) + (c.week - 1)) * 7 + c.day;
  return days * DAY_SLOTS.length + c.slot;
}

/** Slot index in the 252-day year (three 12-week terms) that rulesets up to 10 used. Only for old saves. */
export function oldSlotIndex(c: Clock): number {
  return ((((c.year - 1) * 3 + (c.term - 1)) * 12 + (c.week - 1)) * 7 + c.day) * DAY_SLOTS.length + c.slot;
}

/** An average calendar year. The adult lock measures lived time against this, not the world's count. */
export const REAL_YEAR_DAYS = 365.25;

/**
 * Whole days someone has certainly lived. Sheets give only a birth year, so this counts from its last
 * day. `shortUntil` marks a save begun on the 252-day year: time before it counts at that length.
 * Returns undefined when anything needed is missing or malformed, so gates can fail closed.
 */
export function daysLived(clock: Clock, bornYear: number | undefined, shortUntil?: Clock): number | undefined {
  const valid = (c: Clock) => [c.year, c.term, c.week, c.day, c.slot].every(Number.isSafeInteger);
  if (!Number.isSafeInteger(bornYear) || !valid(clock) || (shortUntil !== undefined && (!shortUntil || !valid(shortUntil)))) return undefined;
  // The first moment of the next year: nobody born in bornYear can have been born later.
  const born: Clock = { year: bornYear! + 1, term: 1, week: 1, day: 0, slot: 0 };
  const slots = shortUntil && compare(shortUntil, born) > 0
    ? oldSlotIndex(shortUntil) - oldSlotIndex(born) + toSlotIndex(clock) - toSlotIndex(shortUntil)
    : toSlotIndex(clock) - toSlotIndex(born);
  return Math.floor(slots / DAY_SLOTS.length);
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

/** A standard training session: this long earns one session's steps for one effort. */
export const TRAINING_SESSION_MINUTES = 120;
export const TRAINING_MINUTES = { min: 30, max: 240 };

/**
 * A timed session: steps scale with time at the standard rate, and every started two hours costs
 * one effort, so short sessions are poorer value and long ones can't beat the daily effort limit.
 */
export function trainingSession(requested: number) {
  const minutes = Math.min(TRAINING_MINUTES.max, Math.max(TRAINING_MINUTES.min, Math.round(requested)));
  return { minutes, scale: minutes / TRAINING_SESSION_MINUTES, effort: Math.ceil(minutes / TRAINING_SESSION_MINUTES) };
}

/** Lumencia-style status header line shown at the top of each turn. */
export function formatClock(c: Clock): string {
  return `Year ${c.year}, Term ${c.term}, Week ${c.week}, ${DAY_NAMES[c.day]} ${DAY_SLOTS[c.slot]}`;
}
