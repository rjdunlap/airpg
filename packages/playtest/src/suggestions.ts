import { DEFAULT_FAMILY_NAME, encounterView, knows, type CompiledWorld, type GameState, type Intent } from "@airpg/engine";

const words = (id: string) => id.replace(/^class_/, "").replaceAll("_", " ");
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Turn the engine's legal intents into player-facing ideas without exposing raw objects.
 *  People the player hasn't been introduced to are never named: those ideas are dropped. */
export function describeSuggestion(intent: Intent, game: CompiledWorld, state: GameState): string | undefined {
  const encounter = encounterView(state);
  switch (intent.kind) {
    case "rest": return "Rest";
    case "attend": return intent.choice
      ? encounter?.moves.find(move => move.id === intent.choice)?.label ?? sentence(words(intent.choice))
      : "Attend the event";
    case "attempt": {
      const goal = encounter?.attempts.find(attempt => attempt.target === intent.target)?.goal ?? sentence(words(intent.target));
      const path = game.content.paths[intent.pathId]?.name ?? words(intent.pathId);
      const work = state.creations?.find(item => item.id === intent.workId)?.title;
      return `${goal} Use ${path}${work ? ` with ${work}` : ""}.`;
    }
    case "choose_class": return `Choose the ${sentence(words(intent.classId))} class`;
    case "class_work": return "Work on your class";
    case "visit": {
      const name = game.world.npcs[intent.npcId]?.name;
      if (!name || !knows(state, intent.npcId)) return undefined;
      return `Talk to ${name.replace(new RegExp(`\\b${DEFAULT_FAMILY_NAME}\\b`, "g"), state.player.familyName ?? DEFAULT_FAMILY_NAME)}`;
    }
    default: return sentence(words(intent.kind));
  }
}
