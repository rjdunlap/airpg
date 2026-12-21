import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld } from "@airpg/engine";
import { Chat, Memory, type Model, type Request } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));

// Robert's sequence: Mam sends Bryn for broth in the opening; next turns must remember it and where people are.
it("carries the opening, recent turns and the scene record into narration and the check", async () => {
  const dir = mkdtempSync(join(tmpdir(), "airpg-continuity-"));
  try {
    const memory = new Memory(join(dir, "c.sqlite"));
    const s = newGameFromWorld(game, { seed: 7, name: "Robert" });
    const seen: Request[] = [];
    let turn = 0;
    const model: Model = async (r) => {
      seen.push(r);
      if (r.tool.name === "parse") return { intent: { kind: "free", minutes: 30 }, observations: [] };
      if (r.tool.name === "narrate") {
        turn++;
        return turn === 1
          ? { prose: "You eat while Bryn ladles broth.", continuity: ["Bryn is at the hearth ladling broth", "Mam is at the table", "A bowl of broth sits at your place"] }
          : { prose: "Bryn sits by you.", continuity: ["Bryn is on the bench beside you", "Mam is at the table"] };
      }
      if (r.tool.name === "check") return { consistent: true };
      return { recap: "", facts: [] };
    };
    const chat = new Chat(game, s, model, memory, { campaign: "c", branch: "b", session: "s" }, { durable: false });
    await chat.turn("Eat", chat.state.revision);
    const first = JSON.parse(seen.find(r => r.tool.name === "narrate")!.data);
    expect(first.opening).toMatch(/Bryn, the broth/);
    expect(first.continuity).toEqual([]);

    seen.length = 0;
    await chat.turn("Talk to Bryn", chat.state.revision);
    const narrate = seen.find(r => r.tool.name === "narrate")!;
    const data = JSON.parse(narrate.data);
    expect(data.opening).toMatch(/Bryn, the broth/);
    expect(data.continuity).toContain("Bryn is at the hearth ladling broth");
    expect(data.recent.join(" ")).toContain("You eat while Bryn ladles broth.");
    expect(narrate.system).toMatch(/nobody appears, leaves or moves/);
    const check = seen.find(r => r.tool.name === "check")!;
    expect(JSON.parse(check.data).continuity).toContain("A bowl of broth sits at your place");
    expect(check.system).toMatch(/contradicts continuity/);

    // The next turn sees the latest record.
    seen.length = 0;
    await chat.turn("Look around", chat.state.revision);
    expect(JSON.parse(seen.find(r => r.tool.name === "narrate")!.data).continuity).toEqual(["Bryn is on the bench beside you", "Mam is at the table"]);
    memory.dispose();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
