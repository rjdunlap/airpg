import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import {
  activePathCount,
  classOptions,
  compileWorld,
  newGameFromWorld,
  resolve,
  tierThreshold,
  type GameState,
} from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const start = () => {
  const state = newGameFromWorld(game, { seed: 7 });
  state.schedule = [];
  return state;
};
const go = (s: GameState, intent: unknown) => resolve(s, intent, game.content);
function prepare(s: GameState) {
  s.clock.year = s.player.bornYear! + 12;
  for (const id of ["blade", "letters"]) {
    s.player.paths[id] = { pathId: id, tier: 5, steps: tierThreshold(game.content.paths[id]!, 5), status: "dormant" };
  }
  return s;
}

it("offers Classes from actual age and earned tiers, including dormant Paths", () => {
  const s = start();
  s.player.age = 99;
  expect(classOptions(s.player, game.content, s.clock)).toEqual([]);
  expect(go(s, { kind: "choose_class", classId: "class_marchguard", age: 99 }).refusal).toBeTruthy();
  prepare(s);
  expect(classOptions(s.player, game.content, s.clock).map((c) => c.id)).toEqual(["class_marchguard", "class_clerk"]);
  expect(go(s, { kind: "choose_class", classId: "class_lampkeeper" }).refusal).toBeTruthy();
  expect(go(s, { kind: "choose_class", classId: "constructor" }).refusal).toBeTruthy();
  delete s.player.paths.blade;
  s.player.paths.archery = { pathId: "archery", tier: 3, steps: 50, status: "dormant" };
  expect(classOptions(s.player, game.content, s.clock).map((c) => c.id)).toContain("class_marchguard");
});

it("uses an extra slot and refuses changing Classes or treating them as regular Paths", () => {
  const s = prepare(start());
  for (const id of Object.keys(game.content.paths).slice(0, 10))
    s.player.paths[id] = { ...s.player.paths[id], pathId: id, steps: 0, tier: 0, status: "active" };
  s.player.paths.blade = { pathId: "blade", steps: 250, tier: 5, status: "dormant" };
  // Swordsmanship is outside the first ten, so all ten slots are still occupied.
  expect(activePathCount(s.player)).toBe(10);
  const r = go(s, { kind: "choose_class", classId: "class_marchguard", tier: 10, steps: 10000 });
  expect(r.state.player.classPath).toEqual({ classId: "class_marchguard", rank: "basic", tier: 0, steps: 0 });
  expect(r.state.player.paths).toEqual(s.player.paths);
  expect(activePathCount(r.state.player)).toBe(10);
  expect(go(r.state, { kind: "choose_class", classId: "class_clerk" }).refusal).toBeTruthy();
  expect(go(r.state, { kind: "drop_path", pathId: "class_marchguard" }).refusal).toBeTruthy();
  expect(go(r.state, { kind: "unlock_path", pathId: "class_marchguard" }).refusal).toBeTruthy();
});

it("shares the daily cap between qualifying training and paid career work", () => {
  let s = go(prepare(start()), { kind: "choose_class", classId: "class_marchguard" }).state;
  s.player.paths.blade!.status = "active";
  s = go(s, { kind: "train", pathId: "blade", drillId: "sparring" }).state;
  expect(s.player.classPath!.steps).toBe(8);
  const refused = go(s, { kind: "class_work" });
  expect(refused.refusal).toMatch(/already/);
  expect(refused.state.clock).toEqual(s.clock);
  s = go(s, { kind: "rest" }).state;
  s = go(s, { kind: "rest" }).state;
  const work = go(s, { kind: "class_work", steps: 10000 });
  expect(work.state.player.classPath).toMatchObject({ steps: 16, tier: 1 });
  expect(work.state.player.needs!.physical).toBeGreaterThan(s.player.needs!.physical);
  expect(work.state.rngCalls).toBe(s.rngCalls);
  const manual = go(go(work.state, { kind: "rest" }).state, { kind: "rest" }).state;
  let next = manual;
  for (let i = 0; i < 21; i++) next = go(next, i % 3 === 0 ? { kind: "class_work" } : { kind: "rest" }).state;
  const batched = go(manual, { kind: "routine", week: ["class_work", "rest", "rest"], weeks: 1 }).state;
  expect(batched.player).toEqual(next.player);
  expect(batched.clock).toEqual(next.clock);
});

it("can complete a dedicated Basic Class in 180 weeks and promote once to Adept", () => {
  let s = go(prepare(start()), { kind: "choose_class", classId: "class_marchguard" }).state;
  for (let season = 0; season < 15; season++) {
    s = go(s, { kind: "routine", week: ["class_work", "rest", "rest"], weeks: 12 }).state;
  }
  expect(s.player.age).toBe(15); // about three and a half years
  expect(s.player.classPath).toMatchObject({ rank: "adept", tier: 2, steps: 80 });
  expect(s.player.seeds).toContainEqual({ pathId: "class_marchguard", grade: "lesser" });
  expect(s.player.seeds.filter((seed) => seed.pathId === "class_marchguard")).toHaveLength(1);
  s.player.classPath!.tier = 9;
  s.player.classPath!.steps = 19992;
  s = go(s, { kind: "class_work" }).state;
  expect(s.player.classPath).toMatchObject({ rank: "adept", tier: 10, steps: 20000 });
  expect(s.player.seeds).toContainEqual({ pathId: "class_marchguard", grade: "greater" });
  expect(go(s, { kind: "class_work" }).state.player.seeds).toEqual(s.player.seeds);
});

it("rejects malformed and impossible Class entries at world load", () => {
  const raw = structuredClone(game.world.raw);
  raw.paths.classes = [
    { id: "class_broken", name: "Broken", duty: "work", qualifyingPaths: [{ pathId: "blade", minTier: 11 }] },
  ];
  expect(compileWorld(raw).errors).toContain("Invalid Class Path class_broken");
});
