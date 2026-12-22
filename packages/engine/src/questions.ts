// Real questions for the player, not the character. Now and then a knowledge Path asks something, the
// player answers in their own words, and a right answer earns steps. The engine holds the answers and
// marks them, so nobody can be talked into giving credit. Asking never costs a roll or changes the RNG.
import { toSlotIndex } from "./calendar.js";
import type { Content } from "./content.js";
import { checkGates, masteryTax, maxTier, talentMultiplier, tierThreshold } from "./progression.js";
import { draw } from "./rng.js";
import { DAY_SLOTS, type Character, type GameState, type PathDef, type PathProgress } from "./types.js";

/** One authored question. `tier` is the Path tier it suits; the first answer is the one shown. */
export interface QuestionDef {
  id: string;
  pathId: string;
  tier: number;
  text: string;
  answers: string[];
}

/** What a save remembers about questions. The open one's answer is never stored or sent anywhere. */
export interface Quiz {
  open?: { id: string; slot: number };
  /** Day the last question was asked: one a day at most. */
  lastDay?: number;
  /** Answered right, and never asked again. */
  done: string[];
  /** Answered wrong, by day. They may come back once there has been time to forget. */
  missed: Record<string, number>;
}

export const QUESTION_CHANCE = 1 / 3;
export const MISSED_DAYS = 60;

const day = (s: GameState) => Math.floor(toSlotIndex(s.clock) / DAY_SLOTS.length);

// ---- sums: made to measure, so they never run out. The id holds the whole sum. ----

function sumFor(pathId: string, tier: number, next: () => number): string {
  const n = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const make = (op: string, a: number, b: number) => `sum:${pathId}:${a}${op}${b}`;
  if (tier <= 2) return make("+", n(2, 9), n(2, 9));
  if (tier === 3) {
    const a = n(21, 79), b = n(12, 19);
    return next() < 0.5 ? make("+", a, b) : make("-", a, b);
  }
  if (tier === 4) return make("*", n(3, 9), n(4, 9));
  if (tier === 5) return make("*", n(12, 29), n(3, 9));
  if (tier === 6) { const b = n(3, 12); return make("/", b * n(6, 25), b); }
  if (tier === 7) return make("%", n(1, 9) * 5, n(2, 20) * 20);
  return make("*", n(12, tier === 8 ? 25 : 49), n(12, tier === 8 ? 19 : 39));
}

function sum(id: string): QuestionDef | undefined {
  const m = /^sum:([a-z_]+):(\d+)([-+*/%])(\d+)$/.exec(id);
  if (!m) return;
  const a = Number(m[2]), b = Number(m[4]);
  const [text, answer] = m[3] === "+" ? [`${a} + ${b}`, a + b] : m[3] === "-" ? [`${a} − ${b}`, a - b]
    : m[3] === "*" ? [`${a} × ${b}`, a * b] : m[3] === "/" ? [`${a} ÷ ${b}`, a / b] : [`${a}% of ${b}`, (a * b) / 100];
  return { id, pathId: m[1]!, tier: 0, text: `What is ${text}?`, answers: [String(answer)] };
}

function find(content: Content, id: string | undefined): QuestionDef | undefined {
  if (!id) return;
  const q = sum(id) ?? content.questions?.items.find((x) => x.id === id);
  return q && Object.hasOwn(content.paths, q.pathId) ? q : undefined;
}

/** The open question, without its answer. */
export function openQuestion(s: GameState, content: Content): { pathId: string; text: string } | undefined {
  const q = find(content, s.quiz?.open?.id);
  return q && { pathId: q.pathId, text: q.text };
}

// ---- marking ----

const UNITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

const words = (text: string) => text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "")
  .replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/\.(?!\d)/g, " ").replace(/[^a-z0-9.]+/g, " ").trim().split(" ").filter(Boolean);

/** Every number in the text, in digits or words. */
function numbers(text: string): number[] {
  const out: number[] = [];
  let total = 0, part = 0, last: "unit" | "ten" | "scale" | undefined;
  const flush = () => { if (last) out.push(total + part); total = part = 0; last = undefined; };
  const list = words(text);
  list.forEach((w, i) => {
    if (/^\d+(\.\d+)?$/.test(w)) { flush(); out.push(Number(w)); return; }
    const unit = UNITS.indexOf(w), ten = TENS.indexOf(w);
    if (unit >= 0) {
      if (last === "unit" || (last === "ten" && (unit < 1 || unit > 9))) flush();
      part += unit; last = "unit";
    } else if (ten >= 0) {
      if (last === "unit" || last === "ten") flush();
      part += (ten + 2) * 10; last = "ten";
    } else if (w === "hundred") { part = (part || 1) * 100; last = "scale"; }
    else if (w === "thousand") { total += (part || 1) * 1000; part = 0; last = "scale"; }
    else if (!(w === "and" && last === "scale" && (UNITS.includes(list[i + 1] ?? "") || TENS.includes(list[i + 1] ?? "")))) flush();
  });
  flush();
  return out;
}

/** One slip of the finger in a longer word is still the right word. */
function near(a: string, b: string): boolean {
  if (a === b) return true;
  if (b.length < 6 || a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x: string, from: number) => x.slice(from);
  return rest(a, i + 1) === rest(b, i + 1) || rest(a, i + 1) === rest(b, i) || rest(a, i) === rest(b, i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a, i + 2) === rest(b, i + 2));
}

/** Where the answer appears in the text as whole words, or -1. */
function at(text: string[], answer: string): number {
  const want = words(answer);
  return text.findIndex((_, i) => i + want.length <= text.length && want.every((w, j) => near(text[i + j]!, w) || text[i + j] === w + "s"));
}

export function marksRight(q: QuestionDef, given: string, others: QuestionDef[] = []): boolean {
  const said = words(given);
  // Offering several answers isn't knowing one.
  if (said.includes("or")) return false;
  const numeric = q.answers.map(Number);
  if (numeric.every(Number.isFinite)) {
    // Saying the sum back is fine, so its own numbers don't count against the player.
    const asked = numbers(q.text);
    const offered = [...new Set(numbers(given))].filter((n) => numeric.includes(n) || !asked.includes(n));
    return offered.length === 1 && numeric.includes(offered[0]!);
  }
  const hit = q.answers.map((a) => at(said, a)).filter((i) => i >= 0);
  if (!hit.length) return false;
  const denied = (i: number) => said.slice(Math.max(0, i - 2), i).some((w) => ["not", "isnt", "never", "arent"].includes(w));
  if (hit.every(denied)) return false;
  const rivals = others.filter((o) => o.id !== q.id && !o.answers.some((a) => q.answers.includes(a)) && o.answers.some((a) => at(said, a) >= 0));
  return rivals.length < 2;
}

const rightFor = (content: Content, q: QuestionDef, given: string) =>
  marksRight(q, given, content.questions?.items.filter((o) => o.pathId === q.pathId));

/** Whether these words would answer the open question. For the host's own checks, never shown. */
export function answersOpen(s: GameState, content: Content, given: string): boolean {
  const q = find(content, s.quiz?.open?.id);
  return !!q && rightFor(content, q, given);
}

// ---- asking ----

function canEarn(c: Character, path: PathDef | undefined, p: PathProgress | undefined): boolean {
  if (!path || !p || p.tier >= maxTier(path)) return false;
  const next = p.tier + 1;
  return p.steps < tierThreshold(path, next) || !checkGates(c, path.tierGates?.[next], path.id).length;
}

/**
 * Perhaps open a question at the end of an ordinary action: always after practising a subject that has
 * them, otherwise about one time in three, once a day at most and never on the first day. Subjects in
 * an active slot come first. The hardest question the tier allows is asked first.
 */
export function maybeAsk(s: GameState, content: Content, practised: string[]): { pathId: string; text: string } | undefined {
  const bank = content.questions;
  if (!bank || s.pending || s.quiz?.open || s.quiz?.lastDay === day(s)) return;
  const began = s.log[0]?.at;
  if (!began || Math.floor(toSlotIndex(began) / DAY_SLOTS.length) >= day(s)) return;
  let calls = 0;
  const next = () => { const r = draw(s.seed ^ Math.imul(s.revision + 1, 0x5bd1e995), calls); calls = r.calls; return r.value; };
  const c = s.player;
  const subjects = [...new Set([...bank.sums, ...bank.items.map((q) => q.pathId)])]
    .filter((id) => canEarn(c, content.paths[id], c.paths[id]) && (bank.sums.includes(id) || fresh(s, content, id).length));
  const worked = subjects.filter((id) => practised.includes(id));
  if (!worked.length && next() >= QUESTION_CHANCE) return;
  const active = subjects.filter((id) => c.paths[id]!.status === "active");
  const pool = worked.length ? worked : active.length ? active : subjects;
  const pathId = pool[Math.floor(next() * pool.length)];
  if (!pathId) return;
  let id: string;
  if (bank.sums.includes(pathId)) id = sumFor(pathId, c.paths[pathId]!.tier, next);
  else {
    const left = fresh(s, content, pathId);
    const hardest = Math.max(...left.map((q) => q.tier));
    const best = left.filter((q) => q.tier === hardest);
    id = best[Math.floor(next() * best.length)]!.id;
  }
  s.quiz = { ...(s.quiz ?? { done: [], missed: {} }), open: { id, slot: toSlotIndex(s.clock) }, lastDay: day(s) };
  return openQuestion(s, content);
}

function fresh(s: GameState, content: Content, pathId: string): QuestionDef[] {
  const tier = s.player.paths[pathId]?.tier ?? 0;
  return content.questions!.items.filter((q) => q.pathId === pathId && q.tier <= tier && !s.quiz?.done.includes(q.id) &&
    day(s) - (s.quiz?.missed[q.id] ?? -Infinity) >= MISSED_DAYS);
}

/** A question goes unanswered once the moment has passed. It isn't counted against the player. */
export function lapse(s: GameState): void {
  if (s.quiz?.open && (s.pending || toSlotIndex(s.clock) !== s.quiz.open.slot)) delete s.quiz.open;
}

/** Mark the player's answer and close the question. `steps` is what a right answer is worth: one good
 *  session of the hardest drill in reach. */
export function answerQuestion(s: GameState, content: Content, given: string) {
  const q = find(content, s.quiz?.open?.id);
  if (!q || !s.quiz) return;
  const correct = rightFor(content, q, given);
  delete s.quiz.open;
  if (!correct) s.quiz.missed[q.id] = day(s);
  else {
    delete s.quiz.missed[q.id];
    if (!q.id.startsWith("sum:")) s.quiz.done.push(q.id);
  }
  // Sums are made fresh each time, so there is nothing to remember about them.
  if (q.id.startsWith("sum:")) delete s.quiz.missed[q.id];
  const path = content.paths[q.pathId]!;
  const tier = s.player.paths[q.pathId]?.tier ?? 0;
  const base = Math.max(0, ...path.drills.filter((d) => d.designTier <= tier).map((d) => d.baseSteps));
  const steps = correct ? Math.max(1, Math.round(base * masteryTax(s.player) * talentMultiplier(s.player))) : 0;
  return { path, text: q.text, answer: q.answers[0]!, correct, steps };
}
