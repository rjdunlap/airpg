import { toSlotIndex } from "./calendar.js";
import type { Bond, Emit } from "./relationships.js";
import type { GameState } from "./types.js";
import { romanceAllowed, STAGES, type World } from "./world.js";

export const ROMANCE_VISITS = ["court", "date", "confess", "commit", "end_romance"] as const;
export type RomanceVisit = (typeof ROMANCE_VISITS)[number];

export interface Romance {
  stage: "none" | "interested" | "courting" | "dating" | "partner";
  attraction: number;
  since: number;
  lastWeek: number;
  cooldownUntil?: number;
}

export function adultRomanceAllowed(w: World, s: GameState, id: string) {
  return s.player.flags.includes("graduated") && romanceAllowed(w, s, id).ok;
}

export function romanceVisit(w: World, s: GameState, id: string, action: RomanceVisit, emit: Emit): string | undefined {
  if (!adultRomanceAllowed(w, s, id)) return "This relationship remains platonic.";
  const b = s.bonds[id];
  if (!b) return "You need to know each other first.";
  const openness = w.npcs[id]?.romantic_openness;
  if (typeof openness !== "number" || openness < 1) return "They are not open to courtship.";
  const now = toSlotIndex(s.clock);
  const week = Math.floor(now / 21);
  let romance = b.romance;
  if (action === "end_romance") {
    if (!romance || romance.stage === "none") return "There is no courtship to end.";
    b.romance = { stage: "none", attraction: 0, since: now, lastWeek: week, cooldownUntil: now + 84 };
    emit("rel.romance_ended", { npcId: id });
    return;
  }
  if (romance?.cooldownUntil && now < romance.cooldownUntil) return "Give them some space.";
  if (b.promise || s.player.effort < 1 || s.player.injuredSlots > 0) return "You need a free, healthy shift.";
  if (STAGES.indexOf(b.stage) < 3 || b.axes.trust < 30 || b.axes.affection < 30 || !b.deeds.length)
    return "Build a genuine friendship first.";
  if (romance?.lastWeek === week) return "You have already made time for this courtship this week.";
  const other = Object.entries(s.bonds).some(
    ([npcId, other]) => npcId !== id && ["courting", "dating", "partner"].includes(other.romance?.stage ?? ""),
  );
  if (other && action !== "court") return "Resolve your existing romantic commitment first.";

  if (action === "court") {
    if (other) return "Resolve your existing romantic commitment first.";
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
  if (b.romance && b.axes.trust < 20 && b.romance.stage !== "none") {
    b.romance = { stage: "none", attraction: 0, since: now, lastWeek: Math.floor(now / 21), cooldownUntil: now + 84 };
    return true;
  }
  return false;
}
