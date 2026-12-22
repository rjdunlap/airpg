import { settled } from "./settled.js";
import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { activePathCount, compileWorld, newGameFromWorld, resolve } from "../src/index.js";
const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const start = () => settled(newGameFromWorld(game, { seed: 11 }));
it("tracks individual practice without consuming the player's rolls or changing with batching", () => {
  const s = start();
  let manual = s;
  for (let i = 0; i < 21; i++) manual = resolve(manual, { kind: "rest" }, game.content).state;
  const batched = resolve(s, { kind: "routine", week: ["rest"], weeks: 1 }, game.content).state;
  expect(manual.offscreen!.learners).toEqual(batched.offscreen!.learners);
  expect(manual.rngCalls).toBe(0);
  expect({ ...manual.player, needs: undefined }).toEqual({ ...s.player, needs: undefined });
  expect(manual.offscreen!.learners.maud_tenney!.character.paths.everyday_brewing!.steps).toBeGreaterThan(800);
  expect(manual.offscreen!.learners.imogen_saltash!.calls).toBe(0);
  expect(manual.offscreen!.learners.corisande_aubrecht!.calls).toBeGreaterThan(0);
});
it("graduates independent specialists even when the player never trains", () => {
  let s = start();
  const until = (year: number) => {
    for (let i = 0; i < 300 && s.clock.year < year; i++)
      s = resolve(
        s,
        s.pending ? { kind: "attend" } : { kind: "routine", week: ["rest"], weeks: 12 },
        game.content,
      ).state;
    expect(s.clock.year).toBe(year);
    return s.offscreen!.learners;
  };
  const first = until(12);
  expect(first.tamsin_reed!.character.paths.blade!.tier).toBe(5);
  expect(first.imogen_saltash!.character.paths.circles!.tier).toBe(5);
  expect(first.aveline_marsh!.character.paths.wards!.tier).toBe(2);
  const last = until(15);
  for (const [id, path] of [
    ["tamsin_reed", "blade"],
    ["corisande_aubrecht", "blade"],
    ["imogen_saltash", "circles"],
  ] as const) {
    const c = last[id]!.character;
    expect(c.examsPassed).toContain(path + "_midterm");
    expect(c.paths[path]!.tier).toBeGreaterThanOrEqual(6);
    expect(activePathCount(c)).toBeLessThanOrEqual(10);
    expect(c.classPath?.classId).toBe(path === "blade" ? "class_marchguard" : "class_circlewright");
    expect(c.classPath!.steps).toBeGreaterThan(0);
  }
  for (const id of ["aveline_marsh", "rhodri_iskarsson"]) {
    const c = last[id]!.character;
    expect(c.mentorApprovals).toContain("sister_ilse:wards");
    expect(c.paths.wards!.tier).toBeGreaterThanOrEqual(3);
    expect(c.skillSeeds).toBeGreaterThan(0);
    expect(c.seeds).toContainEqual({ pathId: "wards", grade: "minor" });
  }
  expect(last.imogen_saltash!.character.magic?.spells.spell_lantern?.study).toBe(3);
  expect(last.imogen_saltash!.character.economy?.items.elixir_rite_saltash_2).toBe(0); // bought, mixed and attempted, but success is not guaranteed
  expect(last.corisande_aubrecht!.character.paths.lineage_aubrecht?.tier).toBeGreaterThanOrEqual(2);
  expect(last.imogen_saltash!.character.economy?.merits).toBeGreaterThanOrEqual(0);
  expect(last.bryn_fenwick!.character.paths.spearwork?.tier).toBeGreaterThan(0);
  expect(s.player.paths.blade).toBeUndefined();
});
it("rejects fabricated plans and child starting mastery", () => {
  const raw = structuredClone(game.world.raw);
  raw.npcs.find((n) => n.id === "tamsin_reed")!.training = { paths: ["blade", "fake"], prior: { blade: 9 } };
  expect(compileWorld(raw).errors).toEqual(
    expect.arrayContaining(["npc tamsin_reed: invalid training plan", "npc tamsin_reed: invalid prior training blade"]),
  );
});
