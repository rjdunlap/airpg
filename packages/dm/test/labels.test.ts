import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld } from "@airpg/engine";
import { play, playerRefusal, type Model } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));

it("resolves a tapped choice without asking the parser what it meant", async () => {
  const s = newGameFromWorld(game, { seed: 7 });
  s.pending = "spring_census_1188";
  s.clock = { ...s.schedule.find((e) => e.id === s.pending)!.at };
  const model: Model = async (r) => {
    if (r.tool.name === "parse") throw new Error("a tapped choice must not be parsed");
    return r.tool.name === "check" ? { consistent: true } : { prose: "She writes it down.", continuity: [], ideas: [] };
  };
  const reply = await play(game, s, { text: "Tap out the gap for Sister Ilse", revision: 0 }, model);
  expect(reply.result.state.player.flags).toContain("tell_ilse");
});

it("uses the interface's short skill names in refusals", () => {
  expect(playerRefusal("Path of the Bell is already complete.")).toBe("Bell is already complete.");
  expect(playerRefusal("Path of Letters is held at its threshold: must be at least 5 years old.")).toMatch(/^Letters won't go further/);
});
