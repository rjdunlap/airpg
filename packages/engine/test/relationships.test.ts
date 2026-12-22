import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { isFamily, newGameFromWorld, resolve, toSlotIndex, type Visit } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const npcId = "tamsin_reed";
const talk = { type: "evidence", npcId, kind: "compliment", topics: ["horses"] };

function fixture() {
  let s = newGameFromWorld(game, { seed: 7 });
  s.schedule = [];
  const go = (intent: unknown, proposals: unknown[] = []) => {
    const r = resolve(s, intent, game.content, { proposals });
    s = r.state;
    return r;
  };
  return {
    go,
    state: () => s,
    bond: () => s.bonds[npcId]!,
    visit: (action: Visit, evidence = [talk]) => go({ kind: "visit", npcId, action }, evidence),
    wait: (n: number) => {
      for (let i = 0; i < n; i++) go({ kind: "rest" });
    },
  };
}

it("prices one observation per visit and ignores forged deeds, distant NPCs and stale retries", () => {
  const a = fixture(),
    b = fixture();
  const before = a.state();
  a.visit("talk", [talk, talk, { ...talk, kind: "insult" }]);
  b.visit("talk");
  expect(a.state()).toEqual(b.state());
  expect(Object.keys(before.bonds).every((id) => isFamily(game.world.npcs[id]))).toBe(true);
  expect(a.bond().axes.affection).toBe(6);
  expect(() =>
    resolve(a.state(), { kind: "visit", npcId, action: "talk" }, game.content, { expectedRevision: 0 }),
  ).toThrow(/Stale/);
  expect(a.go({ kind: "visit", npcId: "oriel_dask", action: "talk" }).refusal).toBeTruthy();
  expect(a.go({ kind: "visit", npcId, action: "deed" }).state.bonds).toEqual(b.state().bonds);
  expect(a.bond()).not.toHaveProperty("attraction");
});

it("rotating talk cannot buy friendship and maintenance gives no credit", () => {
  const f = fixture();
  for (let i = 0; i < 70; i++) {
    f.visit("talk", [{ ...talk, kind: i % 2 ? "joke" : "compliment" }]);
    expect(f.bond().axes.trust).toBeLessThanOrEqual(20);
    expect(f.bond().axes.affection).toBeLessThanOrEqual(30);
  }
  expect(f.bond().stage).not.toBe("friend");
  const count = f.bond().modifiers.length;
  f.visit("maintain");
  expect(f.bond().modifiers.length).toBe(count);
  const { stage, axes } = f.bond();
  f.go({ kind: "routine", weeks: 12, week: ["rest"] });
  expect(f.bond().stage).toBe(stage);
  expect(f.bond().axes).toEqual(axes); // twelve weeks apart costs nothing
});

it("breaks exactly once on the deadline, including during a routine", () => {
  const a = fixture(),
    b = fixture();
  for (const f of [a, b]) f.visit("promise");
  a.wait(19);
  expect(a.bond().promise).toBeDefined();
  a.wait(2);
  b.go({ kind: "routine", weeks: 1, week: ["rest"] });
  expect(a.bond().axes).toEqual(b.bond().axes);
  expect(
    b
      .state()
      .log.filter((e) => e.type === "rel.promise_broken")
      .map((e) => toSlotIndex(e.at)),
  ).toEqual([21]);
  expect(b.bond().axes.trust).toBeLessThan(0);
});

it("requires elapsed weeks, a real shift and authored scenes, then permits betrayal and repair", () => {
  const f = fixture();
  f.state().clock.year = 12;
  f.state().player.flags.push("enrolled");
  function week() {
    // Promises and talks take minutes, so the rests fill the rest of the 21-slot week.
    f.visit("promise");
    f.wait(3);
    f.visit("talk");
    f.wait(18);
  }
  for (let i = 0; i < 3; i++) week();
  expect(f.bond().stage).not.toBe("friend");
  expect(f.visit("help").refusal).toBeUndefined();
  expect(f.visit("help").refusal).toBeTruthy();
  f.wait(20);
  for (let i = 4; i < 12; i++) week();
  expect(f.bond().stage).not.toBe("confidant");
  for (let i = 0; i < 6; i++) week();
  expect(f.bond().stage).toBe("confidant");
  expect(f.bond().beats).toEqual(["tamsin_1", "tamsin_2", "tamsin_3", "tamsin_4"]);
  f.visit("promise");
  f.wait(21); // the promise itself takes minutes, so the deadline is a full 21 slots away
  expect(f.bond().stage).toBe("close_friend");
  for (let i = 0; i < 6; i++) week();
  expect(f.bond().stage).toBe("confidant");
  expect(f.bond().beats).toHaveLength(4);
});

it("never turns a kindness into dislike, however long the absence, while hurts still fade", () => {
  let s = newGameFromWorld(game, { seed: 7 });
  const go = (intent: unknown) => { s = resolve(s, intent, game.content).state; };
  while (s.pending !== "spring_census_1188") go({ kind: "routine", weeks: 1, week: ["rest"] });
  go({ kind: "attend", choice: "tell_ilse" });
  const after = { ...s.bonds.sister_ilse!.axes };
  s.schedule = [];
  delete s.pending;
  go({ kind: "routine", weeks: 12, week: ["rest"] });
  go({ kind: "routine", weeks: 12, week: ["rest"] });
  expect(s.bonds.sister_ilse!.axes).toEqual(after);
  expect(after.affection).toBe(0);

  const f = fixture();
  f.visit("promise");
  f.wait(21);
  const hurt = f.bond().axes.trust;
  expect(hurt).toBeLessThan(0);
  for (let i = 0; i < 3; i++) f.go({ kind: "routine", weeks: 12, week: ["rest"] });
  expect(f.bond().axes.trust).toBeGreaterThan(hurt);
});
