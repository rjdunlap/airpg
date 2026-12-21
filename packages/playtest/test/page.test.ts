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

it("starts a new life at the top of the story, not the bottom", () => {
  const html = readFileSync(new URL("../src/web.html", import.meta.url), "utf8");
  expect(html).toContain("await load(true)");
  expect(html).toMatch(/if\(fromStart\|\|!game\.history\.length\)window\.scrollTo\(0,0\)/);
});

it("scrolls to the top of the narrator's new reply, not the bottom of the page", () => {
  const html = readFileSync(new URL("../src/web.html", import.meta.url), "utf8");
  expect(html).toContain("const added=entry(text,reply.prose");
  expect(html).toContain("window.scrollTo(0,added.getBoundingClientRect().top+window.scrollY-document.querySelector('header').offsetHeight-12)");
});
