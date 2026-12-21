import type { Content } from "./content.js";
import type { AdvancedAttribute, Character } from "./types.js";
import type { Emit } from "./relationships.js";

export const BASE_ATTRIBUTE_SLOTS = 2;
export const ADVANCED_ATTRIBUTE_IDS = ["talent", "endurance", "focus", "channelcraft"] as const;

export interface AttributeDef {
  id: AdvancedAttribute;
  name: string;
  pathId: string;
  minTier: number;
}

export function attributeSlots(c: Character): number {
  return BASE_ATTRIBUTE_SLOTS + (c.classPath?.rank === "adept" && c.classPath.tier === 10 ? 1 : 0);
}

export function attributeOffers(
  c: Character,
  content: Content,
): { id: AdvancedAttribute; name: string; value: number }[] {
  const earned = (content.attributeOffers ?? [])
    .filter((def) => (c.paths[def.pathId]?.tier ?? 0) >= def.minTier)
    .map((def) => ({ id: def.id, name: def.name, value: 10 }));
  if (c.talentOffered) earned.push({ id: "talent", name: "Talent", value: c.talentOffered });
  return earned.filter(
    (offer, index) => c.advanced[offer.id] === undefined && earned.findIndex((o) => o.id === offer.id) === index,
  );
}

export function acceptAttribute(c: Character, content: Content, id: string, emit: Emit): boolean {
  if (Object.keys(c.advanced).length >= attributeSlots(c)) return false;
  const offer = attributeOffers(c, content).find((entry) => entry.id === id);
  if (!offer) return false;
  c.advanced[offer.id] = offer.value;
  if (offer.id === "talent") delete c.talentOffered;
  emit("advanced_attribute", { attribute: offer.id, value: offer.value });
  return true;
}

// Preserve the existing Talent milestone. Store the reward as an offer if the slots are full.
export function grantTalent(c: Character, content: Content, value: number, emit: Emit) {
  if (c.advanced.talent !== undefined) return;
  c.talentOffered = Math.max(value, c.talentOffered ?? 0);
  if (!acceptAttribute(c, content, "talent", emit)) emit("attribute_offered", { attribute: "talent" });
}
