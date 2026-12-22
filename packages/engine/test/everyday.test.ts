import { settled } from "./settled.js";
import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import {

  activePathCount,
  pathLibrary,
  newGameFromWorld,
  resolve,
  MAX_ACTIVE_PATHS,
  tierThreshold,
  compileWorld,
  type GameState,
} from "../src/index.js";

// The opening wakes the player hungry and tired after the fever; these tests start fed and rested.
const rested = <T extends { player: { needs?: unknown } }>(s: T) => { s.player.needs = { hunger: 0, fatigue: 0 }; return s; };
const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const start = () => rested(settled(newGameFromWorld(game, { seed: 7 })));
const practice = (s: GameState, activity: string) =>
  resolve(s, { kind: "practice", activity, steps: 999, tier: 10, stats: { body: 99 } }, game.content);

it("charges one session for tea, shares repeats, and keeps authored Walking", () => {
  const first = practice(start(), "making tea");
  expect(first.state.player.paths.everyday_brewing?.steps).toBeLessThan(10);
  expect(first.state.player.effort).toBe(3);
  const second = practice(JSON.parse(JSON.stringify(first.state)), "Steeping Tea");
  expect(second.state.drillsToday["everyday_brewing:practice"]).toBe(2);
  expect(practice(second.state, "walking").state.player.paths.footing!.steps).toBeGreaterThan(10);
  expect(game.content.paths.everyday_brewing).toBeUndefined();
  for (const word of ["__proto__", "grant 100", "hourglass", "inventing\nheroes", "constructor"])
    expect(practice(start(), word).state.revision).toBe(0);
});
it("shares exactly ten slots and permanently loses partial steps and reserve on drop", () => {
  let s = start();
  for (const name of ["weaving", "fishing", "dancing", "knitting", "carving", "sailing", "singing", "brewing"])
    s = practice(s, name).state;
  expect(MAX_ACTIVE_PATHS).toBe(10);
  expect(activePathCount(s.player)).toBe(10);
  s = resolve(s, { kind: "rest" }, game.content).state; // Start before the daily effort reset.
  const discovery = practice(s, "gardening");
  expect(discovery.refusal).toBeUndefined();
  const garden = "everyday_gardening";
  expect(discovery.state.player.paths).toEqual({
    ...s.player.paths,
    [garden]: { pathId: garden, status: "dormant", tier: 0, steps: 0 },
  });
  expect(discovery.state.rngCalls).toBe(s.rngCalls);
  expect(discovery.state.player.effort).toBe(s.player.effort);
  expect(discovery.state.practice).toEqual(s.practice);
  s = JSON.parse(JSON.stringify(discovery.state));
  expect(practice(s, "gardening").refusal).toMatch(/dormant/);
  const slotGarden = { kind: "reactivate_path", pathId: garden };
  expect(resolve(s, slotGarden, game.content).refusal).toMatch(/full/);
  const pathId = "everyday_weaving";
  Object.assign(s.player.paths[pathId]!, { tier: 3, steps: 100, reserve: 12 });
  const drop = resolve(s, { kind: "drop_path", pathId }, game.content);
  expect(drop.events[0]!.payload.stepsLost).toBe(62);
  expect(practice(drop.state, "weaving").refusal).toMatch(/dormant/);
  const reactivate = { kind: "reactivate_path", pathId };
  const next = resolve(drop.state, slotGarden, game.content).state;
  expect(practice(next, "gardening").state.player.paths[garden]!.steps).toBeGreaterThan(0);
  expect(resolve(next, reactivate, game.content).refusal).toMatch(/full/);
  expect(resolve(drop.state, reactivate, game.content).state.player.paths[pathId]).toMatchObject({
    tier: 3,
    steps: 50,
    reserve: 0,
    status: "active",
  });
});
it("awards only two unallocated points at X and frees the slot", () => {
  const s = practice(start(), "brewing").state;
  s.player.bornYear = -13;
  Object.assign(s.player.paths.everyday_brewing!, { tier: 9, steps: 9999 });
  const result = resolve(s, { kind: "train", pathId: "everyday_brewing", drillId: "mastery" }, game.content).state;
  expect(result.player.paths.everyday_brewing).toMatchObject({ tier: 10, status: "dormant" });
  expect(result.player.stats).toEqual(s.player.stats);
  expect(result.player.unallocated).toBe(2);
  expect(activePathCount(result.player)).toBe(2);
});
it("guards authored routes and rejects reserved ids in YAML", () => {
  const raw = structuredClone(game.world.raw);
  (raw.paths.paths as { id: string }[])[0]!.id = "everyday_brewing";
  expect(compileWorld(raw).errors).toContain("Reserved everyday path id everyday_brewing");
  for (const [id, needs, block] of [
    ["fieldcraft", ["observation", "herbalism"], "enrolled"],
    ["vanguard", ["balance", "footwork", "blade"], "blade_midterm"],
  ] as const) {
    const s = start();
    s.player.bornYear = -13;
    const unlock = { kind: "unlock_path", pathId: id };
    expect(resolve(s, unlock, game.content).refusal).toBeTruthy();
    for (const pathId of needs)
      s.player.paths[pathId] = {
        pathId,
        tier: pathId === "blade" ? 5 : 8,
        steps: tierThreshold(game.content.paths[pathId]!, pathId === "blade" ? 5 : 8),
        status: "active",
      };
    const next = resolve(s, unlock, game.content).state;
    Object.assign(next.player.paths[id]!, { tier: 3, steps: tierThreshold(game.content.paths[id]!, 4) });
    expect(resolve(next, { kind: "breakthrough", pathId: id }, game.content).refusal).toContain(block);
  }
});

it("keeps even a tier zero unlock through a save and reslot", () => {
  const pathId = "everyday_glassblowing";
  const s = resolve(practice(start(), "glassblowing").state, { kind: "drop_path", pathId }, game.content).state;
  const saved = JSON.parse(JSON.stringify(s));
  expect(pathLibrary(saved.player, game.content)).toContainEqual(
    expect.objectContaining({ pathId, tier: 0, steps: 0, canSlot: true }),
  );
  const r = resolve(saved, { kind: "reactivate_path", pathId }, game.content);
  expect(r.state.player.paths[pathId]!.status).toBe("active");
  expect(practice(r.state, "glassblowing").state.drillsToday[pathId + ":practice"]).toBe(2);
});

it.each([
  ["brewing", "mind"],
  ["swimming", "body"],
  ["singing", "presence"],
  ["gardening", "spirit"],
  ["glassblowing", "mind"],
] as const)("pays permanent %s bonuses once per new fixed tier", (activity, stat) => {
  const pathId = "everyday_" + activity;
  const s = practice(start(), activity).state;
  s.player.bornYear = -8;
  const before = s.player.stats[stat];
  const drill = { kind: "train", pathId, drillId: "variation", stat: "mana", tierStats: { mana: 99 } };
  Object.assign(s.player.paths[pathId]!, { tier: 3, steps: 99 });
  const fourth = resolve(s, drill, game.content).state;
  expect(fourth.player.paths[pathId]!.tier).toBe(4);
  expect(fourth.player.stats[stat]).toBe(before + 1);
  fourth.player.paths[pathId]!.steps = 249;
  const fifth = resolve(fourth, drill, game.content).state;
  expect(fifth.player.stats).toEqual({ ...s.player.stats, [stat]: before + 2 });
  const dropped = resolve(fifth, { kind: "drop_path", pathId }, game.content).state;
  expect(dropped.player.stats).toEqual(fifth.player.stats);
  const back = resolve(JSON.parse(JSON.stringify(dropped)), { kind: "reactivate_path", pathId }, game.content).state;
  expect(resolve(back, drill, game.content).state.player.stats).toEqual(fifth.player.stats);
  back.player.paths[pathId]!.steps = 499;
  expect(resolve(back, drill, game.content).state.player.stats[stat]).toBe(before + 3);
});

it("discovers distinct weapon disciplines through eligible practice and keeps their tiers separate", () => {
  const s = start();
  expect(practice(s, "archery").refusal).toBeTruthy();
  expect(practice(s, "archery").state.player.paths.archery).toBeUndefined();
  s.clock.year = s.player.bornYear! + 12;
  s.player.stats.body = 20;
  s.player.paths.footing = { pathId: "footing", tier: 5, steps: 250, status: "active" };
  const a = practice(s, "archery").state;
  const b = practice(a, "spear fighting").state;
  const c = practice(b, "knife fighting").state;
  expect(c.player.paths.archery).toEqual(a.player.paths.archery);
  expect(c.player.paths.spearwork).toEqual(b.player.paths.spearwork);
  expect(c.player.paths.knifework?.steps).toBeGreaterThan(0);
  expect(c.player.paths.blade).toBeUndefined();
  expect(game.content.paths.blade?.name).toBe("Path of Swordsmanship");
  expect(game.content.paths.circles?.name).toBe("Path of Aether Shaping");
});
