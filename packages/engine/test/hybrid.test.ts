import { settled } from "./settled.js";
import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { compileWorld, newGameFromWorld, resolve, tierThreshold, toSlotIndex } from "../src/index.js";

// The opening wakes the player hungry and tired after the fever; these tests start fed and rested.
const rested = <T extends { player: { needs?: unknown } }>(s: T) => { s.player.needs = { hunger: 0, physical: 0, mental: 0 }; return s; };

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const climb = { kind: "train", pathId: "climbing", drillId: "paced_climb" };
function start(tier = 2) {
  const s = rested(settled(newGameFromWorld(game, { seed: 7 })));
  s.player.paths.climbing = {
    pathId: "climbing",
    tier,
    status: "active",
    steps: tierThreshold(game.content.paths.climbing!, tier),
  };
  s.player.paths.breath = { pathId: "breath", tier: 0, status: "active", steps: 0 };
  return s;
}
it("splits at 65% using one roll, slot and load, and shares repeat counters with solo practice", () => {
  const s = start();
  const r = resolve(s, climb, game.content);
  const events = r.events.filter((e) => e.type === "training").map((e) => e.payload);
  expect(events).toHaveLength(2);
  expect(events[0]!.roll).toBe(events[1]!.roll);
  expect(events.map((e) => e.steps)).toEqual([Math.round((6 * 0.65) / 1.06), Math.round((4 * 0.65) / 1.06)]);
  // One session's load, split evenly between the body and the mind, plus a morning awake.
  expect(r.state.player.needs).toMatchObject({ physical: 28, mental: 28 });
  expect(r.state.rngCalls).toBe(1);
  expect(toSlotIndex(r.state.clock)).toBe(1);
  const next = resolve(r.state, { ...climb, drillId: "fences" }, game.content);
  expect(next.events.find((e) => e.type === "training")?.payload.repeatsToday).toBe(1);
  expect(r.state.drillsToday["breath:counting_breaths"]).toBe(1);
});

it("checks each component for challenge independently", () => {
  const r = resolve(start(5), climb, game.content);
  expect(r.events.filter((e) => e.type === "training").map((e) => e.payload.steps)).toEqual([1, 2]);
});

it("refuses the whole session if either path is unavailable, dormant, held or under-tier", () => {
  const absent = start(),
    dormant = start(),
    held = start();
  delete absent.player.paths.breath;
  dormant.player.paths.breath!.status = "dormant";
  held.player.paths.breath = { pathId: "breath", tier: 2, steps: 75, status: "active" };
  for (const s of [absent, dormant, held, start(1)]) {
    const r = resolve(s, climb, game.content);
    expect(r.refusal).toBeTruthy();
    expect(r.state.player).toEqual(s.player);
    expect(r.state.rngCalls).toBe(0);
    expect(r.state.clock).toEqual(s.clock);
  }
});

it("rejects arbitrary chains, self-pairs and missing drills", () => {
  const raw = structuredClone(game.world.raw);
  const part = { pathId: "climbing", drillId: "fences" };
  for (const parts of [
    [part, part],
    [part, part, part],
    [part, { pathId: "breath", drillId: "fake" }],
  ]) {
    raw.paths.hybrids = [{ id: "bad", name: "Bad", parts }];
    expect(compileWorld(raw).errors).toContain("Invalid hybrid drill bad");
  }
});

it("stops a montage at the secondary threshold and charges a hard session once", () => {
  const s = start();
  s.player.achievements.push("steps_again");
  s.player.paths.breath = { pathId: "breath", status: "active", tier: 2, steps: 74 };
  const r = resolve(s, { ...climb, kind: "montage", slots: 7 }, game.content);
  expect(r.events.at(-1)?.payload.slotsUsed).toBe(1);
  expect(r.events.at(-1)?.payload.stopReason).toMatch(/bottleneck/);
  const hard = resolve(s, { ...climb, intensity: "hard" }, game.content);
  expect(hard.state.rngCalls).toBe(2);
  expect(hard.state.player.needs).toMatchObject({ physical: 41, mental: 41 });
});
