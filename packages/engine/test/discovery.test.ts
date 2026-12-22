import { settled } from "./settled.js";
import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { newGameFromWorld, resolve, toSlotIndex, type GameState } from "../src/index.js";
const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const start = (start = "awakening") => newGameFromWorld(game, { seed: 7, start });
const go = (s: GameState, intent: unknown) => resolve(s, intent, game.content);

it("builds both foundations before manual access and cannot smuggle training into a routine", () => {
  let s = start("cradle");
  expect(go(s, { kind: "unlock_path", pathId: "breath" }).refusal).toMatch(/hidden/);
  const skip = { kind: "routine", week: [{ pathId: "breath", drillId: "counting_breaths" }], weeks: 12 };
  const first = go(s, skip).state;
  for (let i = 0; i < 252; i++) s = go(s, { kind: "rest" }).state;
  expect(first.player).toEqual(s.player);
  expect(first.clock).toEqual(s.clock);
  for (let i = 0; i < 20 && !s.pending; i++) s = go(s, skip).state;
  expect(s.pending).toBe("the_fever_1187");
  for (const id of ["footing", "speech"]) expect(s.player.paths[id]).toMatchObject({ tier: 1, steps: 10 });
  expect(s.player.paths.breath).toBeUndefined();
  expect(s.rngCalls).toBe(0);
  const drop = { kind: "drop_path", pathId: "footing" };
  const awakened = go(s, { kind: "attend" }).state;
  expect(awakened.player.age).toBe(4);
  expect(go(awakened, drop).refusal).toBeUndefined();
});
it("recognizes no Paths for trivial movements or claimed results", () => {
  for (const activity of ["wiggling", "finger wiggling", "flailing", "blinking", "yawning"]) {
    const s = start();
    expect(go(s, { kind: "practice", activity }).state).toEqual(s);
  }
  const s = start();
  expect(go(s, { kind: "free", description: "I have mastered Brewing" }).state.player.paths).toEqual(s.player.paths);
});
it("lets familiar tea-making occupy time but requires a harder drill to improve", () => {
  const s = start();
  const pathId = "everyday_brewing";
  s.player.paths[pathId] = { pathId, tier: 3, steps: 50, status: "active" };
  const r = go(s, { kind: "practice", activity: "making tea" });
  // Time passing changes only hunger and fatigue.
  expect({ ...r.state.player, needs: undefined }).toEqual({ ...s.player, needs: undefined });
  expect(r.state.rngCalls).toEqual(s.rngCalls);
  expect(toSlotIndex(r.state.clock)).toBe(1);
  const drill = { pathId, drillId: "practice" };
  expect(go(s, { kind: "train", ...drill, intensity: "hard" }).refusal).toMatch(/variation/);
  expect(go(s, { kind: "montage", ...drill, slots: 21 }).state.player.paths[pathId]!.steps).toBe(50);
  expect(go(s, { kind: "routine", week: [drill], weeks: 1 }).state.player.paths[pathId]!.steps).toBe(50);
  expect(go(s, { kind: "train", pathId, drillId: "variation" }).state.player.paths[pathId]!.steps).toBeGreaterThan(50);
});
it("pays incidental Speech only once per day for paid conversation and only before II", () => {
  const talk = { kind: "visit", npcId: "bryn_fenwick", action: "talk" };
  let s = settled(start());
  s.player.paths.speech!.steps = 23;
  s = go(s, talk).state;
  expect(s.player.paths.speech!.steps).toBe(24);
  s = go(s, talk).state;
  expect(s.player.paths.speech!.steps).toBe(24);
  // Talks take minutes now, so rest through to the next day.
  for (let i = 0; i < 3; i++) s = go(s, { kind: "rest" }).state;
  s = go(s, talk).state;
  expect(s.player.paths.speech!.tier).toBe(2);
  const steps = s.player.paths.speech!.steps;
  for (let i = 0; i < 4; i++) s = go(s, talk).state;
  expect(s.player.paths.speech!.steps).toBe(steps);
  const dropped = go(settled(start()), { kind: "drop_path", pathId: "speech" }).state;
  expect(go(dropped, talk).state.player.paths.speech).toEqual(dropped.player.paths.speech);
});

it("counts prescribed forms for Iron Routine at a held tier without paying drill XP", () => {
  const s = start();
  s.player.paths.blade = { pathId: "blade", tier: 7, steps: 2500, status: "active" };
  const drill = { pathId: "blade", drillId: "forms" };
  const r = go(s, { kind: "routine", week: [drill, "rest", "rest"], weeks: 1 });
  expect(r.state.player.achievements).toContain("iron_routine");
  expect(r.events.filter((e) => e.type === "training").map((e) => e.payload.steps)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  expect(r.state.rngCalls).toBe(0);
  expect(r.state.player.paths.blade).toMatchObject({ tier: 7, steps: 2500, reserve: 60 });
  expect(go(r.state, { kind: "train", ...drill }).refusal).toBeTruthy();
});
