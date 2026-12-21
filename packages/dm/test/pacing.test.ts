import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld } from "@airpg/engine";
import { play, type Model, type Request } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));

it("tells the narrator to finish the stated action in one turn, and streams it", async () => {
  const s = newGameFromWorld(game, { seed: 7 });
  const seen: Request[] = [];
  const streamed: unknown[] = [];
  const model: Model = async (r) => {
    seen.push(r);
    if (r.tool.name === "parse") return { intent: { kind: "free", minutes: 5 }, observations: [] };
    if (r.tool.name === "narrate") { r.onProse?.("You reach"); r.onProse?.("You reach the floor."); return { prose: "You reach the floor." }; }
    if (r.tool.name === "check") return { consistent: true };
    return {};
  };
  const turn = await play(game, s, { text: "Climb down", revision: s.revision, stream: e => streamed.push(e) }, model);
  expect(turn.prose).toBe("You reach the floor.");
  expect(streamed).toEqual([{ type: "prose", text: "You reach" }, { type: "prose", text: "You reach the floor." }]);
  const narrate = seen.find(r => r.tool.name === "narrate")!;
  expect(narrate.system).toMatch(/Carry the player's stated action through to its natural end in this one turn/);
  expect(narrate.system).toMatch(/Never stretch one action across several turns/);
  expect(seen.find(r => r.tool.name === "parse")!.system).toMatch(/climbing down a ladder 5/);
});

it("withdraws a streamed draft that the consistency check rejects", async () => {
  const s = newGameFromWorld(game, { seed: 7 });
  const streamed: unknown[] = [];
  let drafts = 0;
  const model: Model = async (r) => {
    if (r.tool.name === "parse") return { intent: { kind: "free", minutes: 5 }, observations: [] };
    if (r.tool.name === "narrate") { drafts++; const t = drafts === 1 ? "Bad draft." : "Good draft."; r.onProse?.(t); return { prose: t }; }
    if (r.tool.name === "check") return { consistent: drafts > 1 };
    return {};
  };
  const turn = await play(game, s, { text: "Look around", revision: s.revision, stream: e => streamed.push(e) }, model);
  expect(turn.prose).toBe("Good draft.");
  expect(streamed).toEqual([{ type: "prose", text: "Bad draft." }, { type: "reset" }, { type: "prose", text: "Good draft." }]);
});

it("recognises the ways a player asks to read their Tally", async () => {
  const { readsTally } = await import("../src/index.js");
  for (const text of ["Shut your eyes and try to read it.", "Shut your eyes and read the text.", "close my eyes", "read the lines", "check my stats", "look at my status", "Read my Tally"])
    expect(readsTally(text), text).toBe(true);
  for (const text of ["Climb down", "I talk to Bryn.", "Ask what the bell is."]) expect(readsTally(text), text).toBe(false);
});
