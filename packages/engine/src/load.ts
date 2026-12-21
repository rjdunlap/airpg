// Reads the YAML world bible from disk. Kept apart from index.ts so the rules engine
// itself stays free of file-system code (import "@airpg/engine/load" on the server only).

import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { compileWorld, type CompiledWorld, type RawWorld } from "./world.js";

const FILES = ["world", "geography", "nations", "factions", "history", "fronts", "paths", "schedules", "opening"] as const;

function readYaml(path: string): Record<string, unknown> {
  const doc = parse(readFileSync(path, "utf8")) as unknown;
  if (!doc || typeof doc !== "object") throw new Error(`${path}: expected a YAML mapping`);
  return doc as Record<string, unknown>;
}

export function readWorldDir(dir: string): RawWorld {
  const raw = { npcs: [], minorNpcs: [] } as unknown as RawWorld;
  for (const f of FILES) {
    const path = join(dir, `${f}.yaml`);
    (raw as unknown as Record<string, unknown>)[f] = existsSync(path) ? readYaml(path) : {};
  }
  const npcDir = join(dir, "npcs");
  if (existsSync(npcDir)) {
    for (const file of readdirSync(npcDir).filter((n) => n.endsWith(".yaml")).sort()) {
      const doc = readYaml(join(npcDir, file));
      if (Array.isArray(doc.npcs)) raw.npcs.push(...(doc.npcs as Record<string, unknown>[]));
      if (Array.isArray(doc.minor_npcs)) raw.minorNpcs.push(...(doc.minor_npcs as Record<string, unknown>[]));
    }
  }
  return raw;
}

/** Load and compile a world directory. Throws if any reference is broken. */
export function loadWorld(dir: string): CompiledWorld {
  const compiled = compileWorld(readWorldDir(dir));
  if (compiled.errors.length) {
    throw new Error(`World at ${dir} has ${compiled.errors.length} error(s):\n- ${compiled.errors.join("\n- ")}`);
  }
  return compiled;
}
