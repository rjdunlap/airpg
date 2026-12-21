import { learners, type Learner } from "./students.js";
import type { Content } from "./content.js";
import { toSlotIndex } from "./calendar.js";
import type { Emit } from "./relationships.js";
import type { GameState } from "./types.js";
import type { World } from "./world.js";

export interface Project {
  target: string;
  news: string;
  skill: number;
  wealth: number;
  standing: number;
  members: string[];
  hidden: boolean;
}

export interface Portent {
  at: number;
  text: string;
  requires?: string;
  unless?: string;
  flag?: string;
}

export interface Offscreen {
  learners: Record<string, Learner>;
  factions: Record<string, { funds: number; progress: number; standing: number; completed: number }>;
  fronts: Record<string, number>;
  knowledge: Record<string, string[]>;
  gossip: { fact: string; at: number; recipient: string }[];
  news: string[];
}

export function initialWorld(w: World, content:Content, clock:GameState["clock"], seed:number): Offscreen {
  return {
    learners: learners(w,content,clock,seed),
    factions: Object.fromEntries(
      Object.entries(w.projects).map(([id, p]) => [
        id,
        { funds: p.wealth, progress: 0, standing: p.standing, completed: 0 },
      ]),
    ),
    fronts: {},
    knowledge: {},
    gossip: [],
    news: [],
  };
}

export function gossip(s: GameState, fact: string) {
  s.offscreen?.gossip.push({ fact, at: toSlotIndex(s.clock) + 6, recipient: "maud_tenney" });
}

function weekly(s: GameState, w: World, o: Offscreen, emit: Emit) {
  const news: string[] = [];
  const actions: string[] = [];
  for (const [id, p] of Object.entries(w.projects)) {
    const f = o.factions[id]!;
    // Recompute the contribution. A popular member cannot mint reputation every week.
    const affection = p.members.reduce((sum, member) => sum + (s.bonds[member]?.axes.affection ?? 0), 0);
    const opinion = Math.round(affection / (Math.max(1, p.members.length) * 5));
    f.standing = Math.max(-100, Math.min(100, p.standing + opinion));
    if (f.funds < 2) {
      f.funds += p.wealth;
      actions.push(id + ":raise_funds");
      continue;
    }
    f.funds -= 2;
    f.progress += p.skill;
    actions.push(id + ":" + p.target);
    if (f.progress >= 24) {
      f.progress -= 24;
      f.completed++;
      if (!p.hidden) news.push(p.news);
    }
  }
  o.news = news;
  emit("faction_turn", { actions, news });
}

export function tickWorld(s: GameState, w: World, emit: Emit) {
  const o = s.offscreen!;
  const now = toSlotIndex(s.clock);
  if (now % 21 === 0) weekly(s, w, o, emit);
  for (const [id, path] of Object.entries(w.portents)) {
    const index = o.fronts[id] ?? 0;
    const next = path[index];
    if (!next || now < next.at || (next.requires && !s.player.flags.includes(next.requires))) continue;
    if (next.unless && s.player.flags.includes(next.unless)) continue;
    o.fronts[id] = index + 1;
    if (next.flag && !s.player.flags.includes(next.flag)) s.player.flags.push(next.flag);
    emit("portent", { id, index, text: next.text });
  }
  if (!o.gossip.length) return;
  const due = o.gossip.filter((g) => g.at <= now);
  o.gossip = o.gossip.filter((g) => g.at > now);
  for (const g of due) {
    const knows = (o.knowledge[g.recipient] ??= []);
    if (knows.includes(g.fact)) continue;
    knows.push(g.fact);
    emit("heard", { recipient: g.recipient, fact: g.fact });
    if (g.recipient === "maud_tenney") {
      o.gossip.push({ fact: g.fact, at: now + 6, recipient: "lowbell" });
    }
  }
}
