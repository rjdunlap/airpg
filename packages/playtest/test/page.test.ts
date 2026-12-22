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
  expect(html).toContain("if(!shown)toTop(added)");
  expect(html).toContain("if(!shown){shown=true;toTop(pending)}");
});

it("puts the status card above the narration in a Tally reply", () => {
  const html = readFileSync(new URL("../src/web.html", import.meta.url), "utf8");
  expect(html).toContain("if(status)box.append(statusSheet(status));box.append(element('div',prose,'scene'));");
});

it("dims a rejected draft until the rewrite streams in, instead of deleting it", () => {
  const page = readFileSync(fileURLToPath(new URL("../src/web.html", import.meta.url)), "utf8");
  expect(page).toContain("const onReset=()=>{if(draft)draft.classList.add('stale')};");
  expect(page).toContain(".scene.stale{opacity:.4}");
});

it("clears the box on send, sends a tapped idea, and offers a pencil to edit it first", () => {
  const page = readFileSync(fileURLToPath(new URL("../src/web.html", import.meta.url)), "utf8");
  expect(page).toContain("message.textContent='';action.value='';waiting(true);");
  expect(page).toContain("action.value=idea;form.requestSubmit()");
  expect(page).toMatch(/element\('button','✎','edit'\)[\s\S]*action\.value=idea;action\.focus\(\)/);
});

it("keeps the new reply anchored at the top while it streams and when the ideas appear", () => {
  const page = readFileSync(fileURLToPath(new URL("../src/web.html", import.meta.url)), "utf8");
  expect(page).toContain("#story{overflow-anchor:none}#story>.entry:last-child{min-height:calc(100dvh - 18rem)}");
  expect(page).toContain("if(shown)window.scrollBy(0,added.getBoundingClientRect().top-anchor);");
});

it("hides the status card when Status is tapped again before another turn", () => {
  const page = readFileSync(fileURLToPath(new URL("../src/web.html", import.meta.url)), "utf8");
  expect(page).toContain("if(!asked&&last&&last.classList.contains('statusOnly')){last.remove();return}");
});

it("shows the last turn's ideas again after a reload", () => {
  const page = readFileSync(fileURLToPath(new URL("../src/web.html", import.meta.url)), "utf8");
  expect(page).toContain("game.history.forEach((s,i)=>entry(s.player,s.prose,'',i===game.history.length-1?game.ideas:[],undefined,undefined,i===game.history.length-1?game.question:undefined));");
});

it("hides the waiting indicator once the story starts streaming in", () => {
  const page = readFileSync(fileURLToPath(new URL("../src/web.html", import.meta.url)), "utf8");
  expect(page).toContain("pending.insertBefore(draft,thinking);thinking.hidden=true}");
});

it("shows the engine's progress notes under the story", () => {
  const page = readFileSync(fileURLToPath(new URL("../src/web.html", import.meta.url)), "utf8");
  expect(page).toContain("reply.status,reply.progress,reply.question)");
  expect(page).toContain("const p=element('div','','progress')");
});

it("doesn't ask for the old life's language; the server defaults it", () => {
  const page = readFileSync(fileURLToPath(new URL("../src/web.html", import.meta.url)), "utf8");
  expect(page).not.toContain("c.language");
});

it("shows the open question under the story, and takes it away once a new turn arrives", () => {
  const page = readFileSync(fileURLToPath(new URL("../src/web.html", import.meta.url)), "utf8");
  expect(page).toContain("if(question)box.append(askBox(question));");
  expect(page).toContain("for(const old of story.querySelectorAll('.ask'))old.remove();");
});
