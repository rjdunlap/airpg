import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld, personalizeWorld, type GameState } from "@airpg/engine";
import { play, publicFacts, setting, type Model, type Request } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const start = () => newGameFromWorld(game, { seed: 7, name: "Ash" });
const ask = (text: string, s: GameState = start(), at = {}) => JSON.stringify(setting(game.world, s, text, at));

async function turn(text: string, s: GameState, intent: object) {
  const seen: Record<string, Request> = {};
  const model: Model = async (r) => {
    seen[r.tool.name] = r;
    if (r.tool.name === "parse") return { intent };
    if (r.tool.name === "check") return { consistent: true };
    return { prose: "Bryn shrugs.", continuity: [], ideas: [] };
  };
  const reply = await play(game, s, { text, revision: s.revision }, model);
  return { reply, seen, data: seen.narrate && JSON.parse(seen.narrate.data) };
}

it("tells the narrator where the player is and what answers the question", async () => {
  const { data, seen } = await turn("What is south of the village?", start(), { kind: "free", minutes: 10 });
  expect(data.world.here.map((p: { name: string }) => p.name)).toEqual(["The Fenwick house", "Lowbell", "The Southern March"]);
  expect(data.world.locals_know.join(" ")).toMatch(/hollowkin/);
  expect(data.world.locals_know[0]).toMatch(/^Ringing Day is today/);
  expect(seen.narrate!.system).toMatch(/enters the story only when someone present says it/);
  expect(JSON.parse(seen.check!.data).world).toEqual(data.world);
});

it("keeps the facts out of out-of-character answers", async () => {
  const { data } = await turn("ooc: what is the Hollow?", start(), { kind: "ooc" });
  expect(data.world).toBeUndefined();
});

it("says when Thornwall is on holiday, to its students only", () => {
  const s = start();
  s.clock.week = 13;
  expect(ask("hello", s)).not.toMatch(/Classes are over/);
  s.player.flags.push("enrolled");
  expect(ask("hello", s)).toMatch(/Classes are over/);
  s.clock.week = 12;
  expect(ask("hello", s)).not.toMatch(/Classes are over/);
});

it("follows a visit, a scene and enrolment", () => {
  const s = start();
  s.clock.day = 2;
  expect(setting(game.world, s, "hello").here[0]!.name).toBe("Lowbell");
  expect(setting(game.world, s, "hello", { npcId: "oswin_fenwick" }).here[0]!.name).toBe("The bell tower");
  expect(setting(game.world, s, "hello", { eventId: "spring_census_1188" }).here[0]!.name).toBe("The Lamp shrine");
  s.player.flags.push("enrolled");
  expect(setting(game.world, s, "hello").here[0]!.name).toBe("Thornwall Academy");
});

// Every fact the narrator could ever be handed, in the first and last years of the game.
it("never supplies a secret, a private note, a hidden faction or a future event", () => {
  const raw = game.world.raw as unknown as Record<string, Record<string, Record<string, unknown>[]>>;
  const secrets = [
    ...raw.history!.timeline!.filter((h) => h.known_by !== "public").map((h) => h.text),
    ...raw.history!.future!.map((h) => h.text),
    ...raw.factions!.factions!.flatMap((f) => [f.private, f.method, f.offer, f.veto, f.goal, ...(f.hidden ? [f.name, f.public] : [])]),
    ...raw.geography!.locations!.map((l) => l.private),
    ...raw.fronts!.fronts!.flatMap((f) => (f.portents as Record<string, unknown>[]).map((p) => p.text)),
  ].filter((t): t is string => typeof t === "string").map((t) => t.trim().replace(/\s+/g, " "));
  expect(secrets.length).toBeGreaterThan(40);
  for (const year of [1188, 1201]) {
    const all = publicFacts(game.world, year).map((f) => f.text).join("\n");
    for (const secret of secrets) expect(all).not.toContain(secret);
    expect(all).not.toMatch(/Last Court|cloister|keystone|Listener|The player/);
  }
  expect(publicFacts(game.world, 1177).map((f) => f.text).join()).not.toContain("Weeping Abbess");
});

it("does not name people the player hasn't met", () => {
  const s = start();
  expect(ask("Why did the boundary stones flicker?", s)).toMatch(/flicker/);
  expect(ask("Why did the boundary stones flicker?", s)).not.toMatch(/Ilse/);
  s.known!.push("sister_ilse");
  expect(ask("Why did the boundary stones flicker?", s)).toMatch(/Ilse/);
});

it("uses the player's family name and stays small", () => {
  const mine = personalizeWorld(game, { name: "Ash", familyName: "Ashby" });
  const found = JSON.stringify(setting(mine.world, start(), "grey winter hollow bell thornwall king lampfaith tally wardens"));
  expect(found).not.toMatch(/Fenwick/);
  expect(found.length).toBeLessThan(4500);
});

it("passes village news to the narrator once", async () => {
  const s = start();
  s.offscreen!.rumors = [{ text: "The king is ill.", at: 0 }];
  const first = await turn("Look around", s, { kind: "free", minutes: 10 });
  expect(JSON.stringify(first.data.core.outcome)).toContain("The king is ill.");
  const second = await turn("Look around", first.reply.result.state, { kind: "free", minutes: 10 });
  expect(JSON.stringify(second.data.core.outcome)).not.toContain("The king is ill.");
});
