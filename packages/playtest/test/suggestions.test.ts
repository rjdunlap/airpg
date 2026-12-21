import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld } from "@airpg/engine";
import { describeSuggestion } from "../src/suggestions.js";

it("describes legal suggestions using readable choices and character names", () => {
  const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
  const state = newGameFromWorld(game, { seed: 7 });
  expect(describeSuggestion({ kind: "rest" }, game, state)).toBe("Rest");
  expect(describeSuggestion({ kind: "attend", choice: "tell_ilse" }, game, state)).toBe("Tell ilse");
  expect(describeSuggestion({ kind: "visit", npcId: "bryn_fenwick", action: "talk" }, game, state)).toBe("Talk to Bryn Fenwick");
  expect(describeSuggestion({ kind: "choose_class", classId: "class_marchguard" }, game, state)).toBe("Choose the Marchguard class");
});

it("never names people the player hasn't met, and uses the player's family name", () => {
  const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
  const state = newGameFromWorld(game, { seed: 7, name: "Wren Ashby" });
  expect(describeSuggestion({ kind: "visit", npcId: "hesper_fenwick", action: "talk" }, game, state)).toBe("Talk to Hesper Ashby");
  expect(describeSuggestion({ kind: "visit", npcId: "oswin_fenwick", action: "talk" }, game, state)).toBeUndefined();
  expect(describeSuggestion({ kind: "visit", npcId: "maren_wick", action: "talk" }, game, state)).toBeUndefined();
});
