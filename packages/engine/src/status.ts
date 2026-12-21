import type { World } from "./world.js";
import type { GameState } from "./types.js";
import { adultRomanceAllowed } from "./romance.js";

export function relationshipWindow(w: World, s: GameState) {
  return Object.entries(s.bonds).flatMap(([id, b]) => {
    const npc = w.npcs[id];
    if (!npc) return [];
    return [
      {
        npcId: id,
        name: npc.name,
        stage: b.stage,
        axes: { ...b.axes },
        attitude: b.axes.trust <= -20 ? "distrustful" : b.axes.affection < 0 ? "wary" : b.stage.replaceAll("_", " "),
        reasons: b.modifiers.slice(-3).map((m) => ({ label: m.label, at: m.at, changes: { ...m.changes } })),
        ...(adultRomanceAllowed(w, s, id) && b.romance?.nonexclusive
          ? {
              arrangement: {
                kind: "nonexclusive",
                agreedAt: b.romance.nonexclusive.agreedAt,
                disclosedPartners: [...b.romance.nonexclusive.disclosedPartners],
              },
            }
          : {}),
        ...(adultRomanceAllowed(w, s, id) && b.romance && b.romance.stage !== "none"
          ? {
              romance: { stage: b.romance.stage, attraction: b.romance.attraction },
            }
          : {}),
      },
    ];
  });
}

export function factionWindow(w: World, s: GameState) {
  return Object.entries(s.offscreen?.factions ?? {}).flatMap(([id, f]) => {
    if (!w.projects[id] || w.projects[id]!.hidden) return [];
    const standing = f.standing;
    return [
      {
        id,
        name: String(w.factions[id]?.name ?? id),
        standing,
        attitude:
          standing <= -50
            ? "hostile"
            : standing <= -15
              ? "unfriendly"
              : standing >= 60
                ? "honoured"
                : standing >= 30
                  ? "respected"
                  : standing >= 10
                    ? "favourable"
                    : "neutral",
        reasons: (s.offscreen?.standingHistory?.[id] ?? [])
          .slice(-3)
          .map((record) => ({ label: record.label, at: record.at, amount: record.amount })),
      },
    ];
  });
}

/** Dated, priced deeds are recalled independently of the dialogue memory window. */
export function bondCallbacks(s: GameState, npcId: string) {
  const b = s.bonds[npcId];
  if (!b) return [];
  return b.modifiers
    .filter(
      (m) =>
        m.label.startsWith("Helped with ") ||
        m.label === "Returned as promised" ||
        m.label === "Broke a promise to return",
    )
    .slice(-3)
    .map((m) => ({ label: m.label, at: m.at, source: m.source }));
}
