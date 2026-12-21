import { toSlotIndex } from "./calendar.js";
import type { Bond, Emit } from "./relationships.js";
import type { GameState } from "./types.js";
import { romanceAllowed, STAGES, type World } from "./world.js";
import { npcCommitment } from "./npcBonds.js";

export const ROMANCE_VISITS = ["court", "date", "confess", "commit", "discuss_partners", "end_romance"] as const;
export type RomanceVisit = (typeof ROMANCE_VISITS)[number];

export type RelationshipPreference = "exclusive" | "open" | "conditional";

export interface Romance {
  nonexclusive?: { agreedAt: number; disclosedPartners: string[] };
  stage: "none" | "interested" | "courting" | "dating" | "partner";
  attraction: number;
  since: number;
  lastWeek: number;
  cooldownUntil?: number;
}

/** Courtship is allowed (from 15, between age-mates). Anything sexual is gated separately by sexualContentAllowed. */
export function romanceEligible(w: World, s: GameState, id: string) {
  return romanceAllowed(w, s, id).ok;
}

function activePartners(w: World, s: GameState, id: string): string[] {
  return Object.entries(s.bonds)
    .filter(
      ([otherId, bond]) =>
        otherId !== id &&
        romanceEligible(w, s, otherId) &&
        ["courting", "dating", "partner"].includes(bond.romance?.stage ?? ""),
    )
    .map(([otherId]) => otherId)
    .sort();
}

function permitsNonexclusive(w: World, s: GameState, id: string): boolean {
  const preference = w.npcs[id]?.relationship_preference;
  return (
    romanceEligible(w, s, id) &&
    (preference === "open" || preference === "conditional") &&
    !!s.bonds[id]?.romance?.nonexclusive
  );
}

function discussPartners(
  w: World,
  s: GameState,
  id: string,
  b: Bond,
  now: number,
  week: number,
  emit: Emit,
): string | undefined {
  const preference = w.npcs[id]?.relationship_preference;
  if (preference !== "open" && preference !== "conditional") return "They want an exclusive relationship.";
  const previous = b.romance?.nonexclusive;
  // The initial agreement is an explicit choice by this companion based on trust and values.
  if (
    !previous &&
    (b.axes.trust < 40 ||
      (preference === "conditional" && (STAGES.indexOf(b.stage) < 4 || b.axes.trust < 60 || b.axes.affection < 50)))
  )
    return "They need more trust before agreeing to a nonexclusive relationship.";
  const partners = activePartners(w, s, id);
  if (previous && JSON.stringify(previous.disclosedPartners) === JSON.stringify(partners))
    return "You have already discussed your current relationships.";
  b.romance ??= { stage: "none", attraction: 0, since: now, lastWeek: week - 1 };
  b.romance.nonexclusive = { agreedAt: previous?.agreedAt ?? now, disclosedPartners: partners };
  b.lastContact = now;
  s.player.effort--;
  emit(previous ? "rel.partners_disclosed" : "rel.nonexclusive_agreed", { npcId: id, partners });
}

export function romanceVisit(w: World, s: GameState, id: string, action: RomanceVisit, emit: Emit): string | undefined {
  if (!romanceEligible(w, s, id)) return "This relationship remains platonic.";
  const b = s.bonds[id];
  if (!b) return "You need to know each other first.";
  const openness = w.npcs[id]?.romantic_openness;
  if (typeof openness !== "number" || openness < 1) return "They are not open to courtship.";
  const now = toSlotIndex(s.clock);
  const week = Math.floor(now / 21);
  let romance = b.romance;
  if (action === "end_romance") {
    if (!romance || (romance.stage === "none" && !romance.nonexclusive)) return "There is no courtship to end.";
    b.romance = { stage: "none", attraction: 0, since: now, lastWeek: week, cooldownUntil: now + 84 };
    emit("rel.romance_ended", { npcId: id });
    return;
  }
  if (npcCommitment(s, id)) return "They have a romantic commitment of their own.";
  if (romance?.cooldownUntil && now < romance.cooldownUntil) return "Give them some space.";
  if (b.promise || s.player.effort < 1 || s.player.injuredSlots > 0) return "You need a free, healthy shift.";
  if (STAGES.indexOf(b.stage) < 3 || b.axes.trust < 30 || b.axes.affection < 30 || !b.deeds.length)
    return "Build a genuine friendship first.";
  if (action === "discuss_partners") return discussPartners(w, s, id, b, now, week, emit);
  if (romance?.lastWeek === week) return "You have already made time for this courtship this week.";
  const others = activePartners(w, s, id);
  if (
    others.length &&
    (!permitsNonexclusive(w, s, id) || others.some((otherId) => !permitsNonexclusive(w, s, otherId)))
  )
    return "Every companion involved must agree to a nonexclusive relationship first.";

  if (action === "court") {
    if (romance && !["none", "interested"].includes(romance.stage)) return "Spend time together on a date instead.";
    romance ??= { stage: "none", attraction: 0, since: now, lastWeek: -Infinity };
    b.romance = romance;
    romance.attraction = Math.min(
      50,
      b.axes.familiarity + 10,
      romance.attraction + Math.max(2, Math.floor(openness / 10)),
    );
    if (romance.stage === "none" && romance.attraction >= 30) {
      romance.stage = "interested";
      romance.since = now;
    }
  } else if (action === "date") {
    if (!romance || romance.attraction < 50) return "They are not ready to accept a date.";
    if (romance.stage === "interested") {
      romance.stage = "courting";
      romance.since = now;
    } else if (!["courting", "dating", "partner"].includes(romance.stage))
      return "They are not ready to accept a date.";
    romance.attraction = Math.min(
      100,
      b.axes.familiarity + 10,
      romance.attraction + Math.max(2, Math.floor(openness / 10)),
    );
  } else if (action === "confess") {
    if (
      !romance ||
      romance.stage !== "courting" ||
      now - romance.since < 63 ||
      romance.attraction < 65 ||
      STAGES.indexOf(b.stage) < 4 ||
      b.axes.trust < 55
    )
      return "They are not ready to make that commitment.";
    romance.stage = "dating";
    romance.since = now;
  } else if (action === "commit") {
    if (
      !romance ||
      romance.stage !== "dating" ||
      now - romance.since < 84 ||
      romance.attraction < 80 ||
      b.stage !== "confidant" ||
      b.axes.trust < 75
    )
      return "They are not ready to become partners.";
    romance.stage = "partner";
    romance.since = now;
  }
  if (!romance) return "There is no mutual courtship.";
  romance.lastWeek = week;
  b.lastContact = now;
  s.player.effort--;
  emit("rel.romance_visit", { npcId: id, action, stage: romance.stage, attraction: romance.attraction });
}

export function strandRomance(b: Bond, now: number) {
  if (b.romance && b.axes.trust < 20 && (b.romance.stage !== "none" || b.romance.nonexclusive)) {
    b.romance = { stage: "none", attraction: 0, since: now, lastWeek: Math.floor(now / 21), cooldownUntil: now + 84 };
    return true;
  }
  return false;
}
