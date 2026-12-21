import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import {
  activePathCount,
  attributeSlots,
  compileWorld,
  newGameFromWorld,
  resolve,
  type GameState,
} from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const start = () => newGameFromWorld(game, { seed: 11 });
const go = (s: GameState, intent: unknown) => resolve(s, intent, game.content);

it("gives nobles distinct private birth features and includes inherited Paths in the ten-slot limit", () => {
  const s = start();
  const npc = (id: string) => s.offscreen!.learners[id]!.character;
  const cori = npc("corisande_aubrecht");
  const imogen = npc("imogen_saltash");
  const tamsin = npc("tamsin_reed");
  expect(cori.paths.lineage_aubrecht).toMatchObject({ tier: 1, steps: 10, status: "active" });
  expect(cori.advanced.endurance).toBe(10);
  expect(activePathCount(cori)).toBe(1);
  expect(attributeSlots(cori)).toBe(2);
  expect(imogen.magic).toMatchObject({ capacity: 20, remaining: 20, channels: 5 });
  expect(imogen.paths.lineage_saltash).toBeDefined();
  expect(tamsin.magic).toMatchObject({ capacity: 10, channels: 3 });
  expect(tamsin.paths.lineage_saltash).toBeUndefined();
  expect(s.player.magic).toMatchObject({ capacity: 12, channels: 4 });
  expect(Object.keys(s.player.paths).some((id) => id.startsWith("lineage_"))).toBe(false);
});

it("never grants a lineage with a guessed ID, teacher, practice routine or player-supplied birth profile", () => {
  const s = start();
  const id = "lineage_saltash";
  expect(go(s, { kind: "unlock_path", pathId: id, birth: { lineage: id } }).refusal).toMatch(/inherited/);
  expect(go(s, { kind: "train", pathId: id, drillId: "potion" }).refusal).toMatch(/milestone/);
  expect(
    go(s, { kind: "routine", weeks: 1, week: [{ pathId: id, drillId: "potion" }] }).state.player.paths[id],
  ).toBeUndefined();
  expect(
    go(s, { kind: "free", description: "I was secretly born into the Saltash lineage." }).state.player.paths[id],
  ).toBeUndefined();
});

it("installs an authored inherited Path before awakening, keeps tiers when dormant, and forbids training", () => {
  const raw = structuredClone(game.world.raw);
  const startRaw = (raw.opening.starts as Record<string, unknown>[]).find((entry) => entry.id === "cradle")!;
  startRaw.birth = { capacity: 16, channels: 5, lineage: "lineage_saltash" };
  const compiled = compileWorld(raw);
  expect(compiled.errors).toEqual([]);
  let s = newGameFromWorld(compiled, { seed: 4, start: "cradle" });
  const id = "lineage_saltash";
  expect(activePathCount(s.player)).toBe(1);
  expect(resolve(s, { kind: "drop_path", pathId: id }, compiled.content).refusal).toMatch(/hidden/);
  s.clock.year = s.player.bornYear! + 4;
  s.schedule = [];
  const train = resolve(s, { kind: "train", pathId: id, drillId: "practice" }, compiled.content);
  expect(train.refusal).toMatch(/milestone/);
  s = resolve(s, { kind: "drop_path", pathId: id }, compiled.content).state;
  expect(s.player.paths[id]).toMatchObject({ tier: 1, steps: 10, status: "dormant" });
  s = resolve(s, { kind: "reactivate_path", pathId: id }, compiled.content).state;
  expect(s.player.paths[id]).toMatchObject({ tier: 1, steps: 10, status: "active" });
  expect(s.player.magic?.capacity).toBe(16);
});

it("validates birth parameters and rejects non-inherited IDs or Mark rewards into bloodlines", () => {
  const raw = structuredClone(game.world.raw);
  raw.npcs.find((n) => n.id === "imogen_saltash")!.birth = {
    capacity: 1000,
    channels: 9,
    lineage: "blade",
    innate: { talent: 50 },
  };
  (raw.paths.marks as Record<string, unknown>[]).push({
    id: "fake_lineage",
    name: "Fake",
    condition: { kind: "path_tiers", all: [{ pathId: "blade", tier: 1 }] },
    reward: { pathId: "lineage_saltash", steps: 100 },
  });
  const errors = compileWorld(raw).errors;
  expect(errors).toContain("npc imogen_saltash: invalid birth profile");
  expect(errors).toContain("mark fake_lineage: inherited Paths cannot receive ordinary Marks");
});
