import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import {
  advance,
  bondCallbacks,
  newGameFromWorld,
  relationshipWindow,
  resolve,
  toSlotIndex,
  type GameState,
} from "../src/index.js";
const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const npcId = "tamsin_reed";
const talk = { kind: "visit", npcId, action: "talk" };
const start = () => newGameFromWorld(game, { seed: 11 });
const go = (s: GameState, intent: unknown) => resolve(s, intent, game.content);
const visit = (s: GameState, action: string, id = npcId) => go(s, { kind: "visit", npcId: id, action });
it("fails closed until graduation and both birthdays, and excludes staff and family", () => {
  let s = start();
  expect(visit(s, "court").refusal).toBeTruthy();
  expect(s.bonds[npcId]).toBeUndefined();
  s.clock.year = s.player.bornYear! + 18;
  s.player.flags.push("enrolled");
  expect(visit(s, "court").refusal).toBeTruthy();
  s.player.flags.push("graduated");
  expect(visit(s, "court", "imogen_saltash").refusal).toBeTruthy();
  expect(visit(s, "court", "instructor_varen").refusal).toBeTruthy();
  expect(visit(s, "court", "bryn_fenwick").refusal).toBeTruthy();
  expect(s.bonds).toEqual({});
});
it("requires earned friendship and sustained adult courtship before a committed relationship", () => {
  let s = go(start(), talk).state;
  s.schedule = [];
  s.clock.year = s.player.bornYear! + 18;
  s.player.flags.push("enrolled", "graduated");
  expect(visit(s, "court").refusal).toMatch(/friendship/);
  const b = s.bonds[npcId]!;
  b.stage = "confidant";
  b.deeds.push("keep_scholarship");
  // Stable high prior friendship from a controlled fixture.
  b.axes = { familiarity: 100, trust: 100, respect: 100, affection: 100 };
  b.modifiers = [
    {
      label: "Helped with keep_scholarship",
      source: 0,
      at: toSlotIndex(s.clock),
      changes: { ...b.axes },
      halfLife: 100000,
    },
  ];
  b.lastContact = toSlotIndex(s.clock);
  const nextWeek = () => {
    s.clock = advance(s.clock, 21).clock;
  };
  expect(bondCallbacks(s, npcId)[0]?.label).toMatch(/keep_scholarship/);
  s = visit(s, "court").state;
  expect(relationshipWindow(game.world, s)[0]).not.toHaveProperty("romance");
  expect(visit(s, "court").refusal).toMatch(/week/);
  for (let i = 1; i < 9; i++) {
    nextWeek();
    s = visit(s, "court").state;
  }
  expect(s.bonds[npcId]?.romance).toMatchObject({ stage: "interested", attraction: 50 });
  nextWeek();
  s = visit(s, "date").state;
  expect(s.bonds[npcId]?.romance?.stage).toBe("courting");
  expect(visit(s, "confess").refusal).toBeTruthy();
  for (let i = 0; i < 3; i++) {
    nextWeek();
    s = visit(s, "date").state;
  }
  nextWeek();
  s = visit(s, "confess").state;
  expect(s.bonds[npcId]?.romance?.stage).toBe("dating");
  expect(visit(s, "commit").refusal).toBeTruthy();
  for (let i = 0; i < 4; i++) {
    nextWeek();
    s = visit(s, "date").state;
  }
  nextWeek();
  s = visit(s, "commit").state;
  expect(s.bonds[npcId]?.romance?.stage).toBe("partner");
  s = visit(s, "end_romance").state;
  expect(s.bonds[npcId]?.romance?.stage).toBe("none");
  expect(visit(s, "court").refusal).toMatch(/space/);
});
it("has nineteen tracked original people and eight supporting figures", () => {
  expect(Object.keys(game.world.npcs)).toHaveLength(19);
  expect(Object.keys(game.world.minorNpcs)).toHaveLength(8);
  expect(start().offscreen?.learners.maren_wick).toBeDefined();
  expect(game.world.npcs.elsbeth_renn?.wants).toBeDefined();
});
