import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadWorldById } from "../src/load.js";
import { newGameFromWorld, resolve, type CompiledWorld, type Content, type GameState, type Intent, type RoutineSlot, type StatId } from "../src/index.js";

/**
 * A whole childhood and academy played with legal intents only: weekly routines,
 * attending every scheduled event, unlocking paths when the engine allows it, and
 * spending stat points. This guards against unreachable gates (review finding 2)
 * and against elite paths arriving early (review finding 1).
 */
const contentDir = fileURLToPath(new URL("../../../content", import.meta.url));
const GRADUATION_YEAR = 15; // clock year of the New Year the player turns 18, in both worlds
const CRAFTS: Record<string, string[]> = { bellreach: ["lamp", "bellcraft"], stairhead: ["lanterns", "innkeeping"] };

function weekPlan(s: GameState, content: Content, PRIORITY: string[]): RoutineSlot[] {
  const active = PRIORITY.filter((id) => s.player.paths[id]?.status === "active");
  const best = (id: string) => {
    const tier = s.player.paths[id]!.tier;
    const drills = content.paths[id]!.drills.filter((d) => d.designTier <= tier);
    return drills.sort((a, b) => b.baseSteps - a.baseSteps)[0];
  };
  const week: RoutineSlot[] = [];
  for (let i = 0; i < 21; i++) {
    if (i % 3 === 2 || active.length === 0) week.push("rest");
    else {
      const id = active[(Math.floor(i / 3) * 2 + (i % 3)) % active.length]!;
      const d = best(id);
      week.push(d ? { pathId: id, drillId: d.id } : "rest");
    }
  }
  return week;
}

function campaign(compiled: CompiledWorld, crafts: string[], startId: string, seed: number) {
  const { content } = compiled;
  const PRIORITY = ["circles", "blade", "wards", "breath", "footing", "speech", "letters", ...crafts];
  const UNLOCKS = ["footing", "speech", "letters", "breath", ...crafts, "blade", "circles", "wards", "hourglass"];
  let s = newGameFromWorld(compiled, { seed, name: "Wren", start: startId });
  const go = (i: Intent) => (s = resolve(s, i, content).state);
  let guard = 0;
  while (s.clock.year < GRADUATION_YEAR && guard++ < 5000) {
    if (s.pending) { go({ kind: "attend" }); continue; }
    for (const id of UNLOCKS) if (!s.player.paths[id]) go({ kind: "unlock_path", pathId: id });
    // Skills found by doing them wait to be made active.
    for (const p of Object.values(s.player.paths)) if (p.status === "dormant" && p.tier === 0) go({ kind: "reactivate_path", pathId: p.pathId });
    const need: StatId[] = ["mana", "body", "spirit"];
    while (s.player.unallocated > 0) {
      const stat = need.sort((a, b) => s.player.stats[a] - s.player.stats[b])[0]!;
      const before = s.player.unallocated;
      go({ kind: "allocate", target: stat, amount: 1 });
      if (s.player.unallocated === before) break;
    }
    go({ kind: "routine", week: weekPlan(s, content, PRIORITY), weeks: 1 });
  }
  return s;
}

describe("legal campaign", () => {
  for (const [world, crafts] of Object.entries(CRAFTS)) {
   const compiled = loadWorldById(contentDir, world);
   for (const startId of Object.keys(compiled.world.starts)) {
    it(`reaches the academy goals by graduation from the ${world} ${startId} start`, () => {
      const s = campaign(compiled, crafts, startId, 11);
      const p = s.player.paths;
      expect(s.clock.year).toBeGreaterThanOrEqual(GRADUATION_YEAR);
      expect(p.blade?.tier ?? 0).toBeGreaterThanOrEqual(6);
      expect(p.circles?.tier ?? 0).toBeGreaterThanOrEqual(6);
      expect(p.wards).toBeDefined();
      expect(p.hourglass).toBeUndefined(); // elite: needs Dask's approval and age 15, which routines alone never grant
    }, 120_000); // a full-length childhood takes longer to simulate
   }
  }
});
