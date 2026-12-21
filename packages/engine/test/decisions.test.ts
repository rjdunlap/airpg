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
  expect(backed.bonds.hesper_fenwick!.axes.trust).toBeLessThan(0);
  expect(choose(s, "side_with_hesper").bonds.hesper_fenwick!.axes.trust).toBeGreaterThan(0);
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
