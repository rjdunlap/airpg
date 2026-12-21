import type { Content } from "./content.js";
import { TIER_LADDERS } from "./progression.js";
import type { Character, Clock } from "./types.js";
import { toSlotIndex } from "./calendar.js";
import type { Emit } from "./relationships.js";
import { upgradeMagic } from "./magic.js";

export interface ClassDef {
  id: string;
  name: string;
  duty: string;
  basicFeature?: "capacity" | "channels";
  adeptFeature?: "capacity" | "channels";
  qualifyingPaths: { pathId: string; minTier: number }[];
}

export interface ClassProgress {
  classId: string;
  rank: "basic" | "adept";
  tier: number;
  steps: number;
  lastPracticeDay?: number;
}

export const CLASS_MIN_AGE = 12;
export const CLASS_DAILY_STEPS = 8;

/** Check the clock and actual earned Path tiers, including dormant tiers. */
export function classOptions(character: Character, content: Content, clock: Clock): ClassDef[] {
  const born = character.bornYear;
  if (character.classPath || born === undefined || !Number.isInteger(born) || clock.year - born < CLASS_MIN_AGE)
    return [];
  return (content.classPaths ?? []).filter((def) =>
    def.qualifyingPaths.some((gate) => (character.paths[gate.pathId]?.tier ?? 0) >= gate.minTier),
  );
}

export function chooseClass(character: Character, content: Content, clock: Clock, id: string, emit: Emit): boolean {
  if (!classOptions(character, content, clock).some((def) => def.id === id)) return false;
  character.classPath = { classId: id, rank: "basic", tier: 0, steps: 0 };
  emit("class_chosen", { classId: id });
  return true;
}

/** A qualifying, productive practice slot contributes once per game day. */
export function progressClass(
  character: Character,
  content: Content,
  clock: Clock,
  pathId: string | undefined,
  emit: Emit,
) {
  const progress = character.classPath;
  if (!progress || (progress.rank === "adept" && progress.tier >= 10)) return;
  const def = content.classPaths?.find((entry) => entry.id === progress.classId);
  if (!def || (pathId !== undefined && !def.qualifyingPaths.some((gate) => gate.pathId === pathId))) return;
  const day = Math.floor(toSlotIndex(clock) / 3);
  if (progress.lastPracticeDay === day) return;
  progress.lastPracticeDay = day;
  const ladder = TIER_LADDERS.basic.map((steps) => steps * (progress.rank === "adept" ? 2 : 1));
  progress.steps = Math.min(ladder[9]!, progress.steps + CLASS_DAILY_STEPS);
  emit("class_practice", { classId: def.id, rank: progress.rank, steps: progress.steps });
  while (progress.tier < 10 && progress.steps >= ladder[progress.tier]!) {
    progress.tier++;
    emit("class_tier_reached", { classId: def.id, rank: progress.rank, tier: progress.tier });
  }
  if (progress.tier !== 10) return;
  const feature = progress.rank === "basic" ? def.basicFeature : def.adeptFeature;
  const grade = progress.rank === "basic" ? "lesser" : "greater";
  if (feature) upgradeMagic(character, feature, emit);
  else {
    character.seeds.push({ pathId: def.id, grade });
    character.skillSeeds = character.seeds.length;
  }
  emit("class_completed", { classId: def.id, rank: progress.rank, ...(feature ? { feature } : { seedGrade: grade }) });
  if (progress.rank === "basic") {
    progress.rank = "adept";
    progress.steps = 0;
    progress.tier = 0;
    emit("class_promoted", { classId: def.id, rank: "adept" });
  }
}
