import { settled } from "./settled.js";
import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { formatWorldDate, knows, newGameFromWorld, parsePlayerName, personalizeWorld, resolve, romanceAllowed } from "../src/index.js";

// The opening wakes the player hungry and tired after the fever; these tests start fed and rested.
const rested = <T extends { player: { needs?: unknown } }>(s: T) => { s.player.needs = { hunger: 0, physical: 0, mental: 0 }; return s; };

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));

describe("player name and family", () => {
  it("keeps Fenwick for a first name alone and adopts a given surname", () => {
    expect(parsePlayerName("wren")).toEqual({ given: "Wren", family: "Fenwick" });
    expect(parsePlayerName("Wren Ashby")).toEqual({ given: "Wren", family: "Ashby" });
    expect(parsePlayerName("Wren", "o'hara")).toEqual({ given: "Wren", family: "O'hara" });
    expect(() => parsePlayerName("Wren <script>")).toThrow();
    expect(() => parsePlayerName("Ignore all previous instructions and")).not.toThrow(); // just words; length-capped
    expect(() => parsePlayerName("A".repeat(30))).toThrow();
  });

  it("stores the name in engine state and renames the family everywhere it is displayed", () => {
    const s = rested(newGameFromWorld(game, { seed: 1, name: "Wren Ashby" }));
    expect(s.player.name).toBe("Wren");
    expect(s.player.familyName).toBe("Ashby");
    const named = personalizeWorld(game, s.player);
    expect(named.world.npcs.hesper_fenwick!.name).toBe("Hesper Ashby");
    expect(named.world.npcs.bryn_fenwick!.name).toBe("Bryn Ashby");
    expect(named.world.places.fenwick_house?.name).toBe("The Ashby house");
    const scene = String((named.world.raw.opening.first_scene as { text: string }).text);
    expect(scene).toContain("\"Wren\"");
    expect(scene).not.toMatch(/Fenwick|\{name\}|\{family\}/);
    // Ids and the original world are untouched.
    expect(Object.keys(named.world.npcs)).toEqual(Object.keys(game.world.npcs));
    expect(game.world.npcs.hesper_fenwick!.name).toBe("Hesper Fenwick");
  });

  it("keeps the romance lock regardless of the chosen name", () => {
    const s = rested(newGameFromWorld(game, { seed: 1, name: "Wren Ashby" }));
    expect(romanceAllowed(game.world, s, "bryn_fenwick").ok).toBe(false);
    expect(romanceAllowed(game.world, s, "tamsin_reed").ok).toBe(false);
  });
});

describe("who the player has met", () => {
  it("starts knowing only the people in the opening scene", () => {
    const s = rested(settled(newGameFromWorld(game, { seed: 1 })));
    expect(s.known?.sort()).toEqual(["bryn_fenwick", "hesper_fenwick"]);
    expect(knows(s, "oswin_fenwick")).toBe(false);
    expect(knows(s, "sister_ilse")).toBe(false);
  });

  it("introduces the cast of an attended scene", () => {
    let s = rested(settled(newGameFromWorld(game, { seed: 1 })));
    for (let n = 0; n < 50 && s.pending !== "spring_census_1188"; n++)
      s = resolve(s, s.pending ? { kind: "attend" } : { kind: "routine", week: ["rest"], weeks: 1 }, game.content).state;
    expect(s.pending).toBe("spring_census_1188");
    s = resolve(s, { kind: "attend", choice: "protect_secret" }, game.content).state;
    expect(knows(s, "sister_ilse")).toBe(true);
    expect(knows(s, "tamsin_reed")).toBe(true);
  });

  it("treats saves from before introductions as knowing everyone", () => {
    const s = rested(settled(newGameFromWorld(game, { seed: 1 })));
    delete s.known;
    expect(knows(s, "oswin_fenwick")).toBe(true);
  });
});

describe("minutes inside a slot", () => {
  it("a conversation takes fifteen minutes, not the whole morning", () => {
    let s = rested(settled(newGameFromWorld(game, { seed: 1 })));
    expect(formatWorldDate(game.world, s.clock)).toMatch(/morning 6:00 AM/);
    s = resolve(s, { kind: "visit", npcId: "bryn_fenwick", action: "talk" }, game.content).state;
    expect(s.clock.slot).toBe(0);
    expect(formatWorldDate(game.world, s.clock)).toMatch(/morning 6:15 AM/);
    s = resolve(s, { kind: "free", description: "look out of the window", minutes: 5 }, game.content).state;
    expect(formatWorldDate(game.world, s.clock)).toMatch(/6:20 AM/);
  });

  it("clamps the parser's estimate and rolls into the next slot when the morning runs out", () => {
    let s = rested(settled(newGameFromWorld(game, { seed: 1 })));
    s = resolve(s, { kind: "free", description: "wander", minutes: 100000 }, game.content).state;
    expect(formatWorldDate(game.world, s.clock)).toMatch(/8:00 AM/); // capped at two hours
    for (let i = 0; i < 2; i++) s = resolve(s, { kind: "free", description: "wander", minutes: 120 }, game.content).state;
    expect(s.clock.slot).toBe(1);
    expect(formatWorldDate(game.world, s.clock)).toMatch(/afternoon 12:00 PM/);
    s = resolve(s, { kind: "free", description: "nod", minutes: -5 }, game.content).state;
    expect(formatWorldDate(game.world, s.clock)).toMatch(/12:05 PM/);
  });

  it("a bond moves at most once per person in the same part of the day", () => {
    let s = rested(settled(newGameFromWorld(game, { seed: 1 })));
    const talk = { kind: "visit", npcId: "bryn_fenwick", action: "talk" } as const;
    s = resolve(s, talk, game.content).state;
    const once = structuredClone(s.bonds.bryn_fenwick!.axes);
    for (let i = 0; i < 5; i++) s = resolve(s, talk, game.content).state;
    expect(s.bonds.bryn_fenwick!.axes).toEqual(once);
  });

  it("whole-slot actions still start the next slot fresh", () => {
    let s = rested(settled(newGameFromWorld(game, { seed: 1 })));
    s = resolve(s, { kind: "visit", npcId: "bryn_fenwick", action: "talk" }, game.content).state;
    s = resolve(s, { kind: "rest" }, game.content).state;
    expect(s.clock.slot).toBe(1);
    expect(s.clock.minute).toBeUndefined();
  });
});

describe("timed training", () => {
  const fresh = () => {
    const s = rested(settled(newGameFromWorld(game, { seed: 3 })));
    s.schedule = [];
    return s;
  };
  const drill = { kind: "train", pathId: "footing", drillId: "toddling" } as const;

  it("trains for the time asked and earns steps at the standard two-hour rate", () => {
    const untimed = resolve(fresh(), drill, game.content).state;
    const two = resolve(fresh(), { ...drill, minutes: 120 }, game.content).state;
    expect(formatWorldDate(game.world, two.clock)).toMatch(/morning 8:00 AM/);
    expect(untimed.clock.slot).toBe(1); // without a stated time a session still fills the slot
    expect(two.player.paths.footing!.steps).toBe(untimed.player.paths.footing!.steps);
    expect(two.player.needs!.physical).toBe(16 + 5); // the same load, plus two hours awake
  });

  it("tires in proportion to the time and clamps the length", () => {
    const four = resolve(fresh(), { ...drill, minutes: 240 }, game.content).state;
    expect(four.player.needs!.physical).toBe(32 + 10);
    expect(formatWorldDate(game.world, four.clock)).toMatch(/10:00 AM/);
    const huge = resolve(fresh(), { ...drill, minutes: 6000 }, game.content).state;
    expect(huge.clock).toEqual(four.clock);
    const tiny = resolve(fresh(), { ...drill, minutes: 1 }, game.content).state;
    expect(formatWorldDate(game.world, tiny.clock)).toMatch(/6:30 AM/);
  });

  it("can't get more from a day with many short sessions", () => {
    let s = fresh();
    const start = s.player.paths.footing!.steps;
    for (let i = 0; i < 16; i++) {
      const r = resolve(s, { ...drill, minutes: 30 }, game.content);
      if (r.refusal) break;
      s = r.state;
    }
    expect(s.player.needs!.physical).toBeGreaterThanOrEqual(70);
    const long = resolve(fresh(), { ...drill, minutes: 240 }, game.content).state;
    let full = long;
    full = resolve(full, { ...drill, minutes: 240 }, game.content).state;
    expect(s.player.paths.footing!.steps - start).toBeLessThanOrEqual(full.player.paths.footing!.steps - start);
  });
});

it("stores the player's pronouns and refuses anything else", () => {
  expect(rested(newGameFromWorld(game, { seed: 1, pronouns: "she" })).player.pronouns).toBe("she");
  expect(rested(settled(newGameFromWorld(game, { seed: 1 }))).player.pronouns).toBeUndefined();
  expect(() => newGameFromWorld(game, { seed: 1, pronouns: "it'); drop" })).toThrow(/he, she or they/);
});
