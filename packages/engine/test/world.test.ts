import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadWorld, readWorldDir } from "../src/load.js";
import {
  compileWorld,
  cumulativeXp,
  formatWorldDate,
  newGameFromWorld,
  romanceAllowed,
  resolve,
  whereIs,
  type GameState,
  type Intent,
} from "../src/index.js";

const WORLD_DIR = fileURLToPath(new URL("../../../content/world", import.meta.url));
const { world, content } = loadWorld(WORLD_DIR);

function play(s: GameState, intents: Intent[]) {
  let state = s;
  const refusals: string[] = [];
  for (const i of intents) {
    const r = resolve(state, i, content);
    if (r.refusal) refusals.push(r.refusal);
    state = r.state;
  }
  return { state, refusals };
}

describe("world bible", () => {
  it("compiles with every cross-reference resolved", () => {
    expect(compileWorld(readWorldDir(WORLD_DIR)).errors).toEqual([]);
  });

  it("catches broken references", () => {
    const raw = readWorldDir(WORLD_DIR);
    raw.npcs = [...raw.npcs, { id: "ghost", name: "Ghost", home: "atlantis", ties: [{ npc: "nobody", kind: "friend" }] }];
    const errors = compileWorld(raw).errors;
    expect(errors).toContain("npc ghost: unknown home atlantis");
    expect(errors).toContain("npc ghost: tie to unknown person nobody");
  });

  it("keeps every engine mentor and path reference real", () => {
    expect(world.npcs.instructor_varen).toBeDefined();
    expect(world.npcs.sister_ilse).toBeDefined();
    expect(world.npcs.oriel_dask).toBeDefined();
    expect(Object.keys(content.paths)).toEqual(
      expect.arrayContaining(["footing", "letters", "breath", "bellcraft", "blade", "circles", "wards", "hourglass"]),
    );
  });

  it("makes romanceable companions the player's age-mates, so romance waits for adulthood", () => {
    const romanceable = Object.values(world.npcs).filter((n) => n.romanceable);
    expect(romanceable.length).toBeGreaterThanOrEqual(4);
    for (const n of romanceable) expect(Math.abs((n.born ?? 0) - 1184)).toBeLessThanOrEqual(1);
  });
});

describe("the awakening opening", () => {
  const start = () => newGameFromWorld(world, content, { seed: 7, name: "Wren", knack: "scholar" });

  it("starts a four-year-old on Ringing Day 1188", () => {
    const s = start();
    expect(s.player.age).toBe(4);
    expect(formatWorldDate(world, s.clock, s.player)).toBe("Age 4 · Firstbell morning, Week 1 of Seedtide, 1188 AR");
    expect(Object.keys(s.player.paths).sort()).toEqual(["breath", "footing", "letters"]);
    expect(s.player.paths.footing!.level).toBe(2);
    expect(s.player.aptitudes.letters).toBeCloseTo(0.1);
    expect(s.player.aptitudes.hourglass).toBeCloseTo(0.2);
  });

  it("schedules the childhood story beats, the Census first", () => {
    const s = start();
    expect(s.schedule[0]!.id).toBe("spring_census_1188");
    expect(s.schedule.some((e) => e.id === "thornwall_entrance_1199")).toBe(true);
  });

  it("lets the child train childhood paths", () => {
    const { state, refusals } = play(start(), [
      { kind: "train", pathId: "footing", drillId: "toddling" },
      { kind: "train", pathId: "letters", drillId: "listening" },
    ]);
    expect(refusals).toEqual([]);
    expect(state.player.paths.footing!.xp).toBeGreaterThan(start().player.paths.footing!.xp);
  });

  it("refuses academy paths to a four-year-old, however it's asked", () => {
    const { state, refusals } = play(start(), [
      { kind: "unlock_path", pathId: "blade" },
      { kind: "unlock_path", pathId: "circles" },
      { kind: "unlock_path", pathId: "hourglass" },
      { kind: "train", pathId: "hourglass", drillId: "stillness" },
      { kind: "unlock_path", pathId: "bellcraft" }, // needs age 5
    ]);
    expect(refusals).toHaveLength(5);
    expect(refusals[0]).toMatch(/footing must reach level 10/);
    expect(refusals[4]).toMatch(/at least 5 years old/);
    expect(state.player.paths.blade).toBeUndefined();
    expect(state.player.paths.hourglass).toBeUndefined();
  });

  it("holds a child's body at the Toddling threshold until their fifth year", () => {
    const s = start();
    const cap = cumulativeXp(5, 1);
    s.player.paths.footing = { pathId: "footing", xp: cap, level: 5, tierIndex: 0 };
    const early = resolve(s, { kind: "breakthrough", pathId: "footing" }, content);
    expect(early.refusal).toMatch(/at least 5 years old/);

    // A year later (after the next Ringing Day) the same breakthrough goes through.
    const older = structuredClone(early.state);
    older.clock = { year: 2, term: 1, week: 1, day: 0, slot: 0 };
    older.player.age = 5;
    const later = resolve(older, { kind: "breakthrough", pathId: "footing" }, content);
    expect(later.refusal).toBeUndefined();
    expect(later.state.player.paths.footing!.tierIndex).toBe(1);
  });

  it("ages the child at Ringing Day", () => {
    const s = start();
    s.clock = { year: 1, term: 3, week: 12, day: 6, slot: 2 }; // Long Night, Vesper
    s.schedule = [];
    const r = resolve(s, { kind: "rest" }, content);
    expect(r.state.player.age).toBe(5);
    expect(r.events.some((e) => e.type === "birthday" && e.payload.age === 5)).toBe(true);
  });

  it("stops a montage at the Spring Census", () => {
    const s = start();
    const r = resolve(s, { kind: "montage", pathId: "letters", drillId: "listening", slots: 21 }, content);
    const end = r.events.find((e) => e.type === "montage_end")!;
    expect(end.payload.slotsUsed).toBeLessThanOrEqual(21);
    // The census is week 3; a 21-slot montage from week 1 ends in week 1, so run two.
    const r2 = resolve(r.state, { kind: "montage", pathId: "letters", drillId: "listening", slots: 21 }, content);
    const end2 = r2.events.find((e) => e.type === "montage_end")!;
    expect(String(end2.payload.stopReason)).toMatch(/interrupted by The Spring Census|bottlenecked/);
  });

  it("earns the Whole Sentence Mark, which opens the Speaking threshold", () => {
    const s = start();
    s.player.paths.letters = { pathId: "letters", xp: cumulativeXp(5, 0.9) - 1, level: 4, tierIndex: 0 };
    const r = resolve(s, { kind: "train", pathId: "letters", drillId: "listening" }, content);
    expect(r.state.player.achievements).toContain("first_sentence");
  });

  it("supports the cradle start for players who want the infancy", () => {
    const s = newGameFromWorld(world, content, { seed: 1, start: "cradle" });
    expect(s.player.age).toBe(0);
    expect(formatWorldDate(world, s.clock, s.player)).toBe("Age 0 · Stillday evening, Week 12 of Frosttide, 1184 AR");
  });
});

describe("NPC schedules", () => {
  it("answers where people are without an LLM call", () => {
    const firstbellMorning = { year: 1, term: 1, week: 1, day: 0, slot: 0 };
    expect(whereIs(world, "oswin_fenwick", firstbellMorning)).toBe("bell_tower");
    const lampdayEvening = { year: 1, term: 1, week: 1, day: 3, slot: 2 };
    expect(whereIs(world, "tamsin_reed", lampdayEvening)).toBe("lamp_shrine");
    const frostAfternoon = { year: 1, term: 3, week: 2, day: 1, slot: 1 };
    expect(whereIs(world, "hesper_fenwick", frostAfternoon)).toBe("fenwick_house");
    expect(whereIs(world, "instructor_varen", firstbellMorning)).toBe("thornwall");
  });
});

describe("romance age gate", () => {
  it("blocks romance in childhood and opens it only once both are adults", () => {
    const s = newGameFromWorld(world, content, { seed: 3 });
    expect(romanceAllowed(world, s, "tamsin_reed")).toEqual({ ok: false, why: "the player is under 18" });

    // Academy years (entry at 15) stay platonic.
    const student = structuredClone(s);
    student.clock = { year: 13, term: 2, week: 1, day: 0, slot: 0 };
    student.player.age = 16;
    expect(romanceAllowed(world, student, "tamsin_reed").ok).toBe(false);

    // After graduation, Seedtide 1202: player 18, Tamsin (b. 1183) 19, Imogen (b. 1185) 17.
    const academy = structuredClone(s);
    academy.clock = { year: 15, term: 1, week: 2, day: 0, slot: 0 };
    academy.player.age = 18;
    expect(romanceAllowed(world, academy, "tamsin_reed").ok).toBe(true);
    expect(romanceAllowed(world, academy, "imogen_saltash")).toEqual({ ok: false, why: "Imogen Saltash is under 18" });
    expect(romanceAllowed(world, academy, "bryn_fenwick").ok).toBe(false); // family: never

    // A year later Imogen is 18 too.
    academy.clock.year = 16;
    academy.player.age = 19;
    expect(romanceAllowed(world, academy, "imogen_saltash").ok).toBe(true);
  });

  it("rejects content that lowers the age", () => {
    const raw = readWorldDir(WORLD_DIR);
    raw.world = { ...raw.world, content_notes: { romance_min_age: 16 } };
    expect(compileWorld(raw).errors).toContain("content_notes.romance_min_age must be at least 18");
  });
});
