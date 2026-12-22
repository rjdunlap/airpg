import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { newGameFromWorld, resolve, compileWorld } from "../src/index.js";
import { gossip } from "../src/worldTick.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const start = () => {
  const s = newGameFromWorld(game, { seed: 7 });
  s.schedule = [];
  return s;
};
const rest = (s: ReturnType<typeof start>, weeks?: number) =>
  resolve(s, weeks ? { kind: "routine", weeks, week: ["rest"] } : { kind: "rest" }, game.content).state;

it("runs identical weekly projects manually and batched, pays costs and keeps private news out", () => {
  let s = start();
  for (let i = 0; i < 21; i++) s = rest(s);
  expect(s.offscreen).toEqual(rest(start(), 1).offscreen);
  expect(s.offscreen!.factions.crown!.funds).toBe(3);
  expect(s.log.at(-1)?.payload.actions).toContain("crown:harrowgate");
  s = rest(s, 11);
  expect(s.offscreen!.factions.crown!.completed).toBeGreaterThan(0);
  expect(s.offscreen!.factions.marchwardens!.standing).toBe(15);
  expect(s.log.some((e) => e.type === "faction_turn" && (e.payload.news as string[]).length)).toBe(true);
  expect(JSON.stringify(s.log)).not.toContain(game.world.projects.last_court!.news);
  expect(s.offscreen!.fronts.writ_of_merit).toBeUndefined();
});

it("separates detection from research and honors testimony at the repeal date", () => {
  const s = start();
  s.clock.year = 11;
  const result = rest(s, 1);
  expect(result.player.flags).toContain("writ_repealed");
  expect(result.offscreen!.fronts.unclosed_hour).toBe(2);
  s.player.flags.push("testified_fees", "bell_disclosed");
  const changed = rest(s, 1);
  expect(changed.player.flags).not.toContain("writ_repealed");
  expect(changed.offscreen!.fronts.unclosed_hour).toBe(3);
});

it("delivers a public fact to Maud in six slots and Lowbell six later, only once", () => {
  let s = start();
  gossip(s, "news");
  gossip(s, "news");
  for (let i = 1; i <= 12; i++) {
    s = rest(s);
    expect(s.offscreen!.knowledge.maud_tenney).toEqual(i < 6 ? undefined : ["news"]);
    expect(s.offscreen!.knowledge.lowbell).toEqual(i < 12 ? undefined : ["news"]);
  }
  expect(s.log.filter((e) => e.type === "heard")).toHaveLength(2);
});

it("rejects invalid targets and undated portents", () => {
  const raw = structuredClone(game.world.raw);
  raw.fronts.fronts = [{ id: "oops", portents: [{ text: "oops" }] }];
  raw.factions.factions = [{ id: "oops", stats: { force: 1, cunning: 1, wealth: 1 } }];
  const errors = compileWorld(raw).errors.join(" ");
  expect(errors).toMatch(/portent/);
  expect(errors).toMatch(/project/);
});

it("turns public portents into news two days later, told once, and keeps the rest hidden", () => {
  const s = start();
  s.clock.year = 4; // 1191: the king falls ill and sheep go missing
  let now = rest(s);
  const told = () => now.log.filter((e) => e.type === "village_news").map((e) => String(e.payload.text));
  expect(now.offscreen!.rumors!.map((r) => r.text).join()).toMatch(/king is ill/);
  expect(told()).toEqual([]);
  for (let i = 0; i < 12; i++) now = rest(now);
  expect(told()).toHaveLength(2);
  expect(told().join(" ")).toMatch(/king is ill.*sheep|sheep.*king is ill/i);
  expect(now.offscreen!.rumors).toEqual([]);
  expect(told().join(" ")).not.toMatch(/flicker/);
});

it("tells several items after a long stretch, and never marks a secret portent public", () => {
  const s = start();
  s.clock.year = 4;
  const after = rest(s, 2);
  expect(after.log.filter((e) => e.type === "village_news")).toHaveLength(2);
  const spoken = Object.values(game.world.portents).flat().map((p) => p.public ?? "").join(" ");
  expect(spoken).not.toMatch(/Choir|Court|Listener|Unmoored|echo/);
});
