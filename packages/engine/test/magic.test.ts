import { settled } from "./settled.js";
import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import {
  attributeOffers,
  attributeSlots,
  compileWorld,
  newGameFromWorld,
  resolve,
  spellOptions,
  tierThreshold,
  type GameState,
} from "../src/index.js";
const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
function start(seed = 11) {
  const s = settled(newGameFromWorld(game, { seed }));
  s.schedule = [];
  s.clock.year = s.player.bornYear! + 15;
  return s;
}
const go = (s: GameState, intent: unknown) => resolve(s, intent, game.content);
function tier(s: GameState, pathId: string, n: number, status: "active" | "dormant" = "active") {
  s.player.paths[pathId] = { pathId, tier: n, steps: tierThreshold(game.content.paths[pathId]!, n), status };
}

it("requires earned knowledge, charges study slots, and keeps spell learning separate from Path and Skill slots", () => {
  const s = start();
  expect(spellOptions(s.player, game.content)).toEqual([]);
  expect(go(s, { kind: "study_spell", spellId: "spell_lantern", study: 100 }).refusal).toBeTruthy();
  expect(go(s, { kind: "cast_spell", spellId: "spell_lantern", success: true }).refusal).toBeTruthy();
  tier(s, "circles", 1, "dormant");
  expect(spellOptions(s.player, game.content).map((p) => p.id)).toEqual(["spell_lantern"]);
  let state = s;
  for (let i = 0; i < 3; i++) state = go(state, { kind: "study_spell", spellId: "spell_lantern", study: 100 }).state;
  expect(state.player.magic?.spells.spell_lantern).toMatchObject({ study: 3, familiarity: 0 });
  expect(state.player.paths).toEqual(s.player.paths);
  expect(state.player.seeds).toEqual(s.player.seeds);
  expect(state.player.skillSeeds).toBe(0);
  expect(state.rngCalls).toBe(0);
  expect(go(state, { kind: "study_spell", spellId: "spell_lantern" }).refusal).toMatch(/already know/);
});

it("charges successful and failed casting, recharges through the clock and never grows capacity by depletion", () => {
  let successes = 0,
    failures = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = start(seed);
    tier(s, "circles", 1, "dormant");
    s.player.magic = {
      capacity: 12,
      remaining: 3,
      channels: 4,
      spells: { spell_lantern: { study: 3, familiarity: 0 } },
    };
    const r = go(s, { kind: "cast_spell", spellId: "spell_lantern", cost: 0, passed: true });
    const passed = r.events.find((e) => e.type === "spell_cast")!.payload.passed;
    expect(r.state.player.magic!.remaining).toBe(1);
    expect(r.state.player.magic!.capacity).toBe(12);
    expect(r.state.rngCalls).toBe(s.rngCalls + 1);
    expect(go(r.state, { kind: "cast_spell", spellId: "spell_lantern" }).state.rngCalls).toBe(r.state.rngCalls);
    if (passed) {
      successes++;
      expect(r.state.player.magic!.lightUntil).toBeDefined();
      expect(r.state.player.magic!.spells.spell_lantern!.familiarity).toBe(1);
      const replenished = structuredClone(r.state);
      replenished.player.magic!.remaining = 12;
      expect(go(replenished, { kind: "cast_spell", spellId: "spell_lantern" }).refusal).toMatch(/useful application/);
    } else {
      failures++;
      expect(r.state.player.magic!.lightUntil).toBeUndefined();
      expect(r.state.player.magic!.spells.spell_lantern!.familiarity).toBe(0);
    }
    const rested = go(r.state, { kind: "routine", week: ["rest"], weeks: 1 }).state;
    expect(rested.player.magic).toMatchObject({ capacity: 12, channels: 4, remaining: 12 });
    expect(rested.player.magic!.lightUntil).toBeUndefined();
  }
  expect(successes).toBeGreaterThan(0);
  expect(failures).toBeGreaterThan(0);
});

it("blocks excess channel flow and repeated ongoing effects; wards absorb a real injury once", () => {
  let found = false;
  for (let seed = 1; seed <= 100; seed++) {
    const s = start(seed);
    tier(s, "footing", 2);
    s.player.magic = {
      capacity: 12,
      remaining: 12,
      channels: 4,
      spells: { spell_windwall: { study: 10, familiarity: 0 } },
    };
    expect(go(s, { kind: "cast_spell", spellId: "spell_windwall" }).refusal).toMatch(/channels/);
    const train = { kind: "train", pathId: "footing", drillId: "hills", intensity: "hard" };
    const without = go(s, train);
    if (!without.events.some((e) => e.type === "injury")) continue;
    s.player.magic.guardUntil = 100000;
    const guarded = go(s, train);
    expect(guarded.state.rngCalls).toBe(without.state.rngCalls);
    expect(guarded.state.player.injuredSlots).toBe(0);
    expect(guarded.state.player.magic!.guardUntil).toBeUndefined();
    expect(guarded.events.some((e) => e.type === "ward_absorbed")).toBe(true);
    found = true;
    break;
  }
  expect(found).toBe(true);
});

it("offers only earned attributes, uses two slots, and prices allocation", () => {
  const s = start();
  expect(go(s, { kind: "accept_attribute", target: "channelcraft", value: 100 }).refusal).toBeTruthy();
  tier(s, "footing", 10, "dormant");
  tier(s, "letters", 10, "dormant");
  tier(s, "circles", 8);
  tier(s, "wards", 3);
  expect(attributeSlots(s.player)).toBe(2);
  expect(attributeOffers(s.player, game.content).map((o) => o.id)).toEqual(["endurance", "focus", "channelcraft"]);
  let c = go(s, { kind: "accept_attribute", target: "channelcraft" }).state;
  c = go(c, { kind: "accept_attribute", target: "endurance" }).state;
  expect(c.player.advanced).toEqual({ channelcraft: 10, endurance: 10 });
  expect(go(c, { kind: "accept_attribute", target: "focus" }).refusal).toMatch(/slots/);
  c.player.unallocated = 100;
  expect(go(c, { kind: "allocate", target: "channelcraft", amount: 91 }).refusal).toMatch(/limit/);
  c = go(c, { kind: "allocate", target: "channelcraft", amount: 10 }).state;
  expect(c.player.advanced.channelcraft).toBe(20);
  expect(c.player.unallocated).toBe(90);
  // Endurance makes the same work less tiring.
  const walk = { kind: "train", pathId: "wards", drillId: "warding", minutes: 120 };
  tier(c, "wards", 0);
  const weaker = structuredClone(c);
  delete weaker.player.advanced.endurance;
  expect(go(c, walk).state.player.needs!.aether).toBeLessThan(go(weaker, walk).state.player.needs!.aether!);
});

it("Spellwright completion rewards upgrade reserve and channels once, and Adept adds an attribute slot", () => {
  let s = start();
  tier(s, "circles", 5);
  s = go(s, { kind: "choose_class", classId: "class_circlewright" }).state;
  Object.assign(s.player.classPath!, { tier: 9, steps: 9992 });
  s = go(s, { kind: "class_work" }).state;
  expect(s.player.magic).toMatchObject({ capacity: 16, channels: 4 });
  expect(s.player.classPath).toMatchObject({ rank: "adept", tier: 0 });
  expect(s.player.seeds).toHaveLength(0);
  s = go(s, { kind: "rest" }).state;
  s = go(s, { kind: "rest" }).state;
  Object.assign(s.player.classPath!, { tier: 9, steps: 19992 });
  s = go(s, { kind: "class_work" }).state;
  expect(s.player.magic).toMatchObject({ capacity: 16, channels: 5 });
  expect(attributeSlots(s.player)).toBe(3);
  expect(go(s, { kind: "class_work" }).state.player.magic!.channels).toBe(5);
});

it("rejects malformed magic and attribute content", () => {
  const raw = structuredClone(game.world.raw);
  raw.paths.spells = [
    {
      id: "spell_cheat",
      name: "cheat",
      effect: "heal_everything",
      pathId: "circles",
      minTier: 1,
      study: 0,
      cost: 0,
      flow: 0,
      dc: 0,
    },
  ];
  raw.paths.attributeOffers = [{ id: "talent", name: "Talent", pathId: "letters", minTier: 0 }];
  expect(compileWorld(raw).errors).toEqual(
    expect.arrayContaining(["Invalid spell spell_cheat", "Invalid advanced attribute offer talent"]),
  );
});

it("learns mastery through separate attributes and offers a real remedy for injuries", () => {
  const s = start();
  tier(s, "wards", 2);
  s.player.advanced.focus = 20;
  const studied = go(s, { kind: "study_spell", spellId: "spell_mend" }).state;
  expect(studied.player.magic!.spells.spell_mend!.study).toBe(2);
  const healthy = structuredClone(studied);
  healthy.player.magic!.spells.spell_mend!.study = 8;
  expect(go(healthy, { kind: "cast_spell", spellId: "spell_mend" }).refusal).toMatch(/useful application/);
  healthy.player.injuredSlots = 4;
  healthy.player.stats.mind = 100;
  healthy.player.advanced.channelcraft = 100;
  const healed = go(healthy, { kind: "cast_spell", spellId: "spell_mend" });
  expect(healed.events.some((e) => e.type === "spell_effect" && e.payload.effect === "mend")).toBe(true);
  expect(healed.state.player.injuredSlots).toBeLessThan(3);
});

it("preserves an earned Talent offer when both Advanced Attribute slots are occupied", () => {
  const s = start();
  s.player.advanced = { endurance: 10, focus: 10 };
  s.player.paths.hourglass = { pathId: "hourglass", tier: 0, steps: 10, status: "active" };
  const r = go(s, { kind: "breakthrough", pathId: "hourglass" });
  expect(r.state.player.advanced.talent).toBeUndefined();
  expect(r.state.player.talentOffered).toBe(10);
  expect(attributeOffers(r.state.player, game.content).map((o) => o.id)).toContain("talent");
  expect(go(r.state, { kind: "accept_attribute", target: "talent" }).refusal).toMatch(/slots/);
  r.state.player.classPath = { classId: "class_marchguard", rank: "adept", tier: 10, steps: 20000 };
  const accepted = go(r.state, { kind: "accept_attribute", target: "talent" }).state;
  expect(accepted.player.advanced.talent).toBe(10);
  expect(accepted.player.talentOffered).toBeUndefined();
});
