import type { GameState } from "../src/index.js";

/** A child a few days in: Walking and Speech found, made active and practised to tier 1. A new game
 *  starts with neither (see first-skills.test.ts). */
export function settled(s: GameState): GameState {
  for (const pathId of ["footing", "speech"]) s.player.paths[pathId] = { pathId, steps: 10, tier: 1, status: "active" };
  return s;
}
