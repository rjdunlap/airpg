import type { GameState, Intent } from "./types.js";
import { openingAt, portable, skillTest, workFor } from "./projects.js";
import type { Emit } from "./relationships.js";

type Test = (has: (flag: string) => boolean) => boolean;
interface Move {
  id: string;
  label: string;
  when?: Test;
  effects?: (has: (flag: string) => boolean) => string[];
}
interface Challenge {
  target: string;
  paths: string[];
  goal: string;
  risk: string;
  success: string;
  failure: string;
  when: Test;
}
interface Encounter {
  limit: number;
  moves: Move[];
  challenges: Challenge[];
}

// Each move/attempt has its own persistent, single-use key. Effects are separate
// so a shortcut granting the same evidence doesn't also spend the ordinary moves.
const encounters: Record<string, Encounter> = {
  sheep_1191: {
    limit: 2,
    moves: [
      { id: "mark_gate", when: has => !has("sound_bucket") && !has("gather_flock"), label: "Chalk the safe gate so Bryn can guide the ewes in." },
      { id: "sound_bucket", when: has => !has("gather_flock"), label: "Rattle the feed bucket. Without a marked gate the flock will scatter.",
        effects: has => [has("mark_gate") ? "ewes_home" : "flock_scattered"] },
      { id: "trace_bells", when: has => !has("drift_map"), label: "Record where the sheep bells sounded early. Give Bryn evidence for the watch.",
        effects: () => ["drift_map"] },
    ],
    challenges: [{
      target: "gather_flock", paths: ["footing", "observation", "bellcraft", "breath", "everyday_singing", "everyday_herding"],
      goal: "Guide all three ewes home from inside the boundary in one move.",
      risk: "They scatter. Bryn follows the bells and maps the fault instead.",
      success: "ewes_home", failure: "drift_map",
      when: has => !has("sound_bucket") && !has("trace_bells"),
    }],
  },
  south_road_1200: {
    limit: 2,
    moves: [
      { id: "rig_line", label: "String a ferry line to send cargo across the water.", when: has => !has("float_doses") && !has("rush_doses") },
      { id: "float_doses", when: has => !has("rush_doses"), label: "Send the case. It will drift without a line.",
        effects: has => has("rig_line") ? ["doses_delivered"] : [] },
      { id: "compare_clocks", label: "Have the keepers compare and sign the two clocks’ readings." },
      { id: "survey_tracks", label: "Have Finn trace the missing hoofprints with witnesses and sign the drift survey." },
      { id: "seek_easement", label: "Ask Finn to negotiate grazing rights." },
      { id: "recover_case", label: "Finn retrieves the stranded case too late. Its watch proves drift.",
        when: has => (has("float_doses") || has("case_stranded")) && !has("doses_delivered") },
    ],
    challenges: [{
      target: "rush_doses", paths: ["archery", "fieldcraft", "bellcraft", "wards", "balance", "spearwork", "everyday_weaving", "everyday_basket_weaving", "everyday_knot_tying"],
      goal: "Get the six doses across in one move using the equipment on the bank.",
      risk: "The case catches in the reeds. Finn can retrieve it if daylight remains.",
      success: "doses_delivered", failure: "case_stranded",
      when: has => !has("float_doses") && !has("rig_line"),
    }],
  },
  winter_fund_1200: {
    limit: 2,
    moves: [
      { id: "cost_materials", when: has => !has("underwrite") && !has("find_guarantor") && !has("partner_estimate"), label: "Price the work so the bursar can verify the request." },
      { id: "find_guarantor", when: has => !has("winter_backing"), label: "Obtain a guarantee. A pledge without a cost sheet only covers half.",
        effects: has => [has("cost_materials") || has("demonstrated_cost") || has("partner_estimate") ? "winter_backing" : "short_pledge"] },
      { id: "collect_consent", label: "Get permission to use coded testimony for the Concord hearing." },
    ],
    challenges: [{
      target: "underwrite", paths: ["letters", "numeracy", "herbalism", "bellcraft", "fieldcraft", "wards", "everyday_carpentry", "everyday_brewing"],
      goal: "Demonstrate a cheaper working alternative to secure full backing immediately.",
      risk: "The bursar requires a guarantor. Your demonstration counts as the cost sheet.",
      success: "winter_backing", failure: "demonstrated_cost",
      when: has => !has("find_guarantor") && !has("cost_materials") && !has("partner_estimate"),
    }],
  },
};

function definition(id: string) {
  return Object.hasOwn(encounters, id) ? encounters[id] : undefined;
}

export function remainingActions(s: GameState, id: string) {
  const def = definition(id);
  if (!def) return 0;
  const used = [...def.moves.map(m => m.id), ...def.challenges.map(c => c.target)]
    .filter(key => s.player.flags.includes(key)).length;
  const extra = openingAt(s, id) ? 2 : 0;
  return Math.max(0, def.limit + extra - used - (s.projectActions?.[id] ?? 0));
}

export function surveyDaylight(s: GameState) {
  return remainingActions(s, "south_road_1200");
}

export function encounterView(s: GameState, id = s.pending) {
  if (!id) return;
  const def = definition(id);
  if (!def) return;
  const has = (key: string) => s.player.flags.includes(key);
  const remaining = remainingActions(s, id);
  const moves = !remaining ? [] : def.moves.filter(m => !has(m.id) && (!m.when || m.when(has)))
    .map(({ id, label }) => ({ id, label }));
  const attempts = !remaining ? [] : def.challenges.flatMap(c => {
    if (has(c.target) || !c.when(has)) return [];
    const paths = c.paths.filter(p => s.player.paths[p]?.status === "active" && s.player.paths[p]!.tier >= 1);
    const prepared = portable(s)
      .filter(w => s.player.paths[w.pathId]?.status === "active" && s.player.paths[w.pathId]!.tier >= 1)
      .map(w => ({ pathId: w.pathId, workId: w.id }));
    return paths.length || prepared.length ? [{ target: c.target, paths, prepared, goal: c.goal, risk: c.risk }] : [];
  });
  const opening = openingAt(s, id)?.title;
  return { remaining, moves, attempts, opening, canCreateOpening: remaining > 0 && !opening };
}

function record(s: GameState, ...keys: string[]) {
  for (const key of keys) if (!s.player.flags.includes(key)) s.player.flags.push(key);
}

export function takeMove(s: GameState, action: string, emit: Emit) {
  const id = s.pending;
  if (!id || !encounterView(s)?.moves.some(m => m.id === action)) return false;
  const move = definition(id)!.moves.find(m => m.id === action)!;
  const effects = move.effects?.(key => s.player.flags.includes(key)) ?? [];
  record(s, action, ...effects);
  emit(id === "south_road_1200" ? "survey_action" : "field_action", {
    id, action, effects, remaining: remainingActions(s, id),
  });
  return true;
}

export function attempt(s: GameState, intent: Extract<Intent, {kind: "attempt"}>, roll: () => number, emit: Emit) {
  const id = s.pending;
  const { target, pathId } = intent;
  const option = encounterView(s)?.attempts.find(c => c.target === target);
  const aid = workFor(s, intent.workId);
  if (!id || !option || (intent.workId && !aid)) return false;
  if (!option.paths.includes(pathId) && !option.prepared.some(p => p.pathId === pathId && p.workId === aid?.id))
    return false;
  const rule = definition(id)!.challenges.find(c => c.target === target)!;
  const check = skillTest(s, pathId, roll, aid);
  const effect = check.passed ? rule.success : rule.failure;
  record(s, target, effect);
  if (target === "gather_flock" && !check.passed) record(s, "flock_scattered");
  emit("field_attempt", { id, target, pathId, ...check, effect, remaining: remainingActions(s, id) });
  return true;
}

const projects = [
  {
    id: "relay", npc: "vera_mallin", classes: ["class_lampkeeper", "class_marchguard"], knack: "stillness",
    help: "Vera brings six empty bottles and the bill for filling them. The bursar accepts her figures.",
    pitch: "Vera wants fever boxes on both banks. If turned down she will sell her field kit to stock just one.",
    completed: "Both banks have a stocked fever box. Vera takes the first winter shift.",
    fallback: "Vera sold her field kit. Only the near bank has a fever box.",
  },
  {
    id: "lane", npc: "finn_torran", classes: ["class_heathscout", "class_clerk"], knack: "athlete",
    help: "Finn brings a mason’s signed quote, folded inside his cap.",
    pitch: "Finn needs stone markers for a common lane. Without funds he will fence off the cart track himself.",
    completed: "Finn laid the markers. Flocks and carts now have separate lanes.",
    fallback: "Finn fenced the cart track. The flock can pass but drivers are petitioning the Moot.",
  },
  {
    id: "gauge", npc: "maren_wick", classes: ["class_clockwright", "class_circlewright"], knack: "maker",
    help: "Maren unrolls a set of workshop invoices. She has priced each fitting in the margin.",
    pitch: "Maren wants a public drift gauge. If the fund refuses she will sign the design over to a toll house.",
    completed: "Maren posted her gauge plans in every free workshop.",
    fallback: "The toll house owns Maren’s design. Drivers pay to read the gauge.",
  },
] as const;

// A declared cause takes priority. Otherwise let the student’s life determine
// who approaches them. Once the letter arrives, later trust changes cannot swap it.
export function winterProject(s: GameState) {
  const has = (key: string) => s.player.flags.includes(key);
  const locked = projects.find(p => has("invited_" + p.id));
  if (locked) return locked;
  const cause = projects.find(p => has("pursue_" + p.id));
  if (cause) return cause;
  const harm = unresolved(s);
  if (harm) return harm;
  const score = (p: typeof projects[number]) =>
    (s.bonds[p.npc]?.axes.trust ?? 0) + (p.classes.some(c => c === s.player.classPath?.classId) ? 6 : 0)
    + (s.player.achievements.includes("knack:" + p.knack) ? 3 : 0)
    + (p.id === "lane" && s.player.achievements.includes("knack:scholar") ? 3 : 0);
  return projects.reduce((a, b) => score(b) > score(a) ? b : a);
}

function unresolved(s: GameState) {
  const has = (key: string) => s.player.flags.includes(key);
  if (has("stake_detour") && !has("seek_easement")) return projects[1];
  if (has("leave_survey")) return projects[2];
  if (!has("doses_delivered") && (has("close_ford") || has("build_bridge") || has("case_stranded") || has("float_doses")))
    return projects[0];
}

export function independentProjects(s: GameState) {
  return projects.filter(p => s.player.flags.includes("independent_" + p.id)).map(p => p.fallback);
}

export function invite(s: GameState, emit: Emit) {
  const p = winterProject(s);
  record(s, "invited_" + p.id);
  emit("winter_invitation", { npcId: p.npc, project: p.id, pitch: p.pitch });
  const has = (key: string) => s.player.flags.includes(key);
  const helped = p.id === "relay" ? has("doses_delivered")
    : p.id === "lane" ? has("seek_easement") && has("stake_detour") : has("build_bridge");
  if (helped || s.creations?.some(w => w.npcId === p.npc) || (s.bonds[p.npc]?.axes.trust ?? 0) >= 10) {
    record(s, "partner_estimate");
    emit("companion_action", { npcId: p.npc, deed: p.help });
  }
  const other = unresolved(s);
  if (other && other.id !== p.id) {
    record(s, "independent_" + other.id);
    emit("companion_action", { npcId: other.npc, deed: other.fallback });
  }
}
