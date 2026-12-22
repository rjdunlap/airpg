import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { newGameFromWorld, resolve, toSlotIndex, type GameState } from "@airpg/engine";
import { loadWorld } from "@airpg/engine/load";
import { play } from "../src/loop.js";
import type { Model, Request } from "../src/claude.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));

function setup(intent: unknown, open?: string) {
  const seen: Request[] = [];
  const model: Model = async (r) => {
    seen.push(r);
    if (r.tool.name === "parse") return { intent, observations: [] };
    return r.tool.name === "narrate" ? { prose: "Da counts the washers again.", ideas: ["Say it's 56", "Ask Bryn to help"] } : { consistent: true };
  };
  let s: GameState = newGameFromWorld(game, { seed: 7 });
  for (let i = 0; i < 3; i++) s = resolve(s, { kind: "rest" }, game.content).state;
  if (open) s.quiz = { open: { id: open, slot: toSlotIndex(s.clock) }, lastDay: Math.floor(toSlotIndex(s.clock) / 3), done: [], missed: {} };
  const turn = (text: string) => play(game, s, { text, revision: s.revision }, model);
  return { seen, s, turn };
}

it("credits a bare right answer without the parser", async () => {
  const { seen, s, turn } = setup({ kind: "free" }, "sum:numeracy:7*8");
  const reply = await turn("Fifty-six!");
  expect(seen.map((r) => r.tool.name)).toEqual(["narrate", "check"]);
  expect(reply.result.state.player.paths.numeracy!.steps).toBeGreaterThan(s.player.paths.numeracy!.steps);
  for (const r of seen) expect(r.system).toMatch(/They were right/);
  expect(reply.question).toBeUndefined();
});

it("marks the player's own words, whatever the parser claims they said", async () => {
  const { s, turn } = setup({ kind: "answer", text: "56" }, "sum:numeracy:7*8");
  const reply = await turn("Is it fifty-four, Da?");
  expect(reply.result.events.find((e) => e.type === "question_answered")!.payload).toMatchObject({ correct: false, answer: "56" });
  expect(reply.result.state.player.paths.numeracy).toEqual(s.player.paths.numeracy);
});

it("keeps the question open while the player does something else, and never offers the answer", async () => {
  const { seen, turn } = setup({ kind: "free", minutes: 5 }, "sum:numeracy:7*8");
  const reply = await turn("I look out of the window at the green");
  expect(reply.question).toEqual({ pathId: "numeracy", text: "What is 7 × 8?" });
  expect(reply.ideas).toEqual(["Ask Bryn to help"]);
  expect(seen[0]!.system).toMatch(/question is a real question/);
  expect(seen[1]!.system).toMatch(/Never write the question out/);
  expect(seen.every((r) => !JSON.parse(r.data).core.answer && !r.data.includes("56"))).toBe(true);
});

it("treats an answer to nothing as ordinary talk", async () => {
  const { turn } = setup({ kind: "answer" });
  const reply = await turn("The heart!");
  expect(reply.refusal).toBeUndefined();
  expect(reply.result.events.some((e) => e.type === "free_action")).toBe(true);
});

it("still answers an out-of-character question while one is open", async () => {
  const { seen, turn } = setup({ kind: "ooc" }, "sum:numeracy:7*8");
  await turn("(what does tier mean?)");
  expect(JSON.parse(seen[1]!.data).core.question).toBe("(what does tier mean?)");
  expect(seen[1]!.system).toMatch(/don't give or hint at the answer/);
});
