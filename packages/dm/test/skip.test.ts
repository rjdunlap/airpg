import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld, type Intent } from "@airpg/engine";
import { play, playerRefusal, type Model, type Request } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
function setup(intent: unknown) {
  const seen: Request[] = [];
  const model: Model = async (r) => {
    seen.push(r);
    if (r.tool.name === "parse") return { intent, observations: [] };
    if (r.tool.name === "narrate") return { prose: "The weeks go by." };
    return { consistent: true };
  };
  const s = newGameFromWorld(game, { seed: 7 });
  s.player.paths.speech = { pathId: "speech", steps: 25, tier: 2, status: "active" };
  s.player.paths.letters = { pathId: "letters", steps: 60, tier: 3, status: "active" };
  const turn = (text: string, chosen?: Intent) => play(game, s, { text, revision: 0, intent: chosen,
    recall: { recent: ["old turn"], continuity: ["Broth is on the way"], direction: ["Go to the green"], opening: "The loft." } }, model);
  return { seen, s, turn };
}

it("asks what to train when a typed skip doesn't say, and spends no time", async () => {
  const { seen, s, turn } = setup({ kind: "skip", focus: [], weeks: 4 });
  const reply = await turn("skip a month");
  expect(reply.askSkip).toBe(true);
  expect(reply.prose).toMatch(/put first/);
  expect(reply.result.state.revision).toBe(0);
  expect(reply.result.state.clock).toEqual(s.clock);
  expect(seen.map((r) => r.tool.name)).toEqual(["parse"]);
});

it("takes a typed skip with a focus, or with training declined", async () => {
  expect((await setup({ kind: "skip", focus: ["letters"], weeks: 1 }).turn("skip a week, reading")).askSkip).toBe(false);
  const idle = await setup({ kind: "skip", focus: ["none"], weeks: 1 }).turn("skip a week, no training");
  expect(idle.result.state.clock.week).toBe(2);
});

it("plays a chosen skip without the parser and tells the narrator what passed", async () => {
  const { seen, turn } = setup({});
  await turn("Skip ahead a week.", { kind: "skip", focus: ["letters"], weeks: 1 });
  expect(seen.map((r) => r.tool.name)).toEqual(["narrate", "check"]);
  const data = JSON.parse(seen[0]!.data);
  expect(data.core.skipped).toMatchObject({ days: 7, trained: [{ sessions: expect.any(Number) }], waiting: ["Path of Letters"] });
  expect(JSON.stringify(data.core.outcome)).not.toContain('"training"');
  expect(data).toMatchObject({ continuity: [], direction: [], opening: "", recent: ["old turn"] });
  for (const r of seen) expect(r.system).toMatch(/time skip the player chose/);
});

it("never shows internal errors or hidden requirements", async () => {
  const walk = setup({ kind: "skip", focus: ["footing"], weeks: 1 });
  walk.s.player.paths.footing = { pathId: "footing", steps: 0, tier: 0, status: "dormant" };
  expect((await walk.turn("skip a week, walking")).refusal).toBe("Walking is dormant. Make it active first.");
  const job = await setup({ kind: "work" }).turn("I ask the baker for a job");
  expect(job.prose).toBe("The weeks go by."); // played as an ordinary action
  const train = await setup({ kind: "train" }).turn("I train");
  expect(train.prose).toMatch(/What would you like to practise/);
  expect(train.result.state.revision).toBe(0);
  const sword = await setup({ kind: "unlock_path", pathId: "blade" }).turn("I learn the sword");
  for (const text of [sword.prose, sword.refusal]) expect(text).not.toMatch(/tier|years old|Swordsmanship/);
  expect(playerRefusal("Path of the Bell is held at its threshold: missing achievement dawn_habit.")).not.toMatch(/dawn_habit/);
});
