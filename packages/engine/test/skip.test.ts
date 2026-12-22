import { settled } from "./settled.js";
import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { newGameFromWorld, resolve, toSlotIndex, type GameState } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const start = () => { const s = settled(newGameFromWorld(game, { seed: 5 })); s.player.needs = { hunger: 0, physical: 0, mental: 0 }; return s; };
const go = (s: GameState, intent: unknown) => resolve(s, intent, game.content);
const summary = (r: ReturnType<typeof go>) => r.events.find((e) => e.type === "time_skipped")!.payload as { days: number; sessions: Record<string, number>; interrupted?: string };

describe("optional time skips", () => {
  it("skips a week, puts the first choice first and ends on a morning", () => {
    let s = go(start(), { kind: "free", description: "look around", minutes: 90 }).state;
    const r = go(s, { kind: "skip", focus: ["footing", "walking", "singing"], weeks: 1 });
    expect(r.refusal).toBeUndefined();
    // Both names mean Walking, so it counts once.
    const { sessions, days } = summary(r);
    expect(Object.keys(sessions).sort()).toEqual(["everyday_singing", "footing"]);
    expect(sessions.footing).toBeGreaterThan(sessions.everyday_singing!);
    expect(days).toBe(7);
    expect(r.state.clock).toMatchObject({ week: 2, day: 0, slot: 0 });
    expect(r.state.clock.minute).toBeUndefined();
    expect(r.state.player.paths.everyday_singing!.steps).toBeGreaterThan(0);
  });

  it("ends on a morning when started in the evening", () => {
    let s = start();
    s = go(go(s, { kind: "rest" }).state, { kind: "rest" }).state;
    expect(s.clock.slot).toBe(2);
    expect(go(s, { kind: "skip", focus: [], weeks: 1 }).state.clock.slot).toBe(0);
  });

  it("trains nothing when the player just wants to live", () => {
    const s = start();
    const r = go(s, { kind: "skip", focus: [], weeks: 1 });
    expect(summary(r).sessions).toEqual({});
    expect(r.state.player.paths).toEqual(s.player.paths);
  });

  it("stops at the next scene and can't skip past it", () => {
    const r = go(start(), { kind: "skip", focus: ["speech"], weeks: 0 });
    expect(r.state.pending).toBe("spring_census_1188");
    expect(summary(r).interrupted).toBe("The Spring Census");
    const again = go(r.state, { kind: "skip", focus: ["speech"], weeks: 1 });
    expect(again.refusal).toMatch(/happening now/);
    expect(toSlotIndex(again.state.clock)).toBe(toSlotIndex(r.state.clock));
  });

  it("refuses skills that aren't open, without spending time or naming them", () => {
    for (const focus of [["blade"], ["swordsmanship"], ["hourglass"], ["become a god"], ["__proto__"], ["constructor"]]) {
      const s = start();
      const r = go(s, { kind: "skip", focus, weeks: 4 });
      expect(r.refusal, focus[0]).toMatch(/can't/);
      expect(r.refusal).not.toMatch(/Swordsmanship|Hourglass|years old/);
      expect(r.state.clock).toEqual(s.clock);
      expect(r.state.player.paths).toEqual(s.player.paths);
    }
    for (const bad of [{ focus: ["a", "b", "c", "d"], weeks: 1 }, { focus: [], weeks: 19 }, { focus: "speech", weeks: 1 }, { focus: [3], weeks: 1 }])
      expect(go(start(), { kind: "skip", ...bad }).refusal).toBeTruthy();
  });

  it("gives no more practice than playing the same slots by hand", () => {
    const skipped = go(start(), { kind: "skip", focus: ["speech"], weeks: 1 });
    let s = start();
    while (s.clock.week === 1) {
      const p = s.player.paths.speech!;
      const drill = game.content.paths.speech!.drills.filter((d) => d.designTier <= p.tier).sort((a, b) => b.designTier - a.designTier || b.baseSteps - a.baseSteps)[0]!;
      const r = s.clock.slot < 2 ? go(s, { kind: "train", pathId: "speech", drillId: drill.id }) : go(s, { kind: "rest" });
      s = r.refusal ? go(s, { kind: "rest" }).state : r.state;
    }
    expect(skipped.state.player.paths).toEqual(s.player.paths);
    expect(skipped.state.rngCalls).toBe(s.rngCalls);
  });

  it("covers a childhood in skips without getting stuck", () => {
    let s = start(), turns = 0;
    while (s.pending !== "thornwall_entrance_1199" && turns < 300) {
      const r = go(s, s.pending ? { kind: "attend" } : { kind: "skip", focus: [], weeks: 0 });
      expect(r.refusal).toBeUndefined();
      s = r.state; turns++;
    }
    expect(s.pending).toBe("thornwall_entrance_1199");
  });
});

describe("sleep and hunger", () => {
  const evening = () => go(go(start(), { kind: "rest" }).state, { kind: "rest" }).state;
  it("sleeping through the night wakes you rested at the morning bell", () => {
    for (const minutes of [undefined, 240, 480]) {
      const r = go(evening(), { kind: "sleep", minutes });
      expect(r.state.clock).toMatchObject({ day: 1, slot: 0 });
      expect(r.state.clock.minute).toBeUndefined();
      expect(r.state.player.needs!.physical).toBe(0);
    }
  });
  it("a long sleep from the afternoon also stops at morning, and a short evening nap doesn't", () => {
    let s = go(start(), { kind: "rest" }).state;
    for (let i = 0; i < 2; i++) s = go(s, { kind: "free", description: "wander", minutes: 120 }).state;
    expect(go(s, { kind: "sleep", minutes: 480 }).state.clock).toMatchObject({ day: 1, slot: 0 });
    expect(go(evening(), { kind: "sleep", minutes: 45 }).state.clock).toMatchObject({ day: 0, slot: 2, minute: 45 });
  });
  it("sleep never makes you more tired", () => {
    expect(go(start(), { kind: "sleep", minutes: 60 }).state.player.needs!.physical).toBe(0);
  });
  it("a hard morning of timed training leaves you Hungry before the noon meal", () => {
    let s = start();
    s = go(s, { kind: "train", pathId: "footing", drillId: "toddling", minutes: 240 }).state;
    s = go(s, { kind: "train", pathId: "speech", drillId: "listening", minutes: 100 }).state;
    expect(s.clock.slot).toBe(0);
    expect(s.player.needs!.hunger).toBeGreaterThanOrEqual(50);
  });
  it("asking for a skill that isn't open costs no time", () => {
    const s = start();
    expect(go(s, { kind: "unlock_path", pathId: "blade" }).state.clock).toEqual(s.clock);
  });
});
