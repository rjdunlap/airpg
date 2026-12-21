import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld } from "@airpg/engine";
import { describeSuggestion, ideasFor } from "../src/suggestions.js";

it("describes legal suggestions using readable choices and character names", () => {
  const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
  const state = newGameFromWorld(game, { seed: 7 });
  expect(describeSuggestion({ kind: "rest" }, game, state)).toBe("Rest");
  expect(describeSuggestion({ kind: "attend", choice: "tell_ilse" }, game, state)).toBe("Tell ilse");
  expect(describeSuggestion({ kind: "visit", npcId: "bryn_fenwick", action: "talk" }, game, state)).toBe("Talk to Bryn");
  expect(describeSuggestion({ kind: "choose_class", classId: "class_marchguard" }, game, state)).toBe("Choose the Marchguard class");
});

it("never names people the player hasn't met, and uses the player's family name", () => {
  const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
  const state = newGameFromWorld(game, { seed: 7, name: "Wren Ashby" });
  expect(describeSuggestion({ kind: "visit", npcId: "hesper_fenwick", action: "talk" }, game, state)).toBe("Talk to Mam");
  expect(describeSuggestion({ kind: "visit", npcId: "oswin_fenwick", action: "talk" }, game, state)).toBeUndefined();
  expect(describeSuggestion({ kind: "visit", npcId: "maren_wick", action: "talk" }, game, state)).toBeUndefined();
});

it("names people the way the child would", async () => {
  const { callName } = await import("../src/suggestions.js");
  expect(callName("oswin_fenwick", "Oswin Fenwick")).toBe("Da");
  expect(callName("tamsin_reed", "Tamsin Reed")).toBe("Tamsin");
  expect(callName("sister_ilse", "Sister Ilse Varrow")).toBe("Sister Ilse");
  expect(callName("instructor_varen", "Instructor Aldric Varen")).toBe("Instructor Varen");
});

// Robert: after "Broth first. Then a wash." the ideas were only Rest / Talk to Mam / Talk to Bryn.
it("uses the narrator's ideas for the moment, drops unmet names, and falls back to the engine's", () => {
  const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
  const s = newGameFromWorld(game, { seed: 7, name: "Robert" });
  const engine = [{ kind: "rest" }, { kind: "visit", npcId: "bryn_fenwick", action: "talk" }] as never[];
  const narrated = ["Follow Bryn down the ladder", "Ask what Ringing Day is", "Ask Mam about the wash", "Ask Tamsin to play"];
  expect(ideasFor(narrated, engine, game, s)).toEqual(["Follow Bryn down the ladder", "Ask what Ringing Day is", "Ask Mam about the wash"]);
  expect(ideasFor([], engine, game, s)).toEqual(["Rest", "Talk to Bryn"]);
});
