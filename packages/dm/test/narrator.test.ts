import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld } from "@airpg/engine";
import { cleanProse, missesNow, NARRATOR_RULES, play, styleNotes, type Model, type Request } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const turn = (prose: string) => JSON.stringify({ player: "x", prose });

// Robert's playtest showed "He stepped *over* you." with the asterisks.
it("takes Markdown emphasis out of the prose, and leaves everything else", () => {
  expect(cleanProse('"He stepped *over* you." "**Ten**," she calls. "Mam. *Mam.*"')).toBe('"He stepped over you." "Ten," she calls. "Mam. Mam."');
  expect(cleanProse("The word is _broth_, she says.")).toBe("The word is broth, she says.");
  expect(cleanProse("Two * three, and a snake_case_word")).toBe("Two * three, and a snake_case_word");
  // While streaming, an unfinished mark waits for its partner.
  expect(cleanProse("He stepped *ov")).toBe("He stepped *ov");
});

it("spots the habits from the playtests", () => {
  for (const line of ["Mam looks at you a little longer than the talk needs.", "They stay on the pin longer than the pin needs.", "She watches you a moment longer."])
    expect(styleNotes([turn(line)]).join(" "), line).toMatch(/longer than needed/);
  expect(styleNotes([turn("You ask Bryn who the man was, and she stares.")]).join(" ")).toMatch(/repeating what the player said/);
  expect(styleNotes([turn("word ".repeat(200))]).join(" ")).toMatch(/200 words/);
  expect(styleNotes([turn("It opens like a door, as if it knew.")]).join(" ")).toMatch(/comparisons/);
  expect(styleNotes([turn("The ladder is longer than the wall. You climb down and Bryn hands you a bowl.")])).toEqual([]);
  expect(styleNotes(undefined)).toEqual([]);
  expect(styleNotes(["not json"])).toEqual([]);
});

it("tells the narrator about recent slips without an extra model call", async () => {
  const seen: Request[] = [];
  const model: Model = async (r) => {
    seen.push(r);
    if (r.tool.name === "parse") return { intent: { kind: "free", description: "look", minutes: 5 } };
    return r.tool.name === "check" ? { consistent: true } : { prose: "Bryn hands you a bowl.", continuity: [], ideas: [] };
  };
  const s = newGameFromWorld(game, { seed: 7 });
  await play(game, s, { text: "I look around", revision: 0, recall: { recent: [turn("She waits a long moment.")] } }, model);
  expect(seen.map((r) => r.tool.name)).toEqual(["parse", "narrate", "check"]);
  const data = JSON.parse(seen[1]!.data);
  expect(data.core.style_notes.join(" ")).toMatch(/a long moment/);
  expect(JSON.parse(seen[2]!.data).core.style_notes).toBeUndefined();
  expect(seen[1]!.system).toContain(NARRATOR_RULES);
});

it("brings back what the player misses only now and then", () => {
  const s = newGameFromWorld(game, { seed: 7, misses: "  my gran's\n kitchen " });
  expect(s.player.misses).toBe("my gran's kitchen");
  const later = (day: number, week = 1) => ({ ...s, clock: { ...s.clock, week, day } });
  expect(missesNow(s, later(1), false)).toBe(false);
  expect(missesNow(later(6, 3), later(0, 4), false)).toBe(true);
  expect(missesNow(later(0, 4), later(1, 4), false)).toBe(false);
  expect(missesNow(newGameFromWorld(game, { seed: 7 }), later(0, 4), false)).toBe(true);
  expect(missesNow(s, newGameFromWorld(game, { seed: 7 }), true)).toBe(false);
  expect(() => newGameFromWorld(game, { seed: 7, misses: "x".repeat(101) })).toThrow(/100 characters/);
});
