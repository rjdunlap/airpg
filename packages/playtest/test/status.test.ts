import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld } from "@airpg/engine";
import { statusCard } from "../src/status.js";

it("builds a readable status sheet that only names people the player has met", () => {
  const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
  const state = newGameFromWorld(game, { seed: 7, name: "Wren Ashby", knack: "maker" });
  const card = statusCard(game, state);
  expect(card.name).toBe("Wren Ashby");
  expect(card.attributes.map(a => a.label)).toEqual(["Body", "Mana", "Mind", "Spirit", "Presence"]);
  expect(card.attributes.every(a => /^(S|F|[A-E][+-]?)$/.test(a.grade))).toBe(true);
  const names = card.people.map(p => p.name).join(" ");
  expect(names).toContain("Hesper Ashby");
  expect(names).not.toMatch(/Fenwick|Maren|Oswin/);
});
