import { settled } from "./settled.js";
import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import {
  beatOptions, encounterView, newGameFromWorld, resolve, rollDie, winterProject, type GameState,
} from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const sheep = "sheep_1191";
const road = "south_road_1200";
const winter = "winter_fund_1200";
const hearing = "concord_1201";
function arrive(id: string, s = settled(newGameFromWorld(game, {seed: 7}))) {
  const event = s.schedule.find(e => e.id === id)!;
  s.clock = { ...event.at };
  s.player.age = s.clock.year - s.player.bornYear!;
  s.pending = id;
  return s;
}
const go = (s: GameState, intent: unknown) => resolve(s, intent, game.content);
const choose = (s: GameState, choice: string) => go(s, {kind: "attend", choice}).state;
function rollFor(s: GameState, success: boolean) {
  for (let seed = 0; seed < 100; seed++) {
    const die = rollDie(seed, s.rngCalls, 20).roll;
    if (success ? die === 20 : die === 1) return { ...s, seed };
  }
  throw new Error("No suitable seed");
}

it("supports a safe sequence and a replayable shortcut with failure that advances the watch", () => {
  const s = arrive(sheep);
  const penned = choose(choose(s, "mark_gate"), "sound_bucket");
  expect(penned.player.flags).toContain("ewes_home");
  expect(encounterView(penned)?.remaining).toBe(0);
  expect(choose(penned, "stay_home").player.flags).not.toContain("bryn_night_watch");
  const action = {kind: "attempt", target: "gather_flock", pathId: "footing", passed: true, effect: "enrolled"};
  const bad = rollFor(s, false);
  const r = go(bad, action);
  expect(r).toEqual(go(bad, action));
  expect(r.events[0]?.payload.passed).toBe(false);
  expect(r.state.player.flags).not.toContain("enrolled");
  expect(r.state.clock).toEqual(bad.clock);
  const repeat = go(r.state, action);
  expect(repeat.refusal).toBeTruthy();
  expect(repeat.state.rngCalls).toBe(r.state.rngCalls);
  const end = choose(r.state, "stay_home");
  expect(end.player.flags).toEqual(expect.arrayContaining(["bryn_night_watch", "bryn_believed"]));
  expect(go(rollFor(s, true), action).state.player.flags).toContain("ewes_home");
});

it("rejects unrelated, missing, dormant and exhausted approaches before rolling", () => {
  const s = arrive(road);
  const rush = { kind: "attempt", target: "rush_doses", pathId: "balance" };
  for (const raw of [rush, {...rush, pathId: "speech"}, {...rush, target: "constructor"}, {...rush, target: "underwrite"}]) {
    const r = go(s, raw);
    expect(r.refusal).toBeTruthy();
    expect(r.state.rngCalls).toBe(s.rngCalls);
    expect(r.state.player).toEqual(s.player);
  }
  s.player.paths.balance = {...s.player.paths.speech!, pathId: "balance", status: "dormant"};
  expect(go(s, rush).refusal).toBeTruthy();
  s.player.paths.balance.status = "active";
  const dusk = choose(choose(s, "seek_easement"), "compare_clocks");
  expect(go(dusk, rush).refusal).toBeTruthy();
  expect(go(choose(s, "rig_line"), rush).refusal).toBeTruthy();
  const stranded = go(rollFor(s, false), rush).state;
  expect(choose(stranded, "float_doses").player.flags).not.toContain("float_doses");
  expect(choose(choose(stranded, "recover_case"), "build_bridge").player.flags).toContain("build_bridge");
  const fast = go(rollFor(s, true), rush).state;
  expect(choose(choose(fast, "compare_clocks"), "build_bridge").player.flags).toContain("doses_delivered");
});

it("lets the player's cause coexist with a companion's independent project at the actual deadline", () => {
  let s = choose(arrive("thornwall_entrance_1199"), "pursue_gauge");
  s = choose(arrive(road, s), "stake_detour");
  const deadline = s.schedule.find(e => e.id === winter)!;
  s.clock = { ...deadline.at, slot: 0 };
  const arrived = go(s, {kind:"routine", weeks:1, week:["rest"]});
  expect(arrived.state.pending).toBe(winter);
  expect(arrived.state.player.flags).toEqual(expect.arrayContaining(["invited_gauge", "independent_lane"]));
  expect(arrived.events.filter(e => e.type === "companion_action")).toHaveLength(1);
  const funded = choose(choose(choose(arrived.state, "cost_materials"), "find_guarantor"), "fund_project");
  expect(funded.player.flags).toContain("funded_gauge");
  expect(winterProject(funded).npc).toBe("maren_wick");
  const left = choose(arrived.state, "decline_project");
  expect(left.player.flags).toContain("independent_gauge");
  expect(left.player.flags).not.toContain("funded_gauge");
});

it("selects an invitation by unresolved harm, profession, trust or previous-life knack", () => {
  const s = arrive(winter, settled(newGameFromWorld(game, {seed: 2, knack: "scholar"})));
  expect(winterProject(s).id).toBe("lane");
  s.player.classPath = {classId:"class_clockwright", rank:"basic", steps:0, tier:0};
  expect(winterProject(s).id).toBe("gauge");
  s.player.flags.push("close_ford");
  expect(winterProject(s).id).toBe("relay");
  const t = choose(choose(arrive(road), "seek_easement"), "stake_detour");
  expect(winterProject(t).id).toBe("relay");
  t.bonds.finn_torran!.axes.trust = 12;
  expect(winterProject(t).id).toBe("lane");
});

it("offers coded testimony only with consent, and lets a failed demonstration support a guarantee", () => {
  const s = arrive(winter);
  const pitch = {kind:"attempt", target:"underwrite", pathId:"speech"};
  const failed = go(rollFor(s, false), pitch).state;
  expect(choose(failed, "fund_project").pending).toBe(winter);
  const recovered = choose(choose(failed, "find_guarantor"), "fund_project");
  expect(recovered.player.flags).toContain("funded_relay");
  expect(choose(arrive(hearing, recovered), "file_codes").pending).toBe(hearing);
  const accepted = go(rollFor(s, true), pitch).state;
  const signed = choose(choose(accepted, "collect_consent"), "fund_project");
  const filed = arrive(hearing, signed);
  expect(beatOptions(filed, filed.schedule.find(e => e.id === hearing)!)).toContain("file_codes");
  expect(choose(filed, "file_codes").player.flags).toContain("file_codes");
});

it("lets a companion cover the estimate without a roll and leaves time to protect witnesses", () => {
  let s = choose(arrive("thornwall_entrance_1199"), "pursue_relay");
  s = choose(choose(choose(arrive(road, s), "rig_line"), "float_doses"), "close_ford");
  const deadline = s.schedule.find(e => e.id === winter)!;
  s.clock = {...deadline.at, slot: 0};
  const letter = go(s, {kind:"rest"}).state;
  expect(letter.pending).toBe(winter);
  expect(letter.player.flags).toContain("partner_estimate");
  expect(encounterView(letter)?.moves.map(m => m.id)).not.toContain("cost_materials");
  const grant = choose(choose(choose(letter, "find_guarantor"), "collect_consent"), "fund_project");
  expect(grant.player.flags).toEqual(expect.arrayContaining(["funded_relay", "collect_consent"]));
});

it("accepts a witnessed track survey as independent evidence without forging clock signatures", () => {
  const surveyed = choose(arrive(road), "survey_tracks");
  expect(surveyed.player.flags).toContain("survey_tracks");
  expect(surveyed.player.flags).not.toContain("compare_clocks");
  expect(encounterView(surveyed)?.remaining).toBe(1);
  const repeat = go(surveyed, {kind:"attend",choice:"survey_tracks"});
  expect(repeat.refusal).toBeTruthy();
  expect(encounterView(repeat.state)?.remaining).toBe(1);
  expect(choose(surveyed,"build_bridge").player.flags).toContain("build_bridge");
  expect(choose(surveyed,"close_ford").pending).toBeUndefined();
});
