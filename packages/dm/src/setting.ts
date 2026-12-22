import { knows, toSlotIndex, whereIs, worldYearOf, type GameState, type World } from "@airpg/engine";

// What the narrator is told about the setting. Only fields the canon marks as public are read:
// place text, public history whose year has come, factions' public lines, and the calendar.
// Secrets, private notes, hidden factions and future events are never looked at here.

type Entry = Record<string, unknown>;
export interface Setting {
  here: { name: string; text: string }[];
  locals_know?: string[];
}

const LIMITS = { facts: 4, chars: 3500 };
const list = (v: unknown): Entry[] => (Array.isArray(v) ? (v as Entry[]) : []);
const text = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
const topicsOf = (o: Entry) => (Array.isArray(o.topics) ? o.topics.map(String) : []);

// Words too ordinary to call up a place by themselves ("the village", "a house").
const PLAIN = new Set("the of and house village town city holds hall halls country league kingdom north south east west post lane farm gate order yard keys student training lamp quiet counting last crown".split(" "));
const TITLES = new Set("the sister mother master instructor provost sergeant count lady lord grandmaster steward auditor examiner finder captain professor king princess mr miss mrs".split(" "));

const mentions = (query: string, topic: string) =>
  new RegExp(`(?<![\\p{L}])${topic.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}])`, "u").test(query);

/** The full name, plus any distinctive single word in it. */
function nameTopics(name: string) {
  const bare = name.replace(/^The /, "");
  return [bare, ...bare.split(/[\s']+/).filter((w) => w.length > 3 && !PLAIN.has(w.toLowerCase()))];
}

/** Drops every sentence that names someone the player hasn't met. House and place names stay. */
function withoutStrangers(world: World, s: GameState) {
  const shared = new Set(
    [...Object.values(world.places), ...Object.values(world.factions)].flatMap((o) => String(o.name).split(/[\s']+/)),
  );
  const names = [...Object.values(world.npcs), ...Object.values(world.minorNpcs)]
    .filter((n) => !knows(s, String(n.id)))
    .flatMap((n) => String(n.name).split(/\s+/))
    .filter((w) => !TITLES.has(w.toLowerCase()) && !shared.has(w));
  if (!names.length) return (t: string) => t;
  const stranger = new RegExp(`(?<![\\p{L}])(?:${names.join("|")})(?![\\p{L}])`, "u");
  return (t: string) => t.split(/(?<=[.!?])\s+/).filter((sentence) => !stranger.test(sentence)).join(" ");
}

/** Every public fact in the canon, with the words that bring it up. */
export function publicFacts(world: World, year: number) {
  const raw = world.raw;
  const facts: { topics: string[]; text: string }[] = [];
  const add = (topics: string[], fact: string) => { if (fact) facts.push({ topics, text: fact }); };
  for (const p of [...list(raw.geography.regions), ...list(raw.geography.locations)]) {
    const extra = Array.isArray(p.public_facts) ? p.public_facts.map(String) : [];
    add([...nameTopics(String(p.name)), ...topicsOf(p)], `${text(p.name)}: ${[text(p.text), ...extra].join(" ")}`);
  }
  const era = text(((raw.world.calendar ?? {}) as Entry).era);
  for (const h of list(raw.history.timeline))
    if (h.known_by === "public" && Number(h.year) <= year) add(topicsOf(h), `${era ? `${Number(h.year)} ${era}` : `Year ${Number(h.year)}`}: ${text(h.text)}`);
  for (const f of list(raw.factions.factions))
    if (f.hidden !== true && f.public) add([...nameTopics(String(f.name)), ...topicsOf(f)], `${text(f.name)}: ${text(f.public)}`);
  for (const n of list(raw.nations.nations))
    add([...nameTopics(String(n.name)), ...(n.ruler ? ["king"] : [])], `How the ${text(n.name).replace(/^The /, "")} is ruled and lives: ${text(n.government)} ${text(n.ruler)} ${text(n.culture)}`);
  const calendar = (raw.world.calendar ?? {}) as Entry;
  for (const c of [...list(calendar.festivals), ...list(calendar.seasons), ...list(calendar.weekdays)])
    add([String(c.name).replace(/^The /, "")], `${text(c.name)}: ${text(c.note)}`);
  const magic = (raw.world.magic ?? {}) as Entry;
  for (const c of list(magic.concepts)) add(topicsOf(c), `${text(c.term)}: ${text(c.text)}`);
  const unmoored = (magic.unmoored ?? {}) as Entry;
  add(topicsOf(unmoored), `The Unmoored: ${text(unmoored.public_knowledge)}`);
  return facts;
}

/** Festivals falling today or within the week, so the village can be getting ready for them. */
function festivals(world: World, s: GameState) {
  const today = Math.floor(toSlotIndex(s.clock) / 3);
  return list(((world.raw.world.calendar ?? {}) as Entry).festivals).flatMap((f) => {
    const at = f.at as { term: number; week: number; day: number };
    const days = [s.clock.year, s.clock.year + 1]
      .map((year) => Math.floor(toSlotIndex({ year, ...at, slot: 0 }) / 3) - today)
      .find((d) => d >= 0)!;
    if (days > 7) return [];
    return [`${text(f.name)} is ${days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}. ${text(f.note)}`];
  });
}

/** The school's holiday weeks, for enrolled students. */
function holidays(world: World, s: GameState) {
  const terms = (world.raw.academy.academy ?? {}) as Entry;
  const { teaching_weeks: weeks, holidays: note } = terms;
  const enrolled = s.player.flags.includes("enrolled") && !s.player.flags.includes("graduated");
  return enrolled && typeof weeks === "number" && s.clock.week > weeks ? [text(note)] : [];
}

export function setting(world: World, s: GameState, playerText: string, at: { npcId?: string; eventId?: string } = {}): Setting {
  const clean = withoutStrangers(world, s);
  // The engine tracks no room for the player. A scene or a visit fixes the place; otherwise it is
  // the village or the school, and the scene record says which room.
  const event = world.events.find((e) => (at.eventId ? e.id === at.eventId : e.id === "first_scene" && toSlotIndex(e.at) === toSlotIndex(s.clock)));
  let id: string | undefined =
    event?.location ??
    (at.npcId ? whereIs(world, at.npcId, s.clock) : undefined) ??
    (s.player.flags.includes("enrolled") ? world.roles.school : world.roles.home);
  const here: Setting["here"] = [];
  for (; id && here.length < 3; id = world.places[id]?.parent) {
    const place = world.places[id];
    if (!place) break;
    const described = clean(text(place.text));
    if (described) here.push({ name: place.name, text: described });
  }

  const query = playerText.toLowerCase();
  const shown = new Set(here.map((p) => p.name));
  const matched = publicFacts(world, worldYearOf(world, s.clock))
    .map((f) => ({ ...f, score: f.topics.filter((t) => mentions(query, t)).length }))
    .filter((f) => f.score > 0 && ![...shown].some((name) => f.text.startsWith(`${name}: `)))
    .sort((a, b) => b.score - a.score)
    .slice(0, LIMITS.facts)
    .map((f) => clean(f.text));

  let room = LIMITS.chars - here.reduce((n, p) => n + p.text.length, 0);
  const locals_know = [...new Set([...holidays(world, s), ...festivals(world, s).map(clean), ...matched])]
    .filter((f) => f && !f.endsWith(":") && (room -= f.length) >= 0);
  return { here, ...(locals_know.length ? { locals_know } : {}) };
}
