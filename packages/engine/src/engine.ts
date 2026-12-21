// The turn resolver: validate -> resolve -> commit. Pure function of (state, intent).
// The narrator receives the TurnResult and describes it; it cannot change it.

import { advance, compare } from "./calendar.js";
import { DEFAULT_CONTENT, type Content } from "./content.js";
import {
  applyStatGrowth,
  checkGates,
  cumulativeXp,
  DAILY_EFFORT,
  effectiveDifficulty,
  HARD_INJURY_CHANCE,
  INJURY_SLOTS,
  levelForXp,
  trainingXp,
} from "./progression.js";
import { draw, rollDie } from "./rng.js";
import type { Character, Clock, GameEvent, GameState, Intent, PathDef, TurnResult } from "./types.js";

export const MAX_MONTAGE_SLOTS = 21; // one week

export function newGame(seed: number, name = "Student"): GameState {
  const player: Character = {
    id: "player",
    name,
    stats: { body: 20, mana: 20, mind: 20, spirit: 15, presence: 15 },
    aptitudes: {},
    paths: {
      blade: { pathId: "blade", xp: 0, level: 1, tierIndex: 0 },
      circles: { pathId: "circles", xp: 0, level: 1, tierIndex: 0 },
    },
    achievements: [],
    examsPassed: [],
    mentorApprovals: [],
    effort: DAILY_EFFORT,
    injuredSlots: 0,
  };
  return {
    seed,
    rngCalls: 0,
    clock: { year: 1, term: 1, week: 1, day: 0, slot: 0 },
    player,
    drillsToday: {},
    schedule: [
      { id: "blade_midterm", name: "Blade midterm practical", at: { year: 1, term: 1, week: 6, day: 4, slot: 1 }, blocking: true },
      { id: "circles_midterm", name: "Circles midterm", at: { year: 1, term: 1, week: 6, day: 3, slot: 0 }, blocking: true },
    ],
    log: [],
  };
}

class Turn {
  readonly events: GameEvent[] = [];
  constructor(
    public s: GameState,
    readonly content: Content,
  ) {}

  emit(type: string, payload: Record<string, unknown>) {
    const e: GameEvent = { seq: this.s.log.length, at: { ...this.s.clock }, type, payload };
    this.s.log.push(e);
    this.events.push(e);
    this.checkAchievements(e);
  }

  spendSlots(n: number) {
    const { clock, newDays } = advance(this.s.clock, n);
    this.s.clock = clock;
    this.s.player.injuredSlots = Math.max(0, this.s.player.injuredSlots - n);
    if (this.s.player.bornYear !== undefined) {
      const age = this.s.clock.year - this.s.player.bornYear;
      if (age !== this.s.player.age) {
        this.s.player.age = age;
        this.emit("birthday", { age });
      }
    }
    if (newDays > 0) {
      this.s.drillsToday = {};
      this.s.player.effort = DAILY_EFFORT;
    }
  }

  roll(sides: number): number {
    const r = rollDie(this.s.seed, this.s.rngCalls, sides);
    this.s.rngCalls = r.calls;
    return r.roll;
  }

  chance(p: number): boolean {
    const r = draw(this.s.seed, this.s.rngCalls);
    this.s.rngCalls = r.calls;
    return r.value < p;
  }

  /** Bank XP on a path, holding it at the current tier's cap (the bottleneck). */
  addXp(path: PathDef, amount: number, source: string) {
    const p = this.s.player.paths[path.id];
    if (!p) return;
    const d = effectiveDifficulty(path.difficulty, this.s.player.aptitudes[path.id]);
    const tier = path.tiers[p.tierIndex]!;
    const capXp = cumulativeXp(tier.levelCap, d);
    const before = p.level;
    const banked = Math.max(0, Math.min(amount, capXp - p.xp));
    p.xp += banked;
    p.level = levelForXp(p.xp, d, tier.levelCap);
    const gained = p.level - before;
    const stats = gained > 0 ? applyStatGrowth(this.s.player, path, gained) : {};
    this.emit("xp", { pathId: path.id, source, offered: amount, banked, level: p.level, levelsGained: gained, stats });
    if (p.level === tier.levelCap && p.xp >= capXp && p.tierIndex < path.tiers.length - 1) {
      this.emit("bottleneck", {
        pathId: path.id,
        tier: tier.name,
        missing: checkGates(this.s.player, tier.breakthroughGates, path.id),
      });
    }
  }

  checkAchievements(latest: GameEvent) {
    for (const a of this.content.achievements) {
      if (this.s.player.achievements.includes(a.id)) continue;
      if (!a.check(this.s, latest)) continue;
      this.s.player.achievements.push(a.id);
      this.emit("achievement", { id: a.id, name: a.name });
      if (a.reward) {
        const path = this.content.paths[a.reward.pathId];
        if (path) this.addXp(path, a.reward.xp, `achievement:${a.id}`);
      }
    }
  }

  refuse(reason: string, spendSlot: boolean): TurnResult {
    this.emit("refused", { reason });
    if (spendSlot) this.spendSlots(1); // no do-overs: an illegal attempt still costs the time
    return { state: this.s, events: this.events, refusal: reason };
  }

  achievementBonus(pathId: string): number {
    return this.content.achievements.filter((a) => a.bonus?.pathId === pathId && this.s.player.achievements.includes(a.id)).reduce(
      (sum, a) => sum + a.bonus!.pct,
      0,
    );
  }

  /** One training session. Returns a refusal reason instead of throwing. */
  train(pathId: string, drillId: string, hard: boolean): string | undefined {
    const path = this.content.paths[pathId];
    const progress = this.s.player.paths[pathId];
    if (!path || !progress) return `You have not unlocked ${pathId}.`;
    const drill = path.drills.find((d) => d.id === drillId);
    if (!drill) return `${path.name} has no drill called ${drillId}.`;
    if (this.s.player.injuredSlots > 0) return "You are injured and need to recover first.";
    const cost = hard ? 2 : 1;
    if (this.s.player.effort < cost) return "You are out of effort for today. Rest until tomorrow.";

    const key = `${pathId}:${drillId}`;
    const repeats = this.s.drillsToday[key] ?? 0;
    const roll = this.roll(20);
    const { xp, quality } = trainingXp({
      drill,
      level: progress.level,
      repeatsToday: repeats,
      roll,
      stat: this.s.player.stats[drill.stat],
      hard,
      character: this.s.player,
      achievementBonus: this.achievementBonus(pathId),
    });
    this.s.player.effort -= cost;
    this.s.drillsToday[key] = repeats + 1;
    this.emit("training", { pathId, drillId, roll, quality, repeatsToday: repeats, hard, xp });
    this.addXp(path, xp, `training:${drillId}`);
    if (hard && this.chance(HARD_INJURY_CHANCE)) {
      this.s.player.injuredSlots = INJURY_SLOTS;
      this.emit("injury", { pathId, slots: INJURY_SLOTS });
    }
    this.spendSlots(1);
    return undefined;
  }

  nextBlockingEvent(after: Clock) {
    return this.s.schedule
      .filter((e) => e.blocking && compare(e.at, after) >= 0)
      .sort((a, b) => compare(a.at, b.at))[0];
  }
}

export function resolve(input: GameState, intent: Intent, content: Content = DEFAULT_CONTENT): TurnResult {
  // Out-of-character requests never touch state and never cost time.
  if (intent.kind === "ooc") {
    return { state: input, events: [], refusal: "Out-of-character requests cannot change the game." };
  }

  const t = new Turn(structuredClone(input), content);
  const s = t.s;

  switch (intent.kind) {
    case "train": {
      const why = t.train(intent.pathId, intent.drillId, intent.intensity === "hard");
      return why ? t.refuse(why, true) : { state: s, events: t.events };
    }

    case "montage": {
      if (!Number.isInteger(intent.slots) || intent.slots < 1 || intent.slots > MAX_MONTAGE_SLOTS) {
        return t.refuse(`A montage covers 1-${MAX_MONTAGE_SLOTS} slots.`, false);
      }
      t.emit("montage_start", { pathId: intent.pathId, drillId: intent.drillId, slots: intent.slots });
      let done = 0;
      let stopReason = "completed";
      while (done < intent.slots) {
        const blocker = t.nextBlockingEvent(s.clock);
        if (blocker && compare(blocker.at, s.clock) === 0) {
          stopReason = `interrupted by ${blocker.name}`;
          break;
        }
        const p = s.player.paths[intent.pathId];
        const path = content.paths[intent.pathId];
        if (p && path) {
          const tier = path.tiers[p.tierIndex]!;
          if (p.level >= tier.levelCap) {
            stopReason = `bottlenecked at ${tier.name} cap`;
            break;
          }
        }
        if (s.player.effort < 1 || s.player.injuredSlots > 0) {
          t.spendSlots(1); // rest through the slot
          done++;
          continue;
        }
        const why = t.train(intent.pathId, intent.drillId, false);
        if (why) {
          stopReason = why;
          break;
        }
        done++;
      }
      t.emit("montage_end", { slotsUsed: done, stopReason });
      return { state: s, events: t.events };
    }

    case "rest": {
      s.player.effort = Math.min(DAILY_EFFORT, s.player.effort + 1);
      t.emit("rest", {});
      t.spendSlots(1);
      return { state: s, events: t.events };
    }

    case "breakthrough": {
      const path = content.paths[intent.pathId];
      const p = s.player.paths[intent.pathId];
      if (!path || !p) return t.refuse(`You have not unlocked ${intent.pathId}.`, true);
      const tier = path.tiers[p.tierIndex]!;
      if (p.tierIndex >= path.tiers.length - 1) return t.refuse(`${tier.name} is the highest tier available.`, true);
      if (p.level < tier.levelCap) return t.refuse(`Reach level ${tier.levelCap} in ${tier.name} first.`, true);
      const missing = checkGates(s.player, tier.breakthroughGates, path.id);
      if (missing.length) return t.refuse(`Breakthrough blocked: ${missing.join("; ")}.`, true);
      p.tierIndex++;
      t.emit("breakthrough", { pathId: path.id, from: tier.name, to: path.tiers[p.tierIndex]!.name });
      t.spendSlots(1);
      return { state: s, events: t.events };
    }

    case "unlock_path": {
      const path = content.paths[intent.pathId];
      if (!path) return t.refuse(`There is no path called ${intent.pathId}.`, true);
      if (s.player.paths[path.id]) return t.refuse(`You already walk ${path.name}.`, false);
      const missing = checkGates(s.player, path.unlockGates, path.id);
      if (missing.length) return t.refuse(`${path.name} is not open to you: ${missing.join("; ")}.`, true);
      s.player.paths[path.id] = { pathId: path.id, xp: 0, level: 1, tierIndex: 0 };
      t.emit("path_unlocked", { pathId: path.id });
      t.spendSlots(1);
      return { state: s, events: t.events };
    }

    case "free": {
      // Flavor only: the narrator may describe it, but nothing mechanical changes.
      t.emit("free_action", { description: intent.description.slice(0, 500) });
      t.spendSlots(1);
      return { state: s, events: t.events };
    }
  }
}
