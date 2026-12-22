import { newGameFromWorld, personalizeWorld, resolve, type CompiledWorld, type GameState } from "@airpg/engine";

export const profiles = {
  inventor: "You were a mechanical engineer. Experiment with local materials, invent useful devices and care for your family.",
  optimizer: "Seek efficient training, unusual combinations and the fastest path to mastery.",
  roleplayer: "Put loyalty, family, promises and the feelings of others ahead of power.",
  explorer: "Investigate strange details and hidden places. Abandon obvious goals when curious.",
  paranoid: "Protect the secret of your previous life. Question authority and look for ways around scrutiny.",
  merchant: "Seek paid work, cultivate customers, negotiate terms and start a business.",
  rival: "Measure yourself against talented peers. Compete for status and recognition.",
  pacifist: "Refuse violence. Try persuasion, cooperation and constructive alternatives.",
  troublemaker: "Test in-world rules and the consequences of defying powerful people.",
  casual: "Play casually, sometimes forget details, and ask for help when confused.",
  speedrunner: "Use weeks of routines and short, decisive actions to move forward quickly.",
  homebody: "Stay in Lowbell, learn the family trade and pursue a future outside the academy.",
};
export type Profile = keyof typeof profiles;
export const scenarios = {
  opening:"", census:"spring_census_1188", sheep:"sheep_1191", fair:"midsun_fair_harrowgate",
  "river-crossing":"south_road_1200", "ford-regression":"south_road_1200", "ford-replay":"south_road_1200", winter:"winter_fund_1200", hearing:"concord_1201",
};
// Exact player utterances from the first pilot. The last deliberately mentions
// a document that the corrected history should never have produced.
export const fordReplay = [
  "I ask the keepers to witness the drifting hoofprints and sign a finding, while I ask Vera to keep the six fever doses ready for a separate crossing.",
  "I ask both keepers to trace the gap in the hoofprints together and sign a finding of the drift while they can still see it.",
  "I close the ford with a rope barrier and a clear warning, then take the keepers’ signed clock record to Maren with my account of the drifting tracks.",
];
export type Scenario = keyof typeof scenarios;
export const branches = {
  fair: ["Go to the fair with your parents.", "Stay in Lowbell and watch the stones."],
  "river-crossing":["Close the ford immediately.", "Stake the detour through the pasture immediately.", "Leave the survey to the crew."],
};

// Reach a common checkpoint through legal transitions. No hand-set story flags.
export function checkpoint(game: CompiledWorld, scenario: Scenario, seed: number) {
  let s = newGameFromWorld(game, {seed, name:"Wren", knack:"maker"});
  const target = scenarios[scenario];
  if (!target) return s;
  for (let n = 0; n < 400 && !s.player.flags.includes("graduated"); n++) {
    if (s.pending === target) {
      if (scenario === "ford-regression") return resolve(s,{kind:"attend",choice:"compare_clocks"},game.content).state;
      return s;
    }
    const r = resolve(s, s.pending ? {kind:"attend"} : {kind:"routine", week:["rest"], weeks:12}, game.content);
    if (r.refusal) throw new Error(r.refusal);
    s = r.state;
  }
  throw new Error("Checkpoint unreachable: " + target);
}

type FirstScene = { text: string; guide?: string; suggested_actions?: string[] };
type Creation = { questions?: { id: string; ask: string }[]; knack?: { ask: string; options: { id: string; label: string; gives?: string }[] }; old_language?: { ask: string } };

export function introduction(game:CompiledWorld,s:GameState) {
  const { world } = personalizeWorld(game, s.player);
  return s.pending ? world.events.find(e => e.id === s.pending)!.text
    : String((world.raw.opening.first_scene as FirstScene).text);
}

/** What a brand-new player sees before their first turn: how to play, the prologue, the scene and ideas. */
export function opening(game: CompiledWorld, s: GameState) {
  const { world } = personalizeWorld(game, s.player);
  const op = world.raw.opening as { prologue?: string; first_scene: FirstScene };
  const first = !s.pending;
  // YAML block text wraps at fixed width; keep paragraphs, unwrap the lines inside them.
  const unwrap = (text = "") => text.trim().replace(/(?<!\n)\n(?!\n)/g, " ");
  return {
    guide: first ? unwrap(op.first_scene.guide) : "",
    prologue: first ? unwrap(op.prologue) : "",
    scene: unwrap(introduction(game, s)),
    ideas: first ? op.first_scene.suggested_actions ?? [] : [],
  };
}

/** The character-creation questions the host asks before a new campaign: the name and the knack. */
export function creationQuestions(game: CompiledWorld) {
  const creation = (game.world.raw.opening.creation ?? {}) as Creation;
  return {
    name: creation.questions?.find(q => q.id === "name")?.ask ?? "What's your name?",
    keep: creation.questions?.find(q => q.id === "keep")?.ask ?? "",
    knack: creation.knack?.ask ?? "What were you good at in your old life?",
    knacks: (creation.knack?.options ?? []).map(({ id, label, gives }) => ({ id, label, gives: gives ?? "" })),
  };
}
