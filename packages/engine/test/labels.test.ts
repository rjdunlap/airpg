import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { attendLabel, beatOptions, CHOICE_LABELS, choiceLabel, labelledIntent, newGameFromWorld, resolve } from "../src/index.js";
import { choices } from "../src/decisions.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));

it("has written button text for every authored choice", () => {
  for (const [event, ids] of Object.entries(choices)) {
    for (const id of ids) expect(CHOICE_LABELS[id], `${event}: ${id}`).toBeTruthy();
    expect(new Set(ids.map((id) => CHOICE_LABELS[id])).size, event).toBe(ids.length);
  }
});

it("maps every button back to its choice through a whole campaign", () => {
  let s = newGameFromWorld(game, { seed: 7, name: "Wren", knack: "maker" });
  const seen = new Set<string>();
  for (let n = 0; n < 400 && !s.player.flags.includes("graduated"); n++) {
    const event = s.schedule.find((e) => e.id === s.pending);
    if (event) {
      const ids = beatOptions(s, event);
      for (const id of ids) expect(labelledIntent(s, choiceLabel(s, id)), `${event.id}: ${id}`).toEqual({ kind: "attend", choice: id });
      if (!ids.length) {
        expect(attendLabel(event.id), event.id).not.toBe("See it through");
        expect(labelledIntent(s, attendLabel(event.id))).toEqual({ kind: "attend" });
      }
      expect(labelledIntent(s, "I ask what this is about")).toBeUndefined();
      seen.add(event.id);
    }
    s = resolve(s, s.pending ? { kind: "attend" } : { kind: "routine", week: ["rest"], weeks: 12 }, game.content).state;
  }
  expect(seen.size).toBeGreaterThan(20);
});

it("names the sponsor who is actually offering", () => {
  const s = newGameFromWorld(game, { seed: 7 });
  expect(choiceLabel(s, "house_sponsor")).toMatch(/Aubrecht/);
  s.player.flags.push("mill_wages");
  expect(choiceLabel(s, "house_sponsor")).toMatch(/Saltash/);
});
