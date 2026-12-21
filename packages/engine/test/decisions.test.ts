import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { newGameFromWorld, resolve, type GameState } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
function scene(id: string, flags: string[] = []) {
  const s = newGameFromWorld(game, { seed: 7 });
  const e = s.schedule.find((e) => e.id === id)!;
  s.clock = { ...e.at };
  s.pending = id;
  s.player.flags.push(...flags);
  return s;
}
const choose = (s: GameState, choice: string) => resolve(s, { kind: "attend", choice }, game.content).state;

it("restricts choices to the pending event and branches the register on trust", () => {
  const s = scene("spring_census_1188");
  const rejected = choose(s, "back_bryn");
  expect(rejected.pending).toBe(s.pending);
  expect(rejected.clock).toEqual(s.clock);
  expect(choose(s, "protect_secret").player.flags).toContain("irregular_reading");
  const told = choose(s, "tell_ilse");
  expect(told.player.flags).toContain("glass_smudged");
  expect(told.bonds.sister_ilse!.axes.trust).toBe(6);
  expect(choose(told, "tell_ilse").bonds).toEqual(told.bonds);
});

it("enlistment splits the family and takes two days to reach Maud", () => {
  const s = scene("enlistment_1194");
  const backed = choose(s, "back_bryn");
  expect(backed.player.flags).toContain("greywatch_letters");
  expect(backed.bonds.hesper_fenwick!.axes.trust).toBeLessThan(s.bonds.hesper_fenwick!.axes.trust);
  expect(choose(s, "side_with_hesper").bonds.hesper_fenwick!.axes.trust).toBeGreaterThan(s.bonds.hesper_fenwick!.axes.trust);
  expect(backed.offscreen!.knowledge.maud_tenney).toBeUndefined();
  const later = resolve(backed, { kind: "routine", week: ["rest"], weeks: 1 }, game.content).state;
  expect(later.offscreen!.knowledge.maud_tenney).toEqual(["back_bryn"]);
});

it("requires seasonal practice for Oswin's early approval", () => {
  let s = choose(scene("tower_1189"), "repair_tower");
  s.schedule = [];
  const skip = resolve(s, { kind: "routine", weeks: 12, week: ["rest"] }, game.content).state;
  expect(skip.player.mentorApprovals).toEqual([]);
  s = resolve(s, { kind: "unlock_path", pathId: "bellcraft" }, game.content).state;
  const trained = resolve(
    s,
    { kind: "routine", weeks: 12, week: [{ pathId: "bellcraft", drillId: "oiling" }, "rest", "rest"] },
    game.content,
  ).state;
  expect(trained.player.mentorApprovals).toContain("oswin_fenwick:bellcraft");
});

it("links testimony and wages to the actual funding route", () => {
  const fees = scene("fees_1197");
  function trial(choice: string) {
    let s = choose(fees, choice);
    s.schedule = s.schedule.filter((e) => e.id === "merit_trial_1198");
    for (let i = 0; i < 4 && !s.pending; i++)
      s = resolve(s, { kind: "routine", week: ["rest"], weeks: 12 }, game.content).state;
    return s;
  }
  const witnessed = trial("testify_fees");
  expect(resolve(witnessed, { kind: "attend" }, game.content).state.player.flags).toContain("crown_funding");
  expect(choose(trial("mill_wages"), "house_sponsor").player.flags).toContain("saltash_debt");
  expect(choose(trial("prepare_trial"), "service_bond").player.flags).toContain("four_years_service");
});

it("carries childhood investigation, correspondence and census outcomes forward", () => {
  const clue = choose(scene("sheep_1191"), "check_tracks");
  const fair = scene("midsun_fair_harrowgate", clue.player.flags);
  expect(choose(fair, "watch_stones").player.flags).toContain("stones_repaired");
  expect(choose(fair, "go_to_fair").player.flags).toContain("met_imogen");
  expect(choose(scene("courier_1194"), "carry_letters").bonds.rhodri_iskarsson!.axes.trust).toBeGreaterThan(0);
  expect(choose(scene("choir_census_1196"), "offer_kindness").player.flags).toContain("echo_kindness");
});

it("allows questions during a decision without taking time or settling it", () => {
  const s = scene("spring_census_1188");
  const answer = resolve(s, { kind: "free", description: "I point at the pen. What is she writing?" }, game.content);
  expect(answer.refusal).toBeUndefined();
  expect(answer.state.pending).toBe(s.pending);
  expect(answer.state.clock).toEqual(s.clock);
  expect(answer.state.player).toEqual(s.player);
  expect(answer.state.bonds).toEqual(s.bonds);
  expect(choose(answer.state, "tell_ilse").player.flags).toContain("glass_smudged");
});

it("lets trained keepers delegate the watch and carry proof to the survey", () => {
  const fair = scene("midsun_fair_harrowgate");
  expect(choose(fair, "lend_mirror").pending).toBe(fair.pending);
  fair.player.paths.bellcraft = { ...fair.player.paths.letters!, pathId: "bellcraft", tier: 2 };
  const split = choose(fair, "lend_mirror");
  expect(split.player.flags).toEqual(expect.arrayContaining(["stones_repaired", "met_imogen"]));
  expect(choose(scene("south_road_1200"), "build_bridge").pending).toBe("south_road_1200");
  const road = choose(scene("south_road_1200", split.player.flags), "build_bridge");
  expect(road.player.flags).toContain("build_bridge");
  expect(road.bonds.maren_wick!.axes.trust).toBe(5);
  expect(choose(scene("concord_1201", road.player.flags), "seal_names").bonds.elsbeth_renn!.axes.trust).toBe(5);
});

it("keeps the library theft independent of a lead on the Fenwicks", () => {
  for (const choice of ["bell_disclosed", "send_method", "keep_page"]) {
    const s = choose(scene("tower_log_1197"), choice);
    s.schedule = [];
    s.clock.year = 13;
    const later = resolve(s, { kind: "routine", weeks: 1, week: ["rest"] }, game.content).state;
    expect(later.offscreen!.fronts.missing_fragments).toBe(1);
    expect(later.offscreen!.fronts.unclosed_hour).toBe(choice === "bell_disclosed" ? 3 : 2);
  }
});

it("lets two preparations change the stakes without advancing past the survey", () => {
  const s = scene("south_road_1200");
  const line = choose(s, "rig_line");
  expect(line.pending).toBe(s.pending);
  expect(line.clock).toEqual(s.clock);
  expect(line.log.at(-1)?.type).toBe("survey_action");
  expect(choose(line, "rig_line").player.flags).toEqual(line.player.flags);
  const sent = choose(line, "float_doses");
  expect(sent.player.flags).toContain("doses_delivered");
  expect(choose(sent, "compare_clocks").player.flags).not.toContain("compare_clocks");
  const closed = choose(sent, "close_ford");
  expect(closed.pending).toBeUndefined();
  expect(closed.bonds.vera_mallin!.axes.trust).toBe(5);
  expect(choose(s, "close_ford").bonds.vera_mallin!.axes.trust).toBe(-3);
});

it("allows a failed delivery to produce evidence but never retroactive delivery", () => {
  const s = scene("south_road_1200");
  expect(choose(s, "recover_case").player.flags).not.toContain("recover_case");
  const loose = choose(s, "float_doses");
  expect(choose(loose, "rig_line").player.flags).not.toContain("rig_line");
  const bridge = choose(choose(loose, "recover_case"), "build_bridge");
  expect(bridge.player.flags).toContain("build_bridge");
  expect(bridge.player.flags).not.toContain("doses_delivered");
  expect(bridge.bonds.vera_mallin!.axes.trust).toBe(-3);
});

it("gives untrained students a way to document drift and carries the easement to the hearing", () => {
  const work = choose(choose(scene("south_road_1200"), "compare_clocks"), "seek_easement");
  expect(choose(work, "build_bridge").player.flags).toContain("build_bridge");
  const road = choose(work, "stake_detour");
  expect(road.bonds.finn_torran!.axes.trust).toBe(4);
  const hearing = scene("concord_1201", road.player.flags);
  hearing.bonds = road.bonds;
  // The original favour decays between terms, so inspect the new modifier directly.
  const published = choose(hearing, "publish_names").bonds.finn_torran!;
  const sealed = choose(hearing, "seal_names").bonds.finn_torran!;
  expect(published.modifiers).toHaveLength(sealed.modifiers.length + 1);
  expect(published.modifiers.at(-1)?.changes.trust).toBe(-5);
});
