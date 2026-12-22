// Optional time skips: the player says how long and what to put first; the engine picks the drills.
import { activityDrill, activityId, everydayPath } from "./everyday.js";
import { LONGEST_TERM_WEEKS } from "./calendar.js";
import type { Content } from "./content.js";
import { checkGates, maxTier, tierThreshold } from "./progression.js";
import type { Character, PathDef } from "./types.js";

export const MAX_SKIP_FOCUS = 3;
export const MAX_SKIP_WEEKS = LONGEST_TERM_WEEKS; // one season

/** Turn focus entries into Path ids. Unknown words and trivial motions come back as undefined. */
export function skipPath(entry: string, c: Character, content: Content): string | undefined {
  if (Object.hasOwn(c.paths, entry)) return entry;
  if (Object.hasOwn(content.paths, entry) || everydayPath(entry)) return entry;
  return activityId(entry);
}

/** The hardest drill within reach, so a long skip moves on as the skill grows. */
export function skipDrill(path: PathDef, tier: number): string | undefined {
  return path.drills
    .filter((d) => d.designTier <= tier)
    .sort((a, b) => b.designTier - a.designTier || b.baseSteps - a.baseSteps)[0]?.id;
}

/** The first choice gets the most sessions: 2:1 for two choices, 3:2:1 for three. */
export function skipOrder(count: number): number[] {
  return count >= 3 ? [0, 1, 0, 2, 0, 1] : count === 2 ? [0, 0, 1] : count === 1 ? [0] : [];
}

/** Skills the player already practises and could put first. ready is false while one waits at a
 *  threshold for a birthday, a teacher or a test, when practice alone earns nothing. */
export function skipChoices(c: Character, content: Content): { id: string; name: string; tier: number; ready: boolean }[] {
  return Object.values(c.paths).flatMap((p) => {
    const def = everydayPath(p.pathId) ?? content.paths[p.pathId];
    if (!def || p.status !== "active" || !def.drills.length || def.category === "elite" || def.inherited || p.tier >= maxTier(def)) return [];
    return [{ id: p.pathId, name: def.name.replace(/^Path of (the )?/, ""), tier: p.tier,
      ready: p.steps < tierThreshold(def, p.tier + 1) || !checkGates(c, def.tierGates?.[p.tier + 1], def.id).length }];
  });
}
