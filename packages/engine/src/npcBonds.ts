import { compare, toSlotIndex } from "./calendar.js";
import type { Emit } from "./relationships.js";
import type { Romance } from "./romance.js";
import type { GameState } from "./types.js";
import { adultNpcEligible, npcCompletedAdult, npcAge, whereIs, type World } from "./world.js";

export interface NpcBond {
  people: [string, string];
  meetings: number;
  rapport: number;
  lastMet: number;
  romance?: Romance;
}

const pairId = (a: string, b: string) => [a, b].sort().join("|");
const committed = (bond: NpcBond) => ["courting", "dating", "partner"].includes(bond.romance?.stage ?? "");

export function npcCompany(s: GameState, id: string): NpcBond[] {
  return Object.values(s.offscreen?.npcBonds ?? {}).filter((bond) => bond.people.includes(id));
}

export function npcCommitment(s: GameState, id: string): NpcBond | undefined {
  return npcCompany(s, id).find(committed);
}

function playerCourtship(s: GameState, id: string, now: number): boolean {
  const bond = s.bonds[id];
  const romance = bond?.romance;
  if (!romance) return false;
  return ["courting", "dating", "partner"].includes(romance.stage) ||
    (romance.attraction > 0 && now - bond!.lastContact < 84);
}

/** Shared leisure is a real evening on the clock and friendship has no age-18 gate. */
export function socializeOffscreen(s: GameState, w: World, emit: Emit, busyNpc?: string) {
  const o = s.offscreen;
  if (!o || s.clock.day !== 3 || s.clock.slot !== 2) return;
  const now = toSlotIndex(s.clock);
  const bonds = (o.npcBonds ??= {});
  const available = new Set(Object.keys(w.npcs).filter((id) =>
    id !== busyNpc && (npcAge(w, id, s.clock) ?? -1) >= 4 &&
    !w.events.some((event) => compare(event.at, s.clock) === 0 && event.cast.includes(id)),
  ));
  const candidates: { people: [string, string]; location: string; priority: number }[] = [];
  for (const a of available) {
    const npc = w.npcs[a]!;
    const location = whereIs(w, a, s.clock);
    if (!location) continue;
    for (const b of npc.leisure_with ?? []) {
      if (a >= b || !available.has(b) || !w.npcs[b]?.leisure_with?.includes(a) || whereIs(w, b, s.clock) !== location)
        continue;
      const bond = bonds[pairId(a, b)];
      // Familiar company is attractive, but a partner has first call on the evening.
      const recent = bond && now - bond.lastMet <= 21 ? 1 : 0;
      const priority = bond && committed(bond) ? 100 : Math.floor((bond?.rapport ?? 0) / 25) - recent;
      candidates.push({ people: [a, b], location, priority });
    }
  }
  // Weekly rotation gives equally compatible acquaintances opportunities of their own.
  candidates.sort((a, b) => a.people.join("|").localeCompare(b.people.join("|")));
  const count = Math.max(1, candidates.length);
  const offset = ((Math.floor(now / 21) + s.seed) % count + count) % count;
  const rotated = [...candidates.slice(offset), ...candidates.slice(0, offset)];
  rotated.sort((a, b) => b.priority - a.priority);
  const graduation = w.events.find((event) => event.setFlags?.includes("graduated"));
  for (const { people, location } of rotated) {
    const [a, b] = people;
    if (!available.has(a) || !available.has(b)) continue;
    available.delete(a);
    available.delete(b);
    const bond: NpcBond = (bonds[pairId(a, b)] ??= { people, meetings: 0, rapport: 0, lastMet: now });
    if (bond.meetings && bond.lastMet === now) continue;
    bond.meetings++;
    bond.rapport = Math.min(100, bond.rapport + 4);
    bond.lastMet = now;
    emit("npc.social_time", { people, location });

    if (!graduation || compare(s.clock, graduation.at) < 0 || bond.rapport < 50 ||
        !adultNpcEligible(w, s.clock, a).ok || !adultNpcEligible(w, s.clock, b).ok ||
        !npcCompletedAdult(w, s, a) || !npcCompletedAdult(w, s, b) ||
        !w.npcs[a]!.adult_interests?.includes(b) || !w.npcs[b]!.adult_interests?.includes(a) ||
        playerCourtship(s, a, now) || playerCourtship(s, b, now) ||
        [a, b].some((id) => npcCompany(s, id).some((other) => other !== bond && committed(other)))) continue;
    const openness = Math.min(w.npcs[a]!.romantic_openness ?? 0, w.npcs[b]!.romantic_openness ?? 0);
    if (openness < 1) continue;
    const romance = (bond.romance ??= { stage: "none", attraction: 0, since: now, lastWeek: -1 });
    if (romance.lastWeek === Math.floor(now / 21)) continue;
    romance.lastWeek = Math.floor(now / 21);
    romance.attraction = Math.min(100, bond.rapport + 10, romance.attraction + Math.max(2, Math.floor(openness / 10)));
    const elapsed = now - romance.since;
    const previous = romance.stage;
    if (previous === "none" && romance.attraction >= 30) romance.stage = "interested";
    else if (previous === "interested" && romance.attraction >= 50) romance.stage = "courting";
    else if (previous === "courting" && romance.attraction >= 65 && elapsed >= 63) romance.stage = "dating";
    else if (previous === "dating" && romance.attraction >= 80 && elapsed >= 84) romance.stage = "partner";
    if (romance.stage !== previous) {
      romance.since = now;
      emit("npc.romance_changed", { people, stage: romance.stage });
    }
  }
  for (const bond of Object.values(bonds)) {
    const missedMeetings = now - bond.lastMet >= 252;
    if (missedMeetings) bond.rapport = Math.max(0, bond.rapport - 4);
    if (bond.romance && (missedMeetings ||
      (!committed(bond) && Math.floor(now / 21) - bond.romance.lastWeek >= 12))) {
      delete bond.romance;
      emit("npc.romance_changed", { people: bond.people, stage: "none" });
    }
  }
}
