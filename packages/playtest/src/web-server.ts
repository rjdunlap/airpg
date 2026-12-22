import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Chat, Memory, readsTally, type Model, type Session } from "@airpg/dm";
import { knows, manualTally, MAX_SKIP_FOCUS, MAX_SKIP_WEEKS, migrateSave, newGameFromWorld, skillName, skipChoices, type GameState, type Intent } from "@airpg/engine";
import { loadWorldById, WORLDS, worldOfSave } from "@airpg/engine/load";
import { gameModel } from "./providers.js";
import { creationQuestions, opening } from "./scenarios.js";
import { publicView } from "./runner.js";
import { answerNotes, callName, ideasFor, questionFor, slotNotes } from "./suggestions.js";
import { statusCard, progressNotes } from "./status.js";

/** Shown when the game itself breaks. The real error goes to the terminal on the Mac. */
export const TURN_FAILED = "Something went wrong on the game's side. Your last finished turn is saved, so try again.";

/** The default language of the player's old life. */
export const OLD_LANGUAGE = "English";

export function createGameServer(model: Model, dir: string, token: string) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const memory = new Memory(resolve(dir, "campaign.sqlite"));
  const content = fileURLToPath(new URL("../../../content", import.meta.url));
  let session: Session = { campaign: "campaign", branch: "main", session: randomUUID() };
  session.session = memory.unfinishedSession(session) ?? session.session;
  // A new campaign waits for the player to answer the creation questions.
  const stored = memory.loadSave(session);
  // A saved story keeps the world it began in; a new one starts in the first world unless the player picks another.
  let game = loadWorldById(content, stored ? worldOfSave(stored) : undefined);
  const worlds = stored ? [] : WORLDS.map((w) => loadWorldById(content, w.id));
  const saved = stored && migrateSave(stored, game);
  if (saved && saved.ruleset !== game.content.id) throw new Error(`Save requires ruleset ${saved.ruleset}; loaded ${game.content.id}.`);
  let chat: Chat | undefined = saved ? new Chat(game, saved, model, memory, session, { durable: true }) : undefined;
  // The game is English-only for now, so the old life's language is a setting, not a question.
  // Later it can come from the browser's language.
  const begin = (name: unknown, pronouns: unknown, language: unknown = OLD_LANGUAGE, worldId: unknown = game.world.id) => {
    const chosen = worlds.find((w) => w.world.id === worldId);
    if (!chosen) throw new RangeError("Choose one of the worlds listed.");
    if (pronouns !== undefined && !["he", "she", "they"].includes(String(pronouns))) throw new RangeError("Choose he, she or they.");
    if (typeof name !== "string" || !name.trim() || name.length > 60) throw new RangeError("Enter a name of up to 60 characters.");
    let state;
    if (language !== undefined && (typeof language !== "string" || language.length > 30)) throw new RangeError("Give the language as a word or two, like English.");
    try { state = newGameFromWorld(chosen, { seed: randomInt(1, 2 ** 31), name, ...(pronouns ? { pronouns: String(pronouns) } : {}), ...(typeof language === "string" && language.trim() ? { oldLanguage: language } : {}) }); }
    catch (error) { throw new RangeError(error instanceof Error ? error.message : "That name can't be used."); }
    game = chosen;
    memory.createSave(session, state);
    return new Chat(game, state, model, memory, session, { durable: true });
  };
  // Ideas under the latest turn, rebuilt for a reloaded page from what the narrator offered then.
  const lastIdeas = (state: GameState) => {
    const last = memory.history(session, state).at(-1);
    return last ? ideasFor(last.ideas ?? [], [], game, state) : [];
  };
  // What the "Skip ahead" panel offers. Skipping is always the player's choice.
  const skipOptions = (state: GameState) => ({
    available: !state.pending && manualTally(state),
    maxFocus: MAX_SKIP_FOCUS,
    skills: skipChoices(state.player, game.content),
    promises: Object.entries(state.bonds).filter(([id, b]) => b.promise && knows(state, id)).map(([id]) => callName(id, game.world.npcs[id]?.name ?? "someone", game.world.npcs[id]?.called)),
  });
  const skipIntent = (raw: unknown): Intent => {
    const o = (raw ?? {}) as Record<string, unknown>;
    if (!Number.isInteger(o.weeks) || Number(o.weeks) < 0 || Number(o.weeks) > MAX_SKIP_WEEKS) throw new RangeError("Choose how long to skip.");
    if (!Array.isArray(o.focus) || o.focus.length > MAX_SKIP_FOCUS || !o.focus.every(f => typeof f === "string" && f.trim() && f.length <= 60))
      throw new RangeError(`Choose up to ${MAX_SKIP_FOCUS} things to train.`);
    return { kind: "skip", weeks: Number(o.weeks), focus: (o.focus as string[]).map(f => f.trim()) };
  };
  let busy = false;
  // Reading the text in your head (the Tally) plays the turn and shows the status card under it.
  const page = readFileSync(fileURLToPath(new URL("./web.html", import.meta.url)), "utf8");
  const authorized = (req: IncomingMessage) => {
    const candidate = Buffer.from(req.headers.authorization?.replace(/^Bearer /, "") ?? "");
    const expected = Buffer.from(token);
    return candidate.length === expected.length && timingSafeEqual(candidate, expected);
  };
  const json = (res: ServerResponse, status: number, data: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(JSON.stringify(data));
  };
  const server = createServer(async (req, res) => {
    try {
      if (req.method === "GET" && req.url === "/") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'", "X-Content-Type-Options": "nosniff" });
        res.end(page); return;
      }
      if (!authorized(req)) { json(res, 401, { error: "This link has expired. Open the newest one printed on your Mac." }); return; }
      const readBody = async () => {
        let body = "";
        for await (const chunk of req) { body += chunk; if (body.length > 4096) throw new RangeError("Request is too long."); }
        return JSON.parse(body) as Record<string, unknown>;
      };
      if (req.method === "GET" && req.url === "/api/game") {
        if (!chat) { json(res, 200, { create: { ...creationQuestions(game), worlds: worlds.map(({ world }) => ({ id: world.id, name: world.name, pitch: String(world.raw.world.pitch ?? "") })) } }); return; }
        const current = chat.state;
        json(res, 200, { world: game.world.name, intro: opening(game, current), name: [current.player.name, current.player.familyName].filter(Boolean).join(" "), view: publicView(game, current), history: memory.history(session, current), ideas: lastIdeas(current), question: questionFor(game, current), busy }); return;
      }
      if (req.method === "POST" && req.url === "/api/start") {
        if (chat) { json(res, 409, { error: "This story has already begun. Reload to carry on." }); return; }
        let input: Record<string, unknown>;
        try { input = await readBody(); chat = begin(input.name, input.pronouns, input.language, input.world); }
        catch (error) { json(res, 400, { error: error instanceof RangeError ? error.message : "Couldn't start the game." }); return; }
        json(res, 200, { ok: true }); return;
      }
      if (!chat) { json(res, 409, { error: "Choose your name first." }); return; }
      const live = chat;
      if (req.method === "GET" && req.url === "/api/status") { json(res, 200, statusCard(game, live.state)); return; }
      if (req.method === "GET" && req.url === "/api/skip") { json(res, 200, skipOptions(live.state)); return; }
      if (req.method === "POST" && req.url === "/api/turn") {
        if (busy) { json(res, 409, { error: "Your last turn is still being written. Give it a moment." }); return; }
        let input: { text?: unknown; skip?: unknown };
        try { input = await readBody(); } catch { json(res, 413, { error: "That's too long. Keep it to 500 characters." }); return; }
        if (typeof input.text !== "string" || !input.text.trim() || input.text.length > 500) { json(res, 400, { error: "Say what you do, in up to 500 characters." }); return; }
        let intent: Intent | undefined;
        try { intent = input.skip === undefined ? undefined : skipIntent(input.skip); }
        catch (error) { json(res, 400, { error: error instanceof Error ? error.message : "Choose how to skip." }); return; }
        if (busy) { json(res, 409, { error: "Your last turn is still being written. Give it a moment." }); return; }
        busy = true;
        // With Accept: application/x-ndjson the narration streams as {type:"prose"|"reset"} lines,
        // then one {type:"done"} line carrying the same reply as the plain JSON response.
        const streaming = String(req.headers.accept ?? "").includes("application/x-ndjson");
        const send = (event: unknown) => { if (!res.writableEnded) res.write(JSON.stringify(event) + "\n"); };
        if (streaming) res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
        try {
          const sheetBefore = statusCard(game, live.state);
          const reply = await live.turn(input.text.trim(), live.state.revision, streaming ? send : undefined, intent);
          if (reply.narrationIssues.length) console.error(`[narrator] ${JSON.stringify(input.text.trim().slice(0, 80))}: ${reply.narrationIssues.join(" | ")}`);
          const now = live.state;
          const ideas = ideasFor(reply.ideas, reply.suggestions, game, now);
          const body = { header: reply.header, prose: reply.prose, refusal: reply.refusal, askSkip: reply.askSkip, suggestions: ideas, question: questionFor(game, now), progress: [...answerNotes(reply.result.events), ...progressNotes(sheetBefore, statusCard(game, now)), ...slotNotes(reply.result.events, game, now), ...reply.waiting.map(name => `You've taken ${skillName(name ?? "")} as far as practice alone can for now`)], view: publicView(game, now), ...(readsTally(input.text) ? { status: statusCard(game, now) } : {}) };
          if (streaming) { send({ type: "done", ...body }); res.end(); } else json(res, 200, body);
        } catch (error) {
          if (!streaming) throw error;
          console.error("[turn failed]", error);
          send({ type: "error", error: TURN_FAILED });
          res.end();
        } finally { busy = false; }
        return;
      }
      if (req.method === "POST" && req.url === "/api/end") {
        if (busy) { json(res, 409, { error: "Your last turn is still being written. Give it a moment." }); return; }
        busy = true;
        try {
          const current = live.state;
          try { await live.close(); } finally {
            session = { ...session, session: randomUUID() };
            chat = new Chat(game, current, model, memory, session, { durable: true });
          }
          json(res, 200, { message: "Saved. The story will remember today when you come back." });
        } finally { busy = false; }
        return;
      }
      json(res, 404, { error: "Not found." });
    } catch (error) { console.error("[request failed]", error); json(res, 500, { error: TURN_FAILED }); }
  });
  return { server, recover: () => memory.recover(model), dispose: () => memory.dispose() };
}

export async function startGameServer() {
  const provider = process.env.AIRPG_PROVIDER ?? "codex";
  const { model, narrator } = gameModel(provider, process.env.AIRPG_MODEL, process.env.AIRPG_SMALL_MODEL, process.env.AIRPG_ADULT_PROVIDER || undefined, process.env.AIRPG_ADULT_MODEL || undefined);
  const token = randomBytes(24).toString("base64url");
  const app = createGameServer(model, resolve(process.env.AIRPG_DIR ?? ".airpg"), token);
  await app.recover();
  const port = Number(process.env.AIRPG_PORT ?? 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid AIRPG_PORT");
  app.server.listen(port, "0.0.0.0", () => {
    console.log(`Model: ${narrator} (${provider}); campaign: ${resolve(process.env.AIRPG_DIR ?? ".airpg", "campaign.sqlite")}`);
    console.log("Open one of these links on your phone (same Wi-Fi):");
    for (const entries of Object.values(networkInterfaces())) for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) console.log(`http://${entry.address}:${port}/#${token}`);
    }
    console.log(`On this Mac: http://localhost:${port}/#${token}`);
    console.log("Keep this terminal open. Stop with Ctrl+C.");
  });
  return app;
}
