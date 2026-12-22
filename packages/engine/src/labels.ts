// What the player reads on the button for each authored choice. Written as something the child does,
// never as the id. Tapping a button sends this text back, so labelledIntent() maps it to its choice.
import { options } from "./decisions.js";
import { encounterView } from "./encounters.js";
import type { GameState, Intent } from "./types.js";

export const CHOICE_LABELS: Record<string, string> = {
  protect_secret: "Keep it to yourself",
  tell_ilse: "Tap out the gap for Sister Ilse",
  stand_back: "Let her get out on her own",
  call_bryn: "Whisper to Bryn",
  guide_corisande: "Quietly point out the plank",
  decline_repair: "Tell Da you'd rather not",
  repair_tower: "Listen for Da this season",
  stay_home: "Stay home",
  check_tracks: "Go and look at the tracks with Bryn",
  go_to_fair: "Go to the fair",
  watch_stones: "Stay and watch the stone with Bryn",
  lend_mirror: "Teach Bryn the mirror, then go to the fair",
  side_with_hesper: "Ask Bryn to wait",
  back_bryn: "Give Bryn her send-off",
  keep_routes: "Refuse to carry the letter",
  carry_letters: "Carry the letter as it is",
  redraw_letter: "Ask Rhodri to redraw it without the map",
  offer_kindness: "Do the girl a kindness",
  ask_favor: "Ask the girl for a quiet favour",
  keep_page: "Let Da put the page away",
  bell_disclosed: "Hand in the page",
  send_method: "Send the test, without any dates",
  prepare_trial: "Go to trial practice",
  mill_wages: "Take the job at the mill",
  testify_fees: "Testify about the fees",
  service_bond: "Sign on with the Wardens for four years",
  house_sponsor: "Accept House Aubrecht's place",
  stay_unaffiliated: "Sign nothing yet",
  pursue_relay: "Sign with the infirmary",
  pursue_lane: "Sign with the surveyors",
  pursue_gauge: "Sign with the workshop",
  leave_survey: "Sign nothing and leave the ford open",
  close_ford: "Close the ford",
  stake_detour: "Send the cart round through the pasture",
  build_bridge: "Ask Maren for a bridge",
  decline_project: "Walk away from the grant",
  fund_project: "Sign for the grant",
  abstain: "Bring no motion",
  publish_names: "Publish the names",
  seal_names: "Seal the names for a year",
  file_codes: "File the claims under codes",
};

/** Scenes with nothing to decide. Yearly and termly events match on the id before the date. */
const ATTEND_LABELS: Record<string, string> = {
  the_fever: "Wait out the fever",
  varen_visit: "Sit down to supper with Mam's old sergeant",
  long_night: "Go out to the boundary stones",
  merit_trial: "Sit the merit trial",
  graduation: "Cross the floor when your name is read",
  review_bell: "Show Da your work",
  review_letters: "Read aloud for Sister Ilse",
  review_lamp: "Finish the season with Sister Ilse",
  review_blade: "Show Instructor Varen your forms",
  review_wards: "Show Sister Ilse your wards",
  review_hourglass: "Go in to see Master Dask",
  blade_midterm: "Take the swordsmanship test",
  circles_midterm: "Take the Aether Shaping test",
};

export function choiceLabel(s: GameState, choice: string): string {
  const written = s.schedule.find((e) => e.id === s.pending)?.labels?.[choice];
  if (written) return written;
  if (choice === "house_sponsor" && s.player.flags.includes("mill_wages")) return "Accept House Saltash's credit";
  return CHOICE_LABELS[choice] ?? encounterView(s)?.moves.find((m) => m.id === choice)?.label ?? "See it through";
}

export function attendLabel(eventId: string | undefined, s?: GameState): string {
  const written = s?.schedule.find((e) => e.id === eventId)?.attendLabel;
  return written ?? ATTEND_LABELS[(eventId ?? "").replace(/_\d{4}(_t\d)?$/, "")] ?? "See it through";
}

/** The choice a tapped button stands for. Anything the player words differently goes to the parser. */
export function labelledIntent(s: GameState, text: string): Intent | undefined {
  const pending = s.schedule.find((e) => e.id === s.pending);
  if (!pending) return;
  const plain = (t: string) => t.trim().replace(/[.!]$/, "").replaceAll("’", "'").toLowerCase();
  const choices = options(s, pending);
  if (!choices.length) return plain(text) === plain(attendLabel(pending.id, s)) ? { kind: "attend" } : undefined;
  const choice = choices.find((c) => plain(choiceLabel(s, c)) === plain(text));
  return choice ? { kind: "attend", choice } : undefined;
}
