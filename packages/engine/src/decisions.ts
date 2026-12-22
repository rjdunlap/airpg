import { encounterView, winterProject } from "./encounters.js";
import type { GameState, ScheduledEvent } from "./types.js";
import { modify, type Emit } from "./relationships.js";
import { changeStanding, gossip } from "./worldTick.js";
import type { World } from "./world.js";
import { practiceKey } from "./content.js";

export const choices = {
  spring_census_1188: ["protect_secret", "tell_ilse"],
  aubrecht_progress_1188: ["stand_back", "call_bryn", "guide_corisande"],
  tower_log_1197: ["keep_page", "bell_disclosed", "send_method"],
  south_road_1200: ["leave_survey", "close_ford", "stake_detour", "build_bridge"],
  thornwall_entrance_1199: ["stay_unaffiliated", "pursue_relay", "pursue_lane", "pursue_gauge"],
  winter_fund_1200: ["decline_project", "fund_project"],
  concord_1201: ["abstain", "publish_names", "seal_names", "file_codes"],
  tower_1189: ["decline_repair", "repair_tower"],
  sheep_1191: ["stay_home", "check_tracks"],
  midsun_fair_harrowgate: ["go_to_fair", "watch_stones", "lend_mirror"],
  enlistment_1194: ["side_with_hesper", "back_bryn"],
  courier_1194: ["keep_routes", "carry_letters", "redraw_letter"],
  choir_census_1196: ["offer_kindness", "ask_favor"],
  fees_1197: ["prepare_trial", "mill_wages", "testify_fees"],
  merit_trial_1198: ["service_bond", "house_sponsor"],
};

export function options(s: GameState, ev: ScheduledEvent) {
  const has = (key: string) => s.player.flags.includes(key);
  if (ev.labels) return (ev.choices ?? []).filter((c) => !ev.choiceNeeds?.[c] || has(ev.choiceNeeds[c]!));
  const moves = encounterView(s, ev.id)?.moves.map(m => m.id) ?? [];
  if (ev.id === "merit_trial_1198" && !s.player.flags.includes("writ_repealed")) return [];
  if (ev.id === "midsun_fair_harrowgate" && (s.player.paths.bellcraft?.tier ?? 0) < 2)
    return ev.choices?.filter(choice => choice !== "lend_mirror") ?? [];
  if (ev.id === "south_road_1200") {
    const proof = ["stones_repaired", "send_method", "bell_disclosed", "compare_clocks", "survey_tracks", "recover_case"].some(flag => s.player.flags.includes(flag))
      || (s.player.paths.bellcraft?.tier ?? 0) >= 3
      || (s.player.paths.observation?.tier ?? 0) >= 4;
    const decisions = (ev.choices ?? []).filter(choice => proof || choice !== "build_bridge");
    return [...decisions, ...moves];
  }
  if (ev.id === "winter_fund_1200")
    return [...(ev.choices ?? []).filter(c => c !== "fund_project" || has("winter_backing")), ...moves];
  if (ev.id === "concord_1201" && !has("collect_consent"))
    return ev.choices?.filter(c => c !== "file_codes") ?? [];
  return [...(ev.choices ?? []), ...moves];
}

export function decide(s: GameState, ev: ScheduledEvent, selected: string | undefined, emit: Emit, world?: World) {
  const flags = s.player.flags;
  const mark = (flag: string) => {
    if (!flags.includes(flag)) flags.push(flag);
  };
  const standing = (id:string,label:string,amount:number) => { if(world) changeStanding(s,world,id,label,amount,ev.id,emit); };
  const trust = (who: string, amount: number, label: string) => modify(s, who, label, { trust: amount }, emit);
  if (ev.id === "merit_trial_1198" && !flags.includes("writ_repealed")) mark("crown_funding");
  if (!selected) return;
  mark(selected);
  emit("decision", { id: ev.id, choice: selected });
  const outcomes = world?.events.find((e) => e.id === ev.id)?.outcomes;
  if (outcomes) {
    const { trust: people = {}, standing: groups = {}, flags: marks = [], gossip: spreads } = outcomes[selected] ?? {};
    for (const [who, [amount, label]] of Object.entries(people)) trust(who, amount, label);
    for (const [id, [amount, label]] of Object.entries(groups)) standing(id, label, amount);
    marks.forEach(mark);
    if (spreads) gossip(s, selected, world);
    return;
  }
  if (ev.id === "south_road_1200") {
    if (flags.includes("doses_delivered")) trust("vera_mallin", 5, "Sent the fever doses ahead");
    else if (flags.includes("float_doses") || flags.includes("case_stranded")) trust("vera_mallin", -3, "Missed the evening dose in the reeds");
    else if (selected === "stake_detour") trust("vera_mallin", 5, "Found a route for the medicine cart");
    else if (selected === "close_ford" || selected === "build_bridge")
      trust("vera_mallin", -3, "Delayed the medicine cart");
  }
  if (ev.id === "sheep_1191") {
    if (flags.includes("ewes_home")) trust("bryn_fenwick", 4, "Brought the ewes home together");
    if (flags.includes("drift_map")) mark("bryn_believed");
    if (!flags.includes("ewes_home")) {
      mark("bryn_night_watch");
      emit("companion_action", { npcId: "bryn_fenwick", deed: "Bryn takes the night watch with Pike to find the strays." });
    }
  }
  if (ev.id === "winter_fund_1200") {
    const p = winterProject(s);
    mark("invited_" + p.id);
    const funded = selected === "fund_project";
    mark((funded ? "funded_" : "independent_") + p.id);
    trust(p.npc, funded ? 6 : -2, funded ? "Secured winter funding" : "Left me to find my own funding");
    emit("companion_action", { npcId: p.npc, deed: funded ? p.completed : p.fallback });
  }
  switch (selected) {
    case "file_codes":
      standing("crown", "Filed witnessed claims under agreed codes", 3);
      trust("elsbeth_renn", 4, "Protected the signers while filing claims");
      break;
    case "tell_ilse":
    case "protect_secret": {
      const open = selected === "tell_ilse";
      const trusted = (s.bonds.sister_ilse?.axes.trust ?? 0) + (open ? 6 : 0) >= 5;
      if (open) trust("sister_ilse", 6, "Shared the silence at birth");
      mark(trusted ? "glass_smudged" : "irregular_reading");
      break;
    }
    case "guide_corisande":
      trust("corisande_aubrecht", 4, "Gave directions without making a spectacle");
      break;
    case "call_bryn":
      trust("bryn_fenwick", 3, "Trusted me at the millpond");
      break;
    case "bell_disclosed":
      standing("lampfaith", "Filed a dated fault report", 5);
      break;
    case "send_method":
      trust("oswin_fenwick", 4, "Shared our test without naming the family");
      break;
    case "close_ford":
      trust("finn_torran", 5, "Protected the summer pasture");
      break;
    case "stake_detour":
      if (flags.includes("seek_easement")) trust("finn_torran", 4, "Kept the grazing lane open");
      else trust("finn_torran", -3, "Cut through summer pasture");
      break;
    case "build_bridge":
      trust("maren_wick", 5, "Backed the bridge with evidence");
      standing("counting_houses", "Bypassed the toll concession", -5);
      break;
    case "publish_names":
      standing("crown", "Opened the compensation register", 6);
      if (flags.includes("seek_easement") && flags.includes("stake_detour"))
        trust("finn_torran", -5, "Named the families who signed the grazing agreement");
      trust("rhodri_iskarsson", -3, "Exposed witnesses to their patrons");
      break;
    case "seal_names":
      trust("elsbeth_renn", 5, "Defended the sealed register");
      standing("crown", "Delayed compensation claims", -3);
      break;
    case "check_tracks":
      mark("bryn_believed");
      trust("bryn_fenwick", 7, "Checked the tracks");
      break;
    case "watch_stones":
      if (flags.includes("bryn_believed")) mark("stones_repaired");
      break;
    case "lend_mirror":
      mark("stones_repaired");
      trust("bryn_fenwick", 4, "Let me lead the mirror test while you went to the fair");
      mark("met_imogen");
      break;
    case "go_to_fair":
      mark("met_imogen");
      break;
    case "side_with_hesper":
    case "back_bryn": {
      const support = selected === "back_bryn";
      trust("hesper_fenwick", support ? -5 : 5, "Bryn's enlistment");
      trust("bryn_fenwick", support ? 7 : -4, "Bryn's enlistment");
      if (support) { mark("greywatch_letters"); standing("marchwardens","Supported Bryn’s service",8); }
      gossip(s, selected, world);
      break;
    }
    case "redraw_letter":
      trust("rhodri_iskarsson", 3, "Helped me send a letter without the route");
      break;
    case "keep_routes":
    case "carry_letters": {
      const carry = selected === "carry_letters";
      trust("rhodri_iskarsson", carry ? 6 : -3, "Warden courier");
      trust("warden_sergeant_pike", carry ? -3 : 6, "Warden courier");
      break;
    }
    case "offer_kindness":
    case "ask_favor":
      mark(selected === "offer_kindness" ? "echo_kindness" : "echo_debt");
      trust("aveline_marsh", selected === "offer_kindness" ? 5 : -2, "Census silence");
      break;
    case "testify_fees":
      mark("testified_fees");
      standing("crown","Testified for merit students",12);
      standing("house_aubrecht","Testified against higher fees",-15);
      gossip(s, selected, world);
      break;
    case "service_bond":
      mark("four_years_service");
      standing("marchwardens","Signed the service bond",15);
      break;
    case "house_sponsor":
      mark(flags.includes("mill_wages") ? "saltash_debt" : "aubrecht_pledge");
      standing(flags.includes("mill_wages")?"counting_houses":"house_aubrecht","Accepted sponsorship",15);
      break;
  }
}

// The volunteer must actually practise Bellcraft on seven different days in the season.
export function finishRepairs(s: GameState, emit: Emit) {
  const c = s.player;
  if (!c.flags.includes("repair_tower") || c.flags.includes("repair_checked")) return;
  c.flags.push("repair_checked");
  const key = "oswin_fenwick:bellcraft";
  if ((s.practice[practiceKey("bellcraft")]?.yearDays ?? 0) < 7 || (c.paths.bellcraft?.tier ?? 0) < 2) return;
  if (!c.mentorApprovals.includes(key)) c.mentorApprovals.push(key);
  emit("mentor_approved", { npcId: "oswin_fenwick", pathId: "bellcraft", reason: "tower repairs" });
}
