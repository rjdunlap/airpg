import type { Character, Clock } from "./types.js";
import type { Content } from "./content.js";
import { toSlotIndex } from "./calendar.js";
import type { Emit } from "./relationships.js";

export interface SpellDef {
  id: string;
  name: string;
  effect: "light" | "guard" | "mend";
  pathId: string;
  minTier: number;
  study: number;
  cost: number;
  flow: number;
  dc: number;
  affinity?: string;
}

export interface SpellProgress {
  study: number;
  familiarity: number;
  lastPracticeDay?: number;
}

export interface MagicState {
  capacity: number;
  remaining: number;
  channels: number;
  spells: Record<string, SpellProgress>;
  lightUntil?: number;
  guardUntil?: number;
}

export function ensureMagic(c: Character): MagicState {
  return (c.magic ??= { capacity: 12, remaining: 12, channels: 4, spells: {} });
}

export function spellOptions(c: Character, content: Content): SpellDef[] {
  return (content.spells ?? []).filter((def) => (c.paths[def.pathId]?.tier ?? 0) >= def.minTier);
}

export function magicTick(c: Character, clock: Clock) {
  const m = c.magic;
  if (!m) return;
  m.remaining = Math.min(m.capacity, m.remaining + 1);
  const now = toSlotIndex(clock);
  if (m.lightUntil !== undefined && now >= m.lightUntil) delete m.lightUntil;
  if (m.guardUntil !== undefined && now >= m.guardUntil) delete m.guardUntil;
}

export function studySpell(c: Character, def: SpellDef, emit: Emit) {
  const m = ensureMagic(c);
  const p = (m.spells[def.id] ??= { study: 0, familiarity: 0 });
  p.study = Math.min(def.study, p.study + 1 + Math.floor((c.advanced.focus ?? 0) / 20));
  emit("spell_studied", { spellId: def.id, study: p.study, required: def.study });
  if (p.study === def.study) emit("spell_learned", { spellId: def.id, name: def.name });
}

export function spellUseful(c: Character, def: SpellDef, clock: Clock): boolean {
  const m = c.magic!;
  const now = toSlotIndex(clock);
  if (def.effect === "mend") return c.injuredSlots > 0;
  if (def.effect === "light") return (m.lightUntil ?? -Infinity) <= now;
  return (m.guardUntil ?? -Infinity) <= now;
}

/** Applies a successful, relevant cast. The caller owns costs, checks, and elapsed time. */
export function applySpell(c: Character, def: SpellDef, clock: Clock, emit: Emit, affinity=0) {
  const m = c.magic!;
  const now = toSlotIndex(clock);
  const p = m.spells[def.id]!;
  const day = Math.floor(now / 3);
  if (p.lastPracticeDay !== day) {
    p.lastPracticeDay = day;
    p.familiarity = Math.min(20, p.familiarity + 1);
  }
  const power = 1 + Math.floor(c.stats.mana / 25) + Math.floor(affinity/2);
  switch (def.effect) {
    case "light":
      m.lightUntil = now + 3 + power;
      emit("spell_effect", { spellId: def.id, effect: "light", until: m.lightUntil });
      break;
    case "guard":
      m.guardUntil = now + 3 + power;
      emit("spell_effect", { spellId: def.id, effect: "guard", until: m.guardUntil });
      break;
    case "mend": {
      const healed = Math.min(c.injuredSlots, power);
      c.injuredSlots -= healed;
      emit("spell_effect", { spellId: def.id, effect: "mend", healedSlots: healed });
      break;
    }
  }
}

export function absorbInjury(c: Character, clock: Clock, emit: Emit): boolean {
  if (!c.magic || (c.magic.guardUntil ?? -Infinity) <= toSlotIndex(clock)) return false;
  delete c.magic.guardUntil;
  emit("ward_absorbed", { effect: "guard" });
  return true;
}

export function upgradeMagic(c: Character, feature: "capacity" | "channels", emit: Emit) {
  const magic = ensureMagic(c);
  if (feature === "capacity") magic.capacity += 4;
  else magic.channels += 1;
  emit("body_feature_upgraded", { feature, value: magic[feature] });
}
