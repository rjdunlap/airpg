import { spent } from "./needs.js";
import type { Content } from "./content.js";
import type { Character, GameState, PathDef } from "./types.js";
import { wallet, earnedTier, type EconomyDef } from "./economy.js";
import { tierThreshold } from "./progression.js";
import { upgradeMagic } from "./magic.js";
import type { Emit } from "./relationships.js";

export type AffinityGrade = 1 | 2 | 3 | 4;
export const AFFINITY_GRADES = ["Weak", "Moderate", "Strong", "Potent"] as const;

export interface AffinityDef {
  id: string;
  name: string;
  components?: string[];
}

export interface RitualDef {
  id: string;
  name: string;
  kind: "acquire" | "strengthen" | "combine" | "lineage";
  target?: string;
  from: number;
  ingredients: Record<string, number>;
  dc: number;
  reward?: "endurance" | "capacity" | "affinity_slot";
}

export function affinitySlots(c: Character): number {
  return (
    1 +
    ((c.paths.lineage_saltash?.tier ?? 0) >= 2 ? 1 : 0) +
    (c.classPath?.classId === "class_circlewright" && c.classPath.rank === "adept" && c.classPath.tier === 10 ? 1 : 0)
  );
}
export function affinityGrade(c: Character, content: Content, id: string | undefined): number {
  if (!id) return 0;
  const affinities = c.affinities ?? {};
  let grade = affinities[id] ?? 0;
  for (const def of content.affinities ?? []) {
    if (def.components?.includes(id)) grade = Math.max(grade, (affinities[def.id] ?? 0) - 1);
    if (def.id === id && def.components?.every((component) => affinities[component]))
      grade = Math.max(grade, Math.min(...def.components.map((component) => affinities[component]!)) - 1);
  }
  return grade;
}

export function spellCost(c: Character, content: Content, def: import("./magic.js").SpellDef): number {
  return Math.max(1, def.cost - Math.ceil(affinityGrade(c, content, def.affinity) / 2));
}

export function elixirId(recipeId: string) {
  return "elixir_" + recipeId;
}

export function recipeKnown(c: Character, r: RitualDef, content: Content): boolean {
  if ((c.age ?? 0) < 12) return false;
  if (r.kind === "lineage") return !!r.target && (c.paths[r.target]?.tier ?? 0) > 0;
  if (!(earnedTier(c, "letters", 5) || earnedTier(c, "herbalism", 3))) return false;
  // Academy alchemists teach the basic affinity recipes to students who can read the diagrams.
  return (
    (c.flags.includes("enrolled") || c.flags.includes("graduated")) &&
    (r.kind !== "combine" || (content.affinities ?? []).some((a) => a.id === r.target))
  );
}

export function brew(s: GameState, content: Content, id: string, emit: Emit): boolean {
  const recipe = content.rituals?.find((r) => r.id === id);
  const c = s.player;
  if (!recipe || !recipeKnown(c, recipe, content) || c.injuredSlots || spent(c, ["mental"])) return false;
  if (Object.entries(recipe.ingredients).some(([item, count]) => (c.economy?.items[item] ?? 0) < count)) return false;
  const e = wallet(c);
  for (const [item, count] of Object.entries(recipe.ingredients)) e.items[item]! -= count;
  const potion = elixirId(id);
  e.items[potion] = (e.items[potion] ?? 0) + 1;
  emit("elixir_brewed", { recipeId: id, itemId: potion });
  return true;
}

export function ritualTarget(
  s: GameState,
  content: Content,
  recipe: RitualDef,
  requested?: string,
): string | undefined {
  const c = s.player;
  if (
    !recipeKnown(c, recipe, content) ||
    s.clock.slot !== 2 ||
    c.injuredSlots ||
    spent(c, ["aether"]) ||
    (c.economy?.items[elixirId(recipe.id)] ?? 0) < 1
  )
    return;
  const id = recipe.kind === "strengthen" ? requested : recipe.target;
  if (!id) return;
  if (recipe.kind === "lineage") {
    const path = c.paths[id];
    if (path?.status === "active" && path.tier === recipe.from) return id;
    return;
  }
  const def = content.affinities?.find((a) => a.id === id);
  if (!def) return;
  const affinities = c.affinities ?? {};
  if (recipe.kind === "acquire") {
    if (!def.components && !affinities[id] && Object.keys(affinities).length < affinitySlots(c)) return id;
  } else if (recipe.kind === "strengthen") {
    if (affinities[id] === recipe.from && recipe.from < 4) return id;
  } else if (recipe.kind === "combine") {
    if (!affinities[id] && def.components?.every((component) => affinities[component])) return id;
  }
}

export function performRitual(
  s: GameState,
  content: Content,
  recipe: RitualDef,
  target: string,
  roll: number,
  emit: Emit,
): boolean {
  const c = s.player;
  // Called only after eligibility checks, with the engine's own roll.
  wallet(c).items[elixirId(recipe.id)]!--;
  const total = roll + Math.floor(c.stats.spirit / 10);
  const passed = total >= recipe.dc;
  emit("ritual_resolved", { recipeId: recipe.id, roll, total, dc: recipe.dc, passed });
  if (!passed) return false;
  if (recipe.kind === "lineage") {
    const p = c.paths[target]!;
    p.tier++;
    p.steps = tierThreshold(content.paths[target]!, p.tier);
    if (p.tier === 3) p.status = "dormant";
    if (recipe.reward === "capacity") upgradeMagic(c, "capacity", emit);
    if (recipe.reward === "endurance") {
      if (c.advanced.endurance !== undefined) c.advanced.endurance = Math.min(100, c.advanced.endurance + 10);
      else c.unallocated += 3;
    }
    emit("lineage_advanced", { pathId: target, tier: p.tier, reward: recipe.reward });
  } else {
    const affinities = (c.affinities ??= {});
    if (recipe.kind === "combine") {
      const parts = content.affinities!.find((a) => a.id === target)!.components!;
      affinities[target] = Math.min(...parts.map((id) => affinities[id]!)) as AffinityGrade;
      for (const id of parts) delete affinities[id];
    } else affinities[target] = (recipe.from + 1) as AffinityGrade;
    emit("affinity_changed", { affinityId: target, grade: affinities[target], kind: recipe.kind });
  }
  return true;
}

const record = (raw: unknown): Record<string, unknown> =>
  raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
const integer = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
export function compileRituals(
  raw: Record<string, unknown>,
  paths: Record<string, PathDef>,
  economy: EconomyDef | undefined,
  err: (s: string) => void,
) {
  const affinities: AffinityDef[] = [];
  const rituals: RitualDef[] = [];
  if (raw.affinities !== undefined && !Array.isArray(raw.affinities)) err("Affinities must be a list");
  for (const entry of Array.isArray(raw.affinities) ? raw.affinities.map(record) : []) {
    const { id, name, components } = entry;
    if (
      typeof id !== "string" ||
      !/^aff_[a-z_]+$/.test(id) ||
      affinities.some((a) => a.id === id) ||
      typeof name !== "string" ||
      !name.trim() ||
      (components !== undefined &&
        (!Array.isArray(components) ||
          components.length !== 2 ||
          components[0] === components[1] ||
          components.some(
            (part) => typeof part !== "string" || !affinities.some((a) => a.id === part && !a.components),
          )))
    ) {
      err("Invalid affinity " + String(id));
      continue;
    }
    affinities.push({ id, name, ...(components ? { components: components as string[] } : {}) });
  }
  if (raw.rituals !== undefined && !Array.isArray(raw.rituals)) err("Rituals must be a list");
  for (const entry of Array.isArray(raw.rituals) ? raw.rituals.map(record) : []) {
    const { id, name, kind, target, from, dc, reward, ingredients } = entry;
    const goods = Object.entries(record(ingredients));
    const affinity = affinities.find((a) => a.id === target);
    const validKind =
      (kind === "acquire" && affinity && !affinity.components && from === 0) ||
      (kind === "combine" && affinity?.components && from === 0) ||
      (kind === "strengthen" && target === undefined && integer(from, 1, 3)) ||
      (kind === "lineage" &&
        typeof target === "string" &&
        Object.hasOwn(paths, target) &&
        paths[target]!.inherited &&
        integer(from, 1, 2) &&
        (reward === "endurance" || reward === "capacity" || reward === "affinity_slot"));
    if (
      !validKind ||
      typeof id !== "string" ||
      !/^rite_[a-z_0-9]+$/.test(id) ||
      rituals.some((r) => r.id === id) ||
      typeof name !== "string" ||
      !name.trim() ||
      !integer(dc, 5, 24) ||
      !goods.length ||
      goods.some(([item, count]) => !economy?.goods.some((g) => g.id === item) || !integer(count, 1, 10))
    ) {
      err("Invalid ritual " + String(id));
      continue;
    }
    rituals.push({
      id,
      name,
      kind: kind as RitualDef["kind"],
      from: from as number,
      dc,
      ingredients: Object.fromEntries(goods.map(([item, count]) => [item, Number(count)])),
      ...(typeof target === "string" ? { target } : {}),
      ...(kind === "lineage" ? { reward: reward as RitualDef["reward"] } : {}),
    });
  }
  return { affinities, rituals };
}
