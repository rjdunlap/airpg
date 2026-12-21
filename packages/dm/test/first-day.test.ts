import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld } from "@airpg/engine";
import { Chat, Memory, type Model, type Request } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const minutes = (c: { slot: number; minute?: number }) => c.slot * 10_000 + (c.minute ?? 0);

// Robert's first morning: ladder, sit, talk, eat, talk. The clock only moves forward, the day's
// direction reaches the narrator, and the narrator is told to keep the scene moving.
it("keeps the first morning's clock moving forward and steers the narrator along the day", async () => {
  const dir = mkdtempSync(join(tmpdir(), "airpg-day1-"));
  const memory = new Memory(join(dir, "c.sqlite"));
  try {
    const seen: Request[] = [];
    const intents: Record<string, unknown> = {
      "Try to climb down the ladder on your own.": { kind: "free", minutes: 30 },
      "Sit down to eat": { kind: "free", minutes: 5 },
      "Talk to Bryn": { kind: "free", minutes: 15 },
      Eat: { kind: "eat" },
    };
    let last = "";
    const model: Model = async (r) => {
      seen.push(r);
      if (r.tool.name === "parse") return { intent: intents[last], observations: [] };
      if (r.tool.name === "narrate") return { prose: `After: ${last}`, continuity: [], ideas: ["Follow Bryn down the ladder", " Ask what Ringing Day is ", "Follow Bryn down the ladder", "x".repeat(90)] };
      if (r.tool.name === "check") return { consistent: true };
      return { recap: "", facts: [] };
    };
    const chat = new Chat(game, newGameFromWorld(game, { seed: 7, name: "Robert" }), model, memory, { campaign: "c", branch: "b", session: "s" }, { durable: false });
    let before = minutes(chat.state.clock);
    for (const text of ["Try to climb down the ladder on your own.", "Sit down to eat", "Talk to Bryn", "Eat", "Talk to Bryn"]) {
      last = text;
      seen.length = 0;
      const reply = await chat.turn(text, chat.state.revision);
      expect(reply.ideas).toEqual(["Follow Bryn down the ladder", "Ask what Ringing Day is"]);
      const now = minutes(chat.state.clock);
      expect(now, text).toBeGreaterThan(before);
      before = now;
      const narrate = seen.find((r) => r.tool.name === "narrate")!;
      expect(narrate.system).toMatch(/Every turn moves the situation forward/);
      expect(narrate.system).toMatch(/In ideas, give 3 to 5 short things/);
      expect(JSON.parse(narrate.data).direction.join(" ")).toMatch(/whole village gathers on the green/);
    }
    expect(chat.state.clock.minute).toBe(30 + 5 + 15 + 30 + 15);
  } finally {
    memory.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});
