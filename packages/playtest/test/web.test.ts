import { it, expect } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Memory, type Model } from "@airpg/dm";
import { createGameServer } from "../src/web-server.js";

const fake: Model = async request => {
  if (request.tool.name === "parse") return { intent: { kind: "visit", npcId: "bryn_fenwick", action: "talk" }, observations: [] };
  if (request.tool.name === "narrate") return { prose: "Bryn smiles.", ideas: ["Follow Bryn to the hearth", "Ask what Ringing Day is"] };
  if (request.tool.name === "check") return { consistent: true };
  if (request.tool.name === "dream") return { recap: "Bryn smiled.", facts: [{ text: "Bryn smiled", source: 1 }] };
};

it("requires the key and saves a phone turn across server restarts", async (test) => {
  const dir = mkdtempSync(join(tmpdir(), "airpg-web-"));
  let app = createGameServer(fake, dir, "test-key");
  async function listen() {
    await new Promise<void>((r, reject) => {
      app.server.once("error", reject);
      app.server.listen(0, "127.0.0.1", r);
    });
    return `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  }
  async function close() {
    await new Promise<void>((r, reject) => app.server.close(err => err ? reject(err) : r()));
    app.dispose();
  }
  try {
    let url: string;
    try { url = await listen(); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EPERM") throw error;
      app.dispose();
      test.skip();
      return;
    }
    expect((await fetch(url + "/api/game")).status).toBe(401);
    const headers = { Authorization: "Bearer test-key", "Content-Type": "application/json" };
    const asked = await (await fetch(url + "/api/game", { headers })).json();
    expect(Object.keys(asked.create)).toEqual(["name", "worlds"]);
    expect(asked.create.worlds.map((w: { id: string }) => w.id)).toEqual(["stairhead", "bellreach"]);
    expect((await fetch(url + "/api/start", { method: "POST", headers, body: JSON.stringify({ name: "Wren", world: "narnia" }) })).status).toBe(400);
    expect((await fetch(url + "/api/turn", { method: "POST", headers, body: JSON.stringify({ text: "I look around." }) })).status).toBe(409);
    expect((await fetch(url + "/api/start", { method: "POST", headers, body: JSON.stringify({ name: "<b>" }) })).status).toBe(400);
    expect((await fetch(url + "/api/start", { method: "POST", headers, body: JSON.stringify({ name: "Wren Ashby", pronouns: "she", world: "bellreach" }) })).status).toBe(200);
    expect((await fetch(url + "/api/start", { method: "POST", headers, body: JSON.stringify({ name: "Again" }) })).status).toBe(409);
    const before = await (await fetch(url + "/api/game", { headers })).json();
    expect(before.history).toHaveLength(0);
    expect(before.name).toBe("Wren Ashby");
    expect((await (await fetch(url + "/api/status", { headers })).json())).not.toHaveProperty("oldLife");
    expect(before.intro.guide).toMatch(/tap a suggestion/);
    expect(before.intro.scene).toContain("Wren");
    expect(before.intro.scene).not.toMatch(/Fenwick|\{name\}/);
    expect(before.intro.ideas.length).toBeGreaterThan(2);
    const turn = await fetch(url + "/api/turn", { method: "POST", headers, body: JSON.stringify({ text: "I talk to Bryn." }) });
    expect(turn.status).toBe(200);
    const reply = await turn.json();
    // Talking finds the first skill. It's dormant, and one tap puts it in a slot.
    expect(reply.progress).toEqual(["New skill: Speech"]);
    expect(reply.suggestions[0]).toBe("Make Speech active");
    const slotted = await (await fetch(url + "/api/turn", { method: "POST", headers, body: JSON.stringify({ text: "Make Speech active" }) })).json();
    expect(slotted.progress).toContain("Speech is active (1 of 10 slots used)");
    expect(slotted.suggestions).not.toContain("Make Speech active");
    expect(slotted.view.date).toBe(reply.view.date);
    expect(reply.prose).toBe("Bryn smiles.");
    expect(reply.suggestions.length).toBeGreaterThan(0);
    expect(reply.suggestions.every((suggestion: unknown) => typeof suggestion === "string")).toBe(true);
    expect(reply.suggestions.join(" ")).not.toMatch(/Fenwick|Maren|Oswin/);
    // Every Tally idea the opening offers must bring up the status card, streamed or not.
    const tallyIdeas = (before.intro.ideas as string[]).filter(idea => /eyes|read/i.test(idea));
    expect(tallyIdeas).toContain("Shut your eyes and try to read it.");
    for (const idea of tallyIdeas) {
      const read = await fetch(url + "/api/turn", { method: "POST", headers: { ...headers, Accept: "application/x-ndjson" }, body: JSON.stringify({ text: idea }) });
      const done = (await read.text()).trim().split("\n").map(line => JSON.parse(line)).find(event => event.type === "done");
      expect(done?.status?.name).toBe("Wren Ashby");
    }
    // Skipping ahead is optional, asks what to train, and rejects malformed choices.
    const options = await (await fetch(url + "/api/skip", { headers })).json();
    expect(options).toMatchObject({ available: true, maxFocus: 3 });
    expect(options.skills.map((k: { name: string }) => k.name)).toEqual(["Speech"]);
    for (const skip of [{ weeks: 99, focus: [] }, { weeks: 1 }, { weeks: 1, focus: ["a", "b", "c", "d"] }])
      expect((await fetch(url + "/api/turn", { method: "POST", headers, body: JSON.stringify({ text: "Skip ahead.", skip }) })).status).toBe(400);
    const status = await (await fetch(url + "/api/status", { headers })).json();
    expect(status.name).toBe("Wren Ashby");
    expect(status.attributes).toHaveLength(5);
    await close();
    app = createGameServer(fake, dir, "test-key");
    url = await listen();
    const resumed = await (await fetch(url + "/api/game", { headers })).json();
    expect(resumed.history).toHaveLength(3);
    // A reloaded page gets the last turn's ideas back (Robert: they vanished on reload).
    expect(resumed.ideas).toEqual(expect.arrayContaining(["Follow Bryn to the hearth", "Ask what Ringing Day is"]));
    expect(resumed.history[0].prose).toBe("Bryn smiles.");
    expect((await fetch(url + "/api/end", { method: "POST", headers })).status).toBe(200);
    await close();
    const memory = new Memory(join(dir, "campaign.sqlite"));
    const session = { campaign: "campaign", branch: "main", session: "unused" };
    expect(memory.recall(session, memory.loadSave(session)!, "Bryn").snippets).toContain("Bryn smiled");
    memory.dispose();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
