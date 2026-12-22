import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadWorld } from "../src/load.js";
import { marksRight, MISSED_DAYS, newGameFromWorld, openQuestion, resolve, toSlotIndex, type GameState, type QuestionDef } from "../src/index.js";

const game = loadWorld(fileURLToPath(new URL("../../../content/world", import.meta.url)));
const go = (s: GameState, intent: unknown) => resolve(s, intent, game.content);
const answer = (s: GameState, text: string) => go(s, { kind: "answer", text });
/** The second morning, once the opening day is over. */
function dayTwo(seed = 7): GameState {
  let s = newGameFromWorld(game, { seed });
  while (s.clock.day === newGameFromWorld(game, { seed }).clock.day) s = go(s, { kind: "rest" }).state;
  return s;
}
/** Leave only these subjects able to earn, so the next question is about one of them. */
function only(s: GameState, ...ids: string[]) {
  for (const id of ["numeracy", "anatomy", "biology", "chemistry", "physics"]) if (!ids.includes(id)) delete s.player.paths[id];
  return s;
}
function ask(s: GameState): GameState {
  for (let i = 0; i < 80 && !s.quiz?.open; i++) s = go(s, { kind: "free", description: "I look around.", minutes: 5 }).state;
  expect(s.quiz?.open).toBeTruthy();
  return s;
}
const nextDay = (s: GameState) => { const d = s.clock.day; while (s.clock.day === d) s = go(s, { kind: "rest" }).state; return s; };
const sumAnswer = (text: string) => {
  const [, a, op, b] = /(\d+) ?(\S)(?: of)? (\d+)\?/.exec(text)!;
  const x = Number(a), y = Number(b);
  return String(op === "+" ? x + y : op === "−" ? x - y : op === "×" ? x * y : op === "÷" ? x / y : (x * y) / 100);
};

describe("marking an answer", () => {
  const q = (text: string, ...answers: string[]): QuestionDef => ({ id: "x", pathId: "p", tier: 0, text, answers });
  const sum = q("What is 7 × 8?", "56");
  it("accepts a number however it is said", () => {
    for (const ok of ["56", "fifty-six", "It's 56.", "\"Fifty six, Da!\" I say", "7 × 8 is 56", "seven times eight makes fifty-six"]) expect(marksRight(sum, ok), ok).toBe(true);
    for (const no of ["54", "55 56 57", "56 or 54", "seven", "I don't know", "5 6", ""]) expect(marksRight(sum, no), no).toBe(false);
    expect(marksRight(q("How many?", "206"), "two hundred and six")).toBe(true);
    expect(marksRight(q("How many?", "1200"), "1,200")).toBe(true);
    expect(marksRight(q("How many?", "1200"), "one thousand two hundred")).toBe(true);
  });
  it("accepts a word in a sentence, plurals and one slip, but not a denial or a list", () => {
    const heart = q("Which organ?", "the heart", "heart"), clav = q("Which bone?", "clavicle");
    const others = ["liver", "kidney", "skin"].map((a) => ({ ...q("?", a), id: a }));
    for (const ok of ["heart", "The HEART!", "I think it's the heart, Mam"]) expect(marksRight(heart, ok, others), ok).toBe(true);
    for (const no of ["not the heart", "it isn't the heart", "heart or liver", "liver, kidney, heart, skin", "hearth", "the lungs"]) expect(marksRight(heart, no, others), no).toBe(false);
    for (const ok of ["clavicel", "clavicl", "clavicles"]) expect(marksRight(clav, ok), ok).toBe(true);
    expect(marksRight(clav, "scapula")).toBe(false);
    expect(marksRight(q("Bending?", "refraction"), "reflection")).toBe(false);
  });
  it("keeps every authored answer clear of its own question and of the others in its subject", () => {
    const items = game.content.questions!.items;
    for (const x of items) {
      for (const a of x.answers) expect(marksRight(x, a, items.filter((o) => o.pathId === x.pathId)), `${x.id}: ${a}`).toBe(true);
    }
    // Enough for a subject to reach the age-seven gate, and something harder at every later stage.
    for (const id of ["anatomy", "biology", "chemistry", "physics"]) {
      const own = items.filter((x) => x.pathId === id);
      expect(own.filter((x) => x.tier <= 3).length).toBeGreaterThanOrEqual(10);
      expect(new Set(own.map((x) => x.tier))).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
    }
  });
});

describe("asking", () => {
  it("leaves the first day alone, then asks once a day at most", () => {
    let s = newGameFromWorld(game, { seed: 7 });
    for (let i = 0; i < 20; i++) s = go(s, { kind: "free", description: "x", minutes: 5 }).state;
    expect(s.quiz).toBeUndefined();
    s = ask(nextDay(s));
    const right = answer(s, sumOr(s)).state;
    let t = right;
    for (let i = 0; i < 20; i++) t = go(t, { kind: "free", description: "x", minutes: 5 }).state;
    expect(t.quiz!.open).toBeUndefined();
    expect(ask(nextDay(t)).quiz!.open).toBeTruthy();
  });
  // Any answer will do where only the day's limit matters.
  const sumOr = (s: GameState) => openQuestion(s, game.content)!.text;

  it("always asks after practising a subject that has questions", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const s = dayTwo(seed);
      s.player.paths.anatomy!.status = "active";
      const r = go(s, { kind: "train", pathId: "anatomy", drillId: "exercises", minutes: 60 });
      expect(r.events.find((e) => e.type === "question_asked")!.payload.pathId).toBe("anatomy");
    }
  });

  it("does not disturb the dice", () => {
    const s = dayTwo();
    const bare = { ...game.content, questions: undefined };
    let a = s, b = s;
    for (let i = 0; i < 12; i++) { const x = { kind: "free", description: "x" }; a = go(a, x).state; b = resolve(b, x, bare).state; }
    expect(a.quiz).toBeTruthy();
    expect(a.rngCalls).toBe(b.rngCalls);
    expect(a.player).toEqual(b.player);
  });

  it("never lets the answer into the events", () => {
    const s = ask(only(dayTwo(), "anatomy"));
    const e = s.log.find((x) => x.type === "question_asked")!;
    expect(Object.keys(e.payload).sort()).toEqual(["pathId", "text"]);
    expect(Object.keys(s.quiz!.open!).sort()).toEqual(["id", "slot"]);
  });

  it("starts with the hardest question in reach", () => {
    const s = ask(only(dayTwo(), "anatomy"));
    expect(game.content.questions!.items.find((q) => q.id === s.quiz!.open!.id)!.tier).toBe(3);
  });

  it("does not ask when the subject can't go further until a birthday", () => {
    let s = only(dayTwo(), "anatomy");
    s.player.paths.anatomy!.steps = 100;
    for (let i = 0; i < 40; i++) s = go(s, { kind: "free", description: "x", minutes: 5 }).state;
    expect(s.quiz?.open).toBeUndefined();
  });

  it("asks nothing during a skip, and lets a question lapse without penalty", () => {
    const s = ask(dayTwo());
    const later = go(s, { kind: "skip", focus: [], weeks: 1 }).state;
    expect(later.quiz!.open).toBeUndefined();
    expect(later.quiz!.missed).toEqual({});
    expect(later.log.filter((e) => e.type === "question_asked")).toHaveLength(1);
    expect(answer(later, "56").refusal).toBeTruthy();
  });
});

describe("credit", () => {
  it("pays about one good session for a right sum, even while the subject is dormant", () => {
    const s = ask(only(dayTwo(), "numeracy"));
    const before = s.player.paths.numeracy!;
    expect(before.status).toBe("dormant");
    const r = answer(s, sumAnswer(openQuestion(s, game.content)!.text));
    const e = r.events.find((x) => x.type === "question_answered")!;
    expect(e.payload).toMatchObject({ correct: true, steps: 7 });
    expect(r.state.player.paths.numeracy).toMatchObject({ steps: before.steps + 7, status: "dormant" });
    expect(r.state.player.needs!.mental - s.player.needs!.mental).toBeLessThan(1);
    expect(toSlotIndex(r.state.clock)).toBe(toSlotIndex(s.clock));
    expect(answer(r.state, "56").refusal).toBeTruthy(); // one try, one payment
  });

  it("pays nothing for a wrong one, says what it was, and brings it back much later", () => {
    const s = ask(only(dayTwo(), "anatomy"));
    const id = s.quiz!.open!.id;
    const r = answer(s, "no idea");
    expect(r.events.find((e) => e.type === "question_answered")!.payload).toMatchObject({ correct: false, steps: 0 });
    expect(r.state.player.paths.anatomy).toEqual(s.player.paths.anatomy);
    expect(Object.keys(r.state.quiz!.missed)).toEqual([id]);
    expect(MISSED_DAYS).toBeGreaterThan(30);
  });

  it("never asks a question again once it was answered right, and stops at the age gate", () => {
    let s = only(dayTwo(), "anatomy");
    const seen: string[] = [];
    for (let i = 0; i < 40 && s.player.paths.anatomy!.steps < 100; i++) {
      s = ask(s);
      const q = game.content.questions!.items.find((x) => x.id === s.quiz!.open!.id)!;
      seen.push(q.id);
      s = nextDay(answer(s, q.answers.at(-1)!).state);
    }
    expect(new Set(seen).size).toBe(seen.length);
    expect(s.player.paths.anatomy).toMatchObject({ steps: 100, tier: 3 });
  });

  it("refuses an answer from nowhere", () => {
    expect(answer(dayTwo(), "56").refusal).toMatch(/no question/);
    expect(resolve(dayTwo(), { kind: "answer" }, game.content).refusal).toBeTruthy();
  });
});
