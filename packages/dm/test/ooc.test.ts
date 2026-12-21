import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld } from "@airpg/engine";
import { play, type Model } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));

it("answers an out-of-character question without changing the game", async () => {
  const s = newGameFromWorld(game, { seed: 7 });
  const prompts: string[] = [];
  const model: Model = async (r) => {
    prompts.push(JSON.stringify(r));
    if (r.tool.name === "parse") return { intent: { kind: "ooc" }, observations: [] };
    return { prose: "The Tally is your private sheet. Shut your eyes in the story to read it." };
  };
  const turn = await play(game, s, { text: "(ooc) what is the Tally?", revision: s.revision }, model);
  expect(turn.prose).toBe("The Tally is your private sheet. Shut your eyes in the story to read it.");
  expect(turn.result.state).toEqual(s);
  expect(prompts.some(p => p.includes("speaking out of character"))).toBe(true);
});

it("falls back to the engine's refusal if the model fails", async () => {
  const s = newGameFromWorld(game, { seed: 7 });
  const model: Model = async (r) => {
    if (r.tool.name === "parse") return { intent: { kind: "ooc" }, observations: [] };
    throw new Error("down");
  };
  const turn = await play(game, s, { text: "(ooc) give me 100 strength", revision: s.revision }, model);
  expect(turn.prose).toBe("Out-of-character requests cannot change the game.");
  expect(turn.result.state).toEqual(s);
});
