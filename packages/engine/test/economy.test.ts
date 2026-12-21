import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import {
  affinitySlots,
  compileWorld,
  factionWindow,
  newGameFromWorld,
  resolve,
  tierThreshold,
  type GameState,
} from "../src/index.js";
const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
function start(seed = 11) {
  const s = newGameFromWorld(game, { seed });
  s.schedule = [];
  s.clock.year = s.player.bornYear! + 15;
  s.player.paths.letters = { pathId: "letters", tier: 5, steps: 250, status: "dormant" };
  s.player.paths.numeracy = { pathId: "numeracy", tier: 3, steps: 50, status: "active" };
  return s;
}
const go = (s: GameState, intent: unknown) => resolve(s, intent, game.content);
it("pays separately limited coins and Merits, never converting either balance", () => {
  let s = start();
  s = go(s, { kind: "work", taskId: "task_mill", amount: 10000 }).state;
  expect(s.player.economy).toMatchObject({ coins: 2, merits: 0 });
  expect(go(s, { kind: "work", taskId: "task_mill" }).refusal).toBeTruthy();
  expect(go(s, { kind: "buy", itemId: "item_windglass" }).refusal).toBeTruthy();
  s.player.flags.push("enrolled");
  s = go(s, { kind: "merit_service", taskId: "task_library", amount: 10000 }).state;
  expect(s.player.economy).toMatchObject({ coins: 2, merits: 8 });
  expect(go(s, { kind: "merit_service", taskId: "task_library" }).refusal).toBeTruthy();
  expect(go(s, { kind: "work", taskId: "task_mill" }).refusal).toBeTruthy();
  s.player.economy!.coins = 1000;
  expect(go(s, { kind: "buy", itemId: "item_windglass", currency: "coins", price: 0 }).refusal).toBeTruthy();
  s.player.economy!.merits = 100;
  const bought = go(s, { kind: "buy", itemId: "item_windglass", price: 0, quantity: 99 }).state;
  expect(bought.player.economy).toMatchObject({ merits: 0, coins: 1000, items: { item_windglass: 1 } });
});
it("exam rewards require an actual first pass and repeat assessments do not pay twice", () => {
  let s = start();
  s.player.flags.push("enrolled");
  s.player.stats.body = 100;
  const event = {
    id: "exam",
    name: "Exam",
    at: s.clock,
    blocking: true,
    exam: { examId: "blade_midterm", stat: "body" as const, dc: 1 },
  };
  s.schedule = [event];
  s.pending = event.id;
  s = go(s, { kind: "attend" }).state;
  expect(s.player.economy?.merits).toBe(12);
  s.pending = "retake";
  s.schedule = [{ ...event, id: "retake", at: s.clock }];
  expect(go(s, { kind: "attend" }).state.player.economy?.merits).toBe(12);
});
it("charges faction-sensitive prices only for witnessed standing, and weekly recalculation preserves it", () => {
  let s = start();
  const ev = game.world.events.find((e) => e.id === "fees_1197")!;
  s.clock = { ...ev.at };
  s.schedule = [ev];
  s.pending = ev.id;
  s = go(s, { kind: "attend", choice: "testify_fees" }).state;
  const row = factionWindow(game.world, s).find((f) => f.id === "house_aubrecht")!;
  expect(row.standing).toBeLessThanOrEqual(-15);
  expect(row.reasons[0]?.label).toMatch(/testified/i);
  s.player.economy = { coins: 20, merits: 0, items: {} };
  expect(go(s, { kind: "buy", itemId: "item_silverleaf" }).state.player.economy?.coins).toBe(12);
  const next = go(s, { kind: "routine", weeks: 1, week: ["rest"] }).state;
  expect(next.offscreen?.standingHistory?.house_aubrecht).toHaveLength(1);
  expect(next.offscreen?.factions.house_aubrecht?.standing).toBeLessThan(0);
});
it("requires ingredients, elixir, evening, and a free affinity slot; never rewards a failed rite", () => {
  const s = start();
  s.player.flags.push("enrolled");
  s.player.stats.spirit = 100;
  expect(go(s, { kind: "brew_elixir", recipeId: "rite_gale" }).refusal).toBeTruthy();
  s.player.economy = { coins: 0, merits: 0, items: { item_windglass: 1, item_silverleaf: 1 } };
  let r = go(s, { kind: "brew_elixir", recipeId: "rite_gale" });
  expect(r.state.player.economy?.items).toMatchObject({ item_windglass: 0, item_silverleaf: 0, elixir_rite_gale: 1 });
  expect(go(r.state, { kind: "perform_ritual", recipeId: "rite_gale" }).refusal).toBeTruthy();
  r = go(r.state, { kind: "rest" });
  const acquired = go(r.state, { kind: "perform_ritual", recipeId: "rite_gale", grade: 4 }).state;
  expect(acquired.player.affinities).toEqual({ aff_gale: 1 });
  expect(acquired.player.economy?.items.elixir_rite_gale).toBe(0);
  acquired.player.economy!.items.elixir_rite_tide = 1;
  acquired.clock.slot = 2;
  expect(go(acquired, { kind: "perform_ritual", recipeId: "rite_tide" }).refusal).toBeTruthy();
  let failed = false;
  for (let seed = 1; seed < 30; seed++) {
    const f = start(seed);
    f.player.flags.push("enrolled");
    f.player.stats.spirit = 0;
    f.clock.slot = 2;
    f.player.economy = { coins: 0, merits: 0, items: { elixir_rite_gale: 1 } };
    const attempt = go(f, { kind: "perform_ritual", recipeId: "rite_gale" });
    if (attempt.events.some((e) => e.type === "ritual_injury")) {
      expect(attempt.state.player.affinities).toBeUndefined();
      expect(attempt.state.player.economy?.items.elixir_rite_gale).toBe(0);
      expect(attempt.state.player.injuredSlots).toBe(3);
      failed = true;
      break;
    }
  }
  expect(failed).toBe(true);
});
it("advances inherited Paths only through active successive rites and merges affinities without adding slots", () => {
  let s = start();
  s.player.flags.push("enrolled");
  s.clock.slot = 2;
  s.player.stats.spirit = 100;
  const id = "lineage_saltash";
  s.player.paths[id] = { pathId: id, tier: 1, steps: 10, status: "dormant" };
  s.player.economy = { coins: 0, merits: 0, items: { elixir_rite_saltash_2: 1, elixir_rite_tempest: 1 } };
  const rite = { kind: "perform_ritual", recipeId: "rite_saltash_2" };
  expect(go(s, rite).refusal).toBeTruthy();
  s.player.paths[id]!.status = "active";
  expect(go(s, { kind: "breakthrough", pathId: id }).refusal).toBeTruthy();
  s = go(s, rite).state;
  expect(s.player.paths[id]).toMatchObject({ tier: 2, steps: 100 });
  expect(affinitySlots(s.player)).toBe(2);
  s.player.affinities = { aff_gale: 3, aff_tide: 2 };
  s.clock.slot = 2;
  s = go(s, { kind: "perform_ritual", recipeId: "rite_tempest" }).state;
  expect(s.player.affinities).toEqual({ aff_tempest: 2 });
  expect(s.player.economy?.items.elixir_rite_tempest).toBe(0);
  expect(go(s, rite).refusal).toBeTruthy();
});
it("rejects malformed goods, unknown ingredients and forged lineage recipes", () => {
  const raw = structuredClone(game.world.raw);
  const economy = raw.academy.economy as Record<string, unknown>;
  (economy.goods as unknown[]).push({ id: "item_bad", name: "bad", currency: "merits", price: -10 });
  (raw.paths.rituals as unknown[]).push({
    id: "rite_bad",
    name: "bad",
    kind: "lineage",
    target: "blade",
    from: 1,
    ingredients: { item_fake: 1 },
    dc: 1,
  });
  expect(compileWorld(raw).errors).toEqual(
    expect.arrayContaining(["Invalid trade good item_bad", "Invalid ritual rite_bad"]),
  );
});

it("matching affinity reduces the real cost of a learned spell while an unrelated affinity does not", () => {
  const s = start();
  s.player.magic = {
    capacity: 12,
    remaining: 12,
    channels: 4,
    spells: { spell_lantern: { study: 3, familiarity: 0 } },
  };
  const ordinary = go(s, { kind: "cast_spell", spellId: "spell_lantern" });
  const glow = structuredClone(s);
  glow.player.affinities = { aff_glow: 3 };
  const matched = go(glow, { kind: "cast_spell", spellId: "spell_lantern" });
  expect(matched.events.find((e) => e.type === "spell_cast")?.payload.cost).toBe(1);
  expect(ordinary.events.find((e) => e.type === "spell_cast")?.payload.cost).toBe(3);
  const unrelated = structuredClone(s);
  unrelated.player.affinities = { aff_gale: 3 };
  expect(
    go(unrelated, { kind: "cast_spell", spellId: "spell_lantern" }).events.find((e) => e.type === "spell_cast")?.payload
      .cost,
  ).toBe(3);
});
