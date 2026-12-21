import type { GameState, ScheduledEvent } from "./types.js";
import { modify, type Emit } from "./relationships.js";
import { changeStanding, gossip } from "./worldTick.js";
import type { World } from "./world.js";
import { practiceKey } from "./content.js";

export const choices = {
  spring_census_1188: ["protect_secret", "tell_ilse"],
  tower_1189: ["decline_repair", "repair_tower"],
  sheep_1191: ["stay_home", "check_tracks"],
  midsun_fair_harrowgate: ["go_to_fair", "watch_stones"],
  enlistment_1194: ["side_with_hesper", "back_bryn"],
  courier_1194: ["keep_routes", "carry_letters"],
  choir_census_1196: ["offer_kindness", "ask_favor"],
  fees_1197: ["prepare_trial", "mill_wages", "testify_fees"],
  merit_trial_1198: ["service_bond", "house_sponsor"],
};

export function options(s: GameState, ev: ScheduledEvent) {
  if (ev.id === "merit_trial_1198" && !s.player.flags.includes("writ_repealed")) return [];
  return ev.choices ?? [];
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
  switch (selected) {
    case "tell_ilse":
    case "protect_secret": {
      const open = selected === "tell_ilse";
      const trusted = (s.bonds.sister_ilse?.axes.trust ?? 0) + (open ? 6 : 0) >= 5;
      if (open) trust("sister_ilse", 6, "Confided about the stones");
      mark(trusted ? "glass_smudged" : "irregular_reading");
      break;
    }
    case "check_tracks":
      mark("bryn_believed");
      trust("bryn_fenwick", 7, "Checked the tracks");
      break;
    case "watch_stones":
      if (flags.includes("bryn_believed")) mark("stones_repaired");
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
      gossip(s, selected);
      break;
    }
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
      gossip(s, selected);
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
