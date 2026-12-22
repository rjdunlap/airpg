import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import {
  advance, daysLived, migrateSave, newGameFromWorld, npcCompletedAdult, oldSlotIndex, resolve, romanceAllowed,
  sexualContentAllowed, toSlotIndex, type GameState,
} from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const { world } = game;
const start = () => newGameFromWorld(game, { seed: 7 });
const NEEDED = Math.ceil(18 * 365.25);

/** The clock at which someone born in `bornYear` has lived exactly `days` days. */
const after = (bornYear: number, days: number) =>
  advance({ year: bornYear + 1, term: 1, week: 1, day: 0, slot: 0 }, days * 3).clock;

it("opens on the day 18 full years are complete, not at the New Year that says 18", () => {
  const s = start();
  const born = s.player.bornYear!;
  s.clock = { year: born + 18, term: 1, week: 1, day: 0, slot: 0 };
  expect(daysLived(s.clock, born)).toBe(17 * 364);
  expect(sexualContentAllowed(world, s, "tamsin_reed")).toBe(false);
  s.clock = after(born, NEEDED - 1);
  expect(sexualContentAllowed(world, s, "tamsin_reed")).toBe(false);
  s.clock = after(born, NEEDED);
  expect(sexualContentAllowed(world, s, "tamsin_reed")).toBe(true);
});

it("waits for the younger person, whichever that is", () => {
  const s = start();
  s.clock = after(s.player.bornYear!, NEEDED);
  expect(npcCompletedAdult(world, s, "imogen_saltash")).toBe(false);
  expect(sexualContentAllowed(world, s, "imogen_saltash")).toBe(false);
});

it("stays locked when a birth year is missing or unclear", () => {
  const s = start();
  s.clock.year += 40;
  expect(sexualContentAllowed(world, s, "tamsin_reed")).toBe(true);
  for (const bad of [undefined, null, NaN, Infinity, 1.5, "1"]) {
    const p = structuredClone(s);
    p.player.bornYear = bad as number;
    expect(sexualContentAllowed(world, p, "tamsin_reed")).toBe(false);
    const tamsin = { ...world.npcs.tamsin_reed!, born: bad as number };
    expect(sexualContentAllowed({ ...world, npcs: { ...world.npcs, tamsin_reed: tamsin } }, s, "tamsin_reed")).toBe(false);
  }
  const broken = { ...s, shortYearsUntil: null as never };
  expect(sexualContentAllowed(world, broken, "tamsin_reed")).toBe(false);
});

it("keeps the age-mate rule until both have lived 18 full years", () => {
  const s = start();
  const born = s.player.bornYear!;
  const older = { ...world.npcs.tamsin_reed!, born: world.npcs.tamsin_reed!.born! - 5 };
  const w = { ...world, npcs: { ...world.npcs, tamsin_reed: older } };
  s.clock = { year: born + 18, term: 1, week: 2, day: 0, slot: 0 };
  expect(romanceAllowed(w, s, "tamsin_reed").ok).toBe(false);
  s.clock = after(born, NEEDED);
  expect(romanceAllowed(w, s, "tamsin_reed").ok).toBe(true);
});

/** A save as the 252-day year would have written it. */
function oldSave(clock: GameState["clock"]): GameState {
  const s = start();
  s.ruleset = "bellreach@10";
  s.clock = clock;
  return s;
}

it("moves an old save over, keeping every elapsed time", () => {
  const old = oldSave({ year: 6, term: 2, week: 3, day: 4, slot: 1 });
  const now = oldSlotIndex(old.clock);
  old.practice.footing = { days: 3, yearDays: 3, streak: 3, lastDay: Math.floor(now / 3) - 2 };
  // Any bond will do; Tamsin's shape is borrowed from family.
  old.bonds.tamsin_reed = structuredClone(old.bonds.hesper_fenwick!);
  old.bonds.tamsin_reed!.lastContact = now - 40;
  old.bonds.tamsin_reed!.modifiers = [{ label: "x", source: 0, at: now - 30, changes: { familiarity: 0, trust: 3, respect: 0, affection: 0 }, halfLife: 189 }];
  old.bonds.tamsin_reed!.romance = { stage: "none", attraction: 0, since: now - 21, lastWeek: Math.floor(now / 21) - 1 };
  const before = structuredClone(old);
  const s = migrateSave(old, game);
  const then = toSlotIndex(s.clock);
  expect(old).toEqual(before); // the stored save is untouched
  expect(s.clock).toEqual(old.clock);
  expect(s.ruleset).toBe("bellreach@11");
  expect(Math.floor(then / 3) - s.practice.footing!.lastDay).toBe(2);
  const b = s.bonds.tamsin_reed!;
  expect(then - b.lastContact).toBe(40);
  expect(then - b.modifiers[0]!.at).toBe(30);
  expect(then - b.romance!.since).toBe(21);
  expect(Math.floor(then / 21) - b.romance!.lastWeek).toBe(1);
  expect(resolve(s, { kind: "rest" }, game.content).refusal).toBeUndefined();
  expect(migrateSave(s, game)).toBe(s); // once only
});

it("puts events still to come on their new dates", () => {
  const old = oldSave({ year: 1, term: 1, week: 2, day: 0, slot: 0 });
  old.schedule = old.schedule.map((e) => e.id === "long_night_1188" ? { ...e, at: { ...e.at, week: 12 } } : e);
  expect(migrateSave(old, game).schedule.find((e) => e.id === "long_night_1188")!.at.week).toBe(18);
});

it("never opens the lock early for a save begun on short years", () => {
  const born = start().player.bornYear!;
  const s = migrateSave(oldSave({ year: born + 18, term: 1, week: 2, day: 0, slot: 0 }), game);
  expect(sexualContentAllowed(world, s, "tamsin_reed")).toBe(false);
  // Old years count 252 days each, so it takes that many more days here than in a new game.
  const lived = daysLived(s.clock, born, s.shortYearsUntil)!;
  expect(lived).toBe(17 * 252 + 7);
  const at = s.clock;
  s.clock = advance(at, (NEEDED - lived - 1) * 3).clock;
  expect(sexualContentAllowed(world, s, "tamsin_reed")).toBe(false);
  s.clock = advance(at, (NEEDED - lived) * 3).clock;
  expect(sexualContentAllowed(world, s, "tamsin_reed")).toBe(true);
});
