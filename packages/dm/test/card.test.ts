import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld, STAGES, type GameState } from "@airpg/engine";
import { card } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const { world } = game;
const at = (year: number): GameState => {
  const s = newGameFromWorld(game, { seed: 7 });
  s.clock.year = year;
  if (year >= 12) s.player.flags.push("enrolled");
  return s;
};
const bond = (s: GameState, id: string, stage: (typeof STAGES)[number]) => {
  s.bonds[id] = { ...structuredClone(s.bonds.hesper_fenwick!), stage, family: undefined, deeds: [] };
};

it("tells the narrator who someone is at the age they are now", () => {
  const child = card(world, at(1), "tamsin_reed")!;
  expect(child).toMatchObject({ age: 5, role: "The miller's middle daughter, a year older than you" });
  expect(child.childhood).toMatch(/five-year-old/);
  expect(child.private.need).toMatch(/mill owes rent/);
  const student = card(world, at(12), "tamsin_reed")!;
  expect(student.age).toBe(16);
  expect(student).not.toHaveProperty("childhood");
  expect(student.private.need).toMatch(/Theory grades/);
  expect(student.private.boundaries[0]).toMatch(/Never accepts money/);
  expect(card(world, at(1), "hesper_fenwick")!.role).toBe("Your mother");
});

it("lets a need come up once you're acquainted, and drops it once you've helped", () => {
  const s = at(1);
  expect(card(world, s, "tamsin_reed")!.private.mayAskForHelp).toBe(false);
  bond(s, "tamsin_reed", "acquaintance");
  expect(card(world, s, "tamsin_reed")!.private.mayAskForHelp).toBe(true);
  s.bonds.tamsin_reed!.deeds.push("mill_debt");
  expect(card(world, s, "tamsin_reed")!.private).not.toHaveProperty("need");
});

it("names ties only to people who are here or whom the player knows", () => {
  const s = at(12);
  s.known = ["tamsin_reed"];
  const names = (present: string[]) => card(world, s, "tamsin_reed", present)!.private.ties.map((t) => t.name);
  expect(names([])).not.toContain("Corisande Aubrecht");
  expect(names(["corisande_aubrecht"])).toContain("Corisande Aubrecht");
  const tie = card(world, s, "tamsin_reed", ["corisande_aubrecht"])!.private.ties.find((t) => t.name === "Corisande Aubrecht");
  expect(tie).toMatchObject({ kind: "rival", here: true });
});

it("keeps fears and ties that give a secret away until the friendship has earned it", () => {
  const s = at(12);
  const seen = () => JSON.stringify(card(world, s, "corisande_aubrecht", ["imogen_saltash"]));
  bond(s, "corisande_aubrecht", "friend");
  expect(seen()).toContain("Being ordinary");
  expect(seen()).not.toMatch(/debt/i);
  bond(s, "corisande_aubrecht", "close_friend");
  expect(seen()).toMatch(/debt becoming public/);
  // Family start close, so their secrets never open from the starting stage.
  expect(JSON.stringify(card(world, at(1), "oswin_fenwick", ["sister_ilse"]))).not.toMatch(/Church|knew/);
  for (const id of Object.keys(world.npcs)) {
    const secrets = (world.npcs[id]!.secrets ?? []) as { text: string }[];
    for (const secret of secrets) expect(JSON.stringify(card(world, at(1), id, Object.keys(world.npcs)))).not.toContain(secret.text);
  }
});

it("keeps every scene's cast well inside the narrator's budget", () => {
  for (const event of world.events) {
    const s = at(event.at.year);
    const size = Buffer.byteLength(JSON.stringify(event.cast.map((id) => card(world, s, id, event.cast))));
    expect(size, event.id).toBeLessThan(14_000);
  }
});
