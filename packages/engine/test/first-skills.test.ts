import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { migrateSave, newGameFromWorld, resolve, toSlotIndex, type GameState } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const start = () => newGameFromWorld(game, { seed: 7 });
const earth = start().player.paths; // what everyone remembers from Earth
const go = (s: GameState, intent: unknown) => resolve(s, intent, game.content);
const waiting = (pathId: string) => ({ pathId, steps: 0, tier: 0, status: "dormant" });

describe("finding the first skills", () => {
  it("finds Speech by talking and Walking by moving, both dormant", () => {
    const talked = go(start(), { kind: "visit", npcId: "bryn_fenwick", action: "talk" });
    expect(talked.state.player.paths).toEqual({ ...earth, speech: waiting("speech") });
    const walked = go(talked.state, { kind: "free", description: "I walk to the hearth.", uses: ["footing"] });
    expect(walked.state.player.paths.footing).toEqual(waiting("footing"));
    expect(walked.events.filter((e) => e.type === "path_unlocked").map((e) => e.payload)).toEqual([{ pathId: "footing", name: "Path of Walking", status: "dormant" }]);
  });

  it("finds one at a time, and only skills marked for it", () => {
    const both = go(start(), { kind: "free", description: "I climb down, calling for Mam.", uses: ["climbing", "speech"] });
    expect(both.state.player.paths).toEqual({ ...earth, climbing: waiting("climbing") });
    const cheat = go(start(), { kind: "free", description: "I am a mage.", uses: ["circles", "blade", "breath", "constructor", "hourglass"] });
    expect(cheat.state.player.paths).toEqual(earth);
    expect(go(start(), { kind: "free", description: "I look around." }).state.player.paths).toEqual(earth);
  });

  it("finds the skill that matches what the child did", () => {
    for (const [activity, id] of [["climbing", "climbing"], ["running", "running"], ["walking", "footing"], ["talking", "speech"]] as const) {
      expect(go(start(), { kind: "practice", activity }).state.player.paths).toEqual({ ...earth, [id]: waiting(id) });
      expect(go(start(), { kind: "free", description: "I do it.", uses: [id] }).state.player.paths).toEqual({ ...earth, [id]: waiting(id) });
    }
  });

  it("has found Walking and Speech by the end of the first day, whatever the player does", () => {
    let s = start();
    for (let i = 0; i < 3; i++) s = go(s, { kind: "rest" }).state;
    expect(s.player.paths).toEqual({ ...earth, footing: waiting("footing"), speech: waiting("speech") });
  });

  it("earns nothing until the player makes the skill active, which takes no time", () => {
    const train = { kind: "practice", activity: "walking" };
    let s = go(start(), train).state;
    expect(s.player.paths).toEqual({ ...earth, footing: waiting("footing") });
    expect(s.practice).toEqual({}); // finding it is not a training session
    expect(go(s, train).refusal).toMatch(/Make it active first/);
    const active = go(s, { kind: "reactivate_path", pathId: "footing" }).state;
    expect(toSlotIndex(active.clock)).toBe(toSlotIndex(s.clock));
    expect(go(active, train).state.player.paths.footing!.steps).toBeGreaterThan(0);
  });

  it("puts a skill the player plans to train for weeks straight into a slot", () => {
    const s = go(start(), { kind: "skip", focus: ["walking"], weeks: 1 }).state;
    expect(s.player.paths.footing).toMatchObject({ status: "active" });
    expect(s.player.paths.footing!.steps).toBeGreaterThan(0);
    expect(s.player.paths.speech).toEqual(waiting("speech"));
  });
});

describe("spoken and written language", () => {
  it("opens Letters only once the child can speak a little, from the first shapes", () => {
    const reading = { kind: "practice", activity: "reading" };
    const s = start();
    expect(go(s, reading).refusal).toBeTruthy();
    s.player.paths.speech = { pathId: "speech", steps: 25, tier: 2, status: "active" };
    const r = go(s, reading);
    expect(r.refusal).toBeUndefined();
    expect(r.state.player.paths.letters).toMatchObject({ status: "active", tier: 0 });
    expect(r.state.player.paths.letters!.steps).toBeGreaterThan(0);
  });
});

describe("saves from before the split", () => {
  const old = (tier: number, steps: number): GameState => {
    const s = start();
    s.ruleset = "bellreach@11";
    s.player.paths = { footing: { pathId: "footing", steps: 30, tier: 2, status: "active" }, letters: { pathId: "letters", steps, tier, status: "active" } };
    const day = { days: 3, yearDays: 3, streak: 1, lastDay: 2 };
    s.practice = { letters: { ...day }, "letters:listening": { ...day }, "letters:slate@morning": { ...day }, "letters:conversation": { ...day } };
    return s;
  };

  it("turns early Letters into Speech and keeps the progress", () => {
    const before = old(2, 40);
    before.player.paths.everyday_talking = { pathId: "everyday_talking", steps: 4, tier: 0, status: "active" };
    before.creations = [{ id: "work_0", title: "cards", purpose: "tool", pathId: "letters" }] as GameState["creations"];
    const copy = structuredClone(before);
    const s = migrateSave(before, game);
    expect(before).toEqual(copy);
    expect(s.ruleset).toBe("bellreach@14");
    expect(s.player.paths).toEqual({ ...earth, footing: before.player.paths.footing, speech: { pathId: "speech", steps: 40, tier: 2, status: "active" } });
    expect(Object.keys(s.practice).sort()).toEqual(["speech", "speech:conversation", "speech:listening"]);
    expect(s.creations![0]!.pathId).toBe("speech");
    expect(go(s, { kind: "practice", activity: "talking" }).refusal).toBeUndefined();
    expect(migrateSave(s, game)).toBe(s);
  });

  it("keeps Letters too for someone who had learned to read", () => {
    const s = migrateSave(old(5, 260), game);
    expect(s.player.paths.speech).toMatchObject({ tier: 5, steps: 260 });
    expect(s.player.paths.letters).toMatchObject({ tier: 5, steps: 260 });
    expect(Object.keys(s.practice).sort()).toEqual(["letters", "letters:slate@morning", "speech", "speech:conversation", "speech:listening"]);
  });
});

describe("saves from before everyone shared the same Earth subjects", () => {
  it("adds the subjects, drops the old bonus and keeps what was earned", () => {
    const before = start();
    before.ruleset = "bellreach@13";
    before.player.achievements = ["knack:watcher", "iron_routine"];
    before.player.paths = {
      observation: { pathId: "observation", steps: 10000, tier: 10, status: "dormant" },
      numeracy: { pathId: "numeracy", steps: 30, tier: 2, status: "active" },
      letters: { pathId: "letters", steps: 30, tier: 2, status: "active" },
    };
    const s = migrateSave(before, game);
    expect(s.ruleset).toBe("bellreach@14");
    expect(s.player.achievements).toEqual(["iron_routine"]);
    expect(s.player.paths).toEqual({ ...earth, numeracy: { ...earth.numeracy!, status: "active" }, observation: before.player.paths.observation, letters: before.player.paths.letters });
    expect(migrateSave(s, game)).toBe(s);
  });
});
