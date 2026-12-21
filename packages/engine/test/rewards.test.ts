import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import {
  activityId,
  everydayPath,
  masteryTax,
  newGameFromWorld,
  resolve,
  tierReward,
  tierThreshold,
  workPerStep,
  type GameState,
} from "../src/index.js";
import { siblingPractice } from "../src/everyday.js";
const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
function start(seed = 11) {
  const s = newGameFromWorld(game, { seed });
  s.schedule = [];
  return s;
}
const go = (s: GameState, intent: unknown) => resolve(s, intent, game.content);
function earn(s: GameState, pathId: string, to: number) {
  const def = everydayPath(pathId) ?? game.content.paths[pathId]!;
  s.player.paths[pathId] = { pathId, steps: tierThreshold(def, to), tier: 0, status: "active" };
  return go(s, { kind: "breakthrough", pathId });
}
it("pays eight fixed points followed by one and two freely allocatable points", () => {
  const s = start();
  s.player.bornYear = -13;
  const r = earn(s, "everyday_brewing", 10);
  expect(r.state.player.stats.mind).toBe(s.player.stats.mind + 8);
  expect(r.state.player.unallocated).toBe(3);
  expect(r.events.filter((e) => e.type === "tier_reached").map((e) => e.payload.unallocated)).toEqual([
    0, 0, 0, 0, 0, 0, 0, 0, 1, 2,
  ]);
  expect(r.state.player.paths.everyday_brewing!.status).toBe("dormant");
  const path = { ...game.content.paths.balance!, tierStats: { body: 1, mind: 1, spirit: 1 } };
  expect(Array.from({ length: 8 }, (_, i) => tierReward(path, i + 1).stat)).toEqual([
    "body",
    "mind",
    "spirit",
    "body",
    "mind",
    "spirit",
    "body",
    "mind",
  ]);
});
it("redirects a capped stat once, then converts to points if no whole point fits", () => {
  const s = start();
  s.player.stats.mana = 100;
  s.player.stats.spirit = 99;
  const r = earn(s, "breath", 2);
  expect(r.state.player.stats.spirit).toBe(100);
  expect(r.state.player.unallocated).toBe(1);
  expect(r.state.player.stats.mana).toBe(100);
});
it("awards two fixed stats, four flexible points and one graded seed per late Advanced tier", () => {
  const s = start();
  s.player.mentorApprovals.push("sister_ilse:wards");
  const r = earn(s, "wards", 5);
  expect(r.state.player.stats.spirit).toBe(s.player.stats.spirit + 2);
  expect(r.state.player.unallocated).toBe(4);
  expect(r.state.player.seeds).toEqual(["minor", "lesser", "greater"].map((grade) => ({ pathId: "wards", grade })));
  expect(r.state.player.skillSeeds).toBe(3);
  expect(go(r.state, { kind: "breakthrough", pathId: "wards" }).state.player.seeds).toHaveLength(3);
});
it("requires a milestone for Hourglass and grants Talent only once", () => {
  const s = start();
  s.player.paths.hourglass = { pathId: "hourglass", tier: 0, steps: 0, status: "active" };
  s.player.flags.push("told_dask_truth");
  s.player.mentorApprovals.push("oriel_dask:hourglass");
  const training = go(s, { kind: "train", pathId: "hourglass", drillId: "stillness" });
  expect(training.refusal).toMatch(/milestone/);
  expect(training.state.rngCalls).toBe(0);
  const graduation = game.world.events.find((e) => e.id === "graduation_1202")!;
  s.schedule = [graduation];
  s.clock = { ...graduation.at };
  s.pending = graduation.id;
  const r = go(s, { kind: "attend" });
  expect(r.state.player.advanced.talent).toBe(10);
  expect(r.state.player.unallocated).toBe(0);
  expect(go(r.state, { kind: "attend" }).state.player.paths.hourglass!.steps).toBe(10);
});
it("requires Dask to ask his question before the player can answer once", () => {
  let s = start();
  s.player.flags.push("enrolled");
  const visit = { kind: "visit", npcId: "oriel_dask", action: "confide" };
  expect(go(s, visit).refusal).toBeTruthy();
  s = go(s, { ...visit, action: "talk" }).state;
  s.bonds.oriel_dask!.beats.push("dask_4");
  const r = go(s, visit);
  expect(r.state.player.flags).toContain("told_dask_truth");
  expect(go(r.state, visit).refusal).toBeTruthy();
});
it("supports sibling variants, ignores idle tiers in mastery tax and retains anti-farming history", () => {
  const s = start();
  expect(activityId("Sarethi reading")).not.toBe(activityId("Sarethi writing"));
  expect(activityId("green brewing")).toBe(activityId("steeping tea"));
  const before = masteryTax(s.player);
  s.player.paths.everyday_sarethi_reading = {
    pathId: "everyday_sarethi_reading",
    steps: 100,
    tier: 4,
    status: "dormant",
  };
  expect(masteryTax(s.player)).toBe(before);
  expect(siblingPractice("everyday_lowbell_reading", 2, s.player)).toBe(0.25);
  expect(siblingPractice("everyday_lowbell_reading", 3, s.player)).toBe(0);
  expect(siblingPractice("everyday_lowbell_writing", 0, s.player)).toBe(0);
  const r = earn(s, "everyday_brewing", 2);
  const dropped = go(r.state, { kind: "drop_path", pathId: "everyday_brewing" }).state;
  expect(workPerStep(everydayPath("everyday_weaving")!, 0, dropped.player)).toBe(2);
  dropped.clock = { year: 1, term: 3, week: 12, day: 6, slot: 2 };
  expect(go(dropped, { kind: "rest" }).state.player.noviceGains).toBeUndefined();
});
it("gives prerequisite overlap once and only to active successors", () => {
  for (const status of ["active", "dormant"] as const) {
    const s = start();
    s.player.examsPassed.push("circles_midterm");
    s.player.achievements.push("first_light");
    s.player.stats.mana = 40;
    s.player.stats.mind = 45;
    s.player.paths.wards = { pathId: "wards", status, tier: 0, steps: 0 };
    const r = earn(s, "circles", 10);
    expect(r.state.player.paths.wards!.steps).toBe(status === "active" ? 6 : 0);
    expect(go(r.state, { kind: "breakthrough", pathId: "circles" }).state.player.paths.wards).toEqual(
      r.state.player.paths.wards,
    );
  }
});
it("keeps one daily focused session close to 10–15 Advanced steps per 21 days", () => {
  for (const tier of [0, 3]) {
    let total = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = start(seed);
      s.player.stats.spirit = 30;
      const steps = tierThreshold(game.content.paths.wards!, tier);
      s.player.paths.wards = { pathId: "wards", tier, status: "active", steps };
      const week = [{ pathId: "wards", drillId: tier ? "interlock" : "warding" }, "rest", "rest"];
      const r = go(s, { kind: "routine", week, weeks: 3 });
      total += r.state.player.paths.wards!.steps - steps;
      const drop = go(r.state, { kind: "drop_path", pathId: "wards" });
      expect(drop.state.player.paths.wards!.work).toBeUndefined();
    }
    expect(total / 20).toBeGreaterThanOrEqual(10);
    expect(total / 20).toBeLessThanOrEqual(15);
  }
});

it("never turns saved partial work into extra steps after the annual reset", () => {
  const s = start();
  const pathId = "everyday_brewing";
  s.player.paths[pathId] = { pathId, tier: 0, status: "active", steps: 0 };
  s.player.noviceGains = { mind: 20 };
  s.clock = { year: 1, term: 3, week: 12, day: 6, slot: 2 };
  const r = go(s, { kind: "practice", activity: "brewing" });
  expect(r.state.player.paths[pathId]!.work).toBeLessThan(1);
  expect(r.state.player.paths[pathId]!.steps).toBe(0);
  expect(r.state.player.noviceGains).toBeUndefined();
  const copy = structuredClone(r.state);
  delete copy.player.paths[pathId]!.work;
  const next = (a: GameState) => go(a, { kind: "practice", activity: "brewing" }).state.player.paths[pathId]!.steps;
  expect(next(copy)).toBe(next(r.state));
});
