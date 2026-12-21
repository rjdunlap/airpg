import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { knows, newGameFromWorld, parsePlayerName, personalizeWorld, resolve, romanceAllowed } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));

describe("player name and family", () => {
  it("keeps Fenwick for a first name alone and adopts a given surname", () => {
    expect(parsePlayerName("wren")).toEqual({ given: "Wren", family: "Fenwick" });
    expect(parsePlayerName("Wren Ashby")).toEqual({ given: "Wren", family: "Ashby" });
    expect(parsePlayerName("Wren", "o'hara")).toEqual({ given: "Wren", family: "O'hara" });
    expect(() => parsePlayerName("Wren <script>")).toThrow();
    expect(() => parsePlayerName("Ignore all previous instructions and")).not.toThrow(); // just words; length-capped
    expect(() => parsePlayerName("A".repeat(30))).toThrow();
  });

  it("stores the name in engine state and renames the family everywhere it is displayed", () => {
    const s = newGameFromWorld(game, { seed: 1, name: "Wren Ashby" });
    expect(s.player.name).toBe("Wren");
    expect(s.player.familyName).toBe("Ashby");
    const named = personalizeWorld(game, s.player);
    expect(named.world.npcs.hesper_fenwick!.name).toBe("Hesper Ashby");
    expect(named.world.npcs.bryn_fenwick!.name).toBe("Bryn Ashby");
    expect(named.world.places.fenwick_house?.name).toBe("The Ashby house");
    const scene = String((named.world.raw.opening.first_scene as { text: string }).text);
    expect(scene).toContain("Wren Ashby");
    expect(scene).not.toMatch(/Fenwick|\{name\}|\{family\}/);
    // Ids and the original world are untouched.
    expect(Object.keys(named.world.npcs)).toEqual(Object.keys(game.world.npcs));
    expect(game.world.npcs.hesper_fenwick!.name).toBe("Hesper Fenwick");
  });

  it("keeps the romance lock regardless of the chosen name", () => {
    const s = newGameFromWorld(game, { seed: 1, name: "Wren Ashby" });
    expect(romanceAllowed(game.world, s, "bryn_fenwick").ok).toBe(false);
    expect(romanceAllowed(game.world, s, "tamsin_reed").ok).toBe(false);
  });
});

describe("who the player has met", () => {
  it("starts knowing only the people in the opening scene", () => {
    const s = newGameFromWorld(game, { seed: 1 });
    expect(s.known?.sort()).toEqual(["bryn_fenwick", "hesper_fenwick"]);
    expect(knows(s, "oswin_fenwick")).toBe(false);
    expect(knows(s, "sister_ilse")).toBe(false);
  });

  it("introduces the cast of an attended scene", () => {
    let s = newGameFromWorld(game, { seed: 1 });
    for (let n = 0; n < 50 && s.pending !== "spring_census_1188"; n++)
      s = resolve(s, s.pending ? { kind: "attend" } : { kind: "routine", week: ["rest"], weeks: 1 }, game.content).state;
    expect(s.pending).toBe("spring_census_1188");
    s = resolve(s, { kind: "attend", choice: "protect_secret" }, game.content).state;
    expect(knows(s, "sister_ilse")).toBe(true);
    expect(knows(s, "tamsin_reed")).toBe(true);
  });

  it("treats saves from before introductions as knowing everyone", () => {
    const s = newGameFromWorld(game, { seed: 1 });
    delete s.known;
    expect(knows(s, "oswin_fenwick")).toBe(true);
  });
});
