import { settled } from "./settled.js";
import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { needLevels, newGameFromWorld, resolve, type GameState } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
// These tests start from fed and rested; the opening's post-fever state is tested below.
const fresh = () => { const s = settled(newGameFromWorld(game, { seed: 5 })); s.schedule = []; s.player.needs = { hunger: 0, fatigue: 0 }; return s; };
const go = (s: GameState, intent: unknown) => resolve(s, intent, game.content);
const drill = { kind: "train", pathId: "footing", drillId: "toddling" };

describe("hunger and fatigue", () => {
  it("wakes from the fever hungry but rested, and the broth fixes the hunger", () => {
    let s = newGameFromWorld(game, { seed: 5 });
    expect(needLevels(s.player)).toEqual({ hunger: "Hungry", fatigue: "Rested" });
    s = go(s, { kind: "eat" }).state;
    expect(needLevels(s.player).hunger).toBe("Fed");
  });

  it("builds with awake time and stays in the background on an ordinary day", () => {
    let s = fresh();
    s = go(s, { kind: "free", description: "wander", minutes: 120 }).state;
    expect(s.player.needs!.hunger).toBeGreaterThan(0);
    expect(s.player.needs!.fatigue).toBeGreaterThan(0);
    expect(needLevels(s.player)).toEqual({ hunger: "Fed", fatigue: "Rested" });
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
    const tired = () => { const s = fresh(); s.player.needs = { hunger: 0, fatigue: 60 }; return s; };
    const short = go(tired(), { kind: "sleep", minutes: 5 }).state.player.needs!.fatigue;
    const hour = go(tired(), { kind: "sleep", minutes: 60 }).state.player.needs!.fatigue;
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

  it("training adds fatigue; exhausted or starving refuses it, and a nap or a night fixes it", () => {
    const trained = go(fresh(), { ...drill, minutes: 240 }).state;
    expect(trained.player.needs!.fatigue).toBeGreaterThanOrEqual(16 + 16); // 2 effort plus 4 awake hours
    const tired = fresh();
    tired.player.needs = { hunger: 0, fatigue: 50 };
    const penalised = go(tired, drill);
    expect(penalised.refusal).toBeUndefined();
    expect(penalised.events.some((e) => e.type === "condition_penalty")).toBe(true);
    const s = fresh();
    s.player.needs = { hunger: 0, fatigue: 75 };
    expect(go(s, drill).refusal).toMatch(/exhausted/);
    const napped = go(s, { kind: "sleep", minutes: 120 }).state;
    expect(needLevels(napped.player).fatigue).toBe("Tired");
    expect(go(napped, drill).refusal).toBeUndefined();
    const starving = fresh();
    starving.player.needs = { hunger: 80, fatigue: 0 };
    expect(go(starving, drill).refusal).toMatch(/hungry/);
    let morning = s;
    while (morning.clock.day === s.clock.day) morning = go(morning, { kind: "rest" }).state;
    expect(needLevels(morning.player)).toEqual({ hunger: "Fed", fatigue: "Rested" });
  });

  it("older saves start fed and rested", () => {
    const s = fresh();
    delete s.player.needs;
    expect(needLevels(s.player)).toEqual({ hunger: "Fed", fatigue: "Rested" });
    expect(go(s, drill).refusal).toBeUndefined();
  });
});
