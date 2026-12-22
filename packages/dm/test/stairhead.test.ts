import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { loadWorldById } from "@airpg/engine/load";
import { narration, NARRATOR_RULES, narratorRules } from "../src/narrator.js";

const load = (id: string) => loadWorldById(fileURLToPath(new URL("../../../content", import.meta.url)), id).world;

it("narrates Stairhead as a comedy, with none of the Bellreach's names", () => {
  const rules = narratorRules(narration(load("stairhead")));
  expect(rules).toContain("# Comedy");
  expect(rules).toMatch(/never children/);
  expect(rules).not.toMatch(/Pudding|Bryn|Ringing Day|bell-keeper|the Keeper/);
});

it("leaves the Bellreach's narrator as it was", () => {
  expect(narratorRules(narration(load("bellreach")))).toBe(NARRATOR_RULES);
  expect(NARRATOR_RULES).not.toContain("# Comedy");
});
