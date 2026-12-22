import { maxTier, MAX_ACTIVE_PATHS } from "./progression.js";
import type { Content } from "./content.js";
import type { PathDef, StatId } from "./types.js";

// The parser supplies a verb, never a path definition. Only these aliases may
// route an everyday action into the authored progression graph.
const aliases: Record<string, string> = {
  walk: "walking",
  stroll: "walking",
  strolling: "walking",
  hiking: "walking",
  marching: "walking",
  brew: "brewing",
  steep: "brewing",
  steeping: "brewing",
  infusing: "brewing",
  "making tea": "brewing",
  "tea making": "brewing",
  "tea brewing": "brewing",
  "brewing tea": "brewing",
  "steeping tea": "brewing",
  "making coffee": "brewing",
  "brewing coffee": "brewing",
};
const authored: Record<string, [string, string]> = {
  walking: ["footing", "toddling"],
  climbing: ["climbing", "ladders"],
  running: ["running", "green"],
  talking: ["speech", "chatter"],
  speaking: ["speech", "chatter"],
  conversing: ["speech", "chatter"],
  listening: ["speech", "listening"],
  reading: ["letters", "reading"],
  writing: ["letters", "slate"],
  counting: ["numeracy", "practice"],
  arithmetic: ["numeracy", "practice"],
  // The Earth subjects start at tier 3, so their first drill would teach nothing.
  anatomy: ["anatomy", "exercises"],
  biology: ["biology", "exercises"],
  chemistry: ["chemistry", "exercises"],
  physics: ["physics", "exercises"],
  observing: ["observation", "practice"],
  balancing: ["balance", "practice"],
  sparring: ["blade", "sparring"],
  swordsmanship: ["blade", "forms"],
  "sword fighting": ["blade", "forms"],
  archery: ["archery", "target"],
  "bow shooting": ["archery", "target"],
  spearwork: ["spearwork", "stance"],
  "spear fighting": ["spearwork", "stance"],
  knifework: ["knifework", "grip"],
  "knife fighting": ["knifework", "grip"],
  meditating: ["breath", "counting_breaths"],
  "aether shaping": ["circles", "meditation"],
  warding: ["wards", "warding"],
};
export function activityId(input: string) {
  const word = input.toLowerCase().trim().replace(/[ -]+/g, " ");
  const verb = Object.hasOwn(aliases, word) ? aliases[word]! : word;
  // A twitch or an involuntary motion is not practice.
  if (/(^| )(wiggling|twitching|flailing|blinking|breathing|yawning|fidgeting)$/.test(verb)) return;
  // Changing the blend, walking surface or adjective is not a new discipline.
  if (verb.endsWith(" brewing")) return "everyday_brewing";
  if (verb.endsWith(" walking")) return "footing";
  if (Object.hasOwn(authored, verb)) return authored[verb]![0];
  if (!/^(?:[a-z]{2,16} )?[a-z]{2,24}ing$/.test(verb)) return;
  return "everyday_" + verb.replace(" ", "_");
}

// Only the engine chooses the reward stat. Unclassified crafts develop Mind.
function activityStat(verb: string): StatId {
  const action = verb.split(" ").at(-1);
  switch (action) {
    case "fighting":
    case "shooting":
    case "throwing":
    case "fencing":
    case "swimming":
    case "lifting":
    case "rowing":
    case "dancing":
    case "digging":
    case "jumping":
    case "hauling":
    case "wrestling":
    case "cycling":
    case "sprinting":
    case "chopping":
      return "body";
    case "singing":
    case "acting":
    case "storytelling":
    case "bargaining":
    case "speaking":
    case "performing":
      return "presence";
    case "gardening":
    case "fishing":
    case "praying":
    case "tending":
      return "spirit";
    default:
      return "mind";
  }
}

export function everydayPath(id: string): PathDef | undefined {
  if (!id.startsWith("everyday_")) return;
  const verb = id.slice(9).replaceAll("_", " ");
  if (activityId(verb) !== id) return;
  const stat = activityStat(verb);
  const name = verb
    .split(" ")
    .reverse()
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(" – ");
  const tasks =
    verb === "brewing"
      ? ["Steep a pot of tea", "Vary heat and steep time", "Balance a blend by taste", "Reproduce a blend blind"]
      : ["Practice the basics", "Vary the technique", "Work under constraints", "Demonstrate mastery"];
  return {
    id,
    name: "Path of " + name,
    category: "basic",
    difficulty: "common",
    tierStats: { [stat]: 1 },
    unlockGates: [],
    tierGates: { 4: [{ kind: "age", min: 7 }], 7: [{ kind: "age", min: 10 }], 9: [{ kind: "age", min: 12 }] },
    drills: tasks.map((name, i) => ({
      name,
      id: ["practice", "variation", "challenge", "mastery"][i]!,
      baseSteps: [4, 7, 11, 14][i]!,
      designTier: i * 3,
      stat,
    })),
  };
}

export function activityDrill(activity: string) {
  const id = activityId(activity);
  if (!id) return;
  const pair = Object.values(authored).find(([path]) => path === id);
  if (pair) {
    const verb = activity.toLowerCase().trim();
    return Object.hasOwn(authored, verb) ? authored[verb]![1] : pair[1];
  }
  return "practice";
}

// Rebuild definitions from canonical save keys. Never mutate shared YAML.
export function withEveryday(content: Content, ids: string[]): Content {
  const extra: Record<string, PathDef> = {};
  for (const id of ids) {
    const path = everydayPath(id);
    if (path) extra[id] = path;
  }
  return Object.keys(extra).length ? { ...content, paths: { ...extra, ...content.paths } } : content;
}

// This is the complete player-facing list, independent of the DM prompt budget.
export function pathLibrary(player: import("./types.js").Character, content: Content) {
  const room = Object.values(player.paths).filter((x) => x.status === "active").length < MAX_ACTIVE_PATHS;
  return Object.values(player.paths).map((p) => {
    const def = everydayPath(p.pathId) ?? content.paths[p.pathId]!;
    return {
      ...p,
      name: def.name,
      complete: p.tier === maxTier(def),
      canSlot: p.status === "dormant" && p.tier < maxTier(def) && room,
    };
  });
}

// Qualified variants share a technique but keep independent records and slots.
export function siblingPractice(id: string, tier: number, player: import("./types.js").Character) {
  if (!id.startsWith("everyday_") || tier >= 3) return 0;
  const suffix = "_" + id.split("_").at(-1);
  return Object.values(player.paths).some(
    (p) => p.pathId !== id && p.pathId.startsWith("everyday_") && p.pathId.endsWith(suffix) && p.tier >= 4,
  )
    ? 0.25
    : 0;
}
