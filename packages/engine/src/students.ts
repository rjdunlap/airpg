import { applyBirthProfile } from "./birth.js";
import { everydayPath } from "./everyday.js";
import type { Content } from "./content.js";
import type { Character, Clock, GameState } from "./types.js";
import { DAILY_EFFORT, tierThreshold, checkGates } from "./progression.js";
import type { World } from "./world.js";
import { toSlotIndex } from "./calendar.js";

export interface Learner {
  character: Character;
  seed: number;
  calls: number;
  practice: GameState["practice"];
}

/** Everyone past four already talks well enough to start on Letters. It takes no slot and no lessons. */
export function grownSpeech(content: Content): Character["paths"][string] {
  return { pathId: "speech", tier: 2, steps: tierThreshold(content.paths.speech!, 2), status: "dormant" };
}

export function learners(w: World, content: Content, clock: Clock, seed: number) {
  const roster: Record<string, Learner> = {};
  for (const n of Object.values(w.npcs)) {
    if (!n.training || n.born === undefined) continue;
    const bornYear = n.born - w.epochYear + 1;
    const age = clock.year - bornYear;
    const paths: Character["paths"] = {};
    for (const [pathId, tier] of Object.entries(n.training.prior ?? {})) {
      paths[pathId] = {
        pathId,
        tier,
        steps: tierThreshold(everydayPath(pathId) ?? content.paths[pathId]!, tier),
        status: "active",
      };
    }
    if (content.paths.speech && !paths.speech && age >= 4) paths.speech = grownSpeech(content);
    const adult = age >= 18;
    const character: Character = {
      id: n.id,
      name: n.name,
      bornYear,
      age,
      paths,
      stats: adult
        ? { body: 30, mana: 30, mind: 35, spirit: 30, presence: 25 }
        : { body: 6, mana: 7, mind: 10, spirit: 15, presence: 6 },
      advanced: {},
      unallocated: 0,
      skillSeeds: 0,
      seeds: [],
      achievements: [],
      examsPassed: [],
      mentorApprovals: [],
      effort: DAILY_EFFORT,
      injuredSlots: 0,
      flags: [],
    };
    applyBirthProfile(character,content,n.birth);
    // Stable across changes in roster ordering. No draw from the player's stream.
    const personal = Array.from(n.id).reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), seed);
    roster[n.id] = { character, seed: personal, calls: 0, practice: {} };
  }
  return roster;
}

// Rotate through priorities on successive days, skipping locked or held paths.
export function lesson(c: Character, plan: string[], content: Content, clock: Clock) {
  const day = Math.floor(toSlotIndex(clock) / 3);
  // In school every other morning goes to the first listed specialty.
  const start = c.flags.includes("enrolled") ? (day % 2 === 0 ? 0 : Math.floor(day / 2)) : day;
  for (let i = 0; i < plan.length; i++) {
    const id = plan[(((start + i) % plan.length) + plan.length) % plan.length]!;
    const path = content.paths[id]!;
    if (path.category === "elite") continue;
    const p = c.paths[id];
    if (!p && checkGates(c, path.unlockGates, id).length) continue;
    if (
      p &&
      (p.status !== "active" ||
        (p.steps >= tierThreshold(path, p.tier + 1) && checkGates(c, path.tierGates?.[p.tier + 1], id).length))
    )
      continue;
    const drill = path.drills
      .filter((d) => d.designTier <= (p?.tier ?? 0))
      .sort((a, b) => b.designTier - a.designTier)[0];
    if (drill) return { path, drill };
  }
}
