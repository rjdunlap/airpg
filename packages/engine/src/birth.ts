import type { Character, AdvancedAttribute } from "./types.js";
import type { Content } from "./content.js";
import { tierThreshold } from "./progression.js";

export interface BirthProfile {
  capacity: number;
  channels: number;
  lineage?: string;
  innate?: Partial<Record<AdvancedAttribute, number>>;
  affinity?: {id:string;grade:import("./rituals.js").AffinityGrade};
}

/** Canon is the sole source of birth features. These records never come from player intents. */
export function applyBirthProfile(character: Character, content: Content, profile?: BirthProfile) {
  const capacity = profile?.capacity ?? 12;
  character.magic = { capacity, remaining: capacity, channels: profile?.channels ?? 4, spells: {} };
  character.advanced = { ...profile?.innate };
  if(profile?.affinity)character.affinities={[profile.affinity.id]:profile.affinity.grade};
  const lineage = profile?.lineage;
  if (lineage) {
    const def = content.paths[lineage]!;
    character.paths[lineage] = { pathId: lineage, tier: 1, steps: tierThreshold(def, 1), status: "active" };
  }
}
