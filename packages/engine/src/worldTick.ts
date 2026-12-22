import { learners, type Learner } from "./students.js";
import type { Content } from "./content.js";
import { toSlotIndex } from "./calendar.js";
import { isFamily, type Emit } from "./relationships.js";
import type { GameState } from "./types.js";
import { DEFAULT_ROLES, type World } from "./world.js";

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
  /** What people say about it. Without this the portent stays hidden from the narrator. */
  public?: string;
  requires?: string;
  unless?: string;
  flag?: string;
}

export interface StandingRecord { label: string; amount: number; at: number; source: string }

export interface Offscreen {
  npcBonds?: Record<string, import("./npcBonds.js").NpcBond>;
  standingHistory?: Record<string, StandingRecord[]>;
  learners: Record<string, Learner>;
  factions: Record<string, { funds: number; progress: number; standing: number; completed: number }>;
  fronts: Record<string, number>;
  knowledge: Record<string, string[]>;
  gossip: { fact: string; at: number; recipient: string }[];
  news: string[];
  /** Public portents on their way to the player. Absent on older saves. */
  rumors?: { text: string; at: number }[];
}

export function initialWorld(w: World, content:Content, clock:GameState["clock"], seed:number): Offscreen {
  return {
    learners: learners(w,content,clock,seed),
    standingHistory: {},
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

export function gossip(s: GameState, fact: string, w?: World) {
  s.offscreen?.gossip.push({ fact, at: toSlotIndex(s.clock) + 6, recipient: w?.roles.gossip ?? DEFAULT_ROLES.gossip });
}

function projectStanding(s: GameState, w: World, id: string) {
  const o=s.offscreen;
  const project=w.projects[id];
  const faction=o?.factions[id];
  if(!o || !project || !faction) return;
  // Family love is not a faction's opinion of the player.
  const affection=project.members.reduce((sum,member)=>sum+(isFamily(w.npcs[member])?0:s.bonds[member]?.axes.affection??0),0);
  const opinion=Math.round(affection/(Math.max(1,project.members.length)*5));
  const now=toSlotIndex(s.clock);
  const history=o.standingHistory?.[id]??[];
  const reputation=history.reduce((sum,record)=>sum+record.amount*2**(-Math.max(0,now-record.at)/756),0);
  faction.standing=Math.max(-100,Math.min(100,Math.round(project.standing+opinion+reputation)));
}

/** Only paid, witnessed authored choices call this function. A source pays once. */
export function changeStanding(s:GameState,w:World,id:string,label:string,amount:number,source:string,emit:Emit) {
  const o=s.offscreen;
  if(!o || !Object.hasOwn(w.projects,id))return;
  const records=((o.standingHistory??={})[id]??=[]);
  if(records.some(record=>record.source===source))return;
  records.push({label,amount,source,at:toSlotIndex(s.clock)});
  projectStanding(s,w,id);
  emit("faction_standing",{id,label,amount,standing:o.factions[id]!.standing});
}

function weekly(s: GameState, w: World, o: Offscreen, emit: Emit) {
  const news: string[] = [];
  const actions: string[] = [];
  for (const [id, p] of Object.entries(w.projects)) {
    const f = o.factions[id]!;
    // Recompute the contribution. A popular member cannot mint reputation every week.
    projectStanding(s,w,id);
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
    if (next.public) (o.rumors ??= []).push({ text: next.public, at: now + 6 });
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
    if (g.recipient === w.roles.gossip) {
      o.gossip.push({ fact: g.fact, at: now + 6, recipient: w.roles.home });
    }
  }
}

/** Hand the player public news that has had two days to travel, oldest first. Each item is told once. */
export function tellNews(s: GameState, limit: number, emit: Emit) {
  const waiting = s.offscreen?.rumors;
  if (!waiting?.length) return;
  const now = toSlotIndex(s.clock);
  const told = waiting.filter((r) => r.at <= now).slice(0, limit);
  if (!told.length) return;
  s.offscreen!.rumors = waiting.filter((r) => !told.includes(r));
  for (const r of told) emit("village_news", { text: r.text, daysOld: Math.floor((now - r.at) / 3) + 2 });
}
