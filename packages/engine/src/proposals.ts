// The narrator/scribe may only PROPOSE soft, narrative changes. Anything numeric or
// progression-related is rejected here, no matter how the model phrases it.

export type Proposal =
  | { type: "relationship"; npcId: string; delta: number; reason: string }
  | { type: "rumor"; text: string }
  | { type: "minor_npc"; name: string; description: string };

const MAX_RELATIONSHIP_DELTA = 3;
const ALLOWED = new Set(["relationship", "rumor", "minor_npc"]);

export interface ProposalCheck {
  accepted: Proposal[];
  rejected: { proposal: unknown; reason: string }[];
}

export function validateProposals(raw: unknown[]): ProposalCheck {
  const out: ProposalCheck = { accepted: [], rejected: [] };
  for (const p of raw) {
    if (!p || typeof p !== "object" || !("type" in p)) {
      out.rejected.push({ proposal: p, reason: "malformed" });
      continue;
    }
    const type = String((p as { type: unknown }).type);
    if (!ALLOWED.has(type)) {
      out.rejected.push({ proposal: p, reason: `narrator cannot propose "${type}" changes` });
      continue;
    }
    if (type === "relationship") {
      const r = p as { npcId?: unknown; delta?: unknown; reason?: unknown };
      if (typeof r.npcId !== "string" || typeof r.delta !== "number" || !Number.isFinite(r.delta)) {
        out.rejected.push({ proposal: p, reason: "malformed relationship" });
        continue;
      }
      const delta = Math.max(-MAX_RELATIONSHIP_DELTA, Math.min(MAX_RELATIONSHIP_DELTA, Math.round(r.delta)));
      out.accepted.push({ type: "relationship", npcId: r.npcId, delta, reason: String(r.reason ?? "") });
    } else if (type === "rumor") {
      const r = p as { text?: unknown };
      if (typeof r.text !== "string") {
        out.rejected.push({ proposal: p, reason: "malformed rumor" });
        continue;
      }
      out.accepted.push({ type: "rumor", text: r.text.slice(0, 280) });
    } else {
      const r = p as { name?: unknown; description?: unknown };
      if (typeof r.name !== "string") {
        out.rejected.push({ proposal: p, reason: "malformed npc" });
        continue;
      }
      out.accepted.push({ type: "minor_npc", name: r.name.slice(0, 60), description: String(r.description ?? "").slice(0, 500) });
    }
  }
  return out;
}
