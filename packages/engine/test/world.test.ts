import { settled } from "./settled.js";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";
import { loadWorld, readWorldDir } from "../src/load.js";
import {

  checkGates,
  compileWorld,
  formatWorldDate,
  newGameFromWorld,
  resolve,
  romanceAllowed,
  sexualContentAllowed,
  SEXUAL_CONTENT_MIN_AGE,
  tierThreshold,
  whereIs,
  type GameState,
  type Intent,
  type RawWorld,
} from "../src/index.js";

// The opening wakes the player hungry and tired after the fever; these tests start fed and rested.
const rested = <T extends { player: { needs?: unknown } }>(s: T) => { s.player.needs = { hunger: 0, physical: 0, mental: 0 }; return s; };

const WORLD_DIR = fileURLToPath(new URL("../../../content/world", import.meta.url));
const compiled = loadWorld(WORLD_DIR);
const { world, content } = compiled;
const go = (s: GameState, i: Intent | unknown) => resolve(s, i, content);
const start = (opts: { start?: string } = {}) => rested(newGameFromWorld(compiled, { seed: 7, name: "Wren", ...opts }));
const raw = (): RawWorld => readWorldDir(WORLD_DIR);
const errorsOf = (mutate: (r: RawWorld) => void) => {
  const r = raw();
  mutate(r);
  return compileWorld(r).errors;
};

function play(s: GameState, intents: (Intent | unknown)[]) {
  let state = s;
  const refusals: string[] = [];
  for (const i of intents) {
    const r = go(state, i);
    if (r.refusal) refusals.push(r.refusal);
    state = r.state;
  }
  return { state, refusals };
}

/** Rest until the clock reaches the given clock year (stopping to attend anything that blocks). */
function restUntilYear(s: GameState, year: number): GameState {
  let state = s;
  while (state.clock.year < year) {
    const r = go(state, state.pending ? { kind: "attend" } : { kind: "routine", week: ["rest"], weeks: 12 });
    state = r.state;
  }
  return state;
}

describe("world bible", () => {
  it("compiles with every reference and number checked", () => {
    expect(compileWorld(raw()).errors).toEqual([]);
    expect(content.id).toBe("bellreach@14");
  });

  it("catches broken references", () => {
    const errors = errorsOf((r) => r.npcs.push({ id: "ghost", name: "Ghost", home: "atlantis", ties: [{ npc: "nobody", kind: "friend" }] }));
    expect(errors).toContain("npc ghost: unknown home atlantis");
    expect(errors).toContain("npc ghost: tie to unknown person nobody");
  });

  it("rejects content that would hand out unearned power", () => {
    const errors = errorsOf((r) => {
      const paths = r.paths.paths as Record<string, unknown>[];
      paths.push({ ...paths[0]!, tierStats: { body: 90 } }); // duplicate id + huge growth
      (r.paths.marks as Record<string, unknown>[]).push({ id: "free_win", name: "Free", condition: { kind: "path_tiers", all: [] }, reward: { pathId: "blade", steps: 99999 } });
      const opening = r.opening.starts as Record<string, unknown>[];
      (opening[0]!.paths as Record<string, number>).blade = 1;
      (r.paths.paths as Record<string, unknown>[]).find((p) => p.id === "circles")!.tierGates = { 6: [{ kind: "exam", id: "made_up_exam" }] };
      (r.paths.paths as Record<string, unknown>[]).find((p) => p.id === "wards")!.tierGates = { 3: [{ kind: "mentor", npcId: "maud_tenney" }] };
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        "paths: duplicate id footing",
        "path footing: tierStats.body must be 1",
        "mark free_win: reward needs a known path and 1-500 steps",
        "mark free_win: path_tiers needs at least one entry (an empty list would always be true)",
        "start awakening: blade has unlock gates, so it can't be a starting path",
        "path circles tier 6: exam made_up_exam is not declared under exams",
        "path wards tier 3: maud_tenney is not a mentor for wards (add it to mentor_for)",
      ]),
    );
  });

  it("validates the companion arc graph", () => {
    const errors = errorsOf((r) => {
      const cori = r.npcs.find((n) => n.id === "corisande_aubrecht")!;
      (cori.arc as Record<string, unknown>[]).push({ id: "too_soon", when: { stage: "friend", secret: "house_debt" }, beat: "x" });
      (cori.arc as Record<string, unknown>[]).push({ id: "top", when: { stage: "confidant" }, beat: "x" });
    });
    expect(errors).toContain("npc corisande_aubrecht beat too_soon: needs secret house_debt, which is only revealed at close_friend");
    expect(errors).toContain("npc corisande_aubrecht beat top: a beat at confidant has nothing to unlock; mark it epilogue or move it to close_friend");
  });

  it("refuses to start a game from a world with errors", () => {
    const r = raw();
    r.npcs.push({ id: "ghost", name: "Ghost", home: "atlantis" });
    expect(() => newGameFromWorld(compileWorld(r), { seed: 1 })).toThrow(/Refusing to start/);
  });
});

describe("ruleset binding", () => {
  it("throws if a world save is resolved without its ruleset, instead of using demo rules", () => {
    const s = start();
    expect(() => resolve(s, { kind: "unlock_path", pathId: "blade" })).toThrow(/ruleset bellreach@14/);
    expect(go(s, { kind: "unlock_path", pathId: "blade" }).refusal).toMatch(/not open to you/);
  });

  it("detects stale or doubled commits by revision", () => {
    const s = start();
    const r = resolve(s, { kind: "rest" }, content, { expectedRevision: 0 });
    expect(r.state.revision).toBe(1);
    expect(() => resolve(r.state, { kind: "rest" }, content, { expectedRevision: 0 })).toThrow(/Stale turn/);
  });
});

describe("intent boundary", () => {
  it("rejects unknown or malformed intents without touching state", () => {
    const s = start();
    for (const bad of [{ kind: "grant_xp", amount: 999 }, { kind: "train" }, null, "train blade", { kind: "montage", pathId: "footing", drillId: "toddling", slots: "21" }]) {
      const r = go(s, bad);
      expect(r.refusal).toMatch(/isn't an action the game understands/);
      expect(r.state).toBe(s);
    }
  });

  it("never treats inherited object keys as ids", () => {
    const { state, refusals } = play(start(), [
      { kind: "train", pathId: "constructor", drillId: "x" },
      { kind: "unlock_path", pathId: "__proto__" },
      { kind: "breakthrough", pathId: "toString" },
    ]);
    expect(refusals).toHaveLength(3);
    expect(state.clock).toEqual(start().clock); // malformed requests cost no time
  });
});

describe("the awakening opening", () => {
  it("starts a four-year-old on Ringing Day 1188", () => {
    const s = start();
    expect(s.player.age).toBe(4);
    expect(formatWorldDate(world, s.clock, s.player)).toBe("Age 4 · Firstbell morning 6:00 AM, Week 1 of Seedtide, 1188 AR");
    expect(Object.keys(s.player.paths)).toEqual(world.earthKnowledge.map((k) => k.pathId)); // Walking and Speech are found by doing them
    expect(s.player.achievements).toEqual([]);
    expect(s.player.flags).toContain("memories_clear");
  });

  it("schedules the Census first and graduation last", () => {
    const s = start();
    expect(s.schedule[0]!.id).toBe("spring_census_1188");
    expect(s.schedule.at(-1)!.id).toBe("graduation_1202");
    expect(s.schedule.some((e) => e.id === "review_letters_1189")).toBe(true);
  });

  it("gates drills by ability: no heath runs on day one", () => {
    const s = start();
    const r = go(s, { kind: "train", pathId: "running", drillId: "heath_runs" });
    expect(r.refusal).toMatch(/beyond you for now/);
    expect(r.state.clock).toEqual(s.clock);
    expect(go(s, { kind: "train", pathId: "footing", drillId: "toddling" }).refusal).toBeUndefined();
  });

  it("refuses academy paths to a four-year-old", () => {
    const { state, refusals } = play(start(), [
      { kind: "unlock_path", pathId: "blade" },
      { kind: "unlock_path", pathId: "circles" },
      { kind: "unlock_path", pathId: "hourglass" },
      { kind: "train", pathId: "hourglass", drillId: "stillness" },
      { kind: "unlock_path", pathId: "bellcraft" },
    ]);
    expect(refusals).toHaveLength(5);
    expect(refusals[0]).toMatch(/footing must reach tier V/);
    expect(refusals[2]).toMatch(/needs sign-off from oriel_dask/);
    expect(refusals[4]).toMatch(/at least 5 years old/);
    expect(state.player.paths.blade).toBeUndefined();
  });

  it("keeps the Hourglass behind Master Dask even with every other gate met", () => {
    const s = start();
    s.clock = { year: 13, term: 1, week: 1, day: 0, slot: 0 };
    s.player.paths.blade = { pathId: "blade", steps: tierThreshold(content.paths.blade!, 8), tier: 8, status: "active" };
    s.player.paths.circles = { pathId: "circles", steps: tierThreshold(content.paths.circles!, 8), tier: 8, status: "active" };
    s.player.achievements.push("dual_foundations");
    expect(go(s, { kind: "unlock_path", pathId: "hourglass" }).refusal).toMatch(/needs sign-off from oriel_dask/);
  });

  it("holds Footing at its threshold until the child turns five, then grows them", () => {
    let s = start();
    s.schedule = [];
    s.player.paths.footing = { pathId: "footing", steps: tierThreshold(content.paths.footing!, 3), tier: 2, status: "active" };
    const held = go(s, { kind: "train", pathId: "footing", drillId: "hills" });
    expect(held.refusal).toMatch(/held at its threshold: must be at least 5 years old/);
    s = restUntilYear(held.state, 2);
    expect(s.player.age).toBe(5);
    expect(s.log.some((e) => e.type === "matured")).toBe(true);
    const later = go(s, { kind: "train", pathId: "footing", drillId: "hills" });
    expect(later.state.player.paths.footing!.tier).toBe(3);
  });

  it("refuses an unknown age instead of passing the gate", () => {
    const s = start();
    s.player.bornYear = undefined;
    s.player.age = undefined;
    s.clock = { year: 3, term: 1, week: 1, day: 0, slot: 0 };
    expect(checkGates(s.player, content.paths.bellcraft!.unlockGates, "bellcraft")).toContain("must be at least 5 years old");
    expect(go(s, { kind: "unlock_path", pathId: "bellcraft" }).refusal).toMatch(/hidden/);
  });

  it("supports the cradle start, whose memories clear at the fever", () => {
    let s = start({ start: "cradle" });
    expect(s.player.age).toBe(0);
    expect(formatWorldDate(world, s.clock, s.player)).toBe("Age 0 · Stillday evening 6:00 PM, Week 18 of Frosttide, 1184 AR");
    expect(s.player.flags).toEqual(["memories_fogged"]);
    s = restUntilYear(s, 1);
    expect(s.player.flags).toEqual(["memories_clear"]);
    expect(s.fired).toContain("the_fever_1187");
  });
});

describe("scheduled events", () => {
  it("lands on the Census, blocks time until attendance, and resolves once", () => {
    const s = start();
    s.clock = { year: 1, term: 1, week: 3, day: 3, slot: 0 }; // one slot before
    const arrive = go(s, { kind: "train", pathId: "footing", drillId: "toddling" });
    expect(arrive.state.pending).toBe("spring_census_1188");
    expect(arrive.state.clock).toEqual({ year: 1, term: 1, week: 3, day: 3, slot: 1 });
    expect(arrive.events.find((e) => e.type === "scheduled_event")!.payload.id).toBe("spring_census_1188");

    for (const i of [{ kind: "rest" }, { kind: "train", pathId: "footing", drillId: "toddling" }, { kind: "routine", week: ["rest"], weeks: 1 }]) {
      const r = go(arrive.state, i);
      expect(r.refusal).toMatch(/The Spring Census is happening now/);
      expect(r.state.clock).toEqual(arrive.state.clock);
    }
    const attended = go(arrive.state, { kind: "attend" });
    expect(attended.state.pending).toBeUndefined();
    expect(attended.state.fired.filter((id) => id === "spring_census_1188")).toHaveLength(1);
  });

  it("stops a routine exactly at the Census", () => {
    const r = go(start(), { kind: "routine", week: [{ pathId: "speech", drillId: "listening" }], weeks: 12 });
    expect(r.events.find((e) => e.type === "routine_end")!.payload.stopReason).toBe("interrupted by The Spring Census");
    expect(r.state.clock).toEqual({ year: 1, term: 1, week: 3, day: 3, slot: 1 });
  });

  it("plays a routine identically to the same actions taken one by one", () => {
    const week = Array.from({ length: 21 }, (_, i) => (i % 3 === 2 ? ("rest" as const) : { pathId: i % 3 ? "speech" : "footing", drillId: i % 3 ? "listening" : "toddling" }));
    const batched = go(settled(start()), { kind: "routine", week, weeks: 1 }).state;
    let manual = settled(start());
    for (const slot of week) {
      const before = manual.clock;
      const r = go(manual, slot === "rest" ? { kind: "rest" } : { kind: "train", ...slot });
      // A refusal that costs no time is a rested slot inside a routine.
      manual = JSON.stringify(r.state.clock) === JSON.stringify(before) ? go(r.state, { kind: "rest" }).state : r.state;
    }
    expect(batched.player).toEqual(manual.player);
    expect(batched.clock).toEqual(manual.clock);
    expect(batched.rngCalls).toBe(manual.rngCalls);
  });

  it("runs mentor reviews as decline-then-retake", () => {
    let s = start();
    s.clock = { year: 2, term: 1, week: 5, day: 3, slot: 1 }; // just before Ilse's 1189 letters review
    s.schedule = s.schedule.filter((e) => e.id.startsWith("review_letters"));
    s = go(s, { kind: "rest" }).state;
    const declined = go(s, { kind: "attend" });
    expect(declined.events.find((e) => e.type === "mentor_declined")!.payload.missing).toEqual(["letters must reach tier III"]);
    const ready = structuredClone(declined.state);
    ready.player.paths.letters = { pathId: "letters", steps: tierThreshold(content.paths.letters!, 3), tier: 3, status: "active" };
    ready.clock = { year: 3, term: 1, week: 5, day: 3, slot: 1 };
    const approved = go(go(ready, { kind: "rest" }).state, { kind: "attend" });
    expect(approved.state.player.mentorApprovals).toContain("sister_ilse:letters");
  });
});

describe("Marks", () => {
  it("keeps a Mark earned at a threshold in reserve and pays it when the gate opens", () => {
    let s = start();
    s.schedule = [];
    s.player.paths.speech = { pathId: "speech", steps: 24, tier: 1, status: "active" };
    s = go(s, { kind: "train", pathId: "speech", drillId: "listening" }).state; // reaches tier II -> A Whole Sentence
    expect(s.player.achievements).toContain("first_sentence");
    const p = s.player.paths.speech!;
    expect(p.tier).toBe(3); // the Mark itself opens tier III
    expect(p.steps).toBeGreaterThanOrEqual(tierThreshold(content.paths.speech!, 3));

    // Letters III waits on Ilse's witness; a Mark landing there waits in reserve.
    const held = structuredClone(s);
    held.player.paths.letters = { pathId: "letters", steps: tierThreshold(content.paths.letters!, 4), tier: 3, status: "active", reserve: 30 };
    held.schedule = [];
    let still = go(held, { kind: "rest" }).state;
    expect(still.player.paths.letters).toMatchObject({ tier: 3, reserve: 30 });
    // Ilse's witness arrives as a scheduled mentor event on the next slot.
    still.schedule = [{ id: "x", name: "Ilse listens", at: { ...still.clock, day: still.clock.day + 1, slot: 0 }, blocking: true, mentor: { npcId: "sister_ilse", pathId: "letters", requires: [] } }];
    for (let i = 0; i < 3 && !still.pending; i++) still = go(still, { kind: "rest" }).state;
    const released = go(still, { kind: "attend" });
    expect(released.events.some((e) => e.type === "reserve_released" && e.payload.steps === 30)).toBe(true);
    expect(released.state.player.paths.letters!.tier).toBe(4);
  });

  it("counts Dawn Habit only in the morning and Iron Routine only for consecutive days of forms", () => {
    const dawn = content.achievements.find((a) => a.id === "dawn_habit")!;
    const iron = content.achievements.find((a) => a.id === "iron_routine")!;
    const s = start();
    const ev = (pathId: string) => ({ seq: 0, at: s.clock, type: "training", payload: { pathId } });
    s.practice["footing@evening"] = { days: 30, yearDays: 30, streak: 30, lastDay: 1 };
    s.practice["footing"] = { days: 30, yearDays: 30, streak: 30, lastDay: 1 };
    expect(dawn.check(s, ev("footing"))).toBe(false);
    s.practice["blade"] = { days: 7, yearDays: 7, streak: 1, lastDay: 1 };
    s.practice["blade:sparring"] = { days: 7, yearDays: 7, streak: 7, lastDay: 1 };
    s.practice["blade:forms"] = { days: 7, yearDays: 7, streak: 3, lastDay: 1 };
    expect(iron.check(s, ev("blade"))).toBe(false);
    s.practice["blade:forms"]!.streak = 7;
    expect(iron.check(s, ev("blade"))).toBe(true);
  });
});

describe("injury", () => {
  it("refuses training in exactly three future slots", () => {
    // Find a seed whose first hard session injures.
    for (let seed = 1; seed < 400; seed++) {
      const s = rested(settled(newGameFromWorld(compiled, { seed })));
      s.schedule = [];
      const r = go(s, { kind: "train", pathId: "footing", drillId: "toddling", intensity: "hard" });
      if (!r.events.some((e) => e.type === "injury")) continue;
      let state = r.state;
      const outcomes: boolean[] = [];
      for (let i = 0; i < 4; i++) {
        const t = go(state, { kind: "train", pathId: "speech", drillId: "listening" });
        outcomes.push(!t.refusal);
        // A refusal costs no time, so the injury only heals as real time passes.
        state = t.refusal ? go(t.state, { kind: "rest" }).state : t.state;
      }
      expect(outcomes).toEqual([false, false, false, true]);
      return;
    }
    throw new Error("no injuring seed found");
  });
});

describe("NPC schedules and moves", () => {
  it("puts people where the scenes say they are", () => {
    const ringingDay = { year: 1, term: 1, week: 1, day: 0, slot: 0 };
    expect(whereIs(world, "bryn_fenwick", ringingDay)).toBe("fenwick_house"); // first scene, not the shrine
    expect(whereIs(world, "oswin_fenwick", ringingDay)).toBe("bell_tower");
    const supper = { year: 1, term: 3, week: 2, day: 5, slot: 2 };
    expect(whereIs(world, "instructor_varen", supper)).toBe("fenwick_house");
    const lampdayEvening = { year: 1, term: 1, week: 1, day: 3, slot: 2 };
    expect(whereIs(world, "tamsin_reed", lampdayEvening)).toBe("lamp_shrine");
  });

  it("follows dated life changes", () => {
    const y = (worldYear: number) => ({ year: worldYear - 1187, term: 2, week: 3, day: 1, slot: 1 });
    expect(whereIs(world, "bryn_fenwick", y(1193))).not.toBe("greywatch");
    expect(whereIs(world, "bryn_fenwick", y(1195))).toBe("greywatch");
    expect(whereIs(world, "rhodri_iskarsson", y(1194))).toBe("greywatch");
    expect(whereIs(world, "sister_ilse", y(1200))).toBe("thornwall_chapel");
    expect(whereIs(world, "tamsin_reed", y(1200))).toBe("thornwall_halls");
  });
});

describe("romance age gate", () => {
  const at = (worldYear: number) => {
    const s = start();
    s.clock = { year: worldYear - 1187, term: 1, week: 2, day: 0, slot: 0 };
    return s;
  };

  it("keeps childhood platonic until 15", () => {
    for (const year of [1188, 1195, 1198]) {
      for (const npc of ["tamsin_reed", "corisande_aubrecht", "rhodri_iskarsson", "aveline_marsh", "imogen_saltash"]) {
        expect(romanceAllowed(world, at(year), npc).ok).toBe(false);
        expect(sexualContentAllowed(world, at(year), npc)).toBe(false);
      }
    }
  });

  it("allows courtship from 15 between age-mates, by the same New Year reckoning", () => {
    expect(romanceAllowed(world, at(1199), "tamsin_reed").ok).toBe(true); // player 15, Tamsin 16
    expect(romanceAllowed(world, at(1199), "imogen_saltash")).toEqual({ ok: false, why: "Imogen Saltash is under 15" });
    expect(romanceAllowed(world, at(1198), "tamsin_reed")).toEqual({ ok: false, why: "the player is under 15" });
    // A 16-year-old and a 19-year-old are not age-mates.
    const s = at(1202);
    s.player.bornYear! += 2;
    expect(romanceAllowed(world, s, "tamsin_reed")).toEqual({ ok: false, why: "Tamsin Reed is not an age-mate" });
  });

  it("allows nothing sexual until both have lived 18 full years, whatever the courtship age", () => {
    for (const year of [1199, 1200, 1201, 1202]) {
      for (const npc of ["tamsin_reed", "corisande_aubrecht", "rhodri_iskarsson", "aveline_marsh", "imogen_saltash"]) {
        expect(sexualContentAllowed(world, at(year), npc)).toBe(false);
      }
    }
    expect(romanceAllowed(world, at(1201), "tamsin_reed").ok).toBe(true); // player 17, Tamsin 18: courting only
    expect(sexualContentAllowed(world, at(1201), "tamsin_reed")).toBe(false);
    // Ringing Day 1203: called 19, but a few days short of 18 full-length years.
    expect(sexualContentAllowed(world, at(1203), "tamsin_reed")).toBe(false);
    expect(sexualContentAllowed(world, at(1204), "tamsin_reed")).toBe(true);
    expect(sexualContentAllowed(world, at(1204), "imogen_saltash")).toBe(false); // a year younger
    expect(sexualContentAllowed(world, at(1205), "imogen_saltash")).toBe(true);
    // A world can't lower it: the 18 minimum is fixed.
    const lowered = { ...world, romanceMinAge: 1 };
    expect(sexualContentAllowed(lowered, at(1200), "tamsin_reed")).toBe(false);
    expect(SEXUAL_CONTENT_MIN_AGE).toBe(18);
  });

  it("excludes family and staff at any age, and ignores a stale cached age", () => {
    expect(romanceAllowed(world, at(1210), "bryn_fenwick").ok).toBe(false);
    expect(romanceAllowed(world, at(1210), "instructor_varen").ok).toBe(false);
    const s = at(1190);
    s.player.age = 30; // the cached field is never trusted
    expect(romanceAllowed(world, s, "tamsin_reed").ok).toBe(false);
  });

  it("fails closed on malformed age data from the real YAML parser", () => {
    const r = raw();
    r.world = { ...r.world, content_notes: parse("romance_min_age: .nan") as Record<string, unknown> };
    expect(compileWorld(r).errors).toContain("content_notes.romance_min_age must be an integer of at least 15");
    const r2 = raw();
    r2.npcs = r2.npcs.map((n) => (n.id === "tamsin_reed" ? { ...n, romanceable: "false", born: parse(".nan") } : n));
    expect(compileWorld(r2).errors).toEqual(
      expect.arrayContaining(["npc tamsin_reed: born must be an integer year", "npc tamsin_reed: romanceable must be literally true or false"]),
    );
    const r3 = raw();
    (r3.opening.starts as Record<string, unknown>[])[0]!.born_year = undefined;
    expect(compileWorld(r3).errors).toContain("start awakening: born_year must be an integer");
    // Even if a broken world were used anyway, a NaN birth year never opens the gate.
    const broken = compileWorld(r2).world;
    expect(romanceAllowed(broken, at(1210), "tamsin_reed").ok).toBe(false);
  });
});

// Robert: no setup question. Everyone starts with the same common Earth knowledge.
describe("what the player remembers from Earth", () => {
  const fresh = (start?: string) => newGameFromWorld(compiled, { seed: 7, name: "Wren", ...(start ? { start } : {}) });
  const earth = { numeracy: 10, anatomy: 3, biology: 3, chemistry: 3, physics: 3 };
  const tiers = (s: GameState) => Object.fromEntries(Object.values(s.player.paths).map((p) => [p.pathId, p.tier]));

  it("gives everyone the same subjects, dormant, with no stats or bonuses", () => {
    const s = fresh();
    expect(tiers(s)).toEqual(earth);
    expect(Object.values(s.player.paths).every((p) => p.status === "dormant")).toBe(true);
    expect(s.player.stats).toEqual(world.starts.awakening!.stats);
    expect(s.player.achievements).toEqual([]);
    expect(newGameFromWorld(compiled, { seed: 7, oldLanguage: "English" }).player.oldLanguage).toBe("English");
    expect(() => newGameFromWorld(compiled, { seed: 7, oldLanguage: "<script>" })).toThrow(/like English/);
  });

  it("holds the unfinished subjects at tier 3 until the child is seven", () => {
    let s = resolve(fresh(), { kind: "reactivate_path", pathId: "anatomy" }, compiled.content).state;
    s.player.paths.anatomy!.steps = 99;
    s = resolve(s, { kind: "practice", activity: "anatomy" }, compiled.content).state;
    expect(s.player.paths.anatomy).toMatchObject({ steps: 100, tier: 3 });
  });

  it("opens no other path and no class", () => {
    const ids = Object.keys(earth);
    const wanted = Object.values(compiled.content.paths).flatMap((p) => [...p.unlockGates, ...Object.values(p.tierGates ?? {}).flat()]).filter((g) => g.kind === "path" && ids.includes(g.pathId));
    expect(wanted).toEqual([]);
    expect(compiled.content.classPaths!.filter((c) => c.qualifyingPaths.some((q) => ids.includes(q.pathId))).map((c) => c.id)).toEqual([]);
  });

  it("comes back to a cradle start with the fever, keeping anything learned further", () => {
    let s = fresh("cradle");
    expect(s.player.paths).toEqual({});
    const fever = world.events.find((e) => e.setFlags?.includes("memories_clear"))!;
    s.clock = { ...fever.at };
    s.pending = fever.id;
    s.player.paths.anatomy = { pathId: "anatomy", steps: 120, tier: 4, status: "active" };
    const after = resolve(s, { kind: "attend" }, compiled.content);
    expect(after.refusal).toBeUndefined();
    expect(tiers(after.state)).toMatchObject({ ...earth, anatomy: 4 });
    expect(after.state.player.paths.anatomy!.status).toBe("active");
  });

  it("refuses an advanced path or an impossible tier as Earth knowledge", () => {
    for (const bad of [{ pathId: "fieldcraft", tier: 1 }, { pathId: "anatomy", tier: 11 }, { pathId: "nope", tier: 1 }]) {
      const raw = structuredClone(compiled.world.raw);
      raw.opening.earth_knowledge = [bad];
      expect(compileWorld(raw).errors.join()).toMatch(/earth_knowledge/);
    }
  });
});
