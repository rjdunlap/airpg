import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld } from "@airpg/engine";
import { progressNotes, statusCard, statusText } from "../src/status.js";

it("builds a readable status sheet that only names people the player has met", () => {
  const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
  const state = newGameFromWorld(game, { seed: 7, name: "Wren Ashby" });
  const card = statusCard(game, state);
  expect(card.name).toBe("Wren Ashby");
  expect(card.attributes.map(a => a.label)).toEqual(["Body", "Mana", "Mind", "Spirit", "Presence"]);
  expect(card.attributes.every(a => /^(S|F|[A-E][+-]?)$/.test(a.grade))).toBe(true);
  const names = card.people.map(p => p.name).join(" ");
  expect(names).toContain("Hesper Ashby");
  expect(names).not.toMatch(/Fenwick|Maren|Oswin/);
});

// Robert: the card listed Mam as "familiar" and Bryn as "stranger".
it("shows family by who they are to you, and they start as close family in the engine", () => {
  const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
  const state = newGameFromWorld(game, { seed: 7, name: "Robert Dunlap" });
  expect(statusCard(game, state).people.map(p => `${p.name}: ${p.attitude}`)).toEqual(["Hesper Dunlap: your mother", "Bryn Dunlap: your older sister"]);
  expect(state.bonds.bryn_fenwick!.stage).toBe("close_friend");
  expect(state.bonds.bryn_fenwick!.axes.affection).toBeGreaterThanOrEqual(70);
});

// Robert: a turn that makes progress on a path should say so, from the engine's numbers.
it("writes progress notes from the engine's before and after state", () => {
  const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
  const s = newGameFromWorld(game, { seed: 7, name: "Robert" });
  const footing = s.player.paths.footing = { pathId: "footing", steps: 10, tier: 1, status: "active" as const };
  const before = statusCard(game, s);
  expect(progressNotes(before, statusCard(game, s))).toEqual([]);
  footing.steps += 2;
  s.player.stats.body += 1;
  s.player.achievements.push(game.content.achievements[0]!.id);
  const notes = progressNotes(before, statusCard(game, s));
  expect(notes[0]).toMatch(/^Walking \+2 steps \(\d+ total\)$/);
  expect(notes).toContain(`Body +1 (${s.player.stats.body}/100)`);
  // The Mark's own description is shown, not just its name.
  expect(notes).toContain(`Mark earned: ${game.content.achievements[0]!.name}. ${game.content.achievements[0]!.text}`);
});

// Robert: no daily training count; show how worn out the player is instead.
it("shows exhaustion by kind, and what an injury hurt", () => {
  const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
  const s = newGameFromWorld(game, { seed: 7, name: "Robert" });
  expect(statusCard(game, s).exhaustion.map(e => e.label)).toEqual(["Physical exhaustion", "Mental exhaustion"]);
  s.player.needs = { hunger: 0, physical: 82, mental: 40, aether: 5 };
  s.player.injuredSlots = 2;
  s.player.injury = "mental";
  const card = statusCard(game, s);
  expect(card.exhaustion.map(e => e.text)).toEqual(["Exhausted (82/100), pushing on risks injury", "Tired (40/100)", "Rested (5/100)"]);
  expect(card.health).toMatch(/Burned out/);
});

// Robert: the old-life block repeated the setup answers, so it's gone. The subjects it gave still show.
it("groups skills as active, dormant and completed, and leaves the old life off the card", () => {
  const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
  const s = newGameFromWorld(game, { seed: 7, name: "Robert", oldLanguage: "English" });
  s.player.paths = {
    numeracy: { pathId: "numeracy", steps: 10000, tier: 10, status: "dormant" },
    footing: { pathId: "footing", steps: 25, tier: 1, status: "dormant" },
    letters: { pathId: "letters", steps: 0, tier: 0, status: "active" },
  };
  const card = statusCard(game, s);
  expect(card.paths.map(p => p.group)).toEqual(["active", "dormant", "completed"]);
  expect(card.paths[1]!.progress).toMatch(/^Tier 1 of \d+ · 25 steps$/);
  expect(card.paths[2]).toMatchObject({ name: "Arithmetic", progress: "Complete" });
  expect(JSON.stringify(card)).not.toMatch(/English/);
  const text = statusText(card);
  expect(text).toMatch(/Active skills:[\s\S]*Dormant skills:[\s\S]*Completed skills:\n {2}Arithmetic/);
});

it("copes with no skills at all", () => {
  const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
  const s = newGameFromWorld(game, { seed: 7, name: "Robert" });
  s.player.paths = {};
  expect(statusCard(game, s).paths).toEqual([]);
  expect(statusText(statusCard(game, s))).not.toMatch(/skills:/);
});
