import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { tickRelationships } from "../src/relationships.js";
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
  // Only the family bonds seeded at the start exist; nobody was courted.
  expect(Object.keys(s.bonds).sort()).toEqual(["bryn_fenwick", "hesper_fenwick", "oswin_fenwick"]);
  expect(Object.values(s.bonds).every((b) => !b.romance)).toBe(true);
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

function adultFriends() {
  let s = start();
  s.schedule = [];
  s.clock.year = s.player.bornYear! + 19;
  s.player.flags.push("enrolled", "graduated");
  for (const id of [npcId, "imogen_saltash", "corisande_aubrecht"]) {
    s = visit(s, "talk", id).state;
    const b = s.bonds[id]!;
    b.stage = "confidant";
    b.deeds.push("a_verified_deed");
    b.axes = { familiarity: 100, trust: 100, respect: 100, affection: 100 };
    b.modifiers = [
      {
        label: "Prior earned friendship",
        source: 0,
        at: toSlotIndex(s.clock),
        changes: { ...b.axes },
        halfLife: 100000,
      },
    ];
    b.lastContact = toSlotIndex(s.clock);
  }
  return s;
}

it("allows concurrent partnerships after distinct informed agreements, with the same per-person pacing", () => {
  let s = adultFriends();
  const now = toSlotIndex(s.clock);
  s.bonds[npcId]!.romance = { stage: "partner", attraction: 90, since: now - 100, lastWeek: -1 };
  s.bonds.imogen_saltash!.romance = { stage: "interested", attraction: 50, since: now - 100, lastWeek: -1 };
  expect(visit(s, "date", "imogen_saltash").refusal).toMatch(/Every companion/);
  s = visit(s, "discuss_partners", "imogen_saltash").state;
  expect(s.bonds.imogen_saltash!.romance?.nonexclusive?.disclosedPartners).toEqual([npcId]);
  expect(visit(s, "date", "imogen_saltash").refusal).toMatch(/Every companion/);
  s = visit(s, "discuss_partners", npcId).state;
  expect(s.bonds[npcId]!.romance?.nonexclusive?.disclosedPartners).toEqual([]);
  s = visit(s, "date", "imogen_saltash").state;
  expect(s.bonds.imogen_saltash!.romance?.stage).toBe("courting");
  // No automatic awareness of a new relationship. A later conversation updates their shared understanding.
  expect(s.bonds[npcId]!.romance?.nonexclusive?.disclosedPartners).toEqual([]);
  s = visit(s, "discuss_partners", npcId).state;
  expect(s.bonds[npcId]!.romance?.nonexclusive?.disclosedPartners).toEqual(["imogen_saltash"]);
  expect(visit(s, "discuss_partners", npcId).refusal).toMatch(/already discussed/);
  const nextWeek = () => {
    s.clock = advance(s.clock, 21).clock;
  };
  for (let i = 0; i < 3; i++) {
    nextWeek();
    s = visit(s, "date", "imogen_saltash").state;
    s = visit(s, "date", npcId).state;
  }
  nextWeek();
  s = visit(s, "confess", "imogen_saltash").state;
  for (let i = 0; i < 4; i++) {
    nextWeek();
    s = visit(s, "date", "imogen_saltash").state;
  }
  nextWeek();
  s = visit(s, "commit", "imogen_saltash").state;
  expect(s.bonds[npcId]!.romance?.stage).toBe("partner");
  expect(s.bonds.imogen_saltash!.romance?.stage).toBe("partner");
  expect(relationshipWindow(game.world, s).find((row) => row.npcId === npcId)?.arrangement?.kind).toBe("nonexclusive");
  s = visit(s, "end_romance", "imogen_saltash").state;
  expect(s.bonds.imogen_saltash!.romance?.nonexclusive).toBeUndefined();
  expect(s.bonds[npcId]!.romance?.stage).toBe("partner");
  expect(s.bonds[npcId]!.romance?.nonexclusive).toBeDefined();
});

it("honors exclusive and conditional boundaries, and never creates an agreement for an ineligible pair", () => {
  let s = adultFriends();
  const now = toSlotIndex(s.clock);
  s.bonds.corisande_aubrecht!.romance = { stage: "dating", attraction: 75, since: now - 100, lastWeek: -1 };
  expect(visit(s, "discuss_partners", "corisande_aubrecht").refusal).toMatch(/exclusive/);
  expect(s.bonds.corisande_aubrecht!.romance?.nonexclusive).toBeUndefined();
  s.bonds[npcId]!.stage = "friend";
  s.bonds[npcId]!.axes.trust = 45;
  expect(visit(s, "discuss_partners").refusal).toMatch(/more trust/);
  s = visit(s, "discuss_partners", "imogen_saltash").state;
  expect(visit(s, "court", "imogen_saltash").refusal).toMatch(/Every companion/);
  expect(visit(s, "discuss_partners", "instructor_varen").refusal).toBeTruthy();
  expect(visit(start(), "discuss_partners").refusal).toBeTruthy();
  const younger = adultFriends();
  younger.clock.year = younger.player.bornYear! + 14;
  expect(visit(younger, "discuss_partners", "imogen_saltash").refusal).toBeTruthy();
  expect(younger.bonds.imogen_saltash!.romance).toBeUndefined();
});

it("withdraws consent if trust is lost even before courtship begins", () => {
  let s = adultFriends();
  s = visit(s, "discuss_partners", "imogen_saltash").state;
  const bond = s.bonds.imogen_saltash!;
  expect(bond.romance?.nonexclusive).toBeDefined();
  bond.axes.trust = 0;
  bond.modifiers = [];
  tickRelationships(s, () => {});
  expect(bond.romance?.nonexclusive).toBeUndefined();
  expect(bond.romance?.cooldownUntil).toBeGreaterThan(toSlotIndex(s.clock));
  expect(visit(s, "discuss_partners", "imogen_saltash").refusal).toMatch(/space/);
});
