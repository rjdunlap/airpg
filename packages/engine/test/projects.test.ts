import { settled } from "./settled.js";
import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { encounterView, newGameFromWorld, resolve, rollDie, type GameState } from "../src/index.js";

// The opening wakes the player hungry and tired after the fever; these tests start fed and rested.
const rested = <T extends { player: { needs?: unknown } }>(s: T) => { s.player.needs = { hunger: 0, physical: 0, mental: 0 }; return s; };

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const start = () => rested(settled(newGameFromWorld(game, {seed: 7})));
const go = (s: GameState, intent: unknown) => resolve(s, intent, game.content);
const tool = {kind: "improvise", purpose: "tool", title: "Bank signal cards", pathId: "speech"};
const attempt = {kind: "attempt", target: "rush_doses", pathId: "speech"};
const drill = {kind: "train", pathId: "speech", drillId: "listening"};
function nextRoll(s: GameState, first: number, second?: number) {
  for (let seed = 0; seed < 10000; seed++) {
    const a = rollDie(seed, s.rngCalls, 20);
    if (a.roll === first && (!second || rollDie(seed, a.calls, 20).roll === second)) return {...s, seed};
  }
  throw new Error("Seed not found");
}
function scene(s: GameState, id = "south_road_1200") {
  const e = s.schedule.find(e => e.id === id)!;
  s.clock = { ...e.at };
  s.pending = id;
  s.player.age = s.clock.year - s.player.bornYear!;
  return s;
}

it("carries a player invention across scenes and admits a new approach only with the earned aid", () => {
  const s = nextRoll(start(), 20);
  const built = go(s, {...tool, flags:["graduated"], bonus:1000, id:"chosen"});
  expect(built.state.creations).toEqual([{id:"work_0", title:tool.title, purpose:"tool", pathId:"speech"}]);
  expect(built.state.player.flags).toEqual(s.player.flags);
  expect(built.state.player.needs!.mental).toBeGreaterThan(s.player.needs?.mental ?? 0);
  expect(built.state.clock.slot).toBe(s.clock.slot + 1);
  const road = nextRoll(scene(structuredClone(built.state)), 8);
  expect(go(road, attempt).refusal).toBeTruthy();
  expect(encounterView(road)?.attempts[0]?.prepared).toContainEqual({workId:"work_0",pathId:"speech"});
  const use = {...attempt,workId:"work_0"};
  const result = go(road, use);
  expect(result).toEqual(go(road, use));
  expect(result.state.player.flags).toContain("doses_delivered");
  expect(result.state.creations).toEqual([]);
  expect(encounterView(result.state)?.remaining).toBe(1);
  expect(go(result.state, use).refusal).toBeTruthy();
});

it("charges failed field work and shares the exact same deadline with ordinary actions", () => {
  const road = nextRoll(scene(start()), 1);
  const failed = go(road, {...tool, passed:true});
  expect(failed.state.creations).toBeUndefined();
  expect(failed.state.clock).toEqual(road.clock);
  expect(encounterView(failed.state)?.remaining).toBe(1);
  const dusk = go(failed.state, {kind:"attend", choice:"compare_clocks"}).state;
  expect(encounterView(dusk)?.remaining).toBe(0);
  const refused = go(dusk, tool);
  expect(refused.refusal).toBeTruthy();
  expect(refused.state.rngCalls).toBe(dusk.rngCalls);
  expect(go(dusk,{kind:"attend", choice:"build_bridge"}).state.pending).toBeUndefined();
});

it("spends safeguards only on valid rolls and never reuses a consumed aid", () => {
  const made = go(nextRoll(start(), 20), {...tool, purpose:"safeguard", title:"Practice stencil"}).state;
  const ready = nextRoll(made, 2, 18);
  const use = {...drill, workId:"work_0"};
  const bad = go(ready, {...use, drillId:"made_up"});
  expect(bad.state.creations).toEqual(ready.creations);
  expect(bad.state.rngCalls).toBe(ready.rngCalls);
  const session = go(ready,use);
  expect(session.events.find(e => e.type === "training")?.payload.roll).toBe(18);
  expect(session.state.creations).toEqual([]);
  expect(go(session.state,use).refusal).toBeTruthy();
});

it("allows a preparation to help another project but consumes it on failure", () => {
  const s = go(nextRoll(start(),20), tool).state;
  const r = go(nextRoll(s,1), {...tool, title:"Tide notebook", workId:"work_0"});
  expect(r.events[0]?.payload).toMatchObject({adjusted:4, passed:false});
  expect(r.state.creations).toEqual([]);
});

it("accepts one standing service per present partner and remembers it at the winter fund", () => {
  const road = nextRoll(scene(start()), 20);
  const offer = {...tool, purpose:"service", npcId:"maren_wick", title:"Workshop notice board"};
  const r = go(road, offer);
  expect(r.state.bonds.maren_wick!.axes.respect).toBe(4);
  expect(go(r.state, offer).refusal).toBeTruthy();
  expect(go(r.state, {...attempt,workId:"work_0"}).refusal).toBeTruthy();
  const ended = go(r.state, {kind:"attend",choice:"leave_survey"}).state;
  const winter = ended.schedule.find(e => e.id === "winter_fund_1200")!;
  ended.clock = {...winter.at, slot:0};
  const invited = go(ended, {kind:"rest"}).state;
  expect(invited.player.flags).toEqual(expect.arrayContaining(["partner_estimate","invited_gauge"]));
});

it("rejects unavailable means and remote collaborators without costs", () => {
  const road = scene(start());
  for (const attrs of [{pathId:"constructor"}, {pathId:"hourglass"}, {purpose:"enrolled"},
    {purpose:"service", npcId:"hesper_fenwick"}, {workId:"work_42"}, {title:""}]) {
    const r = go(road,{...tool,...attrs});
    expect(r.refusal).toBeTruthy();
    expect(r.state.rngCalls).toBe(road.rngCalls);
    expect(encounterView(r.state)?.remaining).toBe(2);
  }
  expect(go(scene(start(), "spring_census_1188"), tool).refusal).toBeTruthy();
  expect(go(rested(newGameFromWorld(game, {seed:7,start:"cradle"})), tool).refusal).toBeTruthy();
});

it("buys time with a player-defined opening without granting the scene outcome or leaking time into later scenes", () => {
  const diversion = {...tool, title:"A second queue for urgent petitions", purpose:"opening"};
  expect(go(start(),diversion).refusal).toBeTruthy();
  const s = scene(start(),"winter_fund_1200");
  expect(encounterView(go(nextRoll(s,1),diversion).state)?.remaining).toBe(1);
  const opened = go(nextRoll(s,20),diversion).state;
  expect(encounterView(opened)).toMatchObject({remaining:3, opening:diversion.title, canCreateOpening:false});
  expect(opened.player.flags).toEqual(s.player.flags);
  expect(go(opened,diversion).refusal).toBeTruthy();
  const worked = ["cost_materials","find_guarantor","collect_consent"].reduce((state,choice) =>
    go(state,{kind:"attend",choice}).state,opened);
  expect(encounterView(worked)?.remaining).toBe(0);
  const funded = go(worked,{kind:"attend",choice:"fund_project"}).state;
  expect(funded.player.flags).toEqual(expect.arrayContaining(["fund_project","collect_consent"]));
  expect(encounterView(scene(funded))).toMatchObject({remaining:2, canCreateOpening:true});
});
