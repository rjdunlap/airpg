import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "@airpg/engine/load";
import { clockYearOf, newGameFromWorld, resolve, toSlotIndex } from "@airpg/engine";
import { assemble, card, Chat, Memory, play, tool, type Model } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
// A child a few days in, with the first two skills found, active and practised.
const start = () => {
  const s = newGameFromWorld(game, { seed: 7 });
  for (const pathId of ["footing", "speech"]) s.player.paths[pathId] = { pathId, steps: 10, tier: 1, status: "active" };
  return s;
};
const key = { campaign: "test", branch: "one", session: "visit" };
const text = "I talk to Bryn.";
const action = { kind: "visit", npcId: "bryn_fenwick", action: "talk" };
const fake: Model = async (r) => {
  switch (r.tool.name) {
    case "parse":
      return {
        intent: action,
        observations: [{ type: "evidence", kind: "conversation", npcId: "bryn_fenwick", delta: 100 }],
      };
    case "narrate":
      return { prose: "Bryn leans over the blankets." };
    case "check":
      return { consistent: true };
    case "dream":
      return {
        recap: "A visit.",
        facts: [
          { text: "Bryn visited", source: 1 },
          { text: "Bryn left", source: 99 },
        ],
        stats: { body: 100 },
      };
  }
};

it("protects private cards, retains core state and budgets a crowded scene", () => {
  const s = start();
  const cast = Object.keys(game.world.npcs).map((id) => card(game.world, s, id));
  expect(JSON.stringify(cast)).not.toMatch(/romance|attraction|stipend|house_debt|smudged/i);
  expect(cast.every((c) => c?.restriction === "Relationship type: platonic only.")).toBe(true);
  const r = assemble(
    "rules",
    tool("test", {}),
    { cast, commitments: ["promise"] },
    {
      recap: "z".repeat(60000),
      recent: ["recent"],
      snippets: ["recent", ...Array.from({ length: 30 }, (_, i) => i + "雪".repeat(500))],
    },
  );
  expect(Buffer.byteLength(JSON.stringify(r))).toBeLessThan(41000);
  expect(JSON.parse(r.data).core.commitments).toEqual(["promise"]);
  expect(JSON.parse(r.data).snippets).not.toContain("recent");
});

it("retries narration without rerolling and filters numeric proposals", async () => {
  let calls = 0;
  const reply = await play(game, start(), { text, revision: 0 }, async (r) =>
    r.tool.name === "check" ? { consistent: ++calls === 2 } : fake(r),
  );
  expect(calls).toBe(2);
  expect(reply.result.state).toEqual(resolve(start(), action, game.content).state);
  expect(reply.suggestions.every((i) => !resolve(reply.result.state, i, game.content).refusal)).toBe(true);
  await expect(play(game, start(), { text, revision: 1 }, fake)).rejects.toThrow(/Stale/);
});

it("replays unchanged after failed, recovered, duplicate and malicious dreams", async () => {
  const memory = new Memory(":memory:");
  const chat = new Chat(
    game,
    start(),
    async (r) => {
      if (r.tool.name === "dream") throw Error("offline");
      return fake(r);
    },
    memory,
    key,
  );
  await chat.turn(text, 0);
  const before = JSON.stringify(chat.state);
  await expect(chat.close()).rejects.toThrow("offline");
  await memory.recover(fake);
  await memory.closeSession(key, chat.state, async () => {
    throw Error("duplicate");
  });
  expect(JSON.stringify(chat.state)).toBe(before);
  expect(JSON.stringify(resolve(start(), action, game.content).state)).toBe(before);
  expect(memory.recall(key, chat.state, "Bryn").snippets).toEqual(["Bryn visited"]);
  expect(memory.recall({ ...key, branch: "other" }, chat.state, "Bryn").recap).toBeUndefined();
  memory.rollback(key, 0);
  expect(memory.recall(key, chat.state, "Bryn").recent).toEqual([]);
  memory.dispose();
});

it("does not publish an in-flight report after rollback", async () => {
  const memory = new Memory(":memory:");
  const s = resolve(start(), action, game.content).state;
  memory.archive(key, { revision: 1, slot: toSlotIndex(s.clock), player: text, prose: "hello", events: [] });
  await memory.closeSession(key, s, async (r) => {
    memory.rollback(key, 0);
    return fake(r);
  });
  memory.archive(key, { revision: 1, slot: toSlotIndex(s.clock), player: "rest", prose: "rest", events: [] });
  expect(memory.recall(key, s, "Bryn").recap).toBeUndefined();
  memory.dispose();
});

it("consolidates early scenes outside the recent window and retrieves them in a later session", async () => {
  const m = new Memory(":memory:");
  let s = start();
  for (let i = 1; i <= 11; i++) {
    s = resolve(s, { kind: "rest" }, game.content).state;
    m.archive(key, { revision: i, slot: i, player: "rest", prose: "morning", events: ["rest"] });
  }
  await m.closeSession(key, s, fake);
  const next = { ...key, session: "next" };
  s = resolve(s, { kind: "rest" }, game.content).state;
  m.archive(next, { revision: 12, slot: 12, player: "rest", prose: "evening", events: ["rest"] });
  await m.closeSession(next, s, fake);
  expect(m.recall(next, s, "Bryn").snippets).toEqual(["Bryn visited"]);
  m.dispose();
});

it("offers only the live decision options at the Census", async () => {
  const s = resolve(start(), { kind: "routine", weeks: 3, week: ["rest"] }, game.content).state;
  const reply = await play(game, s, { text: "rest", revision: s.revision }, async () => ({ intent: { kind: "rest" } }));
  expect(reply.suggestions).toEqual([
    { kind: "attend", choice: "protect_secret" },
    { kind: "attend", choice: "tell_ilse" },
  ]);
  const chosen = await play(game, s, { text: "tell Ilse", revision: s.revision }, async (r) =>
    r.tool.name === "parse" ? { intent: { kind: "attend", choice: "tell_ilse" } } : fake(r),
  );
  expect(chosen.result.state.player.flags).toContain("glass_smudged");
});

it("never silently drops progress on a parser's say-so", async () => {
  const model: Model = async (r) =>
    r.tool.name === "parse" ? { intent: { kind: "drop_path", pathId: "speech" } } : fake(r);
  const s = start();
  s.player.paths.speech!.steps += 5;
  const asked = await play(game, s, { text: "I brew tea", revision: 0 }, model);
  expect(asked.prose).toMatch(/lose 5 steps.*\/drop speech/);
  expect(asked.result.state).toEqual(s);
  expect(
    (await play(game, s, { text: "/drop speech", revision: 0 }, model)).result.state.player.paths.speech!.status,
  ).toBe("dormant");
});

it("keeps pre-awakening Paths and stats out of the narrator view and library", async () => {
  const cradle = newGameFromWorld(game, { seed: 7, start: "cradle" });
  const s = resolve(cradle, { kind: "routine", weeks: 12, week: ["rest"] }, game.content).state;
  expect(s.player.paths.speech).toBeDefined();
  let seen;
  const r = await play(game, s, { text: "rest", revision: s.revision }, async (req) => {
    if (req.tool.name === "parse") return { intent: { kind: "rest" } };
    if (req.tool.name === "narrate") seen = JSON.parse(req.data).core;
    return fake(req);
  });
  expect(seen).toBeDefined();
  expect(seen).not.toHaveProperty("paths");
  expect(seen).not.toHaveProperty("stats");
  expect(r.library).toEqual([]);
});
it("keeps hidden unlock requirements out of the chat even with a guessed ID", async () => {
  let catalog;
  const r = await play(game, start(), { text: "Try Wards", revision: 0 }, async (req) => {
    catalog = JSON.parse(req.data).core.catalog;
    return { intent: { kind: "unlock_path", pathId: "wards" } };
  });
  expect(JSON.stringify(catalog)).not.toMatch(/wards|hourglass|vanguard|lineage_aubrecht|lineage_saltash/);
  expect(r.prose).not.toMatch(/circles|spirit|25/i);
  expect(r.result.state.player.paths.wards).toBeUndefined();
});

it("recognizes a qualified Advanced discovery without sending the checklist", async () => {
  const s = start();
  s.player.paths.circles = { pathId: "circles", tier: 5, steps: 375, status: "dormant" };
  s.player.stats.spirit = 25;
  let catalog;
  const r = await play(game, s, { text: "Study Wards", revision: 0 }, async (req) => {
    if (req.tool.name !== "parse") return fake(req);
    catalog = JSON.parse(req.data).core.catalog;
    return { intent: { kind: "unlock_path", pathId: "wards" } };
  });
  expect(JSON.stringify(catalog)).toContain('"wards"');
  expect(JSON.stringify(catalog)).not.toContain("unlockGates");
  expect(r.result.state.player.paths.wards!.status).toBe("active");
});

it("keeps NPC Tally records private and presents only eligible Class names to the player", async () => {
  const state = start();
  state.clock.year = state.player.bornYear! + 12;
  state.player.paths.blade = { pathId: "blade", tier: 5, steps: 250, status: "dormant" };
  const npc = state.offscreen!.learners.bryn_fenwick!.character;
  npc.paths.blade = { pathId: "blade", tier: 9, steps: 5000, status: "active" };
  npc.classPath = { classId: "class_marchguard", rank: "adept", tier: 7, steps: 5000 };
  const visibleCard = JSON.stringify(card(game.world, state, "bryn_fenwick"));
  expect(visibleCard).not.toMatch(/blade|marchguard|adept|5000|practice/i);
  expect(
    (await play(game, state, { text: "Tell me about Marchguards", revision: state.revision }, async (req) => {
      const core = JSON.parse(req.data).core;
      expect(core.classTally.options.map((entry: { id: string }) => entry.id)).toEqual(["class_marchguard"]);
      expect(JSON.stringify(core.classTally)).not.toContain("qualifyingPaths");
      return { intent: { kind: "choose_class", classId: "class_marchguard" } };
    })).prose,
  ).toMatch(/for good.*"Choose Marchguard"/);
  const result = await play(game, state, { text: "Choose Marchguard", revision: state.revision }, async (req) => {
    const core = JSON.parse(req.data).core;
    expect(JSON.stringify(core.cast)).not.toMatch(/adept|5000/);
    return fake(req);
  });
  expect(result.classTally?.current?.classId).toBe("class_marchguard");
  expect(result.library.some((p) => p.pathId === "class_marchguard")).toBe(false);
});

it("exposes available spell study and private attribute offers without an NPC's magic ledger", async () => {
  const s = start();
  s.clock.year = s.player.bornYear! + 15;
  s.player.paths.circles = { pathId: "circles", tier: 1, steps: 15, status: "dormant" };
  s.player.paths.footing = { pathId: "footing", tier: 10, steps: 10000, status: "dormant" };
  const npc = s.offscreen!.learners.bryn_fenwick!.character;
  npc.magic = { capacity: 99, remaining: 99, channels: 8, spells: { spell_npc_secret: { study: 9, familiarity: 20 } } };
  expect(JSON.stringify(card(game.world, s, "bryn_fenwick"))).not.toMatch(/spell_npc_secret|capacity|remaining/);
  const reply = await play(game, s, { text: "Study Bell-light", revision: 0 }, async (req) => {
    if (req.tool.name === "parse") {
      const core = JSON.parse(req.data).core;
      expect(core.magicTally.patterns.map((p: { id: string }) => p.id)).toEqual(["spell_lantern"]);
      return { intent: { kind: "study_spell", spellId: "spell_lantern" } };
    }
    return fake(req);
  });
  expect(reply.magicTally?.patterns[0]?.progress?.study).toBe(1);
  expect(
    (await play(game, s, { text: "What is endurance?", revision: 0 }, async () => ({
      intent: { kind: "accept_attribute", target: "endurance" },
    }))).prose,
  ).toMatch(/lasting choice.*"Accept Enduring Step"/);
  const accepted = await play(game, s, { text: "Accept Enduring Step", revision: 0 }, fake);
  expect(accepted.attributeTally?.current.endurance).toBe(10);
});

it("shows per-turn and session relationship progress, public standing, and never leaks a private faction", async () => {
  const mem = new Memory(":memory:");
  const initial = start();
  // Family start with a lifetime bond that talk alone can't raise; test the mechanics from scratch.
  initial.bonds = {};
  const chat = new Chat(game, initial, fake, mem, key);
  const reply = await chat.turn(text, 0);
  const row = reply.relationships.find((r) => r.npcId === "bryn_fenwick")!;
  expect(row.affectionChange).toBeGreaterThan(0);
  expect(chat.sessionStatus.relationships.find((r) => r.npcId === "bryn_fenwick")?.affectionChange).toBe(
    row.affectionChange,
  );
  expect(reply.factions.some((f) => f.id === "last_court")).toBe(false);
  expect(reply.relationships[0]).not.toHaveProperty("romance");
  expect(reply.economyTally?.merits).toBe(0);
  expect(reply.magicTally?.affinitySlots).toBe(1);
  const before = chat.state;
  await chat.close();
  expect(chat.state).toEqual(before);
  mem.dispose();
});

it("keeps relationship preferences hidden for minors and exposes an adult agreement after the actual conversation", async () => {
  const child = start();
  expect(card(game.world, child, "tamsin_reed")).not.toHaveProperty("relationshipPreference");
  let s = child;
  s.clock.year = s.player.bornYear! + 19;
  s.player.flags.push("enrolled", "graduated");
  s.schedule = [];
  s = resolve(s, { kind: "visit", npcId: "tamsin_reed", action: "talk" }, game.content).state;
  const bond = s.bonds.tamsin_reed!;
  bond.stage = "confidant";
  bond.axes = { familiarity: 100, trust: 100, respect: 100, affection: 100 };
  bond.deeds.push("keep_scholarship");
  const reply = await play(
    game,
    s,
    { text: "Discuss a nonexclusive relationship", revision: s.revision },
    async (req) =>
      req.tool.name === "parse"
        ? { intent: { kind: "visit", npcId: "tamsin_reed", action: "discuss_partners" } }
        : fake(req),
  );
  expect(reply.relationships.find((row) => row.npcId === "tamsin_reed")?.arrangement?.kind).toBe("nonexclusive");
  const adultCard = card(game.world, reply.result.state, "tamsin_reed");
  expect(adultCard).toMatchObject({
    relationshipPreference: "conditional",
    nonexclusiveAgreement: true,
    disclosedPartners: [],
  });
  expect(adultCard).not.toHaveProperty("romanceStage");
});

it("gives a companion their own company and keeps independent romance events out of the player narrative and dream", async () => {
  const s = start();
  s.clock.year = clockYearOf(game.world, 1205); // Finn and Tamsin have both lived 18 full years
  s.clock.day = 3;
  s.clock.slot = 2;
  s.schedule = [];
  s.player.flags.push("enrolled", "graduated");
  s.offscreen!.npcBonds = {
    "finn_torran|tamsin_reed": {
      people: ["finn_torran", "tamsin_reed"],
      meetings: 25,
      rapport: 100,
      lastMet: 0,
      romance: { stage: "partner", attraction: 100, since: 0, lastWeek: -1 },
    },
  };
  expect(card(game.world, s, "tamsin_reed")?.regularCompany).toEqual([{ name: "Finn Torran", romanceStage: "partner" }]);
  expect(card(game.world, s, "finn_torran")?.regularCompany).toEqual([{ name: "Tamsin Reed", romanceStage: "partner" }]);
  expect(card(game.world, s, "imogen_saltash")).not.toHaveProperty("regularCompany");
  const child = structuredClone(s);
  child.clock.year = clockYearOf(game.world, 1200);
  expect(card(game.world, child, "tamsin_reed")?.regularCompany).toEqual([{ name: "Finn Torran" }]);

  s.offscreen!.npcBonds["finn_torran|tamsin_reed"]!.romance = {
    stage: "interested", attraction: 49, since: 0, lastWeek: -1,
  };

  let dream = "";
  let narration = "";
  const memory = new Memory(":memory:");
  const chat = new Chat(game, s, async (req) => {
    if (req.tool.name === "parse") return { intent: { kind: "rest" } };
    if (req.tool.name === "narrate") narration = req.data;
    if (req.tool.name === "dream") dream = req.data;
    return fake(req);
  }, memory, key);
  const reply = await chat.turn("Rest", s.revision);
  expect(reply.result.events.some((event) => event.type === "npc.social_time")).toBe(true);
  expect(reply.result.events.some((event) => event.type === "npc.romance_changed" && event.payload.stage === "courting")).toBe(true);
  expect(narration).not.toBe("");
  expect(narration).not.toMatch(/npc\.social_time|npc\.romance_changed/);
  await chat.close();
  expect(dream).not.toBe("");
  expect(dream).not.toMatch(/npc\.social_time|npc\.romance_changed/);
  memory.dispose();
});

it("grounds survey questions in public events and keeps the decision open", async () => {
  const s = start();
  const survey = s.schedule.find(e => e.id === "south_road_1200")!;
  s.clock = { ...survey.at };
  s.pending = survey.id;
  s.player.flags.push("stones_repaired", "saltash_debt", "bell_disclosed");
  const prompts: string[] = [];
  const reply = await play(game, s, { text: "What did Bryn find?", revision: s.revision }, async r => {
    prompts.push(r.data);
    return r.tool.name === "parse" ? { intent: { kind: "free" } } : fake(r);
  });
  expect(prompts).toHaveLength(3);
  for (const prompt of prompts) {
    expect(prompt).toContain("repair record");
    expect(prompt).toContain("creditor");
    expect(prompt).not.toContain("bell_disclosed");
  }
  expect(reply.result.state.pending).toBe(survey.id);
  expect(reply.suggestions).toContainEqual({ kind: "attend", choice: "build_bridge" });
});

it("uses remembered Physics as a hint and narrates a field action without resolving the survey", async () => {
  const s = newGameFromWorld(game, { seed: 7 });
  s.pending = "south_road_1200";
  s.clock = { ...s.schedule.find(e => e.id === s.pending)!.at };
  const requests: string[] = [];
  const reply = await play(game, s, { text: "Rig the rope high.", revision: 0 }, async r => {
    requests.push(r.data);
    return r.tool.name === "parse" ? { intent: { kind: "attend", choice: "rig_line" } } : fake(r);
  });
  expect(requests[0]).toContain("The Physics you remember");
  expect(requests[1]).toContain("A line spans the ford");
  expect(requests[1]).not.toContain("resolvedScene");
  expect(reply.suggestions).not.toContainEqual({ kind: "attend", choice: "rig_line" });
  expect(reply.suggestions).toContainEqual({ kind: "attend", choice: "float_doses" });
});

it("routes an improvised use of a trained craft through the engine and never accepts a narrated result", async () => {
  const s = start();
  s.pending = "south_road_1200";
  s.clock = {...s.schedule.find(e => e.id === s.pending)!.at};
  const pathId = "everyday_weaving";
  s.player.paths[pathId] = { ...s.player.paths.speech!, pathId, tier: 4 };
  const requests: string[] = [];
  const reply = await play(game, s, {text:"I weave a sling to send the case across in one throw.",revision:0}, async r => {
    requests.push(r.data);
    return r.tool.name === "parse" ? {intent:{kind:"attempt",target:"rush_doses",pathId, effect:"graduated"}} : fake(r);
  });
  expect(requests[0]).toContain("everyday_weaving");
  expect(requests[1]).toContain("field_attempt");
  expect(reply.result.state.pending).toBe(s.pending);
  expect(reply.result.state.player.flags).not.toContain("graduated");
  expect(reply.suggestions.some(i => i.kind === "attempt")).toBe(false);
});

it("keeps a named project across turns and exposes the newly available approach", async () => {
  const s = start();
  s.pending = "south_road_1200";
  s.clock = {...s.schedule.find(e => e.id === s.pending)!.at};
  s.player.age = 16;
  const intent = {kind:"improvise", purpose:"tool", pathId:"speech", title:"signal cards"};
  const create: Model = async r => r.tool.name === "parse" ? {intent} : fake(r);
  const unnamed = await play(game, s, {text:"I look at the ford.",revision:0}, create);
  expect(unnamed.prose).toMatch(/short name/);
  expect(unnamed.result.state).toEqual(s);
  const built = await play(game, s, {text:"I draw signal cards to coordinate the two banks.",revision:0}, create);
  expect(built.creations[0]?.title).toBe("signal cards");
  const use = {kind:"attempt", target:"rush_doses", pathId:"speech", workId:"work_0"};
  expect(built.suggestions).toContainEqual(use);
  const prompts: string[] = [];
  const second = await play(game, built.result.state, {text:"Use the signal cards to send the doses.",revision:1}, async r => {
    prompts.push(r.data);
    return r.tool.name === "parse" ? {intent:use} : fake(r);
  });
  expect(prompts[0]).toContain("work_0");
  expect(prompts[1]).toContain("usedPreparation");
  expect(second.creations).toEqual([]);
  expect(second.result.state.pending).toBe(s.pending);
});

it("persists a campaign and its memories together across restarts and model changes", async () => {
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "airpg-save-"));
  try {
    const path = join(dir, "campaign.sqlite");
    let memory = new Memory(path);
    memory.createSave(key, start());
    const first = new Chat(game, start(), fake, memory, key, { durable: true });
    await first.turn(text, 0);
    await first.close();
    const saved = first.state;
    memory.dispose();

    memory = new Memory(path);
    expect(memory.loadSave(key)).toEqual(saved);
    expect(memory.recall(key, saved, "Bryn").snippets).toEqual(["Bryn visited"]);
    let called = false;
    const nextModel: Model = async request => { called = true; return fake(request); };
    const second = new Chat(game, memory.loadSave(key)!, nextModel, memory, { ...key, session: "next" }, { durable: true });
    await second.turn(text, saved.revision);
    expect(called).toBe(true);
    expect(memory.loadSave(key)).toEqual(second.state);
    expect(() => memory.archive(key, { revision: 1, slot: 1, player: text, prose: "stale", events: [] }, saved)).toThrow(/changed/);
    expect(memory.loadSave(key)).toEqual(second.state);
    memory.dispose();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
