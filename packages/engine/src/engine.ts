// The turn resolver: validate -> resolve -> commit. Pure function of (state, intent).
// The narrator receives the TurnResult and describes it; it cannot change it.

import { advance, compare } from "./calendar.js";
import { ACHIEVEMENTS, PATHS } from "./content.js";
import {
  checkGates,
  DAILY_EFFORT,
  HARD_INJURY_CHANCE,
  INJURY_SLOTS,
  MAX_ACTIVE_PATHS,
  maxTier,
  roman,
  sessionSteps,
  talentMultiplier,
  tierThreshold,
} from "./progression.js";
import { draw, rollDie } from "./rng.js";
import { STAT_IDS, type Character, type Clock, type GameEvent, type GameState, type Intent, type PathDef, type StatId, type TurnResult } from "./types.js";

export const MAX_MONTAGE_SLOTS = 21; // one week

export function newGame(seed: number, name = "Student"): GameState {
  const player: Character = {
    id: "player",
    name,
    stats: { body: 20, mana: 20, mind: 20, spirit: 15, presence: 15 },
    advanced: {},
    unallocated: 0,
    skillSeeds: 0,
    paths: {
      blade: { pathId: "blade", steps: 0, tier: 0, status: "active" },
      circles: { pathId: "circles", steps: 0, tier: 0, status: "active" },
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

export function activePathCount(c: Character): number {
  return Object.values(c.paths).filter((p) => p.status === "active").length;
}

class Turn {
  readonly events: GameEvent[] = [];
  constructor(public s: GameState) {}

  get player() {
    return this.s.player;
  }

  emit(type: string, payload: Record<string, unknown>) {
    const e: GameEvent = { seq: this.s.log.length, at: { ...this.s.clock }, type, payload };
    this.s.log.push(e);
    this.events.push(e);
    this.checkAchievements(e);
  }

  spendSlots(n: number) {
    const { clock, newDays } = advance(this.s.clock, n);
    this.s.clock = clock;
    this.player.injuredSlots = Math.max(0, this.player.injuredSlots - n);
    if (newDays > 0) {
      this.s.drillsToday = {};
      this.player.effort = DAILY_EFFORT;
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

  unlock(path: PathDef) {
    this.player.paths[path.id] = { pathId: path.id, steps: 0, tier: 0, status: "active" };
    this.emit("path_unlocked", { pathId: path.id, name: path.name });
  }

  /** Bank steps, then climb as many tiers as the steps and gates allow. */
  addSteps(path: PathDef, amount: number, source: string) {
    const p = this.player.paths[path.id];
    if (!p || p.status !== "active" || amount <= 0) return;
    p.steps += amount;
    this.emit("steps", { pathId: path.id, source, steps: amount, total: p.steps });
    this.climb(path);
  }

  /** Advance tiers while thresholds are met. A failing tier gate holds steps at the threshold. */
  climb(path: PathDef): boolean {
    const p = this.player.paths[path.id]!;
    const top = maxTier(path);
    while (p.tier < top && p.steps >= tierThreshold(path, p.tier + 1)) {
      const next = p.tier + 1;
      const missing = checkGates(this.player, path.tierGates?.[next], path.id);
      if (missing.length) {
        p.steps = tierThreshold(path, next); // excess steps are lost while bottlenecked
        this.emit("bottleneck", { pathId: path.id, tier: next, missing });
        return false;
      }
      p.tier = next;
      this.rewardTier(path, next);
    }
    return true;
  }

  rewardTier(path: PathDef, tier: number) {
    const c = this.player;
    const stats: Partial<Record<StatId, number>> = {};
    for (const [stat, per] of Object.entries(path.tierStats) as [StatId, number][]) {
      const before = c.stats[stat];
      c.stats[stat] = Math.min(100, before + per);
      stats[stat] = c.stats[stat] - before;
    }
    const top = maxTier(path);
    let points = 0;
    let seeds = 0;
    if (path.category === "basic") points = tier === top ? 2 : tier === top - 1 ? 1 : 0;
    if (path.category === "advanced") {
      points = 1;
      seeds = tier >= 3 ? 1 : 0;
    }
    if (path.category === "elite") points = 2;
    c.unallocated += points;
    c.skillSeeds += seeds;
    this.emit("tier_reached", { pathId: path.id, tier, label: roman(tier), stats, unallocated: points, skillSeeds: seeds });
    if (tier === top) this.complete(path);
  }

  complete(path: PathDef) {
    const p = this.player.paths[path.id]!;
    p.status = "dormant"; // completed paths free their slot
    this.emit("path_completed", { pathId: path.id });
    for (const meta of Object.values(PATHS)) {
      if (meta.stepsPerCompletion && meta.id !== path.id) this.addSteps(meta, meta.stepsPerCompletion, `completion:${path.id}`);
    }
  }

  checkAchievements(latest: GameEvent) {
    for (const a of ACHIEVEMENTS) {
      if (this.player.achievements.includes(a.id)) continue;
      if (!a.check(this.s, latest)) continue;
      this.player.achievements.push(a.id);
      this.emit("achievement", { id: a.id, name: a.name });
      if (a.grantsAdvanced && this.player.advanced[a.grantsAdvanced.attribute] === undefined) {
        this.player.advanced[a.grantsAdvanced.attribute] = a.grantsAdvanced.value;
        this.emit("advanced_attribute", { attribute: a.grantsAdvanced.attribute, value: a.grantsAdvanced.value });
      }
      if (a.reward) {
        const path = PATHS[a.reward.pathId];
        if (path) this.addSteps(path, Math.round(a.reward.steps * talentMultiplier(this.player)), `achievement:${a.id}`);
      }
      // Meta paths unlocked by achievements open automatically if a slot is free.
      for (const path of Object.values(PATHS)) {
        if (this.player.paths[path.id] || path.drills.length) continue;
        if (!path.unlockGates.some((g) => g.kind === "achievement" && g.id === a.id)) continue;
        if (checkGates(this.player, path.unlockGates, path.id).length === 0 && activePathCount(this.player) < MAX_ACTIVE_PATHS) {
          this.unlock(path);
        }
      }
    }
  }

  refuse(reason: string, spendSlot: boolean): TurnResult {
    this.emit("refused", { reason });
    if (spendSlot) this.spendSlots(1); // no do-overs: an illegal attempt still costs the time
    return { state: this.s, events: this.events, refusal: reason };
  }

  achievementBonus(pathId: string): number {
    return ACHIEVEMENTS.filter((a) => a.bonus?.pathId === pathId && this.player.achievements.includes(a.id)).reduce(
      (sum, a) => sum + a.bonus!.pct,
      0,
    );
  }

  /** One training session. Returns a refusal reason instead of throwing. */
  train(pathId: string, drillId: string, hard: boolean): string | undefined {
    const path = PATHS[pathId];
    if (!path) return `There is no path called ${pathId}.`;
    const drill = path.drills.find((d) => d.id === drillId);
    if (!drill) return `${path.name} has no drill called ${drillId}.`;
    let progress = this.player.paths[pathId];
    if (!progress) {
      // Basic paths with no prerequisites unlock by doing the activity.
      const autoUnlock = path.category === "basic" && path.unlockGates.length === 0;
      if (!autoUnlock) return `You have not unlocked ${path.name}.`;
      if (activePathCount(this.player) >= MAX_ACTIVE_PATHS) return `All ${MAX_ACTIVE_PATHS} path slots are full. Drop one first.`;
    } else if (progress.status === "dormant") {
      return progress.tier >= maxTier(path) ? `${path.name} is already complete.` : `${path.name} is dormant. Reactivate it first.`;
    }
    if (this.player.injuredSlots > 0) return "You are injured and need to recover first.";
    const cost = hard ? 2 : 1;
    if (this.player.effort < cost) return "You are out of effort for today. Rest until tomorrow.";

    if (!progress) {
      this.unlock(path);
      progress = this.player.paths[pathId]!;
    }
    const key = `${pathId}:${drillId}`;
    const repeats = this.s.drillsToday[key] ?? 0;
    const roll = this.roll(20);
    const { steps, quality } = sessionSteps({
      drill,
      tier: progress.tier,
      repeatsToday: repeats,
      roll,
      stat: this.player.stats[drill.stat],
      hard,
      character: this.player,
      achievementBonus: this.achievementBonus(pathId),
    });
    this.player.effort -= cost;
    this.s.drillsToday[key] = repeats + 1;
    this.emit("training", { pathId, drillId, roll, quality, repeatsToday: repeats, hard, steps });
    this.addSteps(path, steps, `training:${drillId}`);
    if (hard && this.chance(HARD_INJURY_CHANCE)) {
      this.player.injuredSlots = INJURY_SLOTS;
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

export function resolve(input: GameState, intent: Intent): TurnResult {
  // Out-of-character requests never touch state and never cost time.
  if (intent.kind === "ooc") {
    return { state: input, events: [], refusal: "Out-of-character requests cannot change the game." };
  }

  const t = new Turn(structuredClone(input));
  const s = t.s;
  const c = s.player;

  switch (intent.kind) {
    case "train": {
      const why = t.train(intent.pathId, intent.drillId, intent.intensity === "hard");
      return why ? t.refuse(why, true) : { state: s, events: t.events };
    }

    case "montage": {
      if (!Number.isInteger(intent.slots) || intent.slots < 1 || intent.slots > MAX_MONTAGE_SLOTS) {
        return t.refuse(`A montage covers 1-${MAX_MONTAGE_SLOTS} slots.`, false);
      }
      const now = t.nextBlockingEvent(s.clock);
      if (now && compare(now.at, s.clock) === 0) return t.refuse(`${now.name} is happening now.`, false);
      t.emit("montage_start", { pathId: intent.pathId, drillId: intent.drillId, slots: intent.slots });
      let done = 0;
      let stopReason = "completed";
      while (done < intent.slots) {
        const blocker = t.nextBlockingEvent(s.clock);
        if (blocker && compare(blocker.at, s.clock) === 0) {
          stopReason = `interrupted by ${blocker.name}`;
          break;
        }
        if (c.effort < 1 || c.injuredSlots > 0) {
          t.spendSlots(1); // rest through the slot
          done++;
          continue;
        }
        const before = t.events.length;
        const why = t.train(intent.pathId, intent.drillId, false);
        if (why) {
          stopReason = why;
          break;
        }
        done++;
        const stop = t.events.slice(before).find((e) => (e.type === "bottleneck" || e.type === "path_completed") && e.payload.pathId === intent.pathId);
        if (stop) {
          stopReason = stop.type === "bottleneck" ? `bottlenecked before tier ${roman(stop.payload.tier as number)}` : "path completed";
          break;
        }
      }
      t.emit("montage_end", { slotsUsed: done, stopReason });
      return { state: s, events: t.events };
    }

    case "rest": {
      c.effort = Math.min(DAILY_EFFORT, c.effort + 1);
      t.emit("rest", {});
      t.spendSlots(1);
      return { state: s, events: t.events };
    }

    case "breakthrough": {
      const path = PATHS[intent.pathId];
      const p = c.paths[intent.pathId];
      if (!path || !p) return t.refuse(`You have not unlocked ${intent.pathId}.`, true);
      if (p.status !== "active") return t.refuse(`${path.name} is not active.`, true);
      const next = p.tier + 1;
      if (next > maxTier(path) || p.steps < tierThreshold(path, next)) {
        return t.refuse(`You are not at a breakthrough point on ${path.name}.`, true);
      }
      const missing = checkGates(c, path.tierGates?.[next], path.id);
      if (missing.length) return t.refuse(`Breakthrough blocked: ${missing.join("; ")}.`, true);
      t.climb(path);
      t.spendSlots(1);
      return { state: s, events: t.events };
    }

    case "unlock_path": {
      const path = PATHS[intent.pathId];
      if (!path) return t.refuse(`There is no path called ${intent.pathId}.`, true);
      if (c.paths[path.id]) return t.refuse(`You already have ${path.name}.`, false);
      const missing = checkGates(c, path.unlockGates, path.id);
      if (missing.length) return t.refuse(`${path.name} is not open to you: ${missing.join("; ")}.`, true);
      if (activePathCount(c) >= MAX_ACTIVE_PATHS) return t.refuse(`All ${MAX_ACTIVE_PATHS} path slots are full.`, false);
      t.unlock(path);
      t.spendSlots(1);
      return { state: s, events: t.events };
    }

    case "drop_path": {
      const path = PATHS[intent.pathId];
      const p = c.paths[intent.pathId];
      if (!path || !p || p.status !== "active") return t.refuse(`${intent.pathId} is not an active path.`, false);
      const lost = p.steps - tierThreshold(path, p.tier);
      p.steps = tierThreshold(path, p.tier); // completed tiers are kept, partial progress is lost
      p.status = "dormant";
      t.emit("path_dropped", { pathId: path.id, tier: p.tier, stepsLost: lost });
      return { state: s, events: t.events };
    }

    case "reactivate_path": {
      const path = PATHS[intent.pathId];
      const p = c.paths[intent.pathId];
      if (!path || !p || p.status !== "dormant") return t.refuse(`${intent.pathId} is not a dormant path.`, false);
      if (p.tier >= maxTier(path)) return t.refuse(`${path.name} is already complete.`, false);
      if (activePathCount(c) >= MAX_ACTIVE_PATHS) return t.refuse(`All ${MAX_ACTIVE_PATHS} path slots are full.`, false);
      p.status = "active";
      t.emit("path_reactivated", { pathId: path.id });
      return { state: s, events: t.events };
    }

    case "allocate": {
      const n = intent.amount;
      if (!Number.isInteger(n) || n < 1 || n > c.unallocated) {
        return t.refuse(`You have ${c.unallocated} unallocated point(s).`, false);
      }
      if (intent.target === "talent") {
        if (c.advanced.talent === undefined) return t.refuse("You have not awakened Talent.", false);
        c.advanced.talent += n;
      } else if ((STAT_IDS as readonly string[]).includes(intent.target)) {
        c.stats[intent.target] = Math.min(100, c.stats[intent.target] + n);
      } else {
        return t.refuse(`Cannot allocate to ${String(intent.target)}.`, false);
      }
      c.unallocated -= n;
      t.emit("allocated", { target: intent.target, amount: n });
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
