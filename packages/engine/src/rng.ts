// Seeded, replayable RNG. Dice are only ever rolled here, never by the LLM.
// Each draw is derived from (seed, call index) so a saved game replays exactly.

function mulberry32(a: number): number {
  a = (a + 0x6d2b79f5) | 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Returns a float in [0, 1) and the next call counter. */
export function draw(seed: number, calls: number): { value: number; calls: number } {
  const value = mulberry32((seed ^ Math.imul(calls + 1, 0x9e3779b1)) | 0);
  return { value, calls: calls + 1 };
}

/** Roll a die with `sides` faces, 1..sides. */
export function rollDie(seed: number, calls: number, sides: number) {
  const r = draw(seed, calls);
  return { roll: 1 + Math.floor(r.value * sides), calls: r.calls };
}
