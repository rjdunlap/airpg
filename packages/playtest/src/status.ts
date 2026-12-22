import {
  STAT_IDS,
  encounterView,
  everydayPath,
  factionWindow,
  formatWorldDate,
  grade,
  needLevels,
  STRAINS,
  type Strain,
  knows,
  personalizeWorld,
  relationshipWindow,
  type CompiledWorld,
  type GameState,
  isFamily,
  skillName,
  maxTier,
} from "@airpg/engine";

const label = (id: string) => (id.charAt(0).toUpperCase() + id.slice(1)).replaceAll("_", " ");

export const SKILL_GROUPS = ["active", "dormant", "completed"] as const;
export type SkillGroup = (typeof SKILL_GROUPS)[number];

export interface StatusCard {
  name: string;
  age?: number;
  date: string;
  scene?: string;
  actionsLeft?: number;
  attributes: { id: string; label: string; grade: string; value: number }[];
  advanced: { label: string; grade: string }[];
  unallocated: number;
  health: string;
  hunger: string;
  /** Physical and mental, and aether once the player has worked with it. */
  exhaustion: { label: string; text: string }[];
  calling?: { name: string; rank: string; tier: number };
  paths: { name: string; tier: number; maxTier: number; steps: number; group: SkillGroup; progress: string }[];
  purse?: { coins: number; merits: number; items: { name: string; count: number }[] };
  works: { title: string; path: string }[];
  people: { name: string; attitude: string; trust: number; affection: number }[];
  groups: { name: string; attitude: string }[];
  marks: { name: string; text?: string }[];
}

const INJURIES: Record<Strain, string> = {
  physical: "Injured (rest to heal)",
  mental: "Burned out (rest to recover)",
  aether: "Aether-burned (rest to heal)",
};

function needText(p: GameState["player"]) {
  const levels = needLevels(p);
  const n = p.needs ?? { hunger: 0, physical: 0, mental: 0 };
  return {
    hunger: `${levels.hunger} (${Math.round(n.hunger)}/100)`,
    exhaustion: STRAINS.filter(k => levels[k] !== undefined).map(k => ({
      label: `${label(k)} exhaustion`,
      text: `${levels[k]} (${Math.round(n[k]!)}/100)${levels[k] === "Exhausted" ? ", pushing on risks injury" : ""}`,
    })),
  };
}

/** A player-facing status sheet built from engine state. It only names people the player has met. */
export function statusCard(compiled: CompiledWorld, s: GameState): StatusCard {
  const game = personalizeWorld(compiled, s.player);
  const { world, content } = game;
  const p = s.player;
  const pathName = (id: string) => skillName(content.paths[id]?.name ?? everydayPath(id)?.name ?? label(id));
  const cls = p.classPath && content.classPaths?.find(c => c.id === p.classPath!.classId);
  const goods = content.economy?.goods ?? [];
  const field = encounterView(s);
  return {
    name: [p.name, p.familyName].filter(Boolean).join(" "),
    age: p.age,
    date: formatWorldDate(world, s.clock, p),
    scene: s.schedule.find(e => e.id === s.pending)?.name,
    actionsLeft: field?.remaining,
    attributes: STAT_IDS.map(id => ({ id, label: label(id), grade: grade(p.stats[id] ?? 0), value: p.stats[id] ?? 0 })),
    advanced: Object.entries(p.advanced)
      .filter(([, v]) => typeof v === "number")
      .map(([id, v]) => ({ label: content.attributeOffers?.find(a => a.id === id)?.name ?? label(id), grade: grade(v!) })),
    unallocated: p.unallocated,
    health: p.injuredSlots > 0 ? INJURIES[p.injury ?? "physical"] : "Well",
    // Engine values are 0-100: 0 hunger is just fed, 0 exhaustion is fully rested.
    ...needText(p),
    calling: p.classPath && { name: cls?.name ?? label(p.classPath.classId.replace(/^class_/, "")), rank: p.classPath.rank, tier: p.classPath.tier },
    paths: Object.values(p.paths)
      .map(x => ({ name: pathName(x.pathId), tier: x.tier, maxTier: content.paths[x.pathId] ? maxTier(content.paths[x.pathId]!) : x.tier, steps: x.steps, status: x.status }))
      .map(({ status, ...x }) => ({ ...x, group: isComplete(x) ? "completed" as const : status, progress: skillProgress(x) }))
      .sort((a, b) => SKILL_GROUPS.indexOf(a.group) - SKILL_GROUPS.indexOf(b.group) || b.tier - a.tier),
    purse: p.economy && {
      coins: p.economy.coins,
      merits: p.economy.merits,
      items: Object.entries(p.economy.items).filter(([, n]) => n > 0)
        .map(([id, count]) => ({ name: goods.find(g => g.id === id)?.name ?? label(id), count })),
    },
    works: (s.creations ?? []).map(w => ({ title: w.title, path: pathName(w.pathId) })),
    people: people(world, s),
    // Only groups the player has had dealings with; the rest of the realm stays unknown.
    groups: factionWindow(world, s).filter(f => f.reasons.length).map(f => ({ name: f.name, attitude: f.attitude })),
    marks: p.achievements.filter(id => !id.startsWith("knack:")).map(id => { const mark = content.achievements.find(a => a.id === id); return { name: mark?.name ?? label(id), ...(mark?.text ? { text: mark.text } : {}) }; }),
  };
}

/** Everyone the player has met, with the bond the engine tracks (or "familiar" before any bond forms). */
function people(world: CompiledWorld["world"], s: GameState) {
  const bonds = new Map(relationshipWindow(world, s).map(r => [r.npcId, r]));
  const ids = s.known ?? [...bonds.keys()];
  return ids.flatMap(id => {
    const npc = world.npcs[id];
    if (!npc || !knows(s, id)) return [];
    const bond = bonds.get(id);
    // Family show who they are to you ("your mother"), not a friendship stage.
    const kin = isFamily(npc) ? String((npc as { role?: unknown }).role).split(/[.,]/)[0]!.replace(/^Your/, "your") : undefined;
    return [{ name: npc.name, attitude: kin ?? bond?.attitude ?? "familiar", trust: bond?.axes.trust ?? 0, affection: bond?.axes.affection ?? 0 }];
  });
}

const count = (n: number) => (+n.toFixed(2)).toLocaleString("en-US");

const isComplete = (p: { tier: number; maxTier: number }) => p.tier > 0 && p.tier >= p.maxTier;

/** "Tier 2 of 10 · 25 steps". A finished skill only needs to say so. */
export function skillProgress(p: Pick<StatusCard["paths"][number], "tier" | "maxTier" | "steps">): string {
  if (isComplete(p)) return "Complete";
  return `${p.tier ? `Tier ${p.tier} of ${p.maxTier}` : "Just begun"} · ${count(p.steps)} step${p.steps === 1 ? "" : "s"}`;
}

/** The same sheet as plain text, for the terminal game. */
export function statusText(c: StatusCard): string {
  const out = [c.name, c.date];
  if (c.scene) out.push(`Now: ${c.scene}${c.actionsLeft != null ? ` (${c.actionsLeft} actions left)` : ""}`);
  out.push("", "Attributes: " + c.attributes.map(a => `${a.label} ${a.grade} (${a.value}/100)`).join("  "));
  out.push(`Health: ${c.health} · Hunger: ${c.hunger} · ${c.exhaustion.map(e => `${e.label}: ${e.text}`).join(" · ")}${c.unallocated ? ` · ${c.unallocated} unspent points` : ""}`);
  for (const a of c.advanced) out.push(`${a.label}: ${a.grade}`);
  if (c.calling) out.push(`Calling: ${c.calling.name}, ${c.calling.rank} tier ${c.calling.tier}`);
  const list = (title: string, rows: string[]) => { if (rows.length) out.push("", title + ":", ...rows.map(r => "  " + r)); };
  list("Active skills", c.paths.filter(p => p.group === "active").map(p => `${p.name}: ${p.progress}`));
  list("Dormant skills", c.paths.filter(p => p.group === "dormant").map(p => `${p.name}: ${p.progress}`));
  list("Completed skills", c.paths.filter(p => p.group === "completed").map(p => p.name));
  if (c.purse) list("Belongings", [...(c.purse.coins ? [`Coins: ${c.purse.coins}`] : []), ...(c.purse.merits ? [`Merits: ${c.purse.merits}`] : []), ...c.purse.items.map(i => `${i.name} ×${i.count}`)]);
  list("Works", c.works.map(w => `${w.title} (${w.path})`));
  list("People you know", c.people.map(p => `${p.name}: ${p.attitude}`));
  list("Standing", c.groups.map(g => `${g.name}: ${g.attitude}`));
  list("Marks", c.marks.map(m => m.text ? `${m.name}: ${m.text}` : m.name));
  return out.join("\n");
}

/** Engine-written lines for what changed this turn (paths, attributes, marks, people), so progress
 *  is shown from the real state and never invented or missed by the narrator. */
export function progressNotes(before: StatusCard, after: StatusCard): string[] {
  const notes: string[] = [];
  const was = new Map(before.paths.map(p => [p.name, p]));
  for (const p of after.paths) {
    const old = was.get(p.name);
    if (!old) notes.push(`New skill: ${p.name}`);
    else if (p.tier > old.tier) notes.push(`${p.name} reached tier ${p.tier}`);
    else if (p.steps > old.steps) notes.push(`${p.name} +${+(p.steps - old.steps).toFixed(2)} step${p.steps - old.steps === 1 ? "" : "s"} (${count(p.steps)} total)`);
  }
  const stats = new Map(before.attributes.map(a => [a.id, a]));
  for (const a of after.attributes) {
    const old = stats.get(a.id);
    if (old && a.value > old.value) notes.push(`${a.label} +${a.value - old.value} (${a.value}/100${a.grade !== old.grade ? `, now ${a.grade}` : ""})`);
  }
  for (const m of after.marks.filter(m => !before.marks.some(b => b.name === m.name))) notes.push(`Mark earned: ${m.name}${m.text ? `. ${m.text}` : ""}`);
  const people = new Map(before.people.map(p => [p.name, p.attitude]));
  for (const p of after.people) {
    const old = people.get(p.name);
    if (old && old !== p.attitude) notes.push(`${p.name}: now ${p.attitude}`);
  }
  return notes;
}
