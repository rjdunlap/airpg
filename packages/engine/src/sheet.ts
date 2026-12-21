import type { GameState, StatId } from "./types.js";
import type { Content } from "./content.js";
import { STAT_IDS } from "./types.js";
import type { World } from "./world.js";
import { formatWorldDate, knows } from "./world.js";
import { dailyEffort, grade, maxTier, tierThreshold } from "./progression.js";
import { everydayPath } from "./everyday.js";
import { manualTally } from "./engine.js";
import { relationshipWindow } from "./status.js";

const STAT_LABELS: Record<StatId, string> = { body: "Body", mana: "Mana", mind: "Mind", spirit: "Spirit", presence: "Presence" };

/**
 * The player's own Tally as a display-ready sheet. Every number comes from engine state;
 * hosts only lay it out. Private to the player: never hand it to an NPC or the narrator as
 * something another character knows. Before the Tally wakes (age 4) only the basics show.
 */
export function playerSheet(world: World, content: Content, s: GameState) {
  const c = s.player;
  const tally = manualTally(s);
  const paths = tally
    ? Object.values(c.paths).flatMap((p) => {
        const def = everydayPath(p.pathId) ?? content.paths[p.pathId];
        if (!def) return [];
        const top = maxTier(def);
        const from = tierThreshold(def, p.tier);
        const to = p.tier >= top ? from : tierThreshold(def, p.tier + 1);
        return [{
          id: p.pathId,
          name: def.name,
          category: def.category,
          tier: p.tier,
          maxTier: top,
          steps: p.steps,
          nextAt: p.tier >= top ? undefined : to,
          progress: p.tier >= top ? 1 : Math.max(0, Math.min(1, (p.steps - from) / Math.max(1, to - from))),
          active: p.status === "active",
        }];
      }).sort((a, b) => Number(b.active) - Number(a.active) || b.tier - a.tier || a.name.localeCompare(b.name))
    : [];
  const classDef = c.classPath && content.classPaths?.find((x) => x.id === c.classPath!.classId);
  const pending = s.pending ? s.schedule.find((e) => e.id === s.pending)?.name : undefined;
  return {
    name: [c.name, c.familyName].filter(Boolean).join(" "),
    age: c.age,
    date: formatWorldDate(world, s.clock),
    tallyAwake: tally,
    stats: tally ? STAT_IDS.map((id) => ({ id, label: STAT_LABELS[id], grade: grade(c.stats[id] ?? 0), value: c.stats[id] ?? 0 })) : [],
    effort: { current: c.effort, max: dailyEffort(c) },
    injured: c.injuredSlots > 0,
    unallocated: tally ? c.unallocated : 0,
    paths,
    classPath: tally && c.classPath && classDef ? { name: classDef.name, rank: c.classPath.rank, tier: c.classPath.tier } : undefined,
    purse: tally && c.economy ? { coins: c.economy.coins, merits: c.economy.merits } : undefined,
    // Only people the player has met, by their relationship stage; no hidden scores.
    people: relationshipWindow(world, s)
      .filter((r) => knows(s, r.npcId))
      .map((r) => ({ name: r.name, attitude: r.attitude })),
    happening: pending,
  };
}
export type PlayerSheet = ReturnType<typeof playerSheet>;
