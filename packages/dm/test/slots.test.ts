import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { newGameFromWorld } from "@airpg/engine";
import { loadWorld } from "@airpg/engine/load";
import { play } from "../src/loop.js";
import type { Model, Request } from "../src/claude.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));

function setup(intent: unknown) {
  const seen: Request[] = [];
  const model: Model = async (r) => {
    seen.push(r);
    if (r.tool.name === "parse") return { intent, observations: [] };
    return r.tool.name === "narrate" ? { prose: "Down you go." } : { consistent: true };
  };
  return { seen, model, s: newGameFromWorld(game, { seed: 7 }) };
}

it("finds Walking when the parser says the child moved, and has the narrator show the new line", async () => {
  const { seen, model, s } = setup({ kind: "free", minutes: 5, uses: ["footing"] });
  const reply = await play(game, s, { text: "I climb down the ladder", revision: 0 }, model);
  expect(reply.result.state.player.paths.footing).toMatchObject({ status: "dormant", steps: 0 });
  expect(seen.map((r) => r.tool.name)).toEqual(["parse", "narrate", "check"]);
  for (const r of seen.slice(1)) expect(r.system).toMatch(/a new line has come up/);
});

it("reads 'Make Walking active' without the parser, and takes no time", async () => {
  const { seen, model, s } = setup({ kind: "rest" });
  s.player.paths.footing = { pathId: "footing", steps: 0, tier: 0, status: "dormant" };
  const reply = await play(game, s, { text: "make walking active.", revision: 0 }, model);
  expect(reply.result.state.player.paths.footing!.status).toBe("active");
  expect(reply.result.state.clock).toEqual(s.clock);
  expect(seen.map((r) => r.tool.name)).toEqual(["narrate", "check"]);
  expect(seen[0]!.system).toMatch(/its line brightens/);
});

it("leaves an unknown skill to the parser", async () => {
  const { seen, model, s } = setup({ kind: "free" });
  await play(game, s, { text: "Make Hourglass active", revision: 0 }, model);
  expect(seen[0]!.tool.name).toBe("parse");
});
