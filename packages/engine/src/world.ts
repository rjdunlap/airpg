import { compileRituals } from "./rituals.js";
import { seedFamilyBonds } from "./relationships.js";
import { compileEconomy } from "./economy.js";
import { applyBirthProfile, type BirthProfile } from "./birth.js";
import { ADVANCED_ATTRIBUTE_IDS } from "./attributes.js";
import { everydayPath } from "./everyday.js";
// World bible compiler. Takes the parsed YAML canon from content/world/ (see load.ts),
// checks every reference and every number, and turns paths, Marks and maturation into the
// engine's Content. Pure: no file system, no LLM. A world with any error can't start a game.

import { choices } from "./decisions.js";
import { initialWorld, type Project, type Portent } from "./worldTick.js";
import { toSlotIndex, compare, formatTimeOfDay, TERMS_PER_YEAR, weeksInTerm, daysLived, REAL_YEAR_DAYS } from "./calendar.js";
import { practiceKey, type AchievementDef, type Content, type Maturation } from "./content.js";
import { STRAINS } from "./needs.js";
import { marksRight, type QuestionDef } from "./questions.js";
import { MAX_ACTIVE_PATHS, checkGates as failingGates, maxTier, recallEarth, TIER_LADDERS, tierThreshold } from "./progression.js";
import {
  DAY_SLOTS,
  PRONOUNS,
  STAT_IDS,
  type Character,
  type Pronouns,
  type Clock,
  type Gate,
  type GameState,
  type PathCategory,
  type PathDef,
  type ScheduledEvent,
  type StatId,
} from "./types.js";

type Obj = Record<string, unknown>;

/** Parsed YAML files, merged by load.ts. Shapes are checked here, not trusted. */
export interface RawWorld {
  world: Obj;
  geography: Obj;
  nations: Obj;
  factions: Obj;
  history: Obj;
  fronts: Obj;
  paths: Obj;
  events: Obj;
  academy: Obj;
  schedules: Obj;
  opening: Obj;
  questions: Obj;
  npcs: Obj[];
  minorNpcs: Obj[];
}

export const REQUIRED_FILES = ["world", "geography", "nations", "factions", "history", "fronts", "paths", "events", "academy", "schedules", "opening", "questions"] as const;

export interface Place {
  id: string;
  name: string;
  kind: string;
  parent?: string;
  text: string;
}

export interface Move {
  year: number;
  home: string;
  schedule?: string;
}

export interface NpcSheet extends Obj {
  id: string;
  name: string;
  born?: number;
  training?: { paths: string[]; prior?: Record<string, number> };
  birth?: BirthProfile;
  home?: string;
  schedule?: string;
  romanceable?: boolean;
  romantic_openness?: number;
  relationship_preference?: import("./romance.js").RelationshipPreference;
  leisure_with?: string[];
  adult_interests?: string[];
  moves?: Move[];
}

export type SlotMap = Partial<Record<(typeof DAY_SLOTS)[number], string>>;
export interface Schedule {
  default: SlotMap;
  days?: Record<string, SlotMap>;
  seasons?: Record<string, SlotMap>;
}

export interface StartOption {
  id: string;
  name: string;
  bornYear: number; // in-world year
  clock: Clock;
  location: string;
  stats: Record<StatId, number>;
  flags: string[];
  paths: Record<string, number>; // pathId -> starting tier
  birth?: BirthProfile;
  /** How hungry and tired the player wakes (0-100); omitted means fed and rested. */
  needs?: { hunger: number; physical: number; mental: number };
}

/** What a choice does, written in the world's YAML. The first number is the change, then its reason. */
export interface Outcome {
  trust?: Record<string, [number, string]>;
  standing?: Record<string, [number, string]>;
  flags?: string[];
  /** True when the whole town will be talking about it. */
  gossip?: boolean;
  /** What the narrator is told came of it. */
  result?: string;
}

export interface Beat extends ScheduledEvent {
  location: string;
  text: string;
  cast: string[];
  outcomes?: Record<string, Outcome>;
  /** Lines the narrator gets when an earlier choice bears on this scene. */
  callbacks?: { if?: string; unless?: string; text: string }[];
}

/** Which places and people fill the parts the engine needs. world.yaml `roles`; the Bellreach by default. */
export interface Roles {
  /** Where the player lives before school, and the family name the YAML is written with. */
  home: string;
  familyName: string;
  school: string;
  studentHome: string;
  /** The faction whose members are staff, who can never be romanced. */
  staff: string;
  /** Public gossip starts with this person. */
  gossip: string;
  /** Who can ask what the player is, the arc beat where they ask, and the flag set by telling them. */
  confidant: { npc: string; beat: string; flag: string };
}
export const DEFAULT_ROLES: Roles = {
  home: "lowbell", familyName: "Fenwick", school: "thornwall", studentHome: "thornwall_halls", staff: "thornwall_faculty",
  gossip: "maud_tenney", confidant: { npc: "oriel_dask", beat: "dask_4", flag: "told_dask_truth" },
};

export interface World {
  id: string;
  name: string;
  epochYear: number;
  romanceMinAge: number;
  roles: Roles;
  seasons: string[];
  weekdays: string[];
  places: Record<string, Place>;
  npcs: Record<string, NpcSheet>;
  minorNpcs: Record<string, Obj>;
  factions: Record<string, Obj>;
  nations: Record<string, Obj>;
  schedules: Record<string, Schedule>;
  starts: Record<string, StartOption>;
  defaultStart: string;
  /** Subjects every player remembers from Earth, and the tier each starts at. */
  earthKnowledge: { pathId: string; tier: number }[];
  /** Opening beats plus every expanded recurring event, sorted by time. */
  events: Beat[];
  projects: Record<string, Project>;
  portents: Record<string, Portent[]>;
  raw: RawWorld;
}

export interface CompiledWorld {
  world: World;
  content: Content;
  /** Every broken reference or malformed entry. A world with errors must not be played. */
  errors: string[];
}

/** Courtship (crushes, dates, going steady) is never allowed below this age, whatever the content says.
 *  Below SEXUAL_CONTENT_MIN_AGE it stays innocent, and only between age-mates. */
export const ROMANCE_MIN_AGE = 15;
/** Anything sexual needs both characters to have completed this many full-length years of life, not the
 *  world's New Year count, which runs up to a year ahead. Fixed: content can't change it. */
export const SEXUAL_CONTENT_MIN_AGE = 18;
/** When either partner is under SEXUAL_CONTENT_MIN_AGE, their ages may differ by at most this much. */
export const YOUNG_ROMANCE_MAX_GAP = 2;
export const STAGES = ["stranger", "acquaintance", "friendly", "friend", "close_friend", "confidant"] as const;
const LIMITS = { baseSteps: 50, markSteps: 500, markPct: 0.1, startTier: 2 };

const arr = (v: unknown): Obj[] => (Array.isArray(v) ? (v as Obj[]) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);
const isNum = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

function clockOf(v: unknown): Clock | undefined {
  if (!v || typeof v !== "object") return undefined;
  const c = v as Obj;
  if (!isInt(c.year) || !isInt(c.term) || !isInt(c.week) || !isInt(c.day) || !isInt(c.slot)) return undefined;
  if (c.term < 1 || c.term > TERMS_PER_YEAR || c.week < 1 || c.week > weeksInTerm(c.term) || c.day < 0 || c.day > 6 || c.slot < 0 || c.slot >= DAY_SLOTS.length) return undefined;
  return { year: c.year, term: c.term, week: c.week, day: c.day, slot: c.slot };
}

export function compileWorld(raw: RawWorld): CompiledWorld {
  const errors: string[] = [];
  const err = (m: string) => errors.push(m);

  // ---- calendar and policy ----
  const cal = (raw.world.calendar ?? {}) as Obj;
  const epochYear = isInt(cal.epoch_year) ? cal.epoch_year : NaN;
  if (!isInt(cal.epoch_year)) err("calendar: epoch_year must be an integer");
  const clockYearOfWorld = (y: number) => y - epochYear + 1;
  const seasons = arr(cal.seasons).map((s) => String(s.name));
  const weekdays = arr(cal.weekdays).map((d) => String(d.name));
  if (seasons.length !== TERMS_PER_YEAR) err(`calendar: expected ${TERMS_PER_YEAR} seasons (one per engine term), got ${seasons.length}`);
  if (weekdays.length !== 7) err(`calendar: expected 7 weekdays, got ${weekdays.length}`);
  const notes = (raw.world.content_notes ?? {}) as Obj;
  let romanceMinAge = ROMANCE_MIN_AGE;
  if (notes.romance_min_age !== undefined) {
    if (!isInt(notes.romance_min_age) || notes.romance_min_age < ROMANCE_MIN_AGE) {
      err(`content_notes.romance_min_age must be an integer of at least ${ROMANCE_MIN_AGE}`);
    } else romanceMinAge = notes.romance_min_age;
  }

  // ---- id registries ----
  const places: Record<string, Place> = {};
  const addPlace = (o: Obj, where: string) => {
    const id = str(o.id);
    if (!id) return err(`${where}: entry without id`);
    if (places[id]) err(`${where}: duplicate place id ${id}`);
    places[id] = { id, name: String(o.name ?? id), kind: String(o.kind ?? "region"), parent: str(o.parent) ?? str(o.region), text: String(o.text ?? "") };
  };
  arr(raw.geography.regions).forEach((r) => addPlace(r, "geography.regions"));
  arr(raw.geography.locations).forEach((l) => addPlace(l, "geography.locations"));

  const nations: Record<string, Obj> = {};
  for (const n of arr(raw.nations.nations)) nations[String(n.id)] = n;
  const factions: Record<string, Obj> = {};
  for (const f of arr(raw.factions.factions)) {
    const id = String(f.id);
    if (factions[id]) err(`factions: duplicate id ${id}`);
    factions[id] = f;
  }

  const npcs: Record<string, NpcSheet> = {};
  for (const n of raw.npcs) {
    const id = str(n.id);
    if (!id || !str(n.name)) {
      err(`npcs: entry missing id or name (${JSON.stringify(n).slice(0, 60)})`);
      continue;
    }
    if (npcs[id]) err(`npcs: duplicate id ${id}`);
    npcs[id] = n as NpcSheet;
  }
  const minorNpcs: Record<string, Obj> = {};
  for (const n of raw.minorNpcs) {
    const id = String(n.id);
    if (npcs[id] || minorNpcs[id]) err(`minor_npcs: duplicate id ${id}`);
    minorNpcs[id] = n;
  }
  const isPerson = (id: string) => id === "player" || Object.hasOwn(npcs, id) || Object.hasOwn(minorNpcs, id);

  // ---- roles ----
  const given = (raw.world.roles ?? {}) as Obj;
  const role = (key: Exclude<keyof Roles, "confidant">) => (raw.world.roles ? String(given[key]) : DEFAULT_ROLES[key]);
  const asks = (given.confidant ?? {}) as Obj;
  const roles: Roles = {
    home: role("home"), familyName: role("familyName"), school: role("school"), studentHome: role("studentHome"), staff: role("staff"), gossip: role("gossip"),
    confidant: raw.world.roles ? { npc: String(asks.npc), beat: String(asks.beat), flag: String(asks.flag) } : DEFAULT_ROLES.confidant,
  };
  if (raw.world.roles) {
    for (const id of [roles.home, roles.school, roles.studentHome]) if (!Object.hasOwn(places, id)) err(`roles: unknown place ${id}`);
    for (const id of [roles.gossip, roles.confidant.npc]) if (!Object.hasOwn(npcs, id)) err(`roles: no NPC sheet for ${id}`);
    // The staff rule is a safety lock, so a missing faction must stop the world from loading.
    if (!Object.hasOwn(factions, roles.staff)) err(`roles: unknown staff faction ${roles.staff}`);
    if (!arr(npcs[roles.confidant.npc]?.arc).some((b) => b.id === roles.confidant.beat)) err(`roles: ${roles.confidant.npc} has no beat ${roles.confidant.beat}`);
    if (!str(asks.flag)) err("roles: confidant needs a flag");
    if (!NAME_PART.test(roles.familyName)) err("roles: familyName must be one plain name");
  }

  // ---- geography references ----
  for (const p of Object.values(places)) {
    if (p.parent && !places[p.parent]) err(`place ${p.id}: unknown parent/region ${p.parent}`);
  }
  for (const r of arr(raw.geography.regions)) {
    if (r.nation && !nations[String(r.nation)]) err(`region ${String(r.id)}: unknown nation ${String(r.nation)}`);
  }
  for (const n of Object.values(nations)) {
    if (n.capital && !places[String(n.capital)]) err(`nation ${String(n.id)}: unknown capital ${String(n.capital)}`);
  }

  const projects: Record<string, Project> = {};
  for (const f of Object.values(factions)) {
    const id = String(f.id);
    if (f.nation && !nations[String(f.nation)]) err(`faction ${id}: unknown nation ${String(f.nation)}`);
    if (f.parent && !factions[String(f.parent)]) err(`faction ${id}: unknown parent ${String(f.parent)}`);
    const st = (f.stats ?? {}) as Obj;
    for (const k of ["force", "cunning", "wealth"]) if (!isInt(st[k]) || (st[k] as number) < 1 || (st[k] as number) > 8) err(`faction ${id}: ${k} must be an integer 1-8`);
    const project = (f.project ?? {}) as Obj;
    const skill = String(project.skill);
    if (!Object.hasOwn(places, String(project.target)) || !["force","cunning","wealth"].includes(skill) || !str(project.news))
      err("Invalid faction project for " + id);
    projects[id] = {
      target: String(project.target), news: String(project.news), skill: Number(st[skill]),
      wealth: Number(st.wealth), standing: Number(f.start_standing ?? 0), hidden: f.hidden === true,
      members: [...new Set([...strs(f.members), ...strs(f.leaders), ...Object.values(npcs).filter(n=>strs(n.factions).includes(id)).map(n=>n.id)])],
    };
    if (f.start_standing !== undefined && !isNum(f.start_standing, -100, 100)) err(`faction ${id}: start_standing must be -100..100`);
    for (const who of [...strs(f.leaders), ...strs(f.members)]) if (!isPerson(who)) err(`faction ${id}: unknown person ${who}`);
  }

  // ---- schedules ----
  const schedules = (raw.schedules.schedules ?? {}) as Record<string, Schedule>;
  for (const [npcId, sch] of Object.entries(schedules)) {
    if (!npcs[npcId]) err(`schedule ${npcId}: no NPC sheet with that id`);
    const maps: [string, SlotMap][] = [["default", sch.default ?? {}]];
    for (const [day, m] of Object.entries(sch.days ?? {})) {
      if (!weekdays.includes(day)) err(`schedule ${npcId}: unknown weekday ${day}`);
      maps.push([day, m]);
    }
    for (const [season, m] of Object.entries(sch.seasons ?? {})) {
      if (!seasons.includes(season)) err(`schedule ${npcId}: unknown season ${season}`);
      maps.push([season, m]);
    }
    for (const [label, m] of maps) {
      for (const [slot, loc] of Object.entries(m)) {
        if (!(DAY_SLOTS as readonly string[]).includes(slot)) err(`schedule ${npcId}.${label}: unknown slot ${slot}`);
        if (!places[String(loc)]) err(`schedule ${npcId}.${label}.${slot}: unknown location ${String(loc)}`);
      }
    }
  }

  // ---- paths ----
  const rawPaths = arr(raw.paths.paths);
  const rawMarks = arr(raw.paths.marks);
  const pathIds = new Set<string>();
  for (const p of rawPaths) {
    const id = String(p.id);
    if (id.startsWith("everyday_")) err("Reserved everyday path id " + id);
    if (pathIds.has(id)) err(`paths: duplicate id ${id}`);
    pathIds.add(id);
  }
  const markIds = new Set<string>();
  for (const m of rawMarks) {
    const id = String(m.id);
    if (markIds.has(id)) err(`marks: duplicate id ${id}`);
    markIds.add(id);
  }
  const exams: Record<string, Obj> = {};
  for (const e of arr(raw.paths.exams)) {
    exams[String(e.id)] = e;
    if (!STAT_IDS.includes(e.stat as StatId)) err(`exam ${String(e.id)}: unknown stat ${String(e.stat)}`);
    if (!isInt(e.dc) || e.dc < 2 || e.dc > 40) err(`exam ${String(e.id)}: dc must be an integer 2-40`);
  }
  const mentorFor = (npcId: string, pathId: string) => strs(npcs[npcId]?.mentor_for).includes(pathId);

  const checkGates = (gates: unknown, where: string, pathId: string) => {
    if (!Array.isArray(gates)) return err(`${where}: gates must be a list`);
    for (const g of gates as Gate[]) {
      switch (g?.kind) {
        case "path":
          if (!pathIds.has(g.pathId)) err(`${where}: gate on unknown path ${g.pathId}`);
          if (!isInt(g.minTier) || g.minTier < 1) err(`${where}: path gate needs an integer minTier`);
          break;
        case "achievement":
          if (!markIds.has(g.id)) err(`${where}: gate on unknown Mark ${g.id}`);
          break;
        case "mentor":
          if (!isPerson(g.npcId)) err(`${where}: mentor ${g.npcId} has no NPC entry`);
          else if (!mentorFor(g.npcId, pathId)) err(`${where}: ${g.npcId} is not a mentor for ${pathId} (add it to mentor_for)`);
          break;
        case "stat":
          if (!STAT_IDS.includes(g.stat)) err(`${where}: unknown stat ${String(g.stat)}`);
          if (!isNum(g.min, 0, 100)) err(`${where}: stat gate min must be 0-100`);
          break;
        case "age":
          if (!isInt(g.min) || g.min < 0 || g.min > 120) err(`${where}: age gate needs an integer 0-120`);
          break;
        case "exam":
          if (!Object.hasOwn(exams, g.id)) err(`${where}: exam ${g.id} is not declared under exams`);
          break;
        case "flag":
          if (!str(g.id)) err(`${where}: flag gate needs an id`);
          break;
        default:
          err(`${where}: unknown gate kind ${String((g as { kind?: unknown })?.kind)}`);
      }
    }
  };

  const paths: Record<string, PathDef> = {};
  for (const p of rawPaths) {
    const id = String(p.id);
    const category = p.category as PathCategory;
    if (!Object.hasOwn(TIER_LADDERS, category)) {
      err(`path ${id}: bad category ${String(category)}`);
      continue;
    }
    const def: PathDef = {
      id,
      name: String(p.name),
      category,
      ...(p.inherited === true ? {inherited:true} : {}),
      ...(p.pickup === true || p.pickup === "first_day" ? { pickup: p.pickup } : {}),
      difficulty: p.difficulty as PathDef["difficulty"],
      tierStats: (p.tierStats ?? {}) as PathDef["tierStats"],
      unlockGates: (p.unlockGates ?? []) as Gate[],
      drills: (p.drills ?? []) as PathDef["drills"],
    };
    const top = TIER_LADDERS[category].length;
    if (p.inherited !== undefined && p.inherited !== true && p.inherited !== false) err(`path ${id}: inherited must be boolean`);
    if (def.inherited && (category !== "elite" || def.unlockGates.length)) err(`path ${id}: inherited Paths must be elite with no ordinary unlock gates`);
    if (!["common", "uncommon", "rare", "legendary"].includes(def.difficulty)) err(`path ${id}: bad difficulty ${String(def.difficulty)}`);
    if (p.pickup !== undefined && typeof p.pickup !== "boolean" && p.pickup !== "first_day") err(`path ${id}: pickup must be true, false or first_day`);
    if (def.pickup && (category !== "basic" || def.unlockGates.length)) err(`path ${id}: a pickup path must be basic with no unlock gates`);
    const count = Object.keys(def.tierStats).length;
    if (category === "elite" ? count !== 0 : count < 1 || count > 3) err(`path ${id}: invalid stat rotation`);
    for (const [k, v] of Object.entries(def.tierStats)) {
      if (!STAT_IDS.includes(k as StatId)) err(`path ${id}: tierStats on unknown stat ${k}`);
      if (v !== 1) err(`path ${id}: tierStats.${k} must be 1`);
    }
    const drillIds = new Set<string>();
    for (const d of def.drills) {
      if (drillIds.has(d.id)) err(`path ${id}: duplicate drill ${d.id}`);
      drillIds.add(d.id);
      if (!STAT_IDS.includes(d.stat)) err(`path ${id}: drill ${d.id} uses unknown stat ${String(d.stat)}`);
      if (d.strain !== undefined && !STRAINS.includes(d.strain)) err(`path ${id}: drill ${d.id} has unknown strain ${String(d.strain)}`);
      if (!isNum(d.baseSteps, 1, LIMITS.baseSteps)) err(`path ${id}: drill ${d.id} baseSteps must be 1-${LIMITS.baseSteps}`);
      if (!isInt(d.designTier) || d.designTier < 0 || d.designTier >= top) err(`path ${id}: drill ${d.id} designTier must be 0-${top - 1}`);
    }
    if (category === "elite" && def.drills.length) err(`path ${id}: elite paths require milestones`);
    if (category !== "elite" && !def.drills.length) err(`path ${id}: no drills`);
    checkGates(def.unlockGates, `path ${id} unlock`, id);
    if (p.tierGates !== undefined) {
      const tg: Record<number, Gate[]> = {};
      for (const [k, gates] of Object.entries(p.tierGates as Obj)) {
        const tier = Number(k);
        if (!isInt(tier) || tier < 1 || tier > top) err(`path ${id}: tierGates key ${k} must be 1-${top}`);
        checkGates(gates, `path ${id} tier ${k}`, id);
        tg[tier] = gates as Gate[];
      }
      def.tierGates = tg;
    }
    paths[id] = def;
  }

  const economy=compileEconomy(raw.academy.economy,paths,factions,err);
  const {affinities,rituals}=compileRituals(raw.paths,paths,economy,err);

  const classPaths: NonNullable<Content["classPaths"]> = [];
  const classIds = new Set<string>();
  if (raw.paths.classes !== undefined && !Array.isArray(raw.paths.classes)) err("classes must be a list");
  for (const entry of arr(raw.paths.classes)) {
    const id = str(entry?.id);
    const name = str(entry?.name);
    const duty = str(entry?.duty);
    const basicFeature = entry?.basicFeature;
    const adeptFeature = entry?.adeptFeature;
    const validFeature = (value: unknown): value is "capacity" | "channels" | undefined =>
      value === undefined || value === "capacity" || value === "channels";
    const qualifyingPaths = arr(entry?.qualifyingPaths).map(gate => ({
      pathId: String(gate?.pathId), minTier: Number(gate?.minTier),
    }));
    if (!id || !/^class_[a-z_]+$/.test(id) || pathIds.has(id) || classIds.has(id) || !name || !duty?.trim() || !validFeature(basicFeature) || !validFeature(adeptFeature) ||
        !qualifyingPaths.length || new Set(qualifyingPaths.map(g => g.pathId)).size !== qualifyingPaths.length ||
        qualifyingPaths.some(g => !Object.hasOwn(paths, g.pathId) || paths[g.pathId]!.category === "elite" ||
          !isInt(g.minTier) || g.minTier < 1 || g.minTier > maxTier(paths[g.pathId]!))) {
      err("Invalid Class Path " + id);
      continue;
    }
    classIds.add(id);
    classPaths.push({ id, name, duty, qualifyingPaths, ...(basicFeature ? { basicFeature } : {}), ...(adeptFeature ? { adeptFeature } : {}) });
  }

  const attributeOffers: NonNullable<Content["attributeOffers"]> = [];
  if (raw.paths.attributeOffers !== undefined && !Array.isArray(raw.paths.attributeOffers)) err("attributeOffers must be a list");
  for (const entry of arr(raw.paths.attributeOffers)) {
    const { id, name, pathId, minTier } = entry ?? {};
    if (!ADVANCED_ATTRIBUTE_IDS.includes(id as typeof ADVANCED_ATTRIBUTE_IDS[number]) || id === "talent" ||
        typeof name !== "string" || !name.trim() || typeof pathId !== "string" ||
        !Object.hasOwn(paths,pathId) || !isInt(minTier) || minTier < 1 || minTier > maxTier(paths[pathId]!) ||
        attributeOffers.some(offer => offer.id === id && offer.pathId === pathId)) {
      err("Invalid advanced attribute offer " + String(id));
      continue;
    }
    attributeOffers.push({id: id as typeof ADVANCED_ATTRIBUTE_IDS[number],name,pathId,minTier});
  }

  const spells: NonNullable<Content["spells"]> = [];
  if (raw.paths.spells !== undefined && !Array.isArray(raw.paths.spells)) err("spells must be a list");
  for (const entry of arr(raw.paths.spells)) {
    const {id,name,effect,pathId,minTier,study,cost,flow,dc,affinity} = entry ?? {};
    if (typeof id !== "string" || !/^spell_[a-z_]+$/.test(id) || spells.some(spell => spell.id === id) ||
        typeof name !== "string" || !name.trim() || (effect !== "light" && effect !== "guard" && effect !== "mend") ||
        typeof pathId !== "string" || !Object.hasOwn(paths,pathId) || !isInt(minTier) || minTier < 1 ||
        minTier > maxTier(paths[pathId]!) || !isInt(study) || study < 1 || study > 30 ||
        !isInt(cost) || cost < 1 || cost > 12 || !isInt(flow) || flow < 1 || flow > 8 ||
        !isInt(dc) || dc < 5 || dc > 24 || (affinity !== undefined && !affinities.some(a=>a.id===affinity))) {
      err("Invalid spell " + String(id));
      continue;
    }
    spells.push({id,name,effect,pathId,minTier,study,cost,flow,dc,...(typeof affinity==="string"?{affinity}:{})});
  }

  const hybrids: NonNullable<Content["hybrids"]> = [];
  for (const h of arr(raw.paths.hybrids)) {
    const id = str(h.id);
    const parts = arr(h.parts).map(d => ({ pathId: String(d?.pathId), drillId: String(d?.drillId) }));
    if (!id || !str(h.name) || hybrids.some(other => other.id === id) ||
        parts.length !== 2 || parts[0]!.pathId === parts[1]!.pathId ||
        parts.some(d => !Object.hasOwn(paths, d.pathId) || !paths[d.pathId]!.drills.some(drill => drill.id === d.drillId)) ||
        paths[parts[0]!.pathId]!.drills.some(d => d.id === id)) {
      err("Invalid hybrid drill " + id);
      continue;
    }
    hybrids.push({ id, name: String(h.name), parts });
  }

  // ---- Marks ----
  const achievements: AchievementDef[] = [];
  for (const m of rawMarks) {
    const id = String(m.id);
    const r = m.reward as Obj | undefined;
    const b = m.bonus as Obj | undefined;
    if (r && paths[String(r.pathId)]?.inherited) err(`mark ${id}: inherited Paths cannot receive ordinary Marks`);
    if (r && (!pathIds.has(String(r.pathId)) || !isNum(r.steps, 1, LIMITS.markSteps))) err(`mark ${id}: reward needs a known path and 1-${LIMITS.markSteps} steps`);
    if (b && (!pathIds.has(String(b.pathId)) || !isNum(b.pct, 0, LIMITS.markPct))) err(`mark ${id}: bonus needs a known path and pct 0-${LIMITS.markPct}`);
    const condition = (m.condition ?? {}) as Obj;
    const check = compileCondition(condition, pathIds, paths, (e) => err(`mark ${id}: ${e}`));
    achievements.push({
      id,
      name: String(m.name),
      text: str(m.text),
      practiceDrill: condition.kind === "training_days" && str(condition.drill)
        ? practiceKey(String(condition.pathId), String(condition.drill)) : undefined,
      reward: r ? { pathId: String(r.pathId), steps: Number(r.steps) } : undefined,
      bonus: b ? { pathId: String(b.pathId), pct: Number(b.pct) } : undefined,
      check,
    });
  }

  // ---- maturation ----
  let maturation: Maturation | undefined;
  const mat = raw.paths.maturation as Obj | undefined;
  if (mat) {
    const perYear = (mat.perYear ?? {}) as Partial<Record<StatId, number>>;
    const statsOk = (o: Obj, where: string) => {
      for (const [k, v] of Object.entries(o)) if (!STAT_IDS.includes(k as StatId) || !isNum(v, 0, 3)) err(`maturation ${where}: ${k} must be a stat with 0-3 per year`);
    };
    statsOk(perYear, "perYear");
    if (!isInt(mat.fromAge) || !isInt(mat.toAge) || mat.fromAge > mat.toAge) err("maturation: fromAge/toAge must be integers, from <= to");
    const earned = arr(mat.earned).map((e, i) => {
      for (const p of strs(e.pathIds)) if (!pathIds.has(p)) err(`maturation earned ${i}: unknown path ${p}`);
      if (!isInt(e.days) || e.days < 1) err(`maturation earned ${i}: days must be a positive integer`);
      statsOk((e.bonus ?? {}) as Obj, `earned ${i}`);
      return { pathIds: strs(e.pathIds), days: Number(e.days), bonus: (e.bonus ?? {}) as Partial<Record<StatId, number>> };
    });
    maturation = { fromAge: Number(mat.fromAge), toAge: Number(mat.toAge), perYear, earned };
  }

  const validBirth = (profile: unknown, where: string): BirthProfile | undefined => {
    if (profile === undefined) return undefined;
    if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
      err(where + ": invalid birth profile");
      return;
    }
    const { capacity, channels, lineage, innate, affinity } = profile as Obj;
    const initialAffinity=affinity as {id?:unknown;grade?:unknown}|undefined;
    const entries = innate && typeof innate === "object" && !Array.isArray(innate) ? Object.entries(innate) : [];
    if (!isInt(capacity) || capacity < 8 || capacity > 24 || !isInt(channels) || channels < 2 || channels > 6 ||
        (lineage !== undefined && (typeof lineage !== "string" || !Object.hasOwn(paths,lineage) || !paths[lineage]!.inherited)) ||
        (affinity !== undefined && (!initialAffinity || !affinities.some(a=>a.id===initialAffinity.id) || !isInt(initialAffinity.grade) || initialAffinity.grade<1 || initialAffinity.grade>4)) ||
        (innate !== undefined && (!innate || typeof innate !== "object" || Array.isArray(innate))) ||
        entries.length > 2 || entries.some(([id,value]) => !ADVANCED_ATTRIBUTE_IDS.includes(id as typeof ADVANCED_ATTRIBUTE_IDS[number]) ||
            !isInt(value) || value < 1 || value > 20)) {
      err(where + ": invalid birth profile");
      return;
    }
    return {capacity, channels, ...(lineage ? {lineage:lineage as string} : {}), ...(entries.length ? {innate:Object.fromEntries(entries)} : {}), ...(affinity ? {affinity:affinity as BirthProfile["affinity"]} : {})};
  };

  // ---- NPC sheets ----
  for (const n of Object.values(npcs)) {
    const where = `npc ${n.id}`;
    n.birth = validBirth(n.birth,where);
    if (n.birth && !n.training) err(where + ": birth profile needs a tracked training plan");
    if (n.training !== undefined) {
      const plan = n.training?.paths;
      if (!isInt(n.born) || !Array.isArray(plan) || !plan.length || plan.length > MAX_ACTIVE_PATHS ||
          new Set(plan).size !== plan.length || plan.some(id => typeof id !== "string" ||
            (!Object.hasOwn(paths, id) && !everydayPath(id)))) err(where + ": invalid training plan");
      if (n.birth?.lineage && Object.keys(n.training?.prior ?? {}).length >= MAX_ACTIVE_PATHS) err(where + ": no slot for inherited Path");
      for (const [id, tier] of Object.entries(n.training?.prior ?? {})) {
        const def = everydayPath(id) ?? paths[id];
        if (!Array.isArray(plan) || !plan.includes(id) || !def || def.inherited || !isInt(tier) || tier < 1 || tier >= maxTier(def) ||
            !isInt(n.born) || epochYear - n.born < 18) err(where + ": invalid prior training " + id);
      }
    }
    if (n.home && !places[n.home]) err(`${where}: unknown home ${n.home}`);
    if (n.born !== undefined && !isInt(n.born)) err(`${where}: born must be an integer year`);
    if (n.romanceable !== undefined && n.romanceable !== true && n.romanceable !== false) err(`${where}: romanceable must be literally true or false`);
    if (n.relationship_preference !== undefined && (n.romanceable !== true || !["exclusive","open","conditional"].includes(n.relationship_preference))) err(`${where}: invalid relationship preference`);
    if (n.romantic_openness !== undefined && (!isNum(n.romantic_openness,0,100) || n.romanceable !== true)) err(`${where}: invalid romantic openness`);
    if (n.romanceable === true) {
      if (!isInt(n.born)) err(`${where}: romanceable NPCs need an integer birth year`);
      if (strs(n.factions).includes(roles.staff)) err(`${where}: staff can never be romanceable`);
    }
    for (const field of ["leisure_with", "adult_interests"] as const) {
      const contacts = n[field];
      if (contacts === undefined) continue;
      if (!Array.isArray(contacts) || new Set(contacts).size !== contacts.length || contacts.some((id) =>
        typeof id !== "string" || id === n.id || !Object.hasOwn(npcs, id) ||
        (field === "adult_interests" && (n.romanceable !== true || npcs[id]!.romanceable !== true ||
          !Array.isArray(n.leisure_with) || !n.leisure_with.includes(id))))) {
        err(`${where}: invalid ${field}`);
      }
    }
    for (const f of strs(n.factions)) if (!factions[f]) err(`${where}: unknown faction ${f}`);
    for (const t of arr(n.ties)) if (!isPerson(String(t.npc))) err(`${where}: tie to unknown person ${String(t.npc)}`);
    if (n.schedule && !schedules[n.schedule]) err(`${where}: unknown schedule ${n.schedule}`);
    for (const p of strs(n.mentor_for)) if (!pathIds.has(p)) err(`${where}: mentor_for unknown path ${p}`);
    const facets = (n.facets ?? {}) as Record<string, number>;
    const extreme = Object.values(facets).filter((v) => v < 25 || v > 75).length;
    if (extreme > 3) err(`${where}: ${extreme} extreme facets (COMPANIONS.md allows at most 3)`);
    const moves = arr(n.moves);
    let lastYear = -Infinity;
    for (const mv of moves) {
      if (!isInt(mv.year) || mv.year <= lastYear) err(`${where}: moves need increasing integer years`);
      lastYear = Number(mv.year);
      if (!places[String(mv.home)]) err(`${where}: move to unknown place ${String(mv.home)}`);
      if (mv.schedule && !schedules[String(mv.schedule)]) err(`${where}: move uses unknown schedule ${String(mv.schedule)}`);
    }
    n.moves = moves.map((mv) => ({ year: Number(mv.year), home: String(mv.home), schedule: str(mv.schedule) }));
    // Arc graph: a beat at stage S may only use secrets revealed at or below S, and only an
    // epilogue may sit at the top stage (there is nothing above it to unlock).
    const secrets = new Map(arr(n.secrets).map((s) => [String(s.id), String((s.reveal_at as Obj | undefined)?.stage ?? "stranger")]));
    // A fear or tie that would give a secret away names it, and stays out of the narrator's card until then.
    for (const x of [...arr(n.fears), ...arr(n.ties)])
      if (x && typeof x === "object" && x.secret !== undefined && !secrets.has(String(x.secret))) err(`${where}: unknown secret ${String(x.secret)}`);
    for (const b of arr(n.arc)) {
      const when = (b.when ?? {}) as Obj;
      const stage = str(when.stage);
      if (!stage) continue;
      const si = STAGES.indexOf(stage as (typeof STAGES)[number]);
      if (si < 0) {
        err(`${where} beat ${String(b.id)}: unknown stage ${stage}`);
        continue;
      }
      if (si === STAGES.length - 1 && b.epilogue !== true) err(`${where} beat ${String(b.id)}: a beat at ${stage} has nothing to unlock; mark it epilogue or move it to close_friend`);
      const secret = str(when.secret);
      if (secret) {
        const reveal = secrets.get(secret);
        if (reveal === undefined) err(`${where} beat ${String(b.id)}: unknown secret ${secret}`);
        else if (STAGES.indexOf(reveal as (typeof STAGES)[number]) > si) err(`${where} beat ${String(b.id)}: needs secret ${secret}, which is only revealed at ${reveal}`);
      }
    }
  }
  for (const f of Object.values(minorNpcs)) {
    for (const fac of strs(f.factions)) if (!factions[fac]) err(`minor npc ${String(f.id)}: unknown faction ${fac}`);
  }

  const portents: Record<string, Portent[]> = {};
  for (const f of arr(raw.fronts.fronts)) {
    const id = String(f.id);
    if (!str(f.id) || id in portents) { err("Invalid or duplicate front " + id); continue; }
    const steps: Portent[] = [];
    for (const p of arr(f.portents)) {
      const year = p.year ?? p.not_before;
      const at = isInt(year) && clockOf({ year: clockYearOfWorld(year), term: p.term ?? 1, week: p.week ?? 1, day: p.day ?? 0, slot: p.slot ?? 0 });
      if (!at || !str(p.text) || toSlotIndex(at) <= (steps.at(-1)?.at ?? -Infinity) ||
          ["requires","unless","flag","public"].some(k=>p[k] !== undefined && !str(p[k]))) {
        err("Invalid or unordered portent in " + id);
        continue;
      }
      steps.push({at: toSlotIndex(at), text: String(p.text), ...(str(p.public) ? { public: str(p.public) } : {}), requires: str(p.requires), unless: str(p.unless), flag: str(p.flag)});
    }
    portents[id] = steps;
    for (const d of arr(f.dangers)) if (d.faction && !factions[String(d.faction)]) err(`front ${String(f.id)}: unknown faction ${String(d.faction)}`);
  }

  // ---- opening ----
  const op = raw.opening;
  const starts: Record<string, StartOption> = {};
  for (const s of arr(op.starts)) {
    const id = String(s.id);
    const clock = clockOf(s.clock);
    if (!clock) {
      err(`start ${id}: bad clock`);
      continue;
    }
    if (!isInt(s.born_year)) err(`start ${id}: born_year must be an integer`);
    const stats = (s.stats ?? {}) as Record<StatId, number>;
    for (const k of STAT_IDS) if (!isNum(stats[k], 0, 100)) err(`start ${id}: stat ${k} must be 0-100`);
    const birth = validBirth(s.birth,`start ${id}`);
    const startPaths = (s.paths ?? {}) as Record<string, number>;
    if (Object.keys(startPaths).length + (birth?.lineage ? 1 : 0) > MAX_ACTIVE_PATHS) err("Too many starting paths for " + id);
    for (const [p, tier] of Object.entries(startPaths)) {
      const def = paths[p];
      if (!def) err(`start ${id}: unknown path ${p}`);
      else if (def.inherited) err(`start ${id}: inherited Paths must come from birth profiles`);
      else if (def.unlockGates.length) err(`start ${id}: ${p} has unlock gates, so it can't be a starting path`);
      if (!isInt(tier) || tier < 0 || tier > LIMITS.startTier) err(`start ${id}: ${p} starting tier must be 0-${LIMITS.startTier}`);
    }
    const location = String(s.location);
    if (!places[location]) err(`start ${id}: unknown location ${location}`);
    const n = s.needs as { hunger?: unknown; physical?: unknown; mental?: unknown } | undefined;
    if (n !== undefined && (!isNum(n.hunger, 0, 100) || !isNum(n.physical, 0, 100) || !isNum(n.mental, 0, 100))) err(`start ${id}: needs must give hunger, physical and mental 0-100`);
    starts[id] = { id, name: String(s.name ?? id), bornYear: Number(s.born_year), clock, location, stats, flags: strs(s.flags), paths: startPaths, birth,
      ...(n ? { needs: { hunger: Number(n.hunger), physical: Number(n.physical), mental: Number(n.mental) } } : {}) };
  }
  const defaultStart = String(op.default_start ?? Object.keys(starts)[0] ?? "");
  if (!starts[defaultStart]) err(`opening: default_start ${defaultStart} is not a start option`);

  const earthKnowledge: World["earthKnowledge"] = [];
  for (const k of arr(op.earth_knowledge)) {
    const pathId = String(k.pathId);
    const def = Object.hasOwn(paths, pathId) ? paths[pathId] : undefined;
    if (!def || def.category !== "basic" || def.inherited || !isInt(k.tier) || k.tier < 1 || k.tier > maxTier(def) || earthKnowledge.some((e) => e.pathId === pathId))
      err(`earth_knowledge ${pathId}: needs a basic, non-inherited path listed once, with a tier it has`);
    else earthKnowledge.push({ pathId, tier: k.tier });
  }

  // ---- questions put to the player ----
  const sums = strs(raw.questions.sums);
  for (const id of sums) if (!Object.hasOwn(paths, id)) err(`questions: unknown path ${id}`);
  const items: QuestionDef[] = [];
  for (const [pathId, list] of Object.entries((raw.questions.subjects ?? {}) as Record<string, unknown>)) {
    const def = Object.hasOwn(paths, pathId) ? paths[pathId] : undefined;
    if (!def || def.category !== "basic" || sums.includes(pathId)) { err(`questions: ${pathId} needs to be a basic path without sums`); continue; }
    for (const q of arr(list)) {
      const id = `${pathId}:${String(q.id)}`;
      const answers = arr(q.a).map(String);
      const item = { id, pathId, tier: Number(q.tier), text: String(q.q ?? ""), answers };
      if (!str(q.id) || items.some((x) => x.id === id)) err(`question ${id}: missing or duplicate id`);
      if (!isInt(q.tier) || q.tier < 0 || q.tier >= maxTier(def)) err(`question ${id}: tier must be 0-${maxTier(def) - 1}`);
      if (!item.text || !answers.length || !answers.every((a) => a.trim() && marksRight(item, a))) err(`question ${id}: needs a question and answers that mark as right`);
      items.push(item);
    }
  }
  const questions = { sums, items };

  const events: Beat[] = [];
  const eventIds = new Set<string>();
  const addEvent = (b: Beat) => {
    if (eventIds.has(b.id)) err(`event ${b.id}: duplicate id`);
    eventIds.add(b.id);
    events.push(b);
  };
  // Choices given as entries ({ id, label, trust, ... }) carry their own effects. Plain ids are the
  // Bellreach's, whose effects are code (decisions.ts).
  const flagsSet = new Set<string>(["enrolled", "graduated", "memories_clear", roles.confidant.flag]);
  const flagsRead: [string, string][] = [];
  const compileOutcomes = (b: Obj) => {
    const list = Array.isArray(b.choices) ? (b.choices as unknown[]) : [];
    if (!list.length || list.every((c) => typeof c === "string")) return undefined;
    const outcomes: Record<string, Outcome> = {}, labels: Record<string, string> = {}, choiceNeeds: Record<string, string> = {};
    for (const c of arr(list)) {
      const id = str(c.id) ?? "", where = `beat ${String(b.id)} choice ${id}`;
      if (!/^[a-z_]+$/.test(id) || flagsSet.has(id)) err(`${where}: needs an id of its own`);
      if (!str(c.label) || !str(c.result)) err(`${where}: needs a label and a result`);
      const changes = (v: unknown, known: (id: string) => boolean, most: number) => {
        const entries = Object.entries((v ?? {}) as Record<string, [number, string]>);
        for (const [who, change] of entries)
          if (!known(who) || !Array.isArray(change) || !isInt(change[0]) || !change[0] || Math.abs(change[0]) > most || !str(change[1])) err(`${where}: bad change for ${who}`);
        return Object.fromEntries(entries);
      };
      const flags = strs(c.flags);
      [id, ...flags].forEach((f) => flagsSet.add(f));
      if (str(c.needs)) { choiceNeeds[id] = str(c.needs)!; flagsRead.push([where, choiceNeeds[id]!]); }
      labels[id] = String(c.label);
      outcomes[id] = { trust: changes(c.trust, (w) => Object.hasOwn(npcs, w), 8), standing: changes(c.standing, (f) => Object.hasOwn(factions, f), 15), flags, gossip: c.gossip === true, result: String(c.result) };
    }
    // Attending without choosing takes the first one, so it can't be locked.
    const first = Object.keys(outcomes)[0];
    if (first && choiceNeeds[first]) err(`beat ${String(b.id)}: the first choice can't need a flag`);
    return { outcomes, labels, choiceNeeds };
  };
  const compileCallbacks = (b: Obj) => arr(b.callbacks).map((c) => {
    if (!str(c.text) || (!str(c.if) && !str(c.unless))) err(`beat ${String(b.id)}: a callback needs text and an if or unless flag`);
    for (const f of [str(c.if), str(c.unless)]) if (f) flagsRead.push([`beat ${String(b.id)} callback`, f]);
    return { if: str(c.if), unless: str(c.unless), text: String(c.text) };
  });
  for (const b of arr(op.beats)) {
    const at = clockOf(b.at);
    const id = String(b.id);
    if (!at) {
      err(`beat ${id}: bad clock`);
      continue;
    }
    const location = String(b.location);
    if (!places[location]) err(`beat ${id}: unknown location ${location}`);
    const written = compileOutcomes(b);
    const allowed = Object.hasOwn(choices,id) ? choices[id as keyof typeof choices] : [];
    if (!written && JSON.stringify(b.choices ?? []) !== JSON.stringify(allowed)) err("Invalid choices for " + id);
    for (const who of [...strs(b.cast), ...(b.escort ? [String(b.escort)] : [])]) if (!isPerson(who)) err(`beat ${id}: unknown person ${who}`);
    addEvent({
      id,
      name: String(b.name),
      at,
      blocking: b.blocking === true,
      choices: written ? Object.keys(written.outcomes) : strs(b.choices),
      ...written,
      ...(str(b.attend) ? { attendLabel: str(b.attend) } : {}),
      ...(b.callbacks ? { callbacks: compileCallbacks(b) } : {}),
      location,
      text: String(b.text ?? ""),
      cast: strs(b.cast),
      setFlags: b.set_flags ? strs(b.set_flags) : undefined,
      clearFlags: b.clear_flags ? strs(b.clear_flags) : undefined,
    });
  }
  for (const r of arr(raw.events.recurring_events)) {
    const id = String(r.id);
    const at = (r.at ?? {}) as Obj;
    const every = r.every;
    if (every !== "year" && every !== "term") {
      err(`recurring ${id}: every must be year or term`);
      continue;
    }
    if (!isInt(r.from_year) || !isInt(r.to_year) || r.from_year > r.to_year) {
      err(`recurring ${id}: from_year/to_year must be integers, from <= to`);
      continue;
    }
    const location = String(r.location);
    if (!places[location]) err(`recurring ${id}: unknown location ${location}`);
    let mentor: ScheduledEvent["mentor"];
    if (r.mentor) {
      const m = r.mentor as Obj;
      const npcId = String(m.npcId);
      const pathId = String(m.pathId);
      if (!pathIds.has(pathId)) err(`recurring ${id}: mentor review for unknown path ${pathId}`);
      else if (!mentorFor(npcId, pathId)) err(`recurring ${id}: ${npcId} is not a mentor for ${pathId}`);
      checkGates(m.requires ?? [], `recurring ${id} requires`, pathId);
      mentor = { npcId, pathId, requires: (m.requires ?? []) as Gate[] };
    }
    let exam: ScheduledEvent["exam"];
    if (r.exam !== undefined) {
      const e = Object.hasOwn(exams, String(r.exam)) ? exams[String(r.exam)] : undefined;
      if (!e) err(`recurring ${id}: exam ${String(r.exam)} is not declared under exams`);
      else exam = { examId: String(e.id), stat: e.stat as StatId, dc: Number(e.dc) };
    }
    const terms = every === "year" ? [Number(at.term)] : Array.from({ length: TERMS_PER_YEAR }, (_, i) => i + 1);
    for (let y = r.from_year; y <= r.to_year; y++) {
      for (const term of terms) {
        const clock = clockOf({ year: clockYearOfWorld(y), term, week: at.week, day: at.day, slot: at.slot });
        if (!clock) {
          err(`recurring ${id}: bad time`);
          break;
        }
        addEvent({
          id: every === "year" ? `${id}_${y}` : `${id}_${y}_t${term}`,
          name: String(r.name),
          at: clock,
          blocking: r.blocking === true,
          ...(str(r.attend) ? { attendLabel: str(r.attend) } : {}),
          location,
          text: String(r.text ?? ""),
          cast: mentor ? [mentor.npcId] : [],
          exam,
          mentor,
        });
      }
    }
  }

  for (const [where, flag] of flagsRead) if (!flagsSet.has(flag)) err(`${where}: nothing ever sets the flag ${flag}`);

  const scene = (op.first_scene ?? {}) as Obj;
  if (scene.location && !places[String(scene.location)]) err(`first_scene: unknown location ${String(scene.location)}`);
  for (const who of [...strs(scene.present), ...strs(scene.nearby)]) if (!isPerson(who)) err(`first_scene: unknown person ${who}`);
  const sceneAt = clockOf(scene.at);
  if (sceneAt && scene.location) {
    // Not scheduled in the engine; only overrides schedules so whereIs agrees with the scene.
    events.push({ id: "first_scene", name: "First scene", at: sceneAt, blocking: false, location: String(scene.location), text: "", cast: strs(scene.present) });
  }
  events.sort((a, b) => compare(a.at, b.at));

  const world: World = {
    id: String(raw.world.id),
    name: String(raw.world.name),
    epochYear,
    romanceMinAge,
    roles,
    seasons,
    weekdays,
    places,
    npcs,
    minorNpcs,
    factions,
    nations,
    schedules,
    starts,
    defaultStart,
    earthKnowledge,
    projects, portents,
    events,
    raw,
  };
  const version = isInt(raw.world.canon_version) ? raw.world.canon_version : 0;
  return { world, content: { id: `${world.id}@${version}`, paths, achievements, maturation, world, hybrids, classPaths, attributeOffers, spells, economy, affinities, rituals, questions }, errors };
}

/** Turn a declarative Mark condition into the engine's achievement check. */
function compileCondition(c: Obj, pathIds: Set<string>, paths: Record<string, PathDef>, err: (m: string) => void): AchievementDef["check"] {
  const pathOk = (p: unknown) => {
    if (!pathIds.has(String(p))) err(`condition on unknown path ${String(p)}`);
  };
  switch (c.kind) {
    case "quality": {
      pathOk(c.pathId);
      if (!["poor", "good", "great", "perfect"].includes(String(c.quality))) err(`unknown quality ${String(c.quality)}`);
      return (_s, e) => e.type === "training" && e.payload.pathId === c.pathId && e.payload.quality === c.quality;
    }
    case "training_days": {
      pathOk(c.pathId);
      if (!isInt(c.days) || c.days < 1) err("training_days needs a positive integer days");
      if (c.slot !== undefined && !(DAY_SLOTS as readonly string[]).includes(String(c.slot))) err(`unknown slot ${String(c.slot)}`);
      if (c.drill !== undefined && !paths[String(c.pathId)]?.drills.some((d) => d.id === c.drill)) err(`unknown drill ${String(c.drill)}`);
      const key = practiceKey(String(c.pathId), str(c.drill), str(c.slot));
      const need = Number(c.days);
      const consecutive = c.consecutive === true;
      return (s, e) => {
        if (e.type !== "training" || e.payload.pathId !== c.pathId) return false;
        const st = s.practice[key];
        return !!st && (consecutive ? st.streak : st.days) >= need;
      };
    }
    case "path_tiers": {
      const all = arr(c.all).map((x) => ({ pathId: String(x.pathId), tier: Number(x.tier) }));
      if (!all.length) err("path_tiers needs at least one entry (an empty list would always be true)");
      for (const x of all) {
        pathOk(x.pathId);
        const def = paths[x.pathId];
        if (!isInt(x.tier) || x.tier < 1 || (def && x.tier > maxTier(def))) err(`path_tiers: bad tier ${x.tier} for ${x.pathId}`);
      }
      return (s) => all.length > 0 && all.every((x) => (s.player.paths[x.pathId]?.tier ?? 0) >= x.tier);
    }
    default:
      err(`unknown condition kind ${String(c.kind)}`);
      return () => false;
  }
}

/** Engine clock year for an in-world year (clock year 1 = epoch year). */
export function clockYearOf(world: World, worldYear: number): number {
  return worldYear - world.epochYear + 1;
}

export function worldYearOf(world: World, clock: Clock): number {
  return world.epochYear + clock.year - 1;
}

export interface NewWorldGameOptions {
  seed: number;
  /** The player's name. "Wren" keeps the default family; "Wren Ashby" renames the family to Ashby. */
  name?: string;
  /** Family surname; overrides a surname given in `name`. Defaults to the world's own family name. */
  familyName?: string;
  /** he, she or they; the narrator uses it so it never has to guess. */
  pronouns?: string;
  start?: string;
  /** The language the player spoke in their old life; remembered, not a skill of this world. */
  oldLanguage?: string;
}

const NAME_PART = /^[\p{L}][\p{L}'’-]{0,23}$/u;

/** Split and validate a player-supplied name. Throws on anything that isn't a plain name. */
export function parsePlayerName(name: string | undefined, familyName?: string, usual = DEFAULT_ROLES.familyName): { given: string; family: string } {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const surname = familyName?.trim() || (words.length > 1 ? words.slice(1).join("-") : usual);
  const given = words[0] ?? "Child";
  for (const part of [given, ...surname.split("-")]) {
    if (!NAME_PART.test(part)) throw new Error(`"${part}" isn't a name the game can use. Use letters, hyphens or apostrophes, up to 24 per name.`);
  }
  const cap = (w: string) => w.split("-").map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join("-");
  return { given: cap(given), family: cap(surname) };
}

/**
 * A copy of the world with the family surname replaced in every display string (names, roles,
 * scene text). Ids never change, so saves, schedules and the engine are unaffected.
 */
export function personalizeWorld(compiled: CompiledWorld, player: { name: string; familyName?: string }): CompiledWorld {
  const written = compiled.world.roles.familyName;
  const family = player.familyName ?? written;
  const surname = new RegExp(`\\b${written}\\b`, "g");
  const swap = (text: string) =>
    text.replace(surname, family).replace(/\{name\}/g, player.name).replace(/\{family\}/g, family);
  const seen = new Map<object, unknown>();
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return swap(v);
    if (!v || typeof v !== "object") return v;
    if (seen.has(v)) return seen.get(v);
    if (Array.isArray(v)) {
      const out: unknown[] = [];
      seen.set(v, out);
      for (const x of v) out.push(walk(x));
      return out;
    }
    if (Object.getPrototypeOf(v) !== Object.prototype) return v;
    const out: Record<string, unknown> = {};
    seen.set(v, out);
    for (const [k, x] of Object.entries(v)) out[k] = walk(x);
    return out;
  };
  return walk(compiled) as CompiledWorld;
}

/** Whether the player has met this person by name. Saves from before introductions know everyone. */
export function knows(s: GameState, npcId: string): boolean {
  return s.known === undefined || s.known.includes(npcId);
}

/** Build a fresh GameState from an opening start option. Refuses a world with errors. */
export function newGameFromWorld(compiled: CompiledWorld, opts: NewWorldGameOptions): GameState {
  if (compiled.errors.length) throw new Error(`Refusing to start: the world has ${compiled.errors.length} error(s), first: ${compiled.errors[0]}`);
  const { world, content } = compiled;
  const start = world.starts[opts.start ?? world.defaultStart];
  if (!start) throw new Error(`Unknown start option ${opts.start ?? world.defaultStart}`);
  const { given, family } = parsePlayerName(opts.name, opts.familyName, world.roles.familyName);
  if (opts.pronouns !== undefined && !(PRONOUNS as readonly string[]).includes(opts.pronouns)) throw new Error("Pronouns must be he, she or they.");
  const bornYear = clockYearOf(world, start.bornYear);
  const paths: Character["paths"] = {};
  for (const [pathId, tier] of Object.entries(start.paths)) {
    paths[pathId] = { pathId, steps: tierThreshold(content.paths[pathId]!, tier), tier, status: "active" };
  }
  const player: Character = {
    id: "player",
    name: given,
    familyName: family,
    ...(opts.pronouns ? { pronouns: opts.pronouns as Pronouns } : {}),
    stats: { ...start.stats },
    advanced: {},
    unallocated: 0,
    skillSeeds: 0,
    seeds: [],
    paths,
    achievements: [],
    examsPassed: [],
    mentorApprovals: [],
    injuredSlots: 0,
    bornYear,
    age: start.clock.year - bornYear,
    flags: [...start.flags],
    ...(start.needs ? { needs: { ...start.needs } } : {}),
  };
  applyBirthProfile(player,content,start.birth);
  recallEarth(player, content);
  if (opts.oldLanguage !== undefined) {
    const lang = opts.oldLanguage.trim();
    if (!/^[\p{L}][\p{L} '’-]{0,29}$/u.test(lang)) throw new Error("Give the language as a word or two, like English.");
    player.oldLanguage = lang;
  }
  const schedule: ScheduledEvent[] = world.events
    .filter((e) => e.id !== "first_scene" && compare(e.at, start.clock) > 0)
    .map(({ location: _l, text: _t, cast: _c, outcomes: _o, callbacks: _b, ...ev }) => ev);
  const state: GameState = {
    ruleset: content.id,
    revision: 0,
    seed: opts.seed,
    rngCalls: 0,
    clock: { ...start.clock },
    player,
    drillsToday: {},
    schedule,
    fired: [],
    practice: {},
    offscreen: initialWorld(world, content, start.clock, opts.seed),
    bonds: {},
    // The child starts knowing only the people in the opening scene, who name themselves there.
    known: [...(world.events.find((e) => e.id === "first_scene" && compare(e.at, start.clock) === 0)?.cast ?? [])],
    log: [],
  };
  seedFamilyBonds(state, world);
  return state;
}

/** Age from the clock and birth year: the same New Year reckoning for the player and NPCs. */
function ageAt(clock: Clock, bornClockYear: number | undefined): number | undefined {
  return isInt(bornClockYear) && isInt(clock.year) ? clock.year - bornClockYear : undefined;
}

/** Status header, e.g. "Age 4 · Firstbell morning, Week 1 of Seedtide, 1188 AR". */
export function formatWorldDate(world: World, clock: Clock, player?: Character): string {
  const day = world.weekdays[clock.day] ?? `Day ${clock.day}`;
  const season = world.seasons[clock.term - 1] ?? `Term ${clock.term}`;
  const era = String(((world.raw.world.calendar ?? {}) as Obj).era ?? "");
  const date = `${day} ${DAY_SLOTS[clock.slot]} ${formatTimeOfDay(clock)}, Week ${clock.week} of ${season}, ${worldYearOf(world, clock)} ${era}`.trim();
  const age = ageAt(clock, player?.bornYear);
  return age !== undefined ? `Age ${age} · ${date}` : date;
}

/** Where an NPC is: a dated event's cast first, then their latest move, then their schedule, then home. */
export function whereIs(world: World, npcId: string, clock: Clock): string | undefined {
  const npc = Object.hasOwn(world.npcs, npcId) ? world.npcs[npcId] : undefined;
  const event = world.events.find((e) => compare(e.at, clock) === 0 && e.cast.includes(npcId));
  if (event) return event.location;
  if (!npc) return undefined;
  const year = worldYearOf(world, clock);
  const move = [...(npc.moves ?? [])].reverse().find((m) => m.year <= year);
  const sch = world.schedules[move ? (move.schedule ?? "") : (npc.schedule ?? npcId)];
  if (!sch) return move?.home ?? npc.home;
  const slot = DAY_SLOTS[clock.slot]!;
  const day = world.weekdays[clock.day];
  const season = world.seasons[clock.term - 1];
  return (day && sch.days?.[day]?.[slot]) ?? (season && sch.seasons?.[season]?.[slot]) ?? sch.default?.[slot] ?? move?.home ?? npc.home;
}

/** An NPC's age at the given clock, by the same New Year reckoning as the player. */
export function npcAge(world: World, npcId: string, clock: Clock): number | undefined {
  const born = Object.hasOwn(world.npcs, npcId) ? world.npcs[npcId]!.born : undefined;
  return isInt(born) ? ageAt(clock, clockYearOf(world, born)) : undefined;
}

const romanceMin = (world: World) =>
  isInt(world.romanceMinAge) ? Math.max(ROMANCE_MIN_AGE, world.romanceMinAge) : ROMANCE_MIN_AGE;

/** Shared hard gate for NPCs: romanceable, not staff, and old enough (18+ unless a lower minimum is given). */
export function adultNpcEligible(world: World, clock: Clock, npcId: string, min = SEXUAL_CONTENT_MIN_AGE): { ok: boolean; why?: string } {
  const npc = Object.hasOwn(world.npcs, npcId) ? world.npcs[npcId] : undefined;
  if (!npc || npc.romanceable !== true) return { ok: false, why: `${npcId} is not romanceable` };
  if (strs(npc.factions).includes(world.roles.staff)) return { ok: false, why: `${npc.name} is staff` };
  const age = npcAge(world, npcId, clock);
  if (age === undefined || age < min) return { ok: false, why: `${npc.name} is under ${min}` };
  return { ok: true };
}

/** Courtship between the player and an NPC: both at least the romance minimum (15), and age-mates
 *  (at most two years apart) until both have lived 18 full years. This never permits anything sexual. */
export function romanceAllowed(world: World, state: GameState, npcId: string): { ok: boolean; why?: string } {
  const min = romanceMin(world);
  const playerAge = ageAt(state.clock, state.player.bornYear);
  if (playerAge === undefined || playerAge < min) return { ok: false, why: `the player is under ${min}` };
  const npc = adultNpcEligible(world, state.clock, npcId, min);
  if (!npc.ok) return npc;
  const age = npcAge(world, npcId, state.clock)!;
  if (!(completedAdult(state, state.player.bornYear) && npcCompletedAdult(world, state, npcId)) && Math.abs(playerAge - age) > YOUNG_ROMANCE_MAX_GAP)
    return { ok: false, why: `${world.npcs[npcId]!.name} is not an age-mate` };
  return { ok: true };
}

/** Has this person certainly completed 18 full-length years? Unknown or malformed births fail closed. */
function completedAdult(state: GameState, bornClockYear: number | undefined): boolean {
  const days = daysLived(state.clock, bornClockYear, state.shortYearsUntil);
  return days !== undefined && days >= SEXUAL_CONTENT_MIN_AGE * REAL_YEAR_DAYS;
}

export function npcCompletedAdult(world: World, state: GameState, npcId: string): boolean {
  const born = Object.hasOwn(world.npcs, npcId) ? world.npcs[npcId]!.born : undefined;
  return isInt(born) && completedAdult(state, clockYearOf(world, born));
}

/** Sexual content: courtship allowed AND both the player and the NPC have lived 18 full years. Fixed;
 *  not configurable. The New Year count that courtship uses never opens this. */
export function sexualContentAllowed(world: World, state: GameState, npcId: string): boolean {
  return romanceAllowed(world, state, npcId).ok &&
    completedAdult(state, state.player.bornYear) && npcCompletedAdult(world, state, npcId);
}
