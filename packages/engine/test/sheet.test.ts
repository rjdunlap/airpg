import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { newGameFromWorld, personalizeWorld, playerSheet, resolve } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));

it("lays out the player's Tally from engine state only", () => {
  let s = newGameFromWorld(game, { seed: 1, name: "Wren Ashby", knack: "maker" });
  const t = playerSheet(game.world, game.content, s);
  expect(t.name).toBe("Wren Ashby");
  expect(t.age).toBe(4);
  expect(t.tallyAwake).toBe(true);
  expect(t.stats.map((x) => x.label)).toEqual(["Body", "Mana", "Mind", "Spirit", "Presence"]);
  expect(t.stats.find((x) => x.id === "mind")!.value).toBe(s.player.stats.mind);
  expect(t.effort).toEqual({ current: s.player.effort, max: 4 });
  const footing = t.paths.find((p) => p.id === "footing")!;
  expect(footing.tier).toBe(1);
  expect(footing.steps).toBe(s.player.paths.footing!.steps);
  expect(footing.nextAt).toBeGreaterThan(footing.steps);
  expect(footing.progress).toBeGreaterThanOrEqual(0);
  expect(footing.progress).toBeLessThanOrEqual(1);
  // People appear only once there's a bond, and only if met.
  expect(t.people).toEqual([]);
  s = resolve(s, { kind: "visit", npcId: "bryn_fenwick", action: "talk" }, game.content).state;
  const named = playerSheet(personalizeWorld(game, s.player).world, game.content, s);
  expect(named.people.map((p) => p.name)).toEqual(["Bryn Ashby"]);
  expect(JSON.stringify(named)).not.toMatch(/axes|trust|affection|secret/);
});

it("shows only the basics before the Tally wakes", () => {
  const s = newGameFromWorld(game, { seed: 1, start: "cradle" });
  const t = playerSheet(game.world, game.content, s);
  expect(t.tallyAwake).toBe(false);
  expect(t.stats).toEqual([]);
  expect(t.paths).toEqual([]);
});
