import { settled } from "./settled.js";
import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { exhausted, migrateSave, needLevels, newGameFromWorld, resolve, type GameState } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
// These tests start from fed and rested; the opening's post-fever state is tested below.
const fresh = () => { const s = settled(newGameFromWorld(game, { seed: 5 })); s.schedule = []; s.player.needs = { hunger: 0, physical: 0, mental: 0 }; return s; };
const go = (s: GameState, intent: unknown) => resolve(s, intent, game.content);
const drill = { kind: "train", pathId: "footing", drillId: "toddling" };

describe("hunger and exhaustion", () => {
  it("wakes from the fever hungry but rested, and the broth fixes the hunger", () => {
    let s = newGameFromWorld(game, { seed: 5 });
    expect(needLevels(s.player)).toEqual({ hunger: "Hungry", physical: "Rested", mental: "Rested" });
    s = go(s, { kind: "eat" }).state;
    expect(needLevels(s.player).hunger).toBe("Fed");
  });

  it("builds with awake time and stays in the background on an ordinary day", () => {
    let s = fresh();
    s = go(s, { kind: "free", description: "wander", minutes: 120 }).state;
    expect(s.player.needs!.hunger).toBeGreaterThan(0);
    expect(s.player.needs!.physical).toBeGreaterThan(0);
    expect(needLevels(s.player)).toEqual({ hunger: "Fed", physical: "Rested", mental: "Rested" });
    // Noon brings a meal at home.
    s = go(s, { kind: "rest" }).state;
    expect(s.player.needs!.hunger).toBe(0);
  });

  it("a cup of broth takes the edge off; a full meal clears hunger", () => {
    let s = newGameFromWorld(game, { seed: 5 });
    expect(s.player.needs!.hunger).toBe(70);
    s = go(s, { kind: "eat", portion: "light" }).state;
    expect(s.player.needs!.hunger).toBeCloseTo(36.8, 1); // 70 - 35, plus the 15 minutes spent eating
    expect(needLevels(s.player).hunger).toBe("Peckish");
    s = go(s, { kind: "eat", portion: "snack" }).state;
    expect(s.player.needs!.hunger).toBeLessThan(25);
    s = go(s, { kind: "eat" }).state;
    expect(s.player.needs!.hunger).toBeLessThan(5);
  });

  it("a five-minute nap barely rests you; an hour helps", () => {
    const tired = () => { const s = fresh(); s.player.needs = { hunger: 0, physical: 60, mental: 60 }; return s; };
    const short = go(tired(), { kind: "sleep", minutes: 5 }).state.player.needs!.physical;
    const hour = go(tired(), { kind: "sleep", minutes: 60 }).state.player.needs!.physical;
    expect(60 - short).toBeLessThan(3);
    expect(60 - hour).toBeGreaterThanOrEqual(15);
  });

  it("eating resets hunger and takes half an hour", () => {
    let s = fresh();
    for (let i = 0; i < 2; i++) s = go(s, { kind: "free", description: "wander", minutes: 120 }).state;
    expect(needLevels(s.player).hunger).toBe("Peckish");
    s = go(s, { kind: "eat" }).state;
    expect(needLevels(s.player).hunger).toBe("Fed");
    expect(s.clock.minute).toBe(270);
  });

  it("tires what the work uses most, and the rest a little", () => {
    const after = (d: object) => go(fresh(), { ...d, minutes: 120 }).state.player.needs!;
    const run = after(drill);
    expect(run.physical).toBeGreaterThan(run.mental);
    const read = after({ kind: "train", pathId: "speech", drillId: "listening" });
    expect(read.mental).toBeGreaterThan(read.physical);
    expect(read.mental).toBeGreaterThan(5); // more than the time awake alone
    expect(run.aether).toBeUndefined(); // nothing shows until the player works with aether
    const s = fresh();
    s.player.paths.breath = { pathId: "breath", tier: 2, steps: 25, status: "active" };
    expect(go(s, { kind: "train", pathId: "breath", drillId: "feeling_the_well", minutes: 120 }).state.player.needs!.aether).toBe(16);
  });

  it("training gets worse with exhaustion, and being hungry or having nothing left stops it", () => {
    const penalty = (physical: number) => {
      const s = fresh();
      s.player.needs = { hunger: 0, physical, mental: 0 };
      return go(s, drill).events.find((e) => e.type === "condition_penalty")?.payload.penalty;
    };
    expect([penalty(10), penalty(50), penalty(80)]).toEqual([undefined, 2, 4]);
    const s = fresh();
    s.player.needs = { hunger: 0, physical: 100, mental: 0 };
    expect(go(s, drill).refusal).toMatch(/nothing left/);
    // A spent body still leaves the mind for quieter work.
    expect(go(s, { kind: "train", pathId: "speech", drillId: "listening" }).refusal).toBeUndefined();
    expect(needLevels(go(s, { kind: "sleep", minutes: 120 }).state.player).physical).toBe("Tired");
    const starving = fresh();
    starving.player.needs = { hunger: 80, physical: 0, mental: 0 };
    expect(go(starving, drill).refusal).toMatch(/hungry/);
    let morning = s;
    while (morning.clock.day === s.clock.day) morning = go(morning, { kind: "rest" }).state;
    expect(needLevels(morning.player)).toEqual({ hunger: "Fed", physical: "Rested", mental: "Rested" });
  });

  it("pushing on while exhausted is allowed but sometimes injures; a tired player is safe", () => {
    const hurt = (needs: { physical: number; mental: number }, intent: object) => {
      let n = 0;
      for (let seed = 1; seed <= 200; seed++) {
        const s = fresh();
        s.seed = seed;
        s.player.needs = { hunger: 0, ...needs };
        const r = go(s, intent);
        expect(r.refusal).toBeUndefined();
        const injury = r.events.find((e) => e.type === "injury");
        if (!injury) continue;
        n++;
        expect(r.state.player.injuredSlots).toBe(3);
        expect(injury.payload.kind).toBe(r.state.player.injury);
        expect(go(r.state, drill).refusal).toMatch(/injured/);
      }
      return n / 200;
    };
    expect(hurt({ physical: 65, mental: 0 }, drill)).toBe(0);
    const some = hurt({ physical: 72, mental: 0 }, drill);
    const more = hurt({ physical: 98, mental: 0 }, drill);
    expect(some).toBeGreaterThan(0.05);
    expect(more).toBeGreaterThan(some);
    expect(more).toBeLessThan(0.6);
    expect(hurt({ physical: 0, mental: 98 }, { kind: "train", pathId: "speech", drillId: "listening" })).toBeGreaterThan(0.2);
  });

  it("a routine or a skip never works anyone past exhaustion", () => {
    for (const intent of [{ kind: "routine", week: [{ pathId: "footing", drillId: "toddling" }], weeks: 2 }, { kind: "skip", focus: ["footing"], weeks: 2 }])
      expect(go(fresh(), intent).events.some((e) => e.type === "overexertion" || e.type === "injury")).toBe(false);
  });

  it("a day of careful training stays close to the old four sessions, however it is mixed", () => {
    const paths = { physical: ["footing", "toddling"], mental: ["speech", "listening"], aether: ["breath", "feeling_the_well"] } as const;
    for (const mix of [["physical"], ["physical", "mental"], ["physical", "mental", "aether"]] as (keyof typeof paths)[][]) {
      let s = fresh();
      let sessions = 0;
      while (s.clock.day === fresh().clock.day) {
        // Hold every skill away from its gates, so only exhaustion can end the day.
        for (const [id] of Object.values(paths)) s.player.paths[id] = { pathId: id, tier: 2, steps: 25, status: "active" };
        const kind = [...mix.slice(sessions % mix.length), ...mix].find((k) => !exhausted(s.player, [k]));
        if (kind) sessions++;
        const r = go(s, kind ? { kind: "train", pathId: paths[kind][0], drillId: paths[kind][1], minutes: 120 } : { kind: "rest" });
        expect(r.refusal).toBeUndefined();
        s = r.state;
      }
      expect(sessions).toBeGreaterThanOrEqual(4);
      expect(sessions).toBeLessThanOrEqual(6);
    }
  });

  it("moves an older save's fatigue across and drops the daily count", () => {
    const old = JSON.parse(JSON.stringify(newGameFromWorld(game, { seed: 5 })));
    old.ruleset = "bellreach@11";
    old.player.effort = 2;
    old.player.needs = { hunger: 40, fatigue: 55 };
    const s = migrateSave(old, game);
    expect(s.ruleset).toBe(game.content.id);
    expect(s.player.needs).toEqual({ hunger: 40, physical: 55, mental: 55 });
    expect(s.player).not.toHaveProperty("effort");
    expect(go(s, drill).refusal).toBeUndefined();
  });

  it("older saves start fed and rested", () => {
    const s = fresh();
    delete s.player.needs;
    expect(needLevels(s.player)).toEqual({ hunger: "Fed", physical: "Rested", mental: "Rested" });
    expect(go(s, drill).refusal).toBeUndefined();
  });
});
