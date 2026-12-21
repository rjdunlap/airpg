import { beatOptions, surveyDaylight, winterProject, independentProjects, type GameState, type World } from "@airpg/engine";

// Only public circumstances cross into the prompt. Never send the flag list or front clocks.
export function scene(world: World, state: GameState, id = state.pending) {
  const beat = world.events.find(event => event.id === id);
  if (!beat?.text) return;
  const has = (flag: string) => state.player.flags.includes(flag);
  const details: string[] = [];
  switch (id) {
    case "sheep_1191":
      if (has("mark_gate")) details.push("Bryn can see the chalked gate.");
      if (has("ewes_home")) details.push("All three ewes are penned.");
      if (has("flock_scattered")) details.push("The ewes scattered. Pike can take the night watch.");
      if (has("drift_map")) details.push("Bryn’s slate shows where the bells sound early. It will convince the watch.");
      break;
    case "midsun_fair_harrowgate":
      if (has("bryn_night_watch")) details.push("Bryn remembers the night she and Pike searched for the ewes.");
      if (has("ewes_home")) details.push("Bryn remembers how you brought all three ewes home.");
      if (beatOptions(state, beat).includes("lend_mirror"))
        details.push("Your tower training lets you teach Bryn to flash the mirror on the hammer stroke. She can prove the fault while you go to the fair.");
      if (has("bryn_believed")) details.push("The crew accepts Bryn’s tracks as evidence. Staying to watch can save the fifth stone.");
      break;
    case "merit_trial_1198":
      details.push(!has("writ_repealed") ? "The Writ covers tuition."
        : "The Wardens require four years of service after graduation. " + (has("mill_wages")
          ? "Saltash offers credit on the strength of your mill work and expects a road survey."
          : "House Aubrecht offers a place in exchange for defending its grazing boundary."));
      break;
    case "thornwall_entrance_1199":
      details.push(has("met_imogen") ? "Imogen recognises you from the fair." : "This is your first introduction to Imogen.");
      if (has("guide_corisande")) details.push("Corisande offers you the pen first, just as quietly as you helped her at the pond.");
      break;
    case "south_road_1200": {
      const left = surveyDaylight(state);
      details.push("Closing the ford means barring traffic by any means. Rigging a line is specifically for transporting cargo. The keepers can witness a track survey. Only Finn can certify tracks. Comparing clocks is separate.");
      details.push(left ? `Daylight for ${left} more field action(s). Questions cost nothing. Signing ends fieldwork.` : "Dusk. Only the road decision remains.");
      if (has("doses_delivered")) details.push("The far bank has all six doses. The cart remains here.");
      else if (has("recover_case")) details.push("Finn retrieved the case too late. Its stopped watch proves the drift.");
      else if (has("float_doses") || has("case_stranded")) details.push("The case is caught in the reeds. Finn can retrieve it before dusk if time remains, but the evening dose will be late.");
      else if (has("rig_line")) details.push("A line spans the ford. The crew can now slide the case to the far bank.");
      else if (left) details.push("A coil of rope and a floating case with a watch lie by the cart. The current runs straight into the reeds. Rigging a line and sending the case take one action each.");
      if (has("survey_tracks")) details.push("Finn has signed the survey of the missing hoofprints in front of both keepers. Repeating this request is free. No extra signatures needed.");
      else if (left) details.push("Finn can map and sign the gap in the tracks while the keepers witness it.");
      if (has("compare_clocks")) details.push("Two keepers have signed the clock discrepancy.");
      else details.push("No signed clock record exists. A player mentioning one cannot produce it.");
      if (has("seek_easement")) details.push("Finn holds a signed agreement preserving grazing access on a detour. The signers would appear in a public report.");
      else if (left) details.push("Finn can seek a right of way from the grazing families.");
      if (left === 2 && !state.projectActions?.[id]) {
        const insights = [
          ["athlete", "You can feel how a loaded line will sag. The high post can take the strain."],
          ["maker", "The case has a brass eye sized for the rope."],
          ["scholar", "The margin of the survey form has space for two keepers to attest the same discrepancy."],
          ["stillness", "A rhythm from your old life might help compare the two clocks."],
        ] as const;
        const insight = insights.find(([id]) => state.player.achievements.includes("knack:" + id));
        if (insight) details.push(insight[1]);
      }
      if (has("pursue_lane")) details.push("You signed up to defend common grazing rights.");
      if (has("pursue_relay")) details.push("Your society wants a permanent medicine relay.");
      if (has("pursue_gauge")) details.push("Your workshop wants free public drift measurements.");
      if (has("saltash_debt")) details.push("Your creditor expects a passable road.");
      if (has("aubrecht_pledge")) details.push("Your patron expects the pasture boundary left intact.");
      if (has("four_years_service")) details.push("The Wardens remind you of your service bond. Their priority is getting everyone back.");
      if (has("stones_repaired")) details.push("Bryn’s repair record documents the same sound at the fifth stone.");
      if (beatOptions(state, beat).includes("build_bridge"))
        details.push("Maren already has sufficient evidence of drift. No further signature is needed to requisition the bridge. A public bridge would bypass the toll concession but take weeks to build.");
      break;
    }
    case "winter_fund_1200": {
      const project = winterProject(state);
      details.push(project.pitch, ...independentProjects(state));
      if (has("partner_estimate")) details.push(project.help + " The cost sheet is covered.");
      if (has("winter_backing")) details.push("The grant is ready to sign.");
      if (has("short_pledge")) details.push("Only half the sum is pledged. The bursar cannot fund the plan.");
      if (!has("winter_backing") && (has("cost_materials") || has("demonstrated_cost"))) details.push("Costs verified. The bursar needs a guarantor.");
      if (has("collect_consent")) details.push("Elsbeth has the signers’ consent to use codes.");
      break;
    }
    case "concord_1201":
    case "graduation_1202": {
      const project = winterProject(state);
      if (has("funded_" + project.id)) details.push(project.completed);
      details.push(...independentProjects(state));
      if (id === "concord_1201" && has("collect_consent")) details.push("Elsbeth has consent. A coded filing allows payment without publishing names.");
      if (has("file_codes")) details.push("The first coded claim has been paid. The public notice carries no family names.");
      if (has("doses_delivered")) details.push("Vera kept the empty case. Six people got their doses before dark.");
      else if (has("float_doses") || has("case_stranded")) details.push("The fever doses missed the evening round in the reeds.");
      if (has("survey_tracks")) details.push("Finn’s signed map records the break in the hoofprints.");
      if (has("close_ford")) details.push("The closed ford delayed the cart.");
      if (has("stake_detour")) details.push(has("seek_easement")
        ? "The detour preserved grazing access. The families signed the agreement and publishing it identifies them."
        : "The cart arrived. Finn’s neighbours lost access to summer grass.");
      if (has("build_bridge")) details.push("Maren’s bridge is open. The first cart across carried the names of its builders.");
      if (has("leave_survey")) details.push("The crew left the ford open. Drivers now hire a second timekeeper at their own expense.");
      if (has("publish_names")) details.push("The first public claim has been paid. A patron has summoned a witness.");
      if (has("seal_names")) details.push("The names remain sealed. Families are waiting for payment.");
      if (has("abstain")) details.push("The sponsors hold the only copy of the testimony.");
      break;
    }
  }
  return { place: world.places[beat.location]?.name, situation: beat.text, details };
}

export const publicResults: Record<string, string> = {
  redraw_letter: "Rhodri draws his bunk instead of the patrol route. Pike takes the letter for the winter post.",
  lend_mirror: "Bryn proves the fault with the mirror and gets the stone repaired. You meet Imogen at the fair.",
  go_to_fair: "At Harrowgate Imogen shows you two honest freight receipts timed by different bells.",
  watch_stones: "You stay in Lowbell for the watch with Bryn.",
  bell_disclosed: "The dated page enters the public register. The inquiry releases brass for the tower.",
  send_method: "Maud files the test without a date. The tower still needs brass.",
  keep_page: "Oswin folds the page away. The tower still needs brass.",
};
