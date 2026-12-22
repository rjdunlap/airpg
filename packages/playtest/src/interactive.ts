import { randomInt, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { Chat, Memory } from "@airpg/dm";
import { migrateSave, newGameFromWorld } from "@airpg/engine";
import { loadWorldById, worldOfSave, WORLDS } from "@airpg/engine/load";
import { gameModel } from "./providers.js";
import { creationQuestions, opening } from "./scenarios.js";
import { answerNotes, describeSuggestion, questionFor, slotIdeas, slotNotes } from "./suggestions.js";
import { statusCard, statusText } from "./status.js";

async function main() {
  if (process.argv.includes("--help")) {
    console.log(`npm run game -- [--help]\nSet AIRPG_MODEL, AIRPG_SMALL_MODEL, AIRPG_PROVIDER (codex, api or claude), AIRPG_NAME, AIRPG_PRONOUNS, AIRPG_WORLD (${WORLDS.map(w => w.id).join(" or ")}, new games only), or AIRPG_DIR. Type /quit to save and exit; /status shows your current status.`);
    return;
  }
  const provider = process.env.AIRPG_PROVIDER ?? "codex";
  const { model, narrator, small } = gameModel(provider, process.env.AIRPG_MODEL, process.env.AIRPG_SMALL_MODEL, process.env.AIRPG_ADULT_PROVIDER || undefined, process.env.AIRPG_ADULT_MODEL || undefined);
  const dir = resolve(process.env.AIRPG_DIR ?? ".airpg");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const memory = new Memory(resolve(dir, "campaign.sqlite"));
  const session = { campaign: "campaign", branch: "main", session: randomUUID() };
  let chat: Chat | undefined;
  try {
    await memory.recover(model);
    const input = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
    const lines = input[Symbol.asyncIterator]();
    const ask = async (question: string) => {
      process.stdout.write(question + "\n> ");
      const next = await lines.next();
      return next.done ? "" : String(next.value).trim();
    };
    const stored = memory.loadSave(session);
    const game = loadWorldById("content", stored ? worldOfSave(stored) : process.env.AIRPG_WORLD);
    let state = stored && migrateSave(stored, game);
    const fresh = !state;
    while (!state) {
      // Ask who the player is, unless the environment already says.
      const questions = creationQuestions(game);
      const name = process.env.AIRPG_NAME ?? await ask(`\n${questions.name}\n(A first name alone keeps the family name ${game.world.roles.familyName}; add a family name to give it to your whole family.)`);
      const pronouns = process.env.AIRPG_PRONOUNS ?? await ask("\nHow should the story refer to you? (he, she or they)");
      try {
        state = newGameFromWorld(game, { seed: randomInt(1, 2 ** 31), name: name || "Wren", ...(["he", "she", "they"].includes(pronouns) ? { pronouns } : {}) });
        memory.createSave(session, state);
      } catch (error) {
        console.log(error instanceof Error ? error.message : error);
        if (process.env.AIRPG_NAME) throw error;
      }
    }
    if (state.ruleset !== game.content.id) throw new Error(`Save requires ruleset ${state.ruleset}; loaded ${game.content.id}. Use matching content or migrate the save.`);
    chat = new Chat(game, state, model, memory, session, { durable: true });
    console.log(`Campaign: ${resolve(dir, "campaign.sqlite")}\nModel: ${narrator} (other tasks: ${small}; ${provider})`);
    if (fresh) {
      const intro = opening(game, state);
      console.log(["", intro.guide, intro.prologue, intro.scene].filter(Boolean).join("\n\n"));
      if (intro.ideas.length) console.log("\nIdeas: " + intro.ideas.join(" | "));
    } else console.log(`\nResumed ${state.player.name}'s campaign.`);
    console.log("\nType what you do, /status to see how you are, or /quit to finish for today. Every turn is saved.");
    if (process.stdin.isTTY) input.setPrompt("\n> "), input.prompt();
    for (let next = await lines.next(); !next.done; next = await lines.next()) {
      const line = String(next.value);
      const text = line.trim();
      if (text === "/quit" || text === "/exit") break;
      if (text === "/status") console.log("\n" + statusText(statusCard(game, chat.state)));
      else if (text) {
        try {
          const reply = await chat.turn(text, chat.state.revision);
          console.log(`\n${reply.header}\n\n${reply.prose}`);
          if (reply.refusal && reply.refusal !== reply.prose) console.log(`\n${reply.refusal}`);
          const notes = [...answerNotes(reply.result.events), ...slotNotes(reply.result.events, game, chat.state)];
          if (notes.length) console.log("\n" + notes.join("\n"));
          const question = questionFor(game, chat.state);
          if (question) console.log(`\n${question.subject}: ${question.text}\n(Answer it to earn steps, or carry on.)`);
          const ideas = [...slotIdeas(game, chat.state), ...reply.suggestions.map(idea => describeSuggestion(idea, game, chat!.state)).filter(Boolean)];
          if (ideas.length) console.log("\nIdeas: " + ideas.join(" | "));
        } catch (error) { console.error("Turn failed:", error instanceof Error ? error.message : error); }
      }
      if (process.stdin.isTTY) input.prompt();
    }
    input.close();
    try { await chat.close(); } catch (error) { console.error("Memory consolidation will be retried next time:", error instanceof Error ? error.message : error); }
  } finally { memory.dispose(); }
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
