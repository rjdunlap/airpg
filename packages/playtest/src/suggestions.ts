import { activePathCount, attendLabel, choiceLabel, encounterView, everydayPath, knows, manualTally, MAX_ACTIVE_PATHS, needLevels, skillName, type CompiledWorld, type GameState, type Intent } from "@airpg/engine";

const words = (id: string) => id.replace(/^class_/, "").replaceAll("_", " ");
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// What the child would actually call someone: Mam and Da, first names, or a title and surname.
const KIN: Record<string, string> = { hesper_fenwick: "Mam", oswin_fenwick: "Da" };
const FIRST_NAME_TITLES = new Set(["Sister", "Mother", "Brother"]);
const TITLES = new Set(["Master", "Instructor", "Provost", "Auditor", "Sergeant", "Count", "Steward", "Warden", "Lady", "Lord"]);
export function callName(npcId: string, name: string): string {
  if (KIN[npcId]) return KIN[npcId];
  const [first = name, second, ...rest] = name.split(" ");
  if (!second) return name;
  if (FIRST_NAME_TITLES.has(first)) return `${first} ${second}`;
  if (TITLES.has(first)) return `${first} ${rest.at(-1) ?? second}`;
  return first;
}

/** Turn the engine's legal intents into player-facing ideas without exposing raw objects.
 *  People the player hasn't been introduced to are never named: those ideas are dropped. */
export function describeSuggestion(intent: Intent, game: CompiledWorld, state: GameState): string | undefined {
  const encounter = encounterView(state);
  switch (intent.kind) {
    case "rest": return "Rest";
    case "attend": return intent.choice ? choiceLabel(state, intent.choice) : attendLabel(state.pending);
    case "attempt": {
      const goal = encounter?.attempts.find(attempt => attempt.target === intent.target)?.goal ?? sentence(words(intent.target));
      const path = skillName(game.content.paths[intent.pathId]?.name ?? everydayPath(intent.pathId)?.name ?? words(intent.pathId));
      const work = state.creations?.find(item => item.id === intent.workId)?.title;
      return `${goal} Use ${path}${work ? ` with ${work}` : ""}.`;
    }
    case "choose_class": return `Choose ${game.content.classPaths?.find(c => c.id === intent.classId)?.name ?? sentence(words(intent.classId))} for good`;
    case "class_work": return "Put in a shift at your trade";
    case "visit": {
      const name = game.world.npcs[intent.npcId]?.name;
      if (!name || !knows(state, intent.npcId)) return undefined;
      return `Talk to ${callName(intent.npcId, name)}`;
    }
    default: return sentence(words(intent.kind));
  }
}

/** Ideas for the page: event choices from the engine first (they are moves the rules know),
 *  then the narrator's ideas for this moment. Falls back to the engine's list when the narrator
 *  gave none. An idea that names someone the player hasn't met is dropped. */
export function ideasFor(narrated: string[], intents: Intent[], game: CompiledWorld, state: GameState): string[] {
  const unmet = Object.entries(game.world.npcs)
    .filter(([id]) => !knows(state, id))
    .flatMap(([id, npc]) => [callName(id, npc.name), npc.name.split(" ")[0]!].filter(n => n.length > 2 && n !== "Mam" && n !== "Da"));
  const names = unmet.map(n => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"));
  const fromEngine = (keep: (i: Intent) => boolean) =>
    intents.filter(keep).map(i => describeSuggestion(i, game, state)).filter((idea): idea is string => !!idea);
  const told = narrated.filter(idea => !names.some(n => n.test(idea)) && !asksWhatAWordMeans(idea));
  const list = told.length >= 2 ? [...fromEngine(i => i.kind !== "rest" && i.kind !== "visit"), ...needIdeas(state), ...told] : [...needIdeas(state), ...fromEngine(() => true)];
  return [...new Set([...slotIdeas(game, state), ...list])].slice(0, 7);
}

/** A skill just found waits for the player to put it in a slot. The game reads this exact wording. */
export function slotIdeas(game: CompiledWorld, state: GameState): string[] {
  if (state.pending || !manualTally(state) || activePathCount(state.player) >= MAX_ACTIVE_PATHS) return [];
  return Object.values(state.player.paths)
    .filter(p => p.status === "dormant" && p.tier === 0 && p.steps === 0)
    .slice(0, 2)
    .map(p => `Make ${nameOf(p.pathId, game)} active`);
}

const nameOf = (id: string, game: CompiledWorld) => skillName(game.content.paths[id]?.name ?? everydayPath(id)?.name ?? words(id));

/** What the game says when a skill is found or made active: in full the first time, short after that. */
export function slotNotes(events: GameState["log"], game: CompiledWorld, state: GameState): string[] {
  const active = activePathCount(state.player);
  // How many times this had happened before the turn.
  const before = (type: string) => state.log.filter(e => e.type === type && e.seq < (events[0]?.seq ?? 0)).length;
  return events.flatMap(e => {
    const name = nameOf(String(e.payload.pathId), game);
    if (e.type === "path_unlocked" && e.payload.status === "dormant") {
      if (active >= MAX_ACTIVE_PATHS) return [`${name} is dormant: all ${MAX_ACTIVE_PATHS} of your active slots are full.`];
      return [before("path_reactivated") ? `${name} is dormant until you make it active.`
        : `${name} is dormant, so practice won't improve it yet. Make it active to start. You can have ${MAX_ACTIVE_PATHS} active skills at once.`];
    }
    if (e.type === "path_reactivated")
      return [before("path_reactivated") ? `${name} is active (${active} of ${MAX_ACTIVE_PATHS} slots used).`
        : `${name} is active and uses 1 of your ${MAX_ACTIVE_PATHS} slots. Practising it now earns steps toward the next tier.`];
    return [];
  });
}

/** How the body feels comes from the engine, so these ideas never depend on the narrator. */
export function needIdeas(state: GameState): string[] {
  const { hunger, fatigue } = needLevels(state.player);
  const ideas: string[] = [];
  if (hunger === "Hungry" || hunger === "Starving") ideas.push("Find something to eat");
  if (fatigue === "Exhausted") ideas.push("Go to sleep");
  else if (fatigue === "Tired") ideas.push("Lie down for a nap");
  if (state.player.injuredSlots > 0 && fatigue !== "Exhausted") ideas.push("Rest and let it heal");
  return ideas;
}

/** "Ask what 'die' means", "Ask what noon is": the player knows ordinary words. Ideas that ask what a
 *  single lowercase word means are dropped; capitalised names (Ringing Day, the Keeper) stay. */
export function asksWhatAWordMeans(idea: string): boolean {
  const m = /^ask (?:\w+ )?what (?:["'“‘]?)(?:a |an |the )?([a-z][a-z-]*)(?:["'”’]?)(?: means| is| are)?[.?!]?$/.exec(idea.trim().replace(/^Ask/, "ask"));
  return !!m || /\bwhat (?:the word )?["'“‘][a-z][a-z-]*["'”’] means\b/i.test(idea);
}
