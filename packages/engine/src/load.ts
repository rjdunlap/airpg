// Reads the YAML world bible from disk. Kept apart from index.ts so the rules engine
// itself stays free of file-system code (import "@airpg/engine/load" on the server only).

import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { compileWorld, REQUIRED_FILES, type CompiledWorld, type RawWorld } from "./world.js";

function readYaml(path: string): Record<string, unknown> {
  const doc = parse(readFileSync(path, "utf8")) as unknown;
  if (!doc || typeof doc !== "object") throw new Error(`${path}: expected a YAML mapping`);
  return doc as Record<string, unknown>;
}

/** Read every required file. A missing file is an error, never an empty default. */
export function readWorldDir(dir: string): RawWorld {
  const raw = { npcs: [], minorNpcs: [] } as unknown as RawWorld;
  const missing = REQUIRED_FILES.filter((f) => !existsSync(join(dir, `${f}.yaml`)));
  if (missing.length) throw new Error(`World at ${dir} is missing ${missing.map((f) => `${f}.yaml`).join(", ")}`);
  for (const f of REQUIRED_FILES) (raw as unknown as Record<string, unknown>)[f] = readYaml(join(dir, `${f}.yaml`));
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
