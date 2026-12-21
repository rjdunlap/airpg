import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// A syntax error in the inline script leaves the phone page blank, with no error shown.
it("the phone page's inline script parses", () => {
  const html = readFileSync(fileURLToPath(new URL("../src/web.html", import.meta.url)), "utf8");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
  expect(scripts.length).toBeGreaterThan(0);
  for (const code of scripts) expect(() => new Function(code)).not.toThrow();
});
