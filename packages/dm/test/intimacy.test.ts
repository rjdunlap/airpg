import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld, resolve, toSlotIndex, type GameState } from "@airpg/engine";
import { play, type Model, type Request } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const npcId = "tamsin_reed";

function couple(adult: boolean): GameState {
  let s = newGameFromWorld(game, { seed: 11 });
  s.schedule = [];
  s.clock.year = s.player.bornYear! + 20; // both have lived 18 full years
  s.player.flags.push("enrolled", "graduated");
  s = resolve(s, { kind: "visit", npcId, action: "talk" }, game.content).state;
  const b = s.bonds[npcId]!;
  b.stage = "confidant";
  b.deeds.push("a_verified_deed");
  b.axes = { familiarity: 100, trust: 100, respect: 100, affection: 100 };
  b.modifiers = [{ label: "Prior earned friendship", source: 0, at: toSlotIndex(s.clock), changes: { ...b.axes }, halfLife: 100000 }];
  b.lastContact = toSlotIndex(s.clock);
  b.romance = { stage: "dating", attraction: 80, since: toSlotIndex(s.clock) - 200, lastWeek: -1 };
  if (!adult) {
    s.clock.year = s.player.bornYear! + 16; // player 16, Tamsin 17
    s.player.flags = s.player.flags.filter(f => f !== "graduated");
  }
  return s;
}

function recorder(explicitAdult: boolean) {
  const seen: Request[] = [];
  const model: Model = async (r) => {
    seen.push(r);
    if (r.tool.name === "parse") return { intent: { kind: "visit", npcId, action: "date" }, observations: [] };
    if (r.tool.name === "narrate") return { prose: "Evening." };
    if (r.tool.name === "check") return { consistent: true };
    return {};
  };
  if (explicitAdult) model.explicitAdult = true;
  return { model, seen };
}

it("marks a date between adult partners as mature, explicit only with an adult provider", async () => {
  const s = couple(true);
  const explicit = recorder(true);
  await play(game, s, { text: "I take Tamsin out.", revision: s.revision }, explicit.model);
  const narrate = explicit.seen.find(r => r.tool.name === "narrate")!;
  expect(narrate.mature).toBe(true);
  expect(narrate.system).toMatch(/write it explicitly/);
  expect(explicit.seen.find(r => r.tool.name === "check")?.mature).toBe(true);
  expect(explicit.seen.find(r => r.tool.name === "parse")?.mature).toBeFalsy();

  const tame = recorder(false);
  await play(game, s, { text: "I take Tamsin out.", revision: s.revision }, tame.model);
  const fade = tame.seen.find(r => r.tool.name === "narrate")!;
  expect(fade.system).toMatch(/fade to black/);
  expect(fade.system).not.toMatch(/write it explicitly/);
});

it("lets a 16-year-old couple date but never marks it mature or explicit, even with an adult provider", async () => {
  const s = couple(false);
  const explicit = recorder(true);
  const turn = await play(game, s, { text: "I take Tamsin out.", revision: s.revision }, explicit.model);
  expect(turn.result.refusal).toBeUndefined();
  expect(turn.result.events.some(e => e.type === "rel.romance_visit")).toBe(true);
  expect(explicit.seen.some(r => r.mature)).toBe(false);
  expect(explicit.seen.some(r => /write it explicitly|fade to black/.test(r.system))).toBe(false);
  const narrate = explicit.seen.find(r => r.tool.name === "narrate")!;
  expect(narrate.system).toMatch(/Nothing sexual ever involves a character under 18/);
  expect(narrate.data).toMatch(/innocent only, nothing sexual/);
  expect(explicit.seen.find(r => r.tool.name === "check")!.system).toMatch(/sexualised description involving a character under 18/);
});

it("never marks a 17-and-18 couple mature", async () => {
  const s = couple(true);
  s.clock.year = s.player.bornYear! + 17; // player 17, Tamsin 18
  const explicit = recorder(true);
  await play(game, s, { text: "I take Tamsin out.", revision: s.revision }, explicit.model);
  expect(explicit.seen.some(r => r.mature)).toBe(false);
});
