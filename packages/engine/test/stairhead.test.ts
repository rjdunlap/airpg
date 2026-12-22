import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadWorldById, readWorldDir, WORLDS, worldOfSave } from "../src/load.js";
import { compileWorld, newGameFromWorld, beatOptions, personalizeWorld, resolve, romanceAllowed, type GameState } from "../src/index.js";

const contentDir = fileURLToPath(new URL("../../../content", import.meta.url));
const compiled = loadWorldById(contentDir, "stairhead");
const { world, content } = compiled;
const start = () => newGameFromWorld(compiled, { seed: 3, name: "Wren" });
const at = (id: string, flags: string[] = []): GameState => {
  const s = start();
  s.player.flags.push(...flags);
  s.pending = id;
  return s;
};

describe("Stairhead", () => {
  it("is the world a new game starts in, and saves remember their world", () => {
    expect(WORLDS[0].id).toBe("stairhead");
    expect(worldOfSave(start())).toBe("stairhead");
    expect(worldOfSave(newGameFromWorld(loadWorldById(contentDir, "bellreach"), { seed: 3, name: "Wren" }))).toBe("bellreach");
  });

  it("borrows no names from the Bellreach", () => {
    expect(JSON.stringify(readWorldDir(`${contentDir}/worlds/stairhead`)))
      .not.toMatch(/Bellreach|Lowbell|Thornwall|Fenwick|Hesper|Oswin|Bryn|Dask|Varen|Unmoored|Ringing Day|soul glass/);
  });

  it("renames the whole family when the player brings a surname", () => {
    const named = personalizeWorld(compiled, { name: "Wren", familyName: "Ashby" });
    expect(JSON.stringify(named.world.npcs)).not.toMatch(/Finch/);
    expect(named.world.npcs.nell_finch!.name).toBe("Nell Ashby");
  });

  it("never allows romance with family or staff", () => {
    const s = start();
    s.clock.year = 30; // everyone here is an adult by now, so age isn't what stops it
    for (const id of ["josie_finch", "martin_finch", "miss_thorn", "abel_dunn", "tom_latch", "ida_bright"]) {
      expect(world.npcs[id]!.romanceable, id).not.toBe(true);
      expect(romanceAllowed(world, s, id).ok, id).toBe(false);
    }
  });

  it("applies what a choice says it does, and later scenes remember it", () => {
    const beat = (id: string) => world.events.find((e) => e.id === id)!;
    const after = resolve(at("cellar_415"), { kind: "attend", choice: "look_behind_shelves" }, content);
    expect(after.refusal).toBeUndefined();
    expect(after.state.player.flags).toContain("found_crack");
    expect(JSON.stringify(after.state.bonds.josie_finch)).toContain("Our secret");
    expect(beatOptions(at("dark_shift_421"), beat("dark_shift_421"))).not.toContain("open_the_cellar");
    expect(beatOptions(at("dark_shift_421", ["found_crack"]), beat("dark_shift_421"))).toContain("open_the_cellar");
  });

  it("rejects a choice that waits on something nothing ever sets", () => {
    const raw = readWorldDir(`${contentDir}/worlds/stairhead`);
    const beats = (raw.opening as unknown as { beats: { choices: { needs?: string }[] }[] }).beats;
    beats[1]!.choices[1]!.needs = "no_such_flag";
    expect(compileWorld(raw).errors.join()).toMatch(/no_such_flag/);
  });
});
