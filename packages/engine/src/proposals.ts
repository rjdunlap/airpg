// The narrator/scribe may only PROPOSE soft, narrative facts. It never proposes numbers:
// relationship change is reported as evidence from a closed vocabulary, and the engine
// (relationships.ts, next) prices it from committed state. See docs/COMPANIONS.md §3.4.

export const EVIDENCE_KINDS = ["conversation", "compliment", "flattery", "insult", "joke", "listened", "comforted"] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];
export const TONES = ["warm", "neutral", "cold", "hostile"] as const;

export type Proposal =
  /** Talk-class evidence only. Deeds, witnesses, promises and secrets come from engine events, not the narrator. */
  | { type: "evidence"; kind: EvidenceKind; npcId: string; tone?: (typeof TONES)[number]; topics?: string[] }
  | { type: "rumor"; text: string; status: "unverified" }
  | { type: "minor_npc"; name: string; description: string };

const ALLOWED = new Set(["evidence", "rumor", "minor_npc"]);
const MAX_TOPICS = 3;

export interface ProposalContext {
  /** Ids of NPCs present in the committed scene. Evidence about anyone else is rejected. */
  presentNpcIds?: ReadonlySet<string>;
  /** Names of canon NPCs: an invented minor NPC can't reuse one (no identity merging by name). */
  canonNames?: ReadonlySet<string>;
}

export interface ProposalCheck {
  accepted: Proposal[];
  rejected: { proposal: unknown; reason: string }[];
}

function hasNumber(v: unknown): boolean {
  if (typeof v === "number") return true;
  if (Array.isArray(v)) return v.some(hasNumber);
  if (v && typeof v === "object") return Object.values(v).some(hasNumber);
  return false;
}

export function validateProposals(raw: unknown[], ctx: ProposalContext = {}): ProposalCheck {
  const out: ProposalCheck = { accepted: [], rejected: [] };
  const seen = new Set<string>();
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
    if (hasNumber(p)) {
      out.rejected.push({ proposal: p, reason: "narrator proposals may not contain numbers" });
      continue;
    }
    let accepted: Proposal | undefined;
    if (type === "evidence") {
      const r = p as { kind?: unknown; npcId?: unknown; tone?: unknown; topics?: unknown };
      if (typeof r.npcId !== "string" || !EVIDENCE_KINDS.includes(r.kind as EvidenceKind)) {
        out.rejected.push({ proposal: p, reason: "malformed evidence" });
        continue;
      }
      if (ctx.presentNpcIds && !ctx.presentNpcIds.has(r.npcId)) {
        out.rejected.push({ proposal: p, reason: `${r.npcId} is not in the scene` });
        continue;
      }
      const tone = TONES.includes(r.tone as (typeof TONES)[number]) ? (r.tone as (typeof TONES)[number]) : undefined;
      const topics = Array.isArray(r.topics) ? r.topics.filter((t): t is string => typeof t === "string").slice(0, MAX_TOPICS).map((t) => t.slice(0, 40)) : undefined;
      accepted = { type: "evidence", kind: r.kind as EvidenceKind, npcId: r.npcId, tone, topics };
    } else if (type === "rumor") {
      const r = p as { text?: unknown };
      if (typeof r.text !== "string") {
        out.rejected.push({ proposal: p, reason: "malformed rumor" });
        continue;
      }
      accepted = { type: "rumor", text: r.text.slice(0, 280), status: "unverified" };
    } else {
      const r = p as { name?: unknown; description?: unknown };
      if (typeof r.name !== "string") {
        out.rejected.push({ proposal: p, reason: "malformed npc" });
        continue;
      }
      const name = r.name.slice(0, 60);
      if (ctx.canonNames?.has(name.toLowerCase())) {
        out.rejected.push({ proposal: p, reason: `${name} is a canon character, not a new minor NPC` });
        continue;
      }
      accepted = { type: "minor_npc", name, description: String(r.description ?? "").slice(0, 500) };
    }
    // The same evidence reported twice in one scene (retries, rephrasing) counts once.
    const key = JSON.stringify(accepted);
    if (seen.has(key)) {
      out.rejected.push({ proposal: p, reason: "duplicate" });
      continue;
    }
    seen.add(key);
    out.accepted.push(accepted);
  }
  return out;
}
