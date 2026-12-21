import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { clockYearOf, compileWorld, newGameFromWorld, npcCompany, resolve, toSlotIndex, type GameState } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const a = "tamsin_reed";
const b = "finn_torran";

function start(year = 1203) {
  const s = newGameFromWorld(game, { seed: 7 });
  s.clock.year = clockYearOf(game.world, year);
  s.schedule = [];
  s.player.flags.push("enrolled");
  if (year >= 1202) s.player.flags.push("graduated");
  return s;
}

function pairOnly() {
  const fixture = { ...game.content, world: { ...game.world, npcs: structuredClone(game.world.npcs) } };
  for (const npc of Object.values(fixture.world!.npcs)) {
    npc.leisure_with = npc.id === a ? [b] : npc.id === b ? [a] : [];
  }
  return fixture;
}

const rest = (s: GameState, weeks: number, content = game.content) =>
  resolve(s, { kind: "routine", week: ["rest"], weeks }, content).state;

it("builds friendships through shared time during the academy and only lets adult peers pursue romance after graduation", () => {
  const content = pairOnly();
  let s = rest(start(1200), 12, content);
  expect(npcCompany(s, a)[0]).toMatchObject({ meetings: 12, rapport: 48 });
  expect(npcCompany(s, a)[0]).not.toHaveProperty("romance");
  s = rest(rest(start(1201), 12, content), 12, content);
  expect(npcCompany(s, a)[0]).not.toHaveProperty("romance"); // Both are 18, but Thornwall has not graduated.
  s = start();
  for (let i = 0; i < 4; i++) s = rest(s, 12, content);
  expect(npcCompany(s, a)[0]).toMatchObject({ people: [b, a], romance: { stage: "partner" } });
  expect(s.bonds[a]).toBeUndefined();

  s = resolve(s, { kind: "visit", npcId: a, action: "talk" }, content).state;
  const refused = resolve(s, { kind: "visit", npcId: a, action: "court" }, content);
  expect(refused.refusal).toMatch(/commitment/);
  expect(refused.state.bonds[a]?.romance).toBeUndefined();
});

it("uses the real leisure shift, respects player contact and physical schedules, and replays deterministically", () => {
  const content = pairOnly();
  const s = start();
  s.clock.day = 3;
  s.clock.slot = 2;
  const visited = resolve(s, { kind: "visit", npcId: a, action: "talk" }, content).state;
  expect(npcCompany(visited, a)).toEqual([]);
  const manual = resolve(s, { kind: "rest" }, content).state;
  expect(npcCompany(manual, a)[0]?.meetings).toBe(1);
  let week = manual;
  for (let i = 0; i < 20; i++) week = resolve(week, { kind: "rest" }, content).state;
  expect(week.offscreen?.npcBonds).toEqual(rest(s, 1, content).offscreen?.npcBonds);
  expect(week.rngCalls).toBe(s.rngCalls);
  content.world!.npcs[b]!.moves = [{ year: 1203, home: "kaer_dun" }];
  expect(npcCompany(rest(s, 1, content), a)).toEqual([]);
});

it("does not initiate a competing offscreen romance while a player partnership is active", () => {
  const content = pairOnly();
  let s = resolve(start(), { kind: "visit", npcId: a, action: "talk" }, content).state;
  const now = toSlotIndex(s.clock);
  const bond = s.bonds[a]!;
  bond.axes = { familiarity: 100, trust: 100, affection: 100, respect: 100 };
  bond.modifiers = [{ label: "Earned friendship", source: 0, at: now, changes: { ...bond.axes }, halfLife: 100000 }];
  bond.romance = { stage: "partner", attraction: 90, since: now - 100, lastWeek: -1 };
  bond.stage = "confidant";
  for (let i = 0; i < 4; i++) s = rest(s, 12, content);
  expect(npcCompany(s, a)[0]).toMatchObject({ rapport: 100 });
  expect(npcCompany(s, a)[0]).not.toHaveProperty("romance");
  expect(s.bonds[a]?.romance?.stage).toBe("partner");
});

it("develops relationships in the actual canon roster and keeps each partner's company consistent", () => {
  let s = start();
  for (let i = 0; i < 4; i++) s = rest(s, 12);
  const pairs = Object.values(s.offscreen?.npcBonds ?? {});
  const partners = pairs.filter((pair) => pair.romance?.stage === "partner");
  expect(partners.length).toBeGreaterThan(0);
  const people = partners.flatMap((pair) => pair.people);
  expect(new Set(people).size).toBe(people.length);
  for (const pair of partners) {
    const [first, second] = pair.people;
    expect(game.world.npcs[first]?.adult_interests).toContain(second);
    expect(game.world.npcs[second]?.adult_interests).toContain(first);
    expect(npcCompany(s, first)).toContainEqual(pair);
    expect(npcCompany(s, second)).toContainEqual(pair);
  }
});

it("validates authored contacts and fails closed for younger, unknown-age and staff interests", () => {
  const raw = structuredClone(game.world.raw);
  const sheet = raw.npcs.find((npc) => npc.id === a)!;
  sheet.adult_interests = ["instructor_varen", "nobody"];
  expect(compileWorld(raw).errors.join(" ")).toMatch(/invalid adult_interests/);
  const content = pairOnly();
  for (const born of [1187, undefined]) {
    content.world!.npcs[b]!.born = born;
    const s = rest(rest(start(), 12, content), 12, content);
    expect(npcCompany(s, a).every((bond) => !bond.romance)).toBe(true);
  }
  content.world!.npcs[b]!.born = 1183;
  content.world!.npcs[b]!.factions = ["thornwall_faculty"];
  const staff = rest(rest(start(), 12, content), 12, content);
  expect(npcCompany(staff, a).every((bond) => !bond.romance)).toBe(true);
});
