// World bible compiler. Takes the parsed YAML canon from content/world/ (see load.ts),
// checks every cross-reference, and turns paths and Marks into the engine's Content.
// Pure: no file system, no LLM. The narrator reads the World; only the engine writes state.

import { DAY_SLOTS, STAT_IDS, type Character, type Clock, type Gate, type GameState, type PathDef, type ScheduledEvent, type StatId } from "./types.js";
import type { AchievementDef, Content } from "./content.js";
import { cumulativeXp, DAILY_EFFORT, effectiveDifficulty, MAX_APTITUDE } from "./progression.js";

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
  schedules: Obj;
  opening: Obj;
  npcs: Obj[];
  minorNpcs: Obj[];
}

export interface Place {
  id: string;
  name: string;
  kind: string;
  parent?: string;
  text: string;
}

export interface NpcSheet extends Obj {
  id: string;
  name: string;
  born?: number;
  schedule?: string;
  romanceable?: boolean;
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
  aptitudes: Record<string, number>;
  paths: Record<string, number>; // pathId -> starting level
}

export interface Beat extends ScheduledEvent {
  location: string;
  text: string;
}

/** Romance and attraction are never allowed below this age, whatever the content says. */
export const ROMANCE_MIN_AGE = 18;

export interface World {
  id: string;
  romanceMinAge: number;
  name: string;
  epochYear: number;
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
  knacks: Record<string, Record<string, number>>;
  beats: Beat[];
  raw: RawWorld;
}

export interface CompiledWorld {
  world: World;
  content: Content;
  /** Every broken reference or malformed entry. A world with errors must not be played. */
  errors: string[];
}

const arr = (v: unknown): Obj[] => (Array.isArray(v) ? (v as Obj[]) : []);
const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

function clockOf(v: unknown): Clock | undefined {
  if (!v || typeof v !== "object") return undefined;
  const c = v as Obj;
  const keys = ["year", "term", "week", "day", "slot"] as const;
  if (!keys.every((k) => Number.isInteger(c[k]))) return undefined;
  return { year: c.year as number, term: c.term as number, week: c.week as number, day: c.day as number, slot: c.slot as number };
}

export function compileWorld(raw: RawWorld): CompiledWorld {
  const errors: string[] = [];
  const err = (m: string) => errors.push(m);

  // ---- calendar ----
  const cal = (raw.world.calendar ?? {}) as Obj;
  const epochYear = typeof cal.epoch_year === "number" ? cal.epoch_year : 1;
  const seasons = arr(cal.seasons).map((s) => String(s.name));
  const weekdays = arr(cal.weekdays).map((d) => String(d.name));
  if (seasons.length !== 3) err(`calendar: expected 3 seasons (one per engine term), got ${seasons.length}`);
  if (weekdays.length !== 7) err(`calendar: expected 7 weekdays, got ${weekdays.length}`);

  const notes = (raw.world.content_notes ?? {}) as Obj;
  const romanceMinAge = typeof notes.romance_min_age === "number" ? notes.romance_min_age : ROMANCE_MIN_AGE;
  if (romanceMinAge < ROMANCE_MIN_AGE) err(`content_notes.romance_min_age must be at least ${ROMANCE_MIN_AGE}`);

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
  const isPerson = (id: string) => id === "player" || id in npcs || id in minorNpcs;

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

  // ---- factions ----
  for (const f of Object.values(factions)) {
    const id = String(f.id);
    if (f.nation && !nations[String(f.nation)]) err(`faction ${id}: unknown nation ${String(f.nation)}`);
    if (f.parent && !factions[String(f.parent)]) err(`faction ${id}: unknown parent ${String(f.parent)}`);
    const st = (f.stats ?? {}) as Obj;
    for (const k of ["force", "cunning", "wealth"]) {
      const v = st[k];
      if (typeof v !== "number" || v < 1 || v > 8) err(`faction ${id}: ${k} must be 1-8`);
    }
    for (const who of [...(Array.isArray(f.leaders) ? f.leaders : []), ...(Array.isArray(f.members) ? f.members : [])]) {
      if (!isPerson(String(who))) err(`faction ${id}: unknown person ${String(who)}`);
    }
  }

  // ---- NPC sheets ----
  const schedules = (raw.schedules.schedules ?? {}) as Record<string, Schedule>;
  for (const n of Object.values(npcs)) {
    const where = `npc ${n.id}`;
    const home = str(n.home);
    if (home && !places[home]) err(`${where}: unknown home ${home}`);
    for (const f of Array.isArray(n.factions) ? n.factions : []) {
      if (!factions[String(f)]) err(`${where}: unknown faction ${String(f)}`);
    }
    for (const t of arr(n.ties)) {
      if (!isPerson(String(t.npc))) err(`${where}: tie to unknown person ${String(t.npc)}`);
    }
    if (n.schedule && !schedules[n.schedule]) err(`${where}: unknown schedule ${n.schedule}`);
    const facets = (n.facets ?? {}) as Record<string, number>;
    const extreme = Object.values(facets).filter((v) => v < 25 || v > 75).length;
    if (extreme > 3) err(`${where}: ${extreme} extreme facets (COMPANIONS.md allows at most 3)`);
    if (n.romanceable && typeof n.born !== "number") err(`${where}: romanceable NPCs need a birth year`);
  }
  for (const f of Object.values(minorNpcs)) {
    for (const fac of Array.isArray(f.factions) ? f.factions : []) {
      if (!factions[String(fac)]) err(`minor npc ${String(f.id)}: unknown faction ${String(fac)}`);
    }
  }

  // ---- schedules ----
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

  // ---- paths and Marks -> engine Content ----
  const rawPaths = arr(raw.paths.paths);
  const rawMarks = arr(raw.paths.marks);
  const pathIds = new Set(rawPaths.map((p) => String(p.id)));
  const markIds = new Set(rawMarks.map((m) => String(m.id)));
  const examIds = new Set<string>(); // exams are engine-scheduled; any id is allowed for now

  const checkGateRefs = (gates: Gate[], where: string) => {
    for (const g of gates) {
      switch (g.kind) {
        case "path":
          if (!pathIds.has(g.pathId)) err(`${where}: gate on unknown path ${g.pathId}`);
          break;
        case "achievement":
          if (!markIds.has(g.id)) err(`${where}: gate on unknown Mark ${g.id}`);
          break;
        case "mentor":
          if (!isPerson(g.npcId)) err(`${where}: mentor ${g.npcId} has no NPC entry`);
          break;
        case "stat":
          if (!STAT_IDS.includes(g.stat)) err(`${where}: unknown stat ${String(g.stat)}`);
          break;
        case "age":
          if (typeof g.min !== "number") err(`${where}: age gate needs a number`);
          break;
        case "exam":
          examIds.add(g.id);
          break;
        default:
          err(`${where}: unknown gate kind ${String((g as { kind: unknown }).kind)}`);
      }
    }
  };

  const paths: Record<string, PathDef> = {};
  for (const p of rawPaths) {
    const id = String(p.id);
    const def: PathDef = {
      id,
      name: String(p.name),
      difficulty: p.difficulty as PathDef["difficulty"],
      statGrowth: (p.statGrowth ?? {}) as PathDef["statGrowth"],
      unlockGates: (p.unlockGates ?? []) as Gate[],
      drills: (p.drills ?? []) as PathDef["drills"],
      tiers: (p.tiers ?? []) as PathDef["tiers"],
    };
    if (!["common", "uncommon", "rare", "legendary"].includes(def.difficulty)) err(`path ${id}: bad difficulty ${String(def.difficulty)}`);
    if (!def.drills.length) err(`path ${id}: no drills`);
    if (!def.tiers.length) err(`path ${id}: no tiers`);
    for (const d of def.drills) if (!STAT_IDS.includes(d.stat)) err(`path ${id}: drill ${d.id} uses unknown stat ${String(d.stat)}`);
    let lastCap = 0;
    def.tiers.forEach((t, i) => {
      if (t.levelCap <= lastCap) err(`path ${id}: tier ${t.name} cap must rise`);
      lastCap = t.levelCap;
      checkGateRefs(t.breakthroughGates ?? [], `path ${id} tier ${i}`);
    });
    checkGateRefs(def.unlockGates, `path ${id} unlock`);
    paths[id] = def;
  }

  const achievements: AchievementDef[] = [];
  for (const m of rawMarks) {
    const id = String(m.id);
    const reward = m.reward as AchievementDef["reward"];
    const bonus = m.bonus as AchievementDef["bonus"];
    if (reward && !pathIds.has(reward.pathId)) err(`mark ${id}: reward on unknown path ${reward.pathId}`);
    if (bonus && !pathIds.has(bonus.pathId)) err(`mark ${id}: bonus on unknown path ${bonus.pathId}`);
    const check = compileCondition((m.condition ?? {}) as Obj, pathIds, (e) => err(`mark ${id}: ${e}`));
    achievements.push({ id, name: String(m.name), reward, bonus, check });
  }

  // ---- fronts ----
  for (const f of arr(raw.fronts.fronts)) {
    for (const d of arr(f.dangers)) {
      if (d.faction && !factions[String(d.faction)]) err(`front ${String(f.id)}: unknown faction ${String(d.faction)}`);
    }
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
    const stats = (s.stats ?? {}) as Record<StatId, number>;
    for (const k of STAT_IDS) if (typeof stats[k] !== "number") err(`start ${id}: missing stat ${k}`);
    const startPaths = (s.paths ?? {}) as Record<string, number>;
    for (const [p, lvl] of Object.entries(startPaths)) {
      const def = rawPaths.find((x) => x.id === p);
      if (!def) err(`start ${id}: unknown path ${p}`);
      else if (lvl > Number(arr(def.tiers)[0]?.levelCap ?? 0)) err(`start ${id}: ${p} level ${lvl} is past its first tier`);
    }
    const apt = (s.aptitudes ?? {}) as Record<string, number>;
    for (const p of Object.keys(apt)) if (!pathIds.has(p)) err(`start ${id}: aptitude on unknown path ${p}`);
    const location = String(s.location);
    if (!places[location]) err(`start ${id}: unknown location ${location}`);
    starts[id] = { id, name: String(s.name ?? id), bornYear: Number(s.born_year), clock, location, stats, aptitudes: apt, paths: startPaths };
  }
  const defaultStart = String(op.default_start ?? Object.keys(starts)[0] ?? "");
  if (!starts[defaultStart]) err(`opening: default_start ${defaultStart} is not a start option`);

  const knacks: Record<string, Record<string, number>> = {};
  for (const k of arr(((op.creation ?? {}) as Obj).knack ? (((op.creation as Obj).knack as Obj).options) : [])) {
    const apt = (k.aptitude ?? {}) as Record<string, number>;
    for (const p of Object.keys(apt)) if (!pathIds.has(p)) err(`knack ${String(k.id)}: unknown path ${p}`);
    knacks[String(k.id)] = apt;
  }

  const beats: Beat[] = [];
  for (const b of arr(op.beats)) {
    const at = clockOf(b.at);
    const id = String(b.id);
    if (!at) {
      err(`beat ${id}: bad clock`);
      continue;
    }
    const location = String(b.location);
    if (!places[location]) err(`beat ${id}: unknown location ${location}`);
    beats.push({ id, name: String(b.name), at, blocking: b.blocking === true, location, text: String(b.text ?? "") });
  }
  const scene = (op.first_scene ?? {}) as Obj;
  if (scene.location && !places[String(scene.location)]) err(`first_scene: unknown location ${String(scene.location)}`);
  for (const who of [...(Array.isArray(scene.present) ? scene.present : []), ...(Array.isArray(scene.nearby) ? scene.nearby : [])]) {
    if (!isPerson(String(who))) err(`first_scene: unknown person ${String(who)}`);
  }

  const world: World = {
    id: String(raw.world.id),
    romanceMinAge: Math.max(ROMANCE_MIN_AGE, romanceMinAge),
    name: String(raw.world.name),
    epochYear,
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
    knacks,
    beats,
    raw,
  };
  return { world, content: { paths, achievements }, errors };
}

/** Turn a declarative Mark condition into the engine's achievement check. */
function compileCondition(c: Obj, pathIds: Set<string>, err: (m: string) => void): AchievementDef["check"] {
  const pathOk = (p: unknown) => {
    if (!pathIds.has(String(p))) err(`condition on unknown path ${String(p)}`);
  };
  switch (c.kind) {
    case "quality": {
      pathOk(c.pathId);
      return (_s, e) => e.type === "training" && e.payload.pathId === c.pathId && e.payload.quality === c.quality;
    }
    case "training_days": {
      pathOk(c.pathId);
      const need = Number(c.days);
      return (s, e) => {
        if (e.type !== "training" || e.payload.pathId !== c.pathId) return false;
        const days = new Set<string>();
        for (const ev of s.log) {
          if (ev.type === "training" && ev.payload.pathId === c.pathId) days.add(`${ev.at.year}-${ev.at.term}-${ev.at.week}-${ev.at.day}`);
        }
        return days.size >= need;
      };
    }
    case "path_levels": {
      const all = arr(c.all).map((x) => ({ pathId: String(x.pathId), level: Number(x.level) }));
      all.forEach((x) => pathOk(x.pathId));
      return (s) => all.every((x) => (s.player.paths[x.pathId]?.level ?? 0) >= x.level);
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
  name?: string;
  start?: string;
  knack?: string;
}

/** Build a fresh GameState from an opening start option. */
export function newGameFromWorld(world: World, content: Content, opts: NewWorldGameOptions): GameState {
  const start = world.starts[opts.start ?? world.defaultStart];
  if (!start) throw new Error(`Unknown start option ${opts.start ?? world.defaultStart}`);
  const aptitudes: Record<string, number> = { ...start.aptitudes };
  if (opts.knack) {
    const k = world.knacks[opts.knack];
    if (!k) throw new Error(`Unknown knack ${opts.knack}`);
    for (const [p, v] of Object.entries(k)) aptitudes[p] = Math.min(MAX_APTITUDE, (aptitudes[p] ?? 0) + v);
  }
  const bornYear = clockYearOf(world, start.bornYear);
  const paths: Character["paths"] = {};
  for (const [pathId, level] of Object.entries(start.paths)) {
    if (!content.paths[pathId]) throw new Error(`Start path ${pathId} is not in this content`);
    // Starting levels are granted as banked XP at the bottom of that level, inside tier 0.
    paths[pathId] = { pathId, xp: startingXp(content.paths[pathId]!, level, aptitudes[pathId]), level, tierIndex: 0 };
  }
  const player: Character = {
    id: "player",
    name: opts.name ?? "Child",
    stats: { ...start.stats },
    aptitudes,
    paths,
    achievements: [],
    examsPassed: [],
    mentorApprovals: [],
    effort: DAILY_EFFORT,
    injuredSlots: 0,
    bornYear,
    age: start.clock.year - bornYear,
  };
  const schedule: ScheduledEvent[] = world.beats.map(({ id, name, at, blocking }) => ({ id, name, at, blocking }));
  return { seed: opts.seed, rngCalls: 0, clock: { ...start.clock }, player, drillsToday: {}, schedule, log: [] };
}

function startingXp(path: PathDef, level: number, aptitude = 0): number {
  return Math.ceil(cumulativeXp(level, effectiveDifficulty(path.difficulty, aptitude)));
}

/** Childhood/world status header, e.g. "Age 4 · Firstbell morning, Week 1 of Seedtide, 1188 AR". */
export function formatWorldDate(world: World, clock: Clock, player?: Character): string {
  const day = world.weekdays[clock.day] ?? `Day ${clock.day}`;
  const season = world.seasons[clock.term - 1] ?? `Term ${clock.term}`;
  const era = String(((world.raw.world.calendar ?? {}) as Obj).era ?? "");
  const date = `${day} ${DAY_SLOTS[clock.slot]}, Week ${clock.week} of ${season}, ${worldYearOf(world, clock)} ${era}`.trim();
  return player?.age !== undefined ? `Age ${player.age} · ${date}` : date;
}

/** Where an NPC is at a given time, from their schedule table. No LLM call. */
export function whereIs(world: World, npcId: string, clock: Clock): string | undefined {
  const npc = world.npcs[npcId];
  const sch = world.schedules[npc?.schedule ?? npcId];
  if (!sch) return str(npc?.home);
  const slot = DAY_SLOTS[clock.slot]!;
  const day = world.weekdays[clock.day];
  const season = world.seasons[clock.term - 1];
  return (day && sch.days?.[day]?.[slot]) ?? (season && sch.seasons?.[season]?.[slot]) ?? sch.default?.[slot] ?? str(npc?.home);
}

/** An NPC's age in years at the given clock (ages at New Year, like the player). */
export function npcAge(world: World, npcId: string, clock: Clock): number | undefined {
  const born = world.npcs[npcId]?.born;
  return typeof born === "number" ? worldYearOf(world, clock) - born : undefined;
}

/**
 * Hard gate for every romance or attraction track (COMPANIONS.md §3.3). Both the player and
 * the NPC must be adults and the NPC's sheet must allow romance. Unknown ages fail closed.
 * Relationship code must check this before moving attraction or any romance stage.
 */
export function romanceAllowed(world: World, state: GameState, npcId: string): { ok: boolean; why?: string } {
  const npc = world.npcs[npcId];
  if (!npc?.romanceable) return { ok: false, why: `${npcId} is not romanceable` };
  const min = Math.max(ROMANCE_MIN_AGE, world.romanceMinAge);
  const playerAge = state.player.age;
  if (playerAge === undefined || playerAge < min) return { ok: false, why: `the player is under ${min}` };
  const age = npcAge(world, npcId, state.clock);
  if (age === undefined || age < min) return { ok: false, why: `${npc.name} is under ${min}` };
  return { ok: true };
}
