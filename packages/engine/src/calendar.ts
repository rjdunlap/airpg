// World clock. Only the engine moves time; the narrator reads it.

import { DAY_SLOTS, type Clock } from "./types.js";

export const WEEKS_PER_TERM = 12;
export const TERMS_PER_YEAR = 3;
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function advance(clock: Clock, slots = 1): { clock: Clock; newDays: number } {
  const c = { ...clock };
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

/** Lumencia-style status header line shown at the top of each turn. */
export function formatClock(c: Clock): string {
  return `Year ${c.year}, Term ${c.term}, Week ${c.week}, ${DAY_NAMES[c.day]} ${DAY_SLOTS[c.slot]}`;
}
