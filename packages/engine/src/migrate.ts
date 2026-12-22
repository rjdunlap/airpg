// Brings older saves up to the current ruleset, one step at a time.
//   10 to 11: the 252-day year became a full-length one.
//   11 to 12: the daily effort count and single fatigue number became physical and mental exhaustion.
//   12 to 13: Letters split into Speech (spoken) and Letters (written).
//   13 to 14: the setup question and its bonuses went; everyone remembers the same Earth subjects.
import { oldSlotIndex, toSlotIndex } from "./calendar.js";
import { activityId } from "./everyday.js";
import { grownSpeech } from "./students.js";
import { MAX_ACTIVE_PATHS, recallEarth } from "./progression.js";
import type { GameState } from "./types.js";
import type { CompiledWorld } from "./world.js";

// Saved times are absolute slot, day or week numbers. Every one moves by the same amount, so "three
// weeks ago" stays three weeks ago.
const SLOTS = new Set(["since", "met", "lastContact", "lastMet", "agreedAt", "cooldownUntil", "at", "from", "until", "lightUntil", "guardUntil", "ritualRecoveryUntil"]);
const DAYS = new Set(["lastDay", "lastPracticeDay", "lastWorkDay"]);
const WEEKS = new Set(["week", "lastWeek", "lastServiceWeek"]);

function shift(value: unknown, slots: number): void {
  if (!value || typeof value !== "object") return;
  if ("term" in value && "slot" in value) return; // a calendar date, still valid as written
  for (const [key, v] of Object.entries(value)) {
    const by = SLOTS.has(key) ? slots : DAYS.has(key) ? slots / 3 : WEEKS.has(key) ? slots / 21 : 0;
    if (typeof v === "number") (value as Record<string, unknown>)[key] = v + by;
    else shift(v, slots);
  }
}

function lengthenYear(s: GameState, world: CompiledWorld["world"]): void {
  const slots = toSlotIndex(s.clock) - oldSlotIndex(s.clock); // always whole weeks
  for (const part of [s.player, s.practice, s.bonds, s.offscreen, s.creations]) shift(part, slots);
  const dates = new Map(world.events.map((e) => [e.id, e.at]));
  s.schedule = s.schedule.map((e) => ({ ...e, at: { ...(dates.get(e.id) ?? e.at) } }));
  s.shortYearsUntil = { ...s.clock };
}

function exhaustion(s: GameState): void {
  for (const c of [s.player, ...Object.values(s.offscreen?.learners ?? {}).map((l) => l.character)]) {
    const old = c as typeof c & { effort?: number; needs?: { fatigue?: number } };
    delete old.effort;
    if (old.needs && old.needs.fatigue !== undefined)
      c.needs = { hunger: old.needs.hunger, physical: old.needs.fatigue, mental: old.needs.fatigue };
  }
}

/** The old Letters taught speech up to tier III and reading after that, so its progress becomes
 *  Speech, and a player who had learned to read keeps the same tier in Letters too. */
function splitSpeech(s: GameState): void {
  const { paths } = s.player;
  const old = paths.letters;
  const reads = !!old && old.tier >= 4;
  if (old) {
    paths.speech = { ...old, pathId: "speech" };
    if (!reads) delete paths.letters;
  }
  // Talking and listening used to be everyday skills of their own. The better record wins.
  const merged = Object.keys(paths).filter((id) => id.startsWith("everyday_") && activityId(id.slice(9).replaceAll("_", " ")) === "speech");
  for (const id of merged) {
    if (paths[id]!.steps > (paths.speech?.steps ?? -1)) paths.speech = { ...paths[id]!, pathId: "speech" };
    delete paths[id];
  }
  if (reads && Object.values(paths).filter((p) => p.status === "active").length > MAX_ACTIVE_PATHS) paths.speech!.status = "dormant";

  // Practice counters: listening and conversation were always speech; the rest follows the skill.
  for (const record of [s.practice, s.drillsToday] as Record<string, unknown>[]) {
    for (const key of Object.keys(record)) {
      const [, id, rest = ""] = /^([a-z_]+)(.*)$/.exec(key) ?? [];
      if (id && merged.includes(id)) delete record[key];
      if (id !== "letters") continue;
      const spoken = /^:(listening|conversation)/.test(rest);
      if (spoken || !rest || rest.startsWith("@")) record["speech" + rest] = structuredClone(record[key]);
      if (spoken || !reads) delete record[key];
    }
  }
  for (const work of s.creations ?? []) if (merged.includes(work.pathId) || (work.pathId === "letters" && !reads)) work.pathId = "speech";
}

/** Returns the save ready for `compiled`, or unchanged if there is nothing to convert. */
export function migrateSave(saved: GameState, compiled: CompiledWorld): GameState {
  const { world, content } = compiled;
  const from = [10, 11, 12, 13].find((v) => saved.ruleset === `${world.id}@${v}`);
  if (!from || content.id !== `${world.id}@14`) return saved;
  const s = structuredClone(saved);
  if (from < 11) lengthenYear(s, world);
  if (from < 12) exhaustion(s);
  if (from < 13) splitSpeech(s);
  if (from < 13) for (const { character: c } of Object.values(s.offscreen?.learners ?? {})) if (!c.paths.speech && (c.age ?? 0) >= 4) c.paths.speech = grownSpeech(content);
  s.player.achievements = s.player.achievements.filter((id) => !id.startsWith("knack:"));
  recallEarth(s.player, content);
  s.ruleset = content.id;
  return s;
}
