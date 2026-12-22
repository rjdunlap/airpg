import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld } from "@airpg/engine";
import { Chat, Memory, NARRATION_FAILED, ageRule, cleanProse, type Model, type Request } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));

async function play(answer: (r: Request, n: { narrate: number; check: number }) => unknown) {
  const dir = mkdtempSync(join(tmpdir(), "airpg-retry-"));
  const memory = new Memory(join(dir, "c.sqlite"));
  try {
    const seen: Request[] = [];
    const n = { narrate: 0, check: 0 };
    const model: Model = async (r) => {
      seen.push(r);
      if (r.tool.name === "parse") return { intent: { kind: "free", minutes: 5 }, observations: [] };
      if (r.tool.name === "narrate") n.narrate++;
      if (r.tool.name === "check") n.check++;
      const out = answer(r, n);
      if (out instanceof Error) throw out;
      return out ?? { recap: "", facts: [] };
    };
    const chat = new Chat(game, newGameFromWorld(game, { seed: 7, name: "Robert" }), model, memory, { campaign: "c", branch: "b", session: "s" }, { durable: false });
    const reply = await chat.turn("Ask Bryn where you are.", chat.state.revision);
    return { reply, seen };
  } finally {
    memory.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
}

// Robert's report: "Ask Bryn where you are." came back as a placeholder because both drafts were rejected.
it("feeds the check's reason into a new draft instead of giving up", async () => {
  const { reply, seen } = await play((r, n) => {
    if (r.tool.name === "narrate") return { prose: n.narrate === 1 ? "Bryn is gone." : "\"Home, Pudding,\" Bryn says.", continuity: [] };
    if (r.tool.name === "check") return n.check === 1 ? { consistent: false, problem: "Bryn was in the room and should answer." } : { consistent: true };
  });
  expect(reply.prose).toBe("\"Home, Pudding,\" Bryn says.");
  const second = seen.filter(r => r.tool.name === "narrate")[1]!;
  expect(second.data).toContain("Bryn was in the room and should answer.");
  expect(reply.narrationIssues).toEqual(["draft 1 rejected: Bryn was in the room and should answer."]);
});

it("explains in plain words, and records why, when no draft is accepted", async () => {
  const { reply } = await play((r) => {
    if (r.tool.name === "narrate") return new Error("narrator timed out");
  });
  expect(reply.prose).toBe(NARRATION_FAILED);
  expect(reply.prose).not.toMatch(/event log/);
  expect(reply.narrationIssues).toEqual(["draft 1 failed: narrator timed out", "draft 2 failed: narrator timed out"]);
});

it("allows a third draft when the first two are rejected", async () => {
  const { reply } = await play((r, n) => {
    if (r.tool.name === "narrate") return { prose: `Draft ${n.narrate}.`, continuity: [] };
    if (r.tool.name === "check") return { consistent: n.check === 3 };
  });
  expect(reply.prose).toBe("Draft 3.");
});

it("states the player's pronouns to the narrator and the check", async () => {
  const dir = mkdtempSync(join(tmpdir(), "airpg-pron-"));
  const memory = new Memory(join(dir, "c.sqlite"));
  try {
    const seen: Request[] = [];
    const model: Model = async (r) => {
      seen.push(r);
      if (r.tool.name === "parse") return { intent: { kind: "free", minutes: 5 }, observations: [] };
      if (r.tool.name === "narrate") return { prose: "Bryn grins at her.", continuity: [] };
      if (r.tool.name === "check") return { consistent: true };
      return { recap: "", facts: [] };
    };
    const chat = new Chat(game, newGameFromWorld(game, { seed: 7, name: "Robin", pronouns: "she" }), model, memory, { campaign: "c", branch: "b", session: "s" }, { durable: false });
    await chat.turn("Ask Bryn where you are.", chat.state.revision);
    for (const name of ["narrate", "check"]) expect(seen.find(r => r.tool.name === name)!.system).toContain("uses she/her/her pronouns");
  } finally {
    memory.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});

// Robert: a village child said "Pudding's up!"; the pet name is the household's.
it("keeps the family's pet name to the family, in the narrator's rules and the check", async () => {
  const dir = mkdtempSync(join(tmpdir(), "airpg-pet-"));
  const memory = new Memory(join(dir, "c.sqlite"));
  try {
    const seen: Request[] = [];
    const model: Model = async (r) => {
      seen.push(r);
      if (r.tool.name === "parse") return { intent: { kind: "free", minutes: 5 }, observations: [] };
      if (r.tool.name === "narrate") return { prose: "A girl stares at you.", continuity: [], ideas: [] };
      if (r.tool.name === "check") return { consistent: true };
      return { recap: "", facts: [] };
    };
    const chat = new Chat(game, newGameFromWorld(game, { seed: 7, name: "Robert" }), model, memory, { campaign: "c", branch: "b", session: "s" }, { durable: false });
    await chat.turn("Walk out to the green", chat.state.revision);
    expect(seen.find(r => r.tool.name === "narrate")!.system).toMatch(/everyone else \(other children, neighbours, strangers\) uses the player's first name/);
    expect(seen.find(r => r.tool.name === "check")!.system).toMatch(/someone outside the household calls the player by a family pet name/);
  } finally {
    memory.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});

// Robert saw \"That's the green,\" Mam says: the narrator escaped its quotes twice.
it("shows dialogue with plain quotes when the narrator escapes them twice, streamed or not", async () => {
  const doubled = String.raw`\"That's the green,\" Mam says.\n\n\"Chestnuts!\" Bryn calls.`;
  const plain = `"That's the green," Mam says.\n\n"Chestnuts!" Bryn calls.`;
  expect(cleanProse(doubled)).toBe(plain);
  expect(cleanProse(plain)).toBe(plain);
  for (const streaming of [false, true]) {
    const dir = mkdtempSync(join(tmpdir(), "airpg-quotes-"));
    const memory = new Memory(join(dir, "c.sqlite"));
    try {
      const streamed: string[] = [];
      const model: Model = async (r) => {
        if (r.tool.name === "parse") return { intent: { kind: "free", minutes: 5 }, observations: [] };
        if (r.tool.name === "narrate") { r.onProse?.(doubled.slice(0, 30)); r.onProse?.(doubled); return { prose: doubled, continuity: [], ideas: [] }; }
        if (r.tool.name === "check") return { consistent: true };
        return { recap: "", facts: [] };
      };
      const chat = new Chat(game, newGameFromWorld(game, { seed: 7, name: "Robert" }), model, memory, { campaign: "c", branch: "b", session: "s" }, { durable: false });
      const reply = await chat.turn("Walk to the green", chat.state.revision, streaming ? (e) => { if (e.type === "prose") streamed.push(e.text); } : undefined);
      expect(reply.prose).toBe(plain);
      if (streaming) expect(streamed.at(-1)).toBe(plain);
      for (const text of streamed) expect(text).not.toContain("\\");
    } finally {
      memory.dispose();
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

// Robert: at four, a neighbour "says it every year" about a bite from when the player was three.
it("tells the narrator and the check the player's age, so their past fits it", async () => {
  expect(ageRule(4)).toContain("is 4 years old");
  expect(ageRule(4)).toContain("not 'every year'");
  const dir = mkdtempSync(join(tmpdir(), "airpg-age-"));
  const memory = new Memory(join(dir, "c.sqlite"));
  try {
    const seen: Request[] = [];
    const model: Model = async (r) => {
      seen.push(r);
      if (r.tool.name === "parse") return { intent: { kind: "free", minutes: 5 }, observations: [] };
      if (r.tool.name === "narrate") return { prose: "Tam waves.", continuity: [], ideas: [] };
      if (r.tool.name === "check") return { consistent: true };
      return { recap: "", facts: [] };
    };
    const chat = new Chat(game, newGameFromWorld(game, { seed: 7, name: "Robert" }), model, memory, { campaign: "c", branch: "b", session: "s" }, { durable: false });
    await chat.turn("Wave at the man", chat.state.revision);
    for (const name of ["narrate", "check"]) expect(seen.find(r => r.tool.name === name)!.system).toContain("The player character is 4 years old");
    expect(seen.find(r => r.tool.name === "check")!.system).toMatch(/a past or a repeated habit longer than their age allows/);
    // Robert: a general fact check on dates and times, not only ages.
    expect(seen.find(r => r.tool.name === "check")!.system).toMatch(/Fact-check every date, time and duration against header/);
    expect(JSON.parse(seen.find(r => r.tool.name === "check")!.data).core.core.header).toMatch(/Age 4 .* AM, Week 1 of Seedtide, 1188 AR/);
  } finally {
    memory.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});
