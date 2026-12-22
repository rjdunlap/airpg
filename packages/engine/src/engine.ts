import { affinityGrade,spellCost,brew,ritualTarget,performRitual,recipeKnown,elixirId } from "./rituals.js";
import { doTask, buyGood, earnExamMerits } from "./economy.js";
import { ADVANCED_ATTRIBUTE_IDS, acceptAttribute, attributeOffers, grantTalent } from "./attributes.js";
import { absorbInjury, applySpell, magicTick, spellOptions, spellUseful, studySpell } from "./magic.js";
import { classOptions, chooseClass, progressClass } from "./classPaths.js";
import { grownSpeech, lesson } from "./students.js";
import { activityId, activityDrill, siblingPractice, withEveryday } from "./everyday.js";
import { MAX_SKIP_FOCUS, MAX_SKIP_WEEKS, skipDrill, skipOrder, skipPath } from "./skip.js";
import { answerQuestion, lapse, maybeAsk } from "./questions.js";
import { makeProject, parseProject, preparedRoll, validWorkId, workFor, type Creation } from "./projects.js";
import { attempt, invite, takeMove, remainingActions } from "./encounters.js";
import { decide, options, finishRepairs } from "./decisions.js";
import { tellNews, tickWorld } from "./worldTick.js";
import { socializeOffscreen } from "./npcBonds.js";
// The turn resolver: validate -> resolve -> commit. Pure function of (state, intent, ruleset).
// The narrator receives the TurnResult and describes it; it cannot change it.

import { tickRelationships, visit, VISITS, type Visit } from "./relationships.js";
import { drillStrain, eat, exert, exhausted, nap, NEEDS, overexertionRisk, passAwake, PORTIONS, restSlot, sleepMinutes, sleepNight, spent, SPENT_REASON, trainingCondition, type Portion, type Strain } from "./needs.js";
import { LONGEST_TERM_WEEKS, actionMinutes, trainingSession, MINUTE_VISITS, advance, compare, minutesLeftInSlot, toSlotIndex } from "./calendar.js";
import { DEMO_CONTENT, practiceKey, type Content } from "./content.js";
import {
  checkGates,
  HARD_INJURY_CHANCE,
  INJURY_SLOTS,
  MAX_ACTIVE_PATHS,
  maxTier,
  roman,
  sessionSteps,
  workPerStep,
  tierReward,
  talentMultiplier,
  tierThreshold,
  recallEarth,
} from "./progression.js";
import { draw, rollDie } from "./rng.js";
import {
  DAY_SLOTS,
  STAT_IDS,
  type Character,
  type Clock,
  type GameEvent,
  type GameState,
  type Intent,
  type PathDef,
  type PathProgress,
  type RoutineSlot,
  type StatId,
  type AdvancedAttribute,
  type TurnResult,
} from "./types.js";

export const MAX_MONTAGE_SLOTS = 21; // one week
export const MAX_ROUTINE_WEEKS = LONGEST_TERM_WEEKS; // one season
export const MAX_FREE_TEXT = 280;
const ANSWER_MINUTES = 5;

export function newGame(seed: number, name = "Student"): GameState {
  const player: Character = {
    id: "player",
    name,
    stats: { body: 20, mana: 20, mind: 20, spirit: 15, presence: 15 },
    advanced: {},
    unallocated: 0,
    skillSeeds: 0,
    seeds: [],
    paths: {
      blade: { pathId: "blade", steps: 0, tier: 0, status: "active" },
      circles: { pathId: "circles", steps: 0, tier: 0, status: "active" },
    },
    achievements: [],
    examsPassed: [],
    mentorApprovals: [],
    injuredSlots: 0,
    flags: [],
  };
  return {
    ruleset: DEMO_CONTENT.id,
    revision: 0,
    seed,
    rngCalls: 0,
    clock: { year: 1, term: 1, week: 1, day: 0, slot: 0 },
    player,
    drillsToday: {},
    schedule: [
      { id: "blade_midterm", name: "Swordsmanship midterm practical", at: { year: 1, term: 1, week: 6, day: 4, slot: 1 }, blocking: true },
      { id: "circles_midterm", name: "Aether Shaping midterm", at: { year: 1, term: 1, week: 6, day: 3, slot: 0 }, blocking: true },
    ],
    fired: [],
    practice: {},
    bonds: {},
    log: [],
  };
}

/** An optional, whole-minute duration the player stated for a session. */
function minutesOf(o: Record<string, unknown>): { minutes?: number } {
  return Number.isInteger(o.minutes) && Number(o.minutes) > 0 ? { minutes: Number(o.minutes) } : {};
}

export function manualTally(s: GameState): boolean {
  const born = s.player.bornYear;
  return born !== undefined && Number.isInteger(born) && s.clock.year - born >= 4;
}

export function activePathCount(c: Character): number {
  return Object.values(c.paths).filter((p) => p.status === "active").length;
}

/** Own-property lookup: "constructor", "__proto__" and friends are never ids. */
function own<T>(rec: Record<string, T>, key: unknown): T | undefined {
  return typeof key === "string" && Object.prototype.hasOwnProperty.call(rec, key) ? rec[key] : undefined;
}

const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 80;
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

/**
 * Strictly parse an intent from the parser model. Unknown kinds, missing or extra-typed fields
 * are rejected before anything touches state, and only known fields are copied through.
 */
export function validateIntent(raw: unknown): { intent?: Intent; error?: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { error: "intent must be an object" };
  const o = raw as Record<string, unknown>;
  const kind = o.kind;
  switch (kind) {
    case "brew_elixir":
    case "perform_ritual":
      if(!isStr(o.recipeId))return {error:"Ritual action needs recipeId"};
      if(kind==="perform_ritual"&&o.affinityId!==undefined&&!isStr(o.affinityId))return {error:"Invalid affinity"};
      return {intent:kind==="brew_elixir"?{kind,recipeId:o.recipeId}:{kind,recipeId:o.recipeId,affinityId:o.affinityId as string|undefined}};
    case "work":
    case "merit_service":
      if (!isStr(o.taskId)) return {error:"Task needs taskId"};
      return {intent:{kind,taskId:o.taskId}};
    case "buy":
      if (!isStr(o.itemId)) return {error:"Purchase needs itemId"};
      return {intent:{kind,itemId:o.itemId}};
    case "accept_attribute":
      if (!ADVANCED_ATTRIBUTE_IDS.includes(o.target as AdvancedAttribute)) return { error: "Unknown advanced attribute" };
      return { intent: {kind, target: o.target as AdvancedAttribute} };
    case "study_spell":
    case "cast_spell":
      if (!isStr(o.spellId)) return { error: "Spell action needs spellId" };
      return { intent: {kind, spellId:o.spellId} };
    case "choose_class":
      if (!isStr(o.classId)) return { error: "choose_class needs classId" };
      return { intent: { kind, classId: o.classId } };
    case "practice":
      if (!isStr(o.activity) || !activityId(o.activity)) return { error: "Expected a simple activity, such as brewing" };
      return { intent: { kind, activity: o.activity, ...minutesOf(o) } };
    case "train":
      if (!isStr(o.pathId) || !isStr(o.drillId)) return { error: "train needs pathId and drillId" };
      if (o.intensity !== undefined && o.intensity !== "normal" && o.intensity !== "hard") return { error: "bad intensity" };
      if (o.workId !== undefined && !validWorkId(o.workId)) return { error: "Invalid preparation." };
      return { intent: { kind, pathId: o.pathId, drillId: o.drillId, workId: o.workId, intensity: o.intensity as "normal" | "hard" | undefined, ...minutesOf(o) } };
    case "montage":
      if (!isStr(o.pathId) || !isStr(o.drillId) || !isInt(o.slots)) return { error: "montage needs pathId, drillId and integer slots" };
      return { intent: { kind, pathId: o.pathId, drillId: o.drillId, slots: o.slots } };
    case "routine": {
      if (!Array.isArray(o.week) || o.week.length < 1 || o.week.length > 21 || !isInt(o.weeks)) {
        return { error: "routine needs a week of 1-21 slots and integer weeks" };
      }
      const week: RoutineSlot[] = [];
      for (const w of o.week as unknown[]) {
        if (w === "rest" || w === "class_work") week.push(w);
        else if (w && typeof w === "object" && isStr((w as Record<string, unknown>).pathId) && isStr((w as Record<string, unknown>).drillId)) {
          const x = w as { pathId: string; drillId: string };
          week.push({ pathId: x.pathId, drillId: x.drillId });
        } else return { error: "each routine slot is \"rest\", \"class_work\", or {pathId, drillId}" };
      }
      return { intent: { kind, week, weeks: o.weeks } };
    }
    case "skip": {
      if (!Array.isArray(o.focus) || o.focus.length > MAX_SKIP_FOCUS || !o.focus.every(isStr)) return { error: `skip needs up to ${MAX_SKIP_FOCUS} focus names` };
      if (!isInt(o.weeks) || o.weeks < 0 || o.weeks > MAX_SKIP_WEEKS) return { error: `skip covers 0-${MAX_SKIP_WEEKS} weeks` };
      return { intent: { kind, focus: [...new Set(o.focus as string[])], weeks: o.weeks } };
    }
    case "breakthrough":
    case "unlock_path":
    case "drop_path":
    case "reactivate_path":
      if (!isStr(o.pathId)) return { error: `${kind} needs pathId` };
      return { intent: { kind, pathId: o.pathId } };
    case "allocate":
      if (!isStr(o.target) || !isInt(o.amount)) return { error: "allocate needs target and integer amount" };
      return { intent: { kind, target: o.target as StatId, amount: o.amount } };
    case "visit":
      if (!isStr(o.npcId) || !VISITS.includes(o.action as Visit)) return { error: "bad visit" };
      return { intent: { kind, npcId: o.npcId, action: o.action as Visit } };
    case "free":
      if (typeof o.description !== "string") return { error: "free needs a description" };
      return { intent: { kind, description: o.description, ...(Number.isInteger(o.minutes) ? { minutes: Number(o.minutes) } : {}),
        ...(Array.isArray(o.uses) && o.uses.some(isStr) ? { uses: o.uses.filter(isStr).slice(0, 4) } : {}) } };
    case "answer":
      if (!isStr(o.text) && !(typeof o.text === "string" && o.text.length <= 500 && o.text.trim())) return { error: "answer needs text" };
      return { intent: { kind, text: o.text as string } };
    case "ooc":
      return { intent: { kind, text: String(o.text ?? "") } };
    case "improvise": {
      const intent = parseProject(o);
      return intent ? { intent } : { error: "Use a short project name, a trained Path and a purpose." };
    }
    case "attempt":
      if (!Object.hasOwn(o, "target") || !Object.hasOwn(o, "pathId") || !isStr(o.target) || !isStr(o.pathId))
        return { error: "An attempt needs a target and Path." };
      if (o.workId !== undefined && !validWorkId(o.workId)) return { error: "Invalid preparation." };
      return { intent: { kind, target: o.target, pathId: o.pathId, workId: o.workId } };
    case "attend":
      if (o.choice !== undefined && !isStr(o.choice)) return {error:"Invalid choice"};
      return {intent:{kind, choice:o.choice as string|undefined}};
    case "rest":
    case "class_work":
      return { intent: { kind } };
    case "eat":
      return { intent: { kind, ...(PORTIONS.includes(o.portion as Portion) ? { portion: o.portion as Portion } : {}) } };
    case "sleep":
      return { intent: { kind, ...minutesOf(o) } };
    default:
      return { error: `unknown intent kind ${JSON.stringify(kind)?.slice(0, 40)}` };
  }
}

/** costsTime matters only inside routines and montages, where a blocked session still passes. A
 *  refused action the player typed costs nothing. */
type TrainRefusal = { reason: string; costsTime: boolean };

const dayIndex = (c: Clock) => Math.floor(toSlotIndex(c) / DAY_SLOTS.length);

class Turn {
  private asleep = false;
  /** The player named what to train over a stretch of time, so a new skill goes straight into a slot. */
  planned = false;
  readonly events: GameEvent[] = [];
  constructor(
    public s: GameState,
    readonly content: Content,
  ) {
    // Age is always derived from the clock, never trusted from the save.
    if (this.player.bornYear !== undefined) this.player.age = this.s.clock.year - this.player.bornYear;
  }

  get player() {
    return this.s.player;
  }

  emit(type: string, payload: Record<string, unknown>) {
    const e: GameEvent = { seq: this.s.log.length, at: { ...this.s.clock }, type, payload };
    this.s.log.push(e);
    this.events.push(e);
    if (["training", "tier_reached", "path_completed"].includes(type) && !String(payload.pathId).startsWith("everyday_")) this.checkAchievements(e);
  }

  // The fogged years use the same unlocks, stat rewards and slots, without
  // accepting a player-selected build. These gains consume no extra time.
  earlyPractice() {
    const { age } = this.player;
    const { day, slot } = this.s.clock;
    if (age === undefined || age < 1 || age >= 4 || day !== 0 || slot !== 0) return;
    for (const id of age < 2 ? ["speech"] : ["speech", "footing"]) {
      const path = this.content.paths[id];
      if (!path || path.category !== "basic" || path.unlockGates.length) continue;
      const progress = this.player.paths[id];
      if (progress && (progress.tier >= 1 || progress.status !== "active")) continue;
      if (!progress) this.unlock(path);
      this.addSteps(path, 1, "childhood");
    }
  }

  /**
   * Short actions use minutes. Time runs on inside the slot; crossing its end runs the normal
   * slot transition (schedules, NPCs, events) and carries the remaining minutes over.
   */
  spendMinutes(m: number, busyNpc?: string) {
    let left = m;
    while (left > 0) {
      const room = minutesLeftInSlot(this.s.clock);
      if (left < room) {
        this.awake(left);
        this.s.clock = { ...this.s.clock, minute: (this.s.clock.minute ?? 0) + left };
        return;
      }
      left -= room;
      this.spendSlots(1, busyNpc);
      if (this.s.pending) return; // a blocking scene starts now
    }
  }

  /** Awake minutes passing for the player (only once the Tally is readable, so infancy is untouched). */
  awake(minutes: number) {
    // NPC learners reuse Turn for offscreen practice; only the player has needs.
    if (minutes > 0 && this.player.id === "player" && (this.player.needs || (this.content.world && manualTally(this.s))))
      passAwake(this.player, minutes, this.asleep);
  }

  /** Sleep. A night, or any sleep that would outlast the evening, ends at the morning bell. */
  sleep(requested?: number) {
    const minutes = sleepMinutes(requested);
    const evening = this.s.clock.slot === DAY_SLOTS.length - 1;
    const night = evening && (requested === undefined || minutes >= 180 || minutes >= minutesLeftInSlot(this.s.clock));
    this.asleep = true;
    let left = night ? minutesLeftInSlot(this.s.clock) : minutes;
    if (!night) nap(this.player, minutes);
    this.emit("slept", night ? { night: true } : { minutes });
    const day = this.s.clock.day;
    while (left > 0 && !this.s.pending && this.s.clock.day === day) {
      const step = Math.min(left, minutesLeftInSlot(this.s.clock));
      this.spendMinutes(step);
      left -= step;
    }
    this.asleep = false;
  }

  /** The one slot transition used by every action, manual or batched. */
  spendSlots(n: number, busyNpc?: string) {
    for (let i = 0; i < n; i++) {
      if (this.s.offscreen && this.content.world) {
        this.earlyPractice();
        this.studyOffscreen();
        socializeOffscreen(this.s, this.content.world, this.emit.bind(this), busyNpc);
      }
      const year = this.s.clock.year;
      this.awake(minutesLeftInSlot(this.s.clock));
      const { clock, newDays } = advance(this.s.clock, 1);
      this.s.clock = clock;
      this.player.injuredSlots = Math.max(0, this.player.injuredSlots - 1);
      magicTick(this.player,clock);
      // Mornings follow a night's sleep; every slot begins with a meal at home or the refectory.
      if (newDays > 0 && this.player.needs) sleepNight(this.player);
      if (this.player.needs) eat(this.player);
      if (newDays > 0) this.s.drillsToday = {};
      if (newDays && clock.term === 2 && clock.week === 1 && clock.day === 0)
        finishRepairs(this.s, this.emit.bind(this));
      if (clock.year !== year) this.newYear();
      // Nobody gets through a whole day without walking and talking.
      if (newDays > 0 && this.playing()) for (const path of Object.values(this.content.paths)) if (path.pickup === "first_day") this.pickUp(path.id);
      if (Object.keys(this.s.bonds).length) tickRelationships(this.s, this.emit.bind(this));
      if (this.content.world && this.s.offscreen) tickWorld(this.s, this.content.world, this.emit.bind(this));
      this.fireEvents();
    }
  }

  assess(ev: GameState["schedule"][number]) {
    const c = this.player;
    if (ev.exam) {
      const roll = this.roll(20);
      const total = roll + Math.floor(c.stats[ev.exam.stat] / 10);
      const passed = total >= ev.exam.dc;
      if (passed && !c.examsPassed.includes(ev.exam.examId)) {
        c.examsPassed.push(ev.exam.examId);
        earnExamMerits(c,this.content.economy,this.emit.bind(this));
      }
      this.emit(passed ? "exam_passed" : "exam_failed", { examId: ev.exam.examId, roll, total, dc: ev.exam.dc });
    }
    if (ev.mentor) {
      const key = `${ev.mentor.npcId}:${ev.mentor.pathId}`;
      const missing = checkGates(c, ev.mentor.requires, ev.mentor.pathId);
      if (!missing.length && !c.mentorApprovals.includes(key)) c.mentorApprovals.push(key);
      this.emit(missing.length ? "mentor_declined" : "mentor_approved", { npcId: ev.mentor.npcId, pathId: ev.mentor.pathId, missing });
    }
  }

  // Local training turns have no offscreen state or schedule. Their temporary
  // clocks and logs are discarded. Only the host turn advances the shared clock.
  studyOffscreen() {
    const world = this.content.world!;
    const now=toSlotIndex(this.s.clock);
    for(const learner of Object.values(this.s.offscreen!.learners)){
      if(learner.character.ritualRecoveryUntil!==undefined){
        learner.character.injuredSlots=Math.max(0,learner.character.ritualRecoveryUntil-now);
        if(!learner.character.injuredSlots)delete learner.character.ritualRecoveryUntil;
      }
    }
    const clock = this.s.clock;
    const event = world.events.find(e => (e.mentor || e.exam || e.setFlags?.includes("enrolled") || e.setFlags?.includes("graduated")) && compare(e.at,clock) === 0);
    const birthday = advance(clock).clock.year !== clock.year;
    const spellLesson = clock.slot === 1 && clock.day === 5 && !event && !birthday;
    const serviceShift = clock.slot===1 && clock.day===6 && !event && !birthday;
    const ritualShift=clock.slot===2 && clock.day===6 && !event && !birthday;
    if (clock.slot !== 0 && !event && !birthday && !spellLesson && !serviceShift && !ritualShift) return;
    for (const student of Object.values(this.s.offscreen!.learners)) {
      const c = student.character;
      const npc = world.npcs[c.id]!;
      const plan = npc.training!.paths;
      const content = plan.some(id => id.startsWith("everyday_")) ? withEveryday(this.content,plan) : this.content;
      const local = new Turn({
        ruleset: content.id, revision: 0, clock: {...clock}, player: c, seed: student.seed, rngCalls: student.calls,
        drillsToday: {}, practice: student.practice, schedule: [], fired: [], bonds: {}, log: []
      },content);
      if (birthday) {
        local.s.clock.year++;
        local.newYear();
        if (c.age! >= 4 && content.paths.speech && (c.paths.speech?.tier ?? 0) < 2) c.paths.speech = grownSpeech(content);
        continue;
      }
      if (c.age! < 4) {
        local.earlyPractice();
        continue;
      }
      if (spellLesson) {
        const spell = spellOptions(c,content).find(def => (c.magic?.spells[def.id]?.study ?? 0) < def.study);
        if (spell) local.studyMagic(spell.id);
        continue;
      }
      const studentHere = npc.moves?.some(m => m.home === world.roles.studentHome && m.year <= world.epochYear + clock.year - 1);
      if (studentHere && event?.setFlags?.includes("enrolled") && !c.flags.includes("enrolled")) c.flags.push("enrolled");
      if(studentHere && event?.setFlags?.includes("graduated") && !c.flags.includes("graduated")) c.flags.push("graduated");
      if(ritualShift){
        // An inheritor may spend this weekly evening on the next known family rite.
        const rite=content.rituals?.find(r=>r.kind==="lineage" && r.target && c.paths[r.target]?.status==="active" &&
          c.paths[r.target]!.tier===r.from && recipeKnown(c,r,content));
        if(rite && !c.injuredSlots){
          const target=ritualTarget(local.s,content,rite);
          if(target){
            if(!performRitual(local.s,content,rite,target,local.roll(20),local.emit.bind(local))){
              c.injuredSlots=3;
              c.ritualRecoveryUntil=now+4;
            }
          }else if(!(c.economy?.items[elixirId(rite.id)]??0)){
            if(!brew(local.s,content,rite.id,local.emit.bind(local)) && content.economy){
              const missing=Object.entries(rite.ingredients).find(([id,count])=>(c.economy?.items[id]??0)<count);
              if(missing)buyGood(local.s,content.economy,missing[0],local.emit.bind(local));
            }
          }
          student.calls=local.s.rngCalls;
        }
        continue;
      }
      if(serviceShift && content.economy){
        const service=c.flags.includes("enrolled")&&!c.flags.includes("graduated");
        for(const task of service?content.economy.services:content.economy.jobs){
          if(doTask(local.s,content.economy,task.id,service,local.emit.bind(local)))break;
        }
        continue;
      }
      const assessment = event && ((event.mentor && plan.includes(event.mentor.pathId) && event.mentor.npcId !== c.id) ||
        (event.exam && c.flags.includes("enrolled") && !c.examsPassed.includes(event.exam.examId) &&
          plan.some(id => Object.values(content.paths[id]!.tierGates ?? {}).flat().some(g => g.kind === "exam" && g.id === event.exam!.examId))));
      if (assessment) local.assess(event);
      for (const p of Object.values(c.paths)) {
        if (p.status === "active" && p.steps >= tierThreshold(content.paths[p.pathId]!,p.tier+1)) local.climb(content.paths[p.pathId]!);
      }
      if (clock.slot === 0 && !assessment) {
        const attribute = attributeOffers(c, content)[0];
        if (attribute) acceptAttribute(c,content,attribute.id,local.emit.bind(local));
        const offers = classOptions(c, content, clock);
        // NPCs prefer a calling supported by their first-listed specialty.
        const preferred = plan.map(id => offers.find(def => def.qualifyingPaths.some(g => g.pathId === id))).find(Boolean);
        if (preferred) chooseClass(c, content, clock, preferred.id, local.emit.bind(local));
        const next = lesson(c,plan,content,clock);
        if (next) {
          if (!c.paths[next.path.id]) local.unlock(next.path);
          else local.train(next.path.id,next.drill.id,false);
        }
      }
      student.calls = local.s.rngCalls;
    }
  }

  newYear() {
    const c = this.player;
    if (c.bornYear === undefined) return;
    c.age = this.s.clock.year - c.bornYear;
    delete c.noviceGains;
    this.emit("birthday", { age: c.age });
    const m = this.content.maturation;
    if (m && c.age >= m.fromAge && c.age <= m.toAge) {
      const grown: Partial<Record<StatId, number>> = {};
      const add = (stats: Partial<Record<StatId, number>>) => {
        for (const [k, v] of Object.entries(stats) as [StatId, number][]) {
          const before = c.stats[k];
          c.stats[k] = Math.min(100, before + v);
          grown[k] = (grown[k] ?? 0) + (c.stats[k] - before);
        }
      };
      add(m.perYear);
      for (const e of m.earned) {
        const days = Math.max(0, ...e.pathIds.map((p) => this.s.practice[practiceKey(p)]?.yearDays ?? 0));
        if (days >= e.days) add(e.bonus);
      }
      this.emit("matured", { age: c.age, stats: grown });
    }
    for (const st of Object.values(this.s.practice)) st.yearDays = 0;
  }

  /** Every scheduled event fires exactly once, when the clock reaches it. */
  fireEvents() {
    for (const e of this.s.schedule) {
      if (compare(e.at, this.s.clock) !== 0 || this.s.fired.includes(e.id)) continue;
      this.s.fired.push(e.id);
      this.emit("scheduled_event", { id: e.id, name: e.name, blocking: e.blocking });
      if (e.blocking && !this.s.pending) this.s.pending = e.id;
      if (e.id === "winter_fund_1200") invite(this.s, this.emit.bind(this));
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

  /** The player's own turn, in a world, once the Tally can be read. NPC learners reuse Turn. */
  private playing(): boolean {
    return this.player.id === "player" && !!this.content.world && manualTally(this.s);
  }

  /** Find a skill by simply doing it. It costs nothing, earns nothing and waits to be made active. */
  pickUp(id: string) {
    const path = own(this.content.paths, id);
    if (path?.pickup && this.playing() && !own(this.player.paths, id)) this.unlock(path, true);
  }

  unlock(path: PathDef, waits = !!path.pickup && !this.planned && this.playing()) {
    const status = !waits && activePathCount(this.player) < MAX_ACTIVE_PATHS ? "active" : "dormant";
    this.player.paths[path.id] = { pathId: path.id, steps: 0, tier: 0, status };
    this.emit("path_unlocked", { pathId: path.id, name: path.name, status });
    return status;
  }

  /** Bank steps, then climb as many tiers as the steps and gates allow. */
  addSteps(path: PathDef, amount: number, source: string, fromMark = false) {
    const p = this.player.paths[path.id];
    if (!p || p.status !== "active" || amount <= 0) return;
    p.steps += amount;
    this.emit("steps", { pathId: path.id, source, steps: amount, total: p.steps });
    this.climb(path, fromMark ? amount : 0);
  }

  /** Steps for something the player already knew. Knowing isn't practice, so a dormant subject earns
   *  them too. Returns what was kept: anything past a held threshold is lost, as in training. */
  credit(path: PathDef, amount: number): number {
    const p = this.player.paths[path.id];
    if (!p || p.tier >= maxTier(path)) return 0;
    const before = p.steps;
    p.steps += amount;
    this.climb(path);
    const kept = p.steps - before;
    this.emit("steps", { pathId: path.id, source: "question", steps: kept, total: p.steps });
    return kept;
  }

  /** True when the path's steps sit at a threshold whose tier gates fail. */
  isHeld(path: PathDef, p: PathProgress): boolean {
    const next = p.tier + 1;
    return next <= maxTier(path) && p.steps >= tierThreshold(path, next) && checkGates(this.player, path.tierGates?.[next], path.id).length > 0;
  }

  /**
   * Advance tiers while thresholds are met. A failing tier gate holds steps at the threshold.
   * Training steps past it are lost; Mark steps are kept in reserve and paid when the gate passes.
   */
  climb(path: PathDef, markSteps = 0): boolean {
    const p = this.player.paths[path.id]!;
    const top = maxTier(path);
    while (p.tier < top && p.steps >= tierThreshold(path, p.tier + 1)) {
      const next = p.tier + 1;
      const missing = checkGates(this.player, path.tierGates?.[next], path.id);
      if (missing.length) {
        const excess = p.steps - tierThreshold(path, next);
        const reserved = Math.min(excess, markSteps);
        p.steps = tierThreshold(path, next);
        delete p.work;
        if (reserved > 0) p.reserve = (p.reserve ?? 0) + reserved;
        this.emit("bottleneck", { pathId: path.id, tier: next, missing, reserved });
        return false;
      }
      p.tier = next;
      this.rewardTier(path, next);
      if (p.reserve) {
        p.steps += p.reserve;
        this.emit("reserve_released", { pathId: path.id, steps: p.reserve });
        p.reserve = 0;
      }
    }
    return true;
  }

  rewardTier(path: PathDef, tier: number) {
    const c = this.player;
    const stats: Partial<Record<StatId, number>> = {};
    const { stat, points, grade, talent } = tierReward(path, tier);
    let unallocated = points;
    if (stat) {
      const order = Object.keys(path.tierStats) as StatId[];
      const start = order.indexOf(stat);
      const target = [...order.slice(start), ...order.slice(0, start)].find(k => c.stats[k] <= 99);
      if (target) {
        c.stats[target]++;
        stats[target] = 1;
      } else unallocated++;
      if (path.id.startsWith("everyday_") && tier <= 4) {
        c.noviceGains ??= {};
        c.noviceGains[stat] = (c.noviceGains[stat] ?? 0) + 1;
      }
    }
    if (talent) grantTalent(c,this.content,10,this.emit.bind(this));
    c.unallocated += unallocated;
    if (grade) {
      c.seeds.push({ pathId: path.id, grade });
      c.skillSeeds = c.seeds.length;
    }
    this.emit("tier_reached", { pathId: path.id, tier, label: roman(tier), stats, unallocated,
      skillSeeds: grade ? 1 : 0, ...(grade ? { grade } : {}) });
    if (tier === maxTier(path)) this.complete(path);
  }

  /**
   * A completed path frees its slot. Meta paths (stepsPerCompletion) gain steps for every
   * completion, including the one that unlocked them, exactly once each.
   */
  complete(path: PathDef) {
    const p = this.player.paths[path.id]!;
    p.status = "dormant";
    delete p.work;
    this.emit("path_completed", { pathId: path.id });
    if (path.id.startsWith("everyday_")) return;
    // Completion happens exactly once. Only an already-active successor learns from it.
    if (path.category === "basic") {
      for (const next of Object.values(this.content.paths)) {
        if (next.category === "advanced" && next.unlockGates.some(g => g.kind === "path" && g.pathId === path.id))
          this.addSteps(next, 6, "overlap:" + path.id, true);
      }
    }
    for (const meta of Object.values(this.content.paths)) {
      if (meta.stepsPerCompletion && meta.id !== path.id) this.addSteps(meta, meta.stepsPerCompletion, `completion:${path.id}`);
    }
  }

  checkAchievements(latest: GameEvent) {
    for (const a of this.content.achievements) {
      if (this.player.achievements.includes(a.id)) continue;
      if (!a.check(this.s, latest)) continue;
      this.player.achievements.push(a.id);
      this.emit("achievement", { id: a.id, name: a.name });
      if (a.grantsAdvanced) grantTalent(this.player,this.content,a.grantsAdvanced.value,this.emit.bind(this));
      if (a.reward) {
        const path = own(this.content.paths, a.reward.pathId);
        if (path) this.addSteps(path, Math.round(a.reward.steps * talentMultiplier(this.player)), `achievement:${a.id}`, true);
      }
      // Meta paths unlocked by achievements follow the same slot policy as manual unlocks.
      for (const path of Object.values(this.content.paths)) {
        if (this.player.paths[path.id] || path.drills.length) continue;
        if (!path.unlockGates.some((g) => g.kind === "achievement" && g.id === a.id)) continue;
        if (checkGates(this.player, path.unlockGates, path.id).length === 0) {
          this.unlock(path);
        }
      }
    }
  }

  refuse(reason: string, spendSlot: boolean): TurnResult {
    this.emit("refused", { reason, slotsCharged: spendSlot ? 1 : 0 });
    if (spendSlot) this.spendSlots(1); // no do-overs: an in-world attempt that fails still costs the time
    return { state: this.s, events: this.events, refusal: reason };
  }

  achievementBonus(pathId: string): number {
    return this.content.achievements
      .filter((a) => a.bonus?.pathId === pathId && this.player.achievements.includes(a.id))
      .reduce((sum, a) => sum + a.bonus!.pct, 0);
  }

  recordPractice(pathId: string, drillId: string) {
    const day = dayIndex(this.s.clock);
    const slot = DAY_SLOTS[this.s.clock.slot]!;
    for (const key of [practiceKey(pathId), practiceKey(pathId, drillId), practiceKey(pathId, undefined, slot), practiceKey(pathId, drillId, slot)]) {
      const st = (this.s.practice[key] ??= { days: 0, yearDays: 0, streak: 0, lastDay: Number.NEGATIVE_INFINITY });
      if (st.lastDay === day) continue;
      st.streak = st.lastDay === day - 1 ? st.streak + 1 : 1;
      st.days++;
      st.yearDays++;
      st.lastDay = day;
    }
  }

  /**
   * One training session. Known-state problems (no such path, drill not yet within reach,
   * held at a threshold, dormant) cost no time. In-world failures (injured) do.
   */
  train(pathId: string, drillId: string, hard: boolean, incidental = false, aid?: Creation, minutes?: number): TrainRefusal | "discovered" | undefined {
    // A timed session (the player said how long) uses minutes; otherwise it fills the slot.
    const timed = minutes === undefined ? undefined : trainingSession(minutes);
    const hybrid = this.content.hybrids?.find(h => h.id === drillId && h.parts[0]?.pathId === pathId);
    const parts = hybrid?.parts ?? [{ pathId, drillId }];
    const ready = [];
    // Validate both components before an unlock, cost, counter or RNG draw.
    for (const { pathId, drillId } of parts) {
      const path = own(this.content.paths, pathId);
      if (!path) return { reason: `There is no path called ${pathId}.`, costsTime: false };
      if (path.category === "elite") return { reason: "Elite Paths require a milestone.", costsTime: false };
      const drill = path.drills.find((d) => d.id === drillId);
      if (!drill) return { reason: `${path.name} has no drill called ${drillId}.`, costsTime: false };
      const progress = own(this.player.paths, pathId);
      if (!progress) {
        if (hybrid) return { reason: "Both paths must be active.", costsTime: false };
        // A qualifying Basic activity can be discovered by actual practice.
        const autoUnlock = path.category === "basic" && checkGates(this.player,path.unlockGates,path.id).length === 0;
        if (!autoUnlock) return { reason: `You have not unlocked ${path.name}.`, costsTime: false };
      } else if (progress.status === "dormant") {
        const done = progress.tier >= maxTier(path);
        return { reason: done ? `${path.name} is already complete.` : `${path.name} is dormant. Make it active first.`, costsTime: false };
      }
      const tier = progress?.tier ?? 0;
      if (tier < drill.designTier) {
        return { reason: `${drill.name} is beyond you for now (needs ${path.name} tier ${roman(drill.designTier)}).`, costsTime: false };
      }
      // Repeating the foundation is not a substitute for a harder technique.
      const outgrown = (drill.designTier === 0 || path.id.startsWith("everyday_")) &&
        tier >= drill.designTier + 3 && path.drills.some(d => d.designTier > drill.designTier && d.designTier <= tier);
      // A prescribed discipline can still earn its one-time Mark, even
      // when the drill is outgrown and the next tier requires that Mark.
      if (outgrown && !hybrid && !hard && this.content.achievements.some(a =>
          a.practiceDrill === practiceKey(pathId, drillId) && !this.player.achievements.includes(a.id))) {
        const kinds = [drillStrain(drill)];
        const blocked = this.unfit(kinds, "Rest before practising.");
        if (blocked) return blocked;
        const hurt = this.toil(kinds);
        this.recordPractice(pathId, drillId);
        this.emit("training", { pathId, drillId, steps: 0, slot: DAY_SLOTS[this.s.clock.slot], discipline: true });
        this.spendSlots(1);
        if (hurt) this.injure(hurt);
        return;
      }
      if (progress && this.isHeld(path, progress)) {
        const missing = checkGates(this.player, path.tierGates?.[progress.tier + 1], path.id);
        return { reason: `${path.name} is held at its threshold: ${missing.join("; ")}.`, costsTime: false };
      }
      ready.push({ path, drill, tier, outgrown });
    }
    if (ready.every(r => r.outgrown)) {
      if (!incidental) return { reason: "You have mastered this exercise. Try a more challenging variation.", costsTime: false };
      this.emit("familiar_activity", { pathId, drillId });
      this.spendSlots(1);
      return;
    }
    if (this.player.injuredSlots > 0) return { reason: "You are injured and need to recover first.", costsTime: true };
    const kinds = [...new Set(ready.map((r) => drillStrain(r.drill)))];
    const condition = this.player.id === "player" ? trainingCondition(this.player, kinds) : { penalty: 0 };
    if (condition.refusal) return { reason: condition.refusal, costsTime: false };

    if (!hybrid && !this.player.paths[pathId] && this.unlock(ready[0]!.path) === "dormant") {
      // Discovery occupies the activity slot. Only slotted practice earns steps or rolls.
      this.spendSlots(1);
      return "discovered";
    }
    const check = preparedRoll(this.s, () => this.roll(20), aid);
    if (aid) this.emit("preparation_used", check);
    const roll = Math.max(1, check.adjusted - condition.penalty);
    if (condition.penalty) this.emit("condition_penalty", { penalty: condition.penalty });
    // Both awards see the pre-session stats and mastery tax, even when the first earns a Mark.
    const awards = ready.filter(r => !r.outgrown).map(({ path, drill, tier }) => {
      const key = path.id + ":" + drill.id;
      const repeats = this.s.drillsToday[key] ?? 0;
      const earned = sessionSteps({
        drill, tier, repeatsToday: repeats, roll, hard, hybrid: !!hybrid,
        stat: this.player.stats[drill.stat], character: this.player,
        achievementBonus: this.achievementBonus(path.id) + siblingPractice(path.id, tier, this.player),
      });
      const cost = workPerStep(path, tier, this.player);
      const progress = this.player.paths[path.id]!;
      // Carry a fraction of a step, never raw work that could be cashed out
      // at a cheaper rate on a birthday or tier change.
      const work = (earned.steps * (timed?.scale ?? 1)) / cost + (progress.work ?? 0);
      const steps = Math.floor(work + 1e-10);
      if (work - steps > 1e-10) progress.work = work - steps;
      else delete progress.work;
      return { path, drill, key, repeats, steps, quality: earned.quality, tierBefore: tier };
    });
    // The risk comes from how worn out they were going in; hard sessions tire twice as fast.
    const load = (hard ? 2 : 1) * (timed?.scale ?? 1);
    const overexerting = this.player.id === "player" ? overexertionRisk(this.player, kinds, load) : 0;
    if (this.player.id === "player") exert(this.player, kinds, load);
    for (const { path, drill, key, repeats, steps, quality, tierBefore } of awards) {
      this.s.drillsToday[key] = repeats + 1;
      if (hybrid && steps === 0) continue;
      this.recordPractice(path.id, drill.id);
      this.emit("training", { pathId: path.id, drillId: drill.id, roll, quality, repeatsToday: repeats,
        hard, steps, slot: DAY_SLOTS[this.s.clock.slot], ...(hybrid ? { hybrid: hybrid.id } : {}) });
      this.addSteps(path, steps, "training:" + drill.id);
      if (steps > 0 && tierBefore - drill.designTier < 3)
        progressClass(this.player, this.content, this.s.clock, path.id, this.emit.bind(this));
    }
    const hurt = this.risk(kinds, (hard ? HARD_INJURY_CHANCE : 0) + overexerting, overexerting > 0);
    if (timed) {
      this.emit("training_time", { minutes: timed.minutes });
      this.spendMinutes(timed.minutes);
    } else this.spendSlots(1);
    if (hurt) this.injure(hurt, pathId); // after the session's own slot, so exactly 3 future slots
    return undefined;
  }

  /** What a drill, or both halves of a hybrid, would wear out. */
  strains(pathId: string, drillId: string): Strain[] {
    const parts = this.content.hybrids?.find((h) => h.id === drillId && h.parts[0]?.pathId === pathId)?.parts ?? [{ pathId, drillId }];
    return [...new Set(parts.flatMap((p) => {
      const drill = own(this.content.paths, p.pathId)?.drills.find((d) => d.id === p.drillId);
      return drill ? [drillStrain(drill)] : [];
    }))];
  }

  /** What ordinary work on a Path wears out: a paid job, a duty or a project. */
  pathStrain(pathId: string | undefined): Strain[] {
    const drill = pathId === undefined ? undefined : own(this.content.paths, pathId)?.drills[0];
    return [drill ? drillStrain(drill) : "physical"];
  }

  /** Why this work can't be done at all right now. Being Exhausted is a risk, not a refusal. */
  unfit(kinds: readonly Strain[], whenInjured: string): TrainRefusal | undefined {
    if (this.player.injuredSlots > 0) return { reason: whenInjured, costsTime: true };
    const empty = kinds.find((k) => spent(this.player, [k]));
    return empty && { reason: SPENT_REASON[empty], costsTime: true };
  }

  /** One session's worth of any work other than training. Returns what gave out, if anything did.
   *  NPC learners reuse Turn and never tire. */
  toil(kinds: readonly Strain[]): Strain | undefined {
    if (this.player.id !== "player") return undefined;
    const p = overexertionRisk(this.player, kinds);
    exert(this.player, kinds, 1);
    return this.risk(kinds, p, p > 0);
  }

  /** Roll for an injury. A guard spell takes a physical one; it can't shield a tired mind. */
  risk(kinds: readonly Strain[], p: number, overexerted: boolean): Strain | undefined {
    if (p <= 0) return undefined;
    const kind = [...kinds].sort((a, b) => (this.player.needs?.[b] ?? 0) - (this.player.needs?.[a] ?? 0))[0]!;
    if (overexerted) this.emit("overexertion", { kind });
    if (!this.chance(p)) return undefined;
    if (kind === "physical" && absorbInjury(this.player, this.s.clock, this.emit.bind(this))) return undefined;
    return kind;
  }

  injure(kind: Strain, pathId?: string) {
    this.player.injuredSlots = Math.max(this.player.injuredSlots, INJURY_SLOTS);
    this.player.injury = kind;
    this.emit("injury", { kind, ...(pathId ? { pathId } : {}), slots: INJURY_SLOTS });
  }

  /** A slot of rest inside a batch, the same as choosing to rest. */
  restThrough() {
    if (this.player.needs) restSlot(this.player);
    this.spendSlots(1);
  }

  /** People in an attended scene or spoken to are introduced: the player can name them from now on. */
  meet(ids: string[]) {
    if (!this.s.known) return;
    for (const id of ids) if (!this.s.known.includes(id)) this.s.known.push(id);
  }

  pendingEvent() {
    return this.s.pending ? this.s.schedule.find((e) => e.id === this.s.pending) : undefined;
  }

  /** Resolve the pending blocking event: exams roll, mentors decide, flags change. */
  attend(choice?: string): TurnResult {
    const ev = this.pendingEvent();
    if (!ev) return this.refuse("Nothing is happening right now.", false);
    const available = options(this.s, ev);
    if (choice !== undefined && !available.includes(choice)) return this.refuse("That choice is unavailable.", false);
    if (choice && takeMove(this.s, choice, this.emit.bind(this)))
      return { state: this.s, events: this.events };
    this.s.pending = undefined;
    this.emit("attended", { id: ev.id, name: ev.name });
    this.meet(this.content.world?.events.find((e) => e.id === ev.id)?.cast ?? []);
    const c = this.player;
    decide(this.s, ev, choice ?? available[0], this.emit.bind(this), this.content.world);
    this.assess(ev);
    const hourglass = this.content.paths.hourglass;
    if (hourglass && this.content.world && (ev.mentor?.pathId === "hourglass" || ev.setFlags?.includes("graduated")) &&
        c.mentorApprovals.includes(`${this.content.world.roles.confidant.npc}:hourglass`) && c.flags.includes(this.content.world.roles.confidant.flag) &&
        checkGates(c, ev.mentor?.requires, "hourglass").length === 0) {
      this.addSteps(hourglass, 10, "milestone:" + ev.id, true);
    }
    for (const f of ev.setFlags ?? []) if (!c.flags.includes(f)) c.flags.push(f);
    for (const f of ev.clearFlags ?? []) c.flags = c.flags.filter((x) => x !== f);
    recallEarth(c, this.content);
    // A newly passed gate releases any path held at it.
    for (const p of Object.values(c.paths)) {
      const path = own(this.content.paths, p.pathId);
      if (path && p.status === "active") this.climb(path);
    }
    this.spendSlots(1);
    return { state: this.s, events: this.events };
  }

  studyMagic(id: string): TrainRefusal | undefined {
    const def = spellOptions(this.player,this.content).find(entry => entry.id === id);
    if (!def) return {reason:"That spell pattern is not available to study.",costsTime:false};
    const progress = this.player.magic?.spells[id];
    if (progress && progress.study >= def.study) return {reason:"You already know this spell.",costsTime:false};
    const blocked = this.unfit(["mental"], "Rest before studying a spell.");
    if (blocked) return blocked;
    const hurt = this.toil(["mental"]);
    studySpell(this.player,def,this.emit.bind(this));
    this.spendSlots(1);
    if (hurt) this.injure(hurt);
  }

  castMagic(id: string): TrainRefusal | undefined {
    const c = this.player;
    const def = this.content.spells?.find(entry => entry.id === id);
    const magic = c.magic;
    const progress = magic?.spells[id];
    if (!def || !magic || !progress || progress.study < def.study)
      return {reason:"You have not learned that spell.",costsTime:false};
    const affinity=affinityGrade(c,this.content,def.affinity);
    const cost=spellCost(c,this.content,def);
    if (magic.remaining < cost || magic.channels < def.flow)
      return {reason:"Your reserve or channels cannot sustain that spell.",costsTime:false};
    if (c.injuredSlots > 0 && def.effect !== "mend")
      return {reason:"You need to recover before you can cast that.",costsTime:true};
    if (spent(c, ["aether"])) return {reason:SPENT_REASON.aether,costsTime:true};
    if (!spellUseful(c,def,this.s.clock))
      return {reason:"There is no useful application for this spell right now.",costsTime:false};
    const hurt = this.toil(["aether"]);
    magic.remaining -= cost;
    const roll = this.roll(20);
    const total = roll + Math.floor(c.stats.mind/10) + Math.floor((c.advanced.channelcraft ?? 0)/10) + Math.floor(progress.familiarity/5);
    const passed = total >= def.dc;
    this.emit("spell_cast",{spellId:id,roll,total,dc:def.dc,passed,cost});
    if (passed) applySpell(c,def,this.s.clock,this.emit.bind(this),affinity);
    this.spendSlots(1);
    if (hurt) this.injure(hurt);
  }

  dutyStrain(): Strain[] {
    const id = this.player.classPath?.classId;
    return this.pathStrain(this.content.classPaths?.find((entry) => entry.id === id)?.qualifyingPaths[0]?.pathId);
  }

  classWork(): TrainRefusal | undefined {
    const progress = this.player.classPath;
    const def = this.content.classPaths?.find(entry => entry.id === progress?.classId);
    if (!def || !progress || (progress.rank === "adept" && progress.tier === 10))
      return { reason: "You have no unfinished Class Path.", costsTime: false };
    if (progress.lastPracticeDay === Math.floor(toSlotIndex(this.s.clock) / 3))
      return { reason: "Your Class Path has already earned its steps today.", costsTime: false };
    const kinds = this.dutyStrain();
    const blocked = this.unfit(kinds, "Rest before doing your Class duties.");
    if (blocked) return blocked;
    const hurt = this.toil(kinds);
    this.emit("class_duty", { classId: def.id, duty: def.duty });
    progressClass(this.player, this.content, this.s.clock, undefined, this.emit.bind(this));
    this.spendSlots(1);
    if (hurt) this.injure(hurt);
  }

  /**
   * An optional time skip: up to a season of ordinary days through the same per-slot transition.
   * Mornings and afternoons go to the focus list, evenings to home. Stops at a blocking scene.
   */
  skip(focus: string[], weeks: number): TurnResult {
    const manual = !this.content.world || manualTally(this.s);
    const chosen = [...new Set(focus.map((f) => skipPath(f, this.player, this.content)))];
    if (chosen.some((id) => !id || !own(this.content.paths, id)))
      return this.refuse("You can't practise that. Name one thing you'd do, like climbing or weaving.", false);
    const ids = chosen as string[];
    // A named activity starts at the drill it describes; after that the hardest one in reach.
    const first = new Map(focus.map((f) => [skipPath(f, this.player, this.content)!, activityDrill(f)]));
    const usable = (id: string) => {
      const p = own(this.player.paths, id);
      const path = this.content.paths[id]!;
      if (path.category === "elite" || path.inherited || !path.drills.length) return false;
      if (!p) return path.category === "basic" && !checkGates(this.player, path.unlockGates, id).length;
      return p.status === "active" && p.tier < maxTier(path) && !this.isHeld(path, p);
    };
    const barred = ids.filter((id) => !usable(id));
    const asleep = barred.filter((id) => own(this.player.paths, id)?.status === "dormant" && this.player.paths[id]!.tier < maxTier(this.content.paths[id]!));
    if (manual && asleep.length)
      return this.refuse(`${asleep.map((id) => this.content.paths[id]!.name).join(" and ")} ${asleep.length > 1 ? "are" : "is"} dormant. Make ${asleep.length > 1 ? "them" : "it"} active first.`, false);
    if (manual && barred.length)
      return this.refuse(`${barred.map((id) => own(this.player.paths, id) ? this.content.paths[id]!.name : "One of those skills").join(" and ")} can't be trained right now. Choose something else to put first.`, false);
    this.planned = true;
    const total = (weeks || MAX_SKIP_WEEKS) * 7 * DAY_SLOTS.length;
    const order = manual ? skipOrder(ids.length) : [];
    const sessions: Record<string, number> = {};
    const from = { ...this.s.clock };
    let used = 0;
    let turn = 0;
    // Finish on a morning, so play resumes at the start of a day.
    while (!this.s.pending && (used < total || this.s.clock.slot !== 0)) {
      let trained = false;
      if (this.s.clock.slot < 2 && order.length && used < total && !this.player.injuredSlots) {
        const preferred = ids[order[turn++ % order.length]!]!;
        for (const id of [preferred, ...ids.filter((x) => x !== preferred)]) {
          if (!usable(id)) continue;
          const path = this.content.paths[id]!;
          const known = own(this.player.paths, id);
          const drill = (!known && path.drills.find((d) => d.id === first.get(id) && d.designTier === 0)?.id) || skipDrill(path, known?.tier ?? 0);
          // A skip never works anyone past exhaustion; it turns to something else or rests.
          if (drill && exhausted(this.player, this.strains(id, drill))) continue;
          const why = drill ? this.train(id, drill, false) : undefined;
          if (!drill || (why && why !== "discovered")) continue;
          if (!why) sessions[id] = (sessions[id] ?? 0) + 1;
          trained = true;
          break;
        }
      }
      if (!trained) this.restThrough();
      used++;
    }
    const stopped = ids.filter((id) => manual && !usable(id));
    this.emit("time_skipped", {
      from, days: Math.floor(toSlotIndex(this.s.clock) / DAY_SLOTS.length) - Math.floor(toSlotIndex(from) / DAY_SLOTS.length),
      sessions, stopped, interrupted: this.pendingEvent()?.name,
    });
    return { state: this.s, events: this.events };
  }

  /** A batched season: the same per-slot transition as manual play, stopping at blocking events. */
  routine(week: RoutineSlot[], weeks: number): TurnResult {
    if (weeks < 1 || weeks > MAX_ROUTINE_WEEKS) return this.refuse(`A routine covers 1-${MAX_ROUTINE_WEEKS} weeks.`, false);
    this.planned = true;
    const total = weeks * 21;
    const aligned = week.length === 21;
    const skipped: Record<string, number> = {};
    let trained = 0;
    let classDuties = 0;
    let discovered = 0;
    let rested = 0;
    let used = 0;
    let stopReason = "completed";
    this.emit("routine_start", { weeks, slots: total });
    while (used < total) {
      const pending = this.pendingEvent();
      if (pending) {
        stopReason = `interrupted by ${pending.name}`;
        break;
      }
      const entry = week[aligned ? this.s.clock.day * 3 + this.s.clock.slot : used % week.length]!;
      let rest = (this.content.world && !manualTally(this.s)) || entry === "rest" || this.player.injuredSlots > 0 ||
        exhausted(this.player, entry === "class_work" ? this.dutyStrain() : this.strains(entry.pathId, entry.drillId));
      if (!rest && entry !== "rest") {
        const why = entry === "class_work" ? this.classWork() : this.train(entry.pathId, entry.drillId, false);
        if (!why) {
          if (entry === "class_work") classDuties++;
          else trained++;
        }
        else if (why === "discovered") discovered++;
        else {
          skipped[why.reason] = (skipped[why.reason] ?? 0) + 1;
          if (why.costsTime) this.spendSlots(1);
          else rest = true;
        }
      }
      if (rest) {
        this.restThrough();
        rested++;
      }
      used++;
    }
    this.emit("routine_end", { slotsUsed: used, trained, discovered, rested, skipped, stopReason, ...(classDuties ? { classDuties } : {}) });
    return { state: this.s, events: this.events };
  }
}

export interface ResolveOptions {
  /** The save revision the caller last saw. A mismatch means a stale or doubled commit. */
  proposals?: unknown[];
  expectedRevision?: number;
}

export function resolve(input: GameState, rawIntent: Intent | unknown, content: Content = DEMO_CONTENT, opts: ResolveOptions = {}): TurnResult {
  // Caller errors throw: they are bugs in the host, never in-world outcomes.
  if (input.ruleset !== content.id) {
    throw new Error(`This save uses ruleset ${input.ruleset}; resolve() was given ${content.id}.`);
  }
  if (opts.expectedRevision !== undefined && opts.expectedRevision !== input.revision) {
    throw new Error(`Stale turn: save is at revision ${input.revision}, caller expected ${opts.expectedRevision}.`);
  }
  const parsed = validateIntent(rawIntent);
  if (!parsed.intent) return { state: input, events: [], refusal: `That isn't an action the game understands (${parsed.error}).` };
  const intent = parsed.intent;

  // Out-of-character requests never touch state and never cost time.
  if (intent.kind === "ooc") {
    return { state: input, events: [], refusal: "Out-of-character requests cannot change the game." };
  }

  const ids = Object.keys(input.player.paths);
  if (intent.kind === "practice") ids.push(activityId(intent.activity)!);
  if (intent.kind === "skip") for (const f of intent.focus) {
    const id = skipPath(f, input.player, content);
    if (id) ids.push(id);
  }
  const t = new Turn(structuredClone(input), withEveryday(content, ids));
  const result = dispatch(t, intent, opts.proposals ?? []);
  // News reaches the player between scenes, one item a turn, or a few after a long stretch.
  if (!result.refusal && !result.state.pending && !["attend", "sleep"].includes(intent.kind))
    tellNews(t.s, ["montage", "routine"].includes(intent.kind) ? 3 : 1, t.emit.bind(t));
  lapse(t.s);
  if (!result.refusal && ["free", "visit", "train", "practice", "eat"].includes(intent.kind) && (!content.world || manualTally(t.s))) {
    const practised = t.events.filter((e) => e.type === "training").map((e) => String(e.payload.pathId));
    const asked = maybeAsk(t.s, content, practised);
    if (asked) t.emit("question_asked", asked);
  }
  result.state.revision++;
  // Hand back copies so callers can't mutate the committed log through the event list.
  return { ...result, events: structuredClone(result.events) };
}

function dispatch(t: Turn, intent: Exclude<Intent, { kind: "ooc" }>, proposals: unknown[]): TurnResult {
  const s = t.s;
  const c = s.player;
  const content = t.content;

  const pending = t.pendingEvent();
  if (intent.kind === "improvise") {
    if (!content.world || !manualTally(s) || !own(content.paths, intent.pathId))
      return t.refuse("That project is unavailable.", false);
    if (pending && !remainingActions(s, pending.id))
      return t.refuse("There is no field action available for that project.", false);
    const reason = makeProject(s, content.world, intent, () => t.roll(20), t.emit.bind(t));
    if (reason) return t.refuse(reason, false);
    if (pending) {
      const used = s.projectActions ??= {};
      used[pending.id] = (used[pending.id] ?? 0) + 1;
    } else {
      const hurt = t.toil(t.pathStrain(intent.pathId));
      t.spendSlots(1, intent.npcId);
      if (hurt) t.injure(hurt);
    }
    return { state: s, events: t.events };
  }
  if (intent.kind === "attempt") {
    if (!pending || !content.world || !attempt(s, intent, () => t.roll(20), t.emit.bind(t)))
      return t.refuse("That approach is unavailable here. No time has passed.", false);
    return { state: s, events: t.events };
  }
  if (pending && intent.kind !== "attend" && !(intent.kind === "free" && options(s, pending).length)) return t.refuse(`${pending.name} is happening now. See it through first.`, false);

  const automatic = content.world && !manualTally(s);
  if (automatic && !["free", "rest", "attend", "routine", "skip", "eat", "sleep"].includes(intent.kind))
    return t.refuse("The Tally is still hidden. Childhood practice happens on its own.", false);

  switch (intent.kind) {
    case "brew_elixir": {
      if(!brew(s,content,intent.recipeId,t.emit.bind(t)))return t.refuse("This preparation is unavailable or ingredients are missing.",false);
      const hurt = t.toil(["mental"]);
      t.spendSlots(1);
      if (hurt) t.injure(hurt);
      return {state:s,events:t.events};
    }
    case "perform_ritual": {
      const recipe=content.rituals?.find(r=>r.id===intent.recipeId);
      const target=recipe&&ritualTarget(s,content,recipe,intent.affinityId);
      if(!recipe||!target)return t.refuse("The ritual cannot proceed under these conditions.",false);
      const passed=performRitual(s,content,recipe,target,t.roll(20),t.emit.bind(t));
      const hurt = t.toil(["aether"]);
      t.spendSlots(1);
      if (hurt) t.injure(hurt);
      if(!passed){
        c.injuredSlots=Math.max(c.injuredSlots,3);
        c.injury="aether";
        t.emit("ritual_injury",{slots:3});
      }
      return {state:s,events:t.events};
    }

    case "work":
    case "merit_service": {
      if(!content.economy || !doTask(s,content.economy,intent.taskId,intent.kind==="merit_service",t.emit.bind(t)))
        return t.refuse("That task is unavailable.",false);
      const task = [...content.economy.jobs, ...content.economy.services].find((d) => d.id === intent.taskId);
      const hurt = t.toil(t.pathStrain(task?.pathId));
      t.spendSlots(1);
      if (hurt) t.injure(hurt);
      return {state:s,events:t.events};
    }
    case "buy":
      if(!content.economy || !buyGood(s,content.economy,intent.itemId,t.emit.bind(t)))
        return t.refuse("That purchase is unavailable or you cannot afford it.",false);
      t.spendSlots(1);
      return {state:s,events:t.events};

    case "accept_attribute":
      if (!acceptAttribute(c,content,intent.target,t.emit.bind(t)))
        return t.refuse("That attribute is unavailable or all slots are occupied.",false);
      return {state:s,events:t.events};
    case "study_spell":
    case "cast_spell": {
      const why = intent.kind === "study_spell" ? t.studyMagic(intent.spellId) : t.castMagic(intent.spellId);
      return why ? t.refuse(why.reason, false) : {state:s,events:t.events};
    }

    case "choose_class": {
      if (!chooseClass(c, content, s.clock, intent.classId, t.emit.bind(t)))
        return t.refuse("That Class Path is unavailable.", false);
      return { state: s, events: t.events };
    }
    case "class_work": {
      const why = t.classWork();
      return why ? t.refuse(why.reason, false) : { state: s, events: t.events };
    }
    case "practice": {
      const pathId = activityId(intent.activity)!;
      // A first try starts with the basics, even if the word names something harder (reading).
      const basics = own(c.paths, pathId) ? undefined : own(content.paths, pathId)?.drills.find((d) => d.designTier === 0)?.id;
      const why = t.train(pathId, basics ?? activityDrill(intent.activity)!, false, true, undefined, intent.minutes);
      return why && why !== "discovered" ? t.refuse(why.reason, false) : { state: s, events: t.events };
    }
    case "train": {
      const aid = workFor(s, intent.workId);
      if (intent.workId && !aid) return t.refuse("That preparation is unavailable.", false);
      const why = t.train(intent.pathId, intent.drillId, intent.intensity === "hard", false, aid, intent.minutes);
      return why && why !== "discovered" ? t.refuse(why.reason, false) : { state: s, events: t.events };
    }

    case "montage": {
      if (intent.slots < 1 || intent.slots > MAX_MONTAGE_SLOTS) return t.refuse(`A montage covers 1-${MAX_MONTAGE_SLOTS} slots.`, false);
      const parts = content.hybrids?.find(h => h.id === intent.drillId && h.parts[0]?.pathId === intent.pathId)?.parts;
      t.emit("montage_start", { pathId: intent.pathId, drillId: intent.drillId, slots: intent.slots });
      let done = 0;
      let stopReason = "completed";
      t.planned = true;
      while (done < intent.slots) {
        const blocker = t.pendingEvent();
        if (blocker) {
          stopReason = `interrupted by ${blocker.name}`;
          break;
        }
        if (c.injuredSlots > 0 || exhausted(c, t.strains(intent.pathId, intent.drillId))) {
          t.restThrough();
          done++;
          continue;
        }
        const before = t.events.length;
        const why = t.train(intent.pathId, intent.drillId, false);
        if (why === "discovered") {
          done++;
          stopReason = "discovered dormant path";
          break;
        }
        if (why) {
          if (why.costsTime) t.spendSlots(1);
          stopReason = why.reason;
          break;
        }
        done++;
        const stop = t.events.slice(before).find((e) => (e.type === "bottleneck" || e.type === "path_completed") &&
          (e.payload.pathId === intent.pathId || parts?.some(p => p.pathId === e.payload.pathId)));
        if (stop) {
          stopReason = stop.type === "bottleneck" ? `bottlenecked before tier ${roman(stop.payload.tier as number)}` : "path completed";
          break;
        }
      }
      t.emit("montage_end", { slotsUsed: done, stopReason });
      return { state: s, events: t.events };
    }

    case "skip":
      return t.skip(intent.focus, intent.weeks);

    case "routine":
      return t.routine(intent.week, intent.weeks);

    case "visit": {
      if (!content.world) return t.refuse("No world loaded.", false);
      const why = visit(s, content.world, intent.npcId, intent.action, proposals, t.emit.bind(t));
      if (why) return t.refuse(why, false);
      t.meet([intent.npcId]);
      // A paid conversation provides at most one incidental language step a day.
      t.pickUp("speech");
      const spoken = content.paths.speech;
      const speech = c.paths.speech;
      if (intent.action === "talk" && spoken && speech?.status === "active" && speech.tier < 2 &&
          s.practice[practiceKey("speech", "conversation")]?.lastDay !== dayIndex(s.clock)) {
        t.recordPractice("speech", "conversation");
        t.addSteps(spoken, 1, "conversation");
      }
      if (Object.hasOwn(MINUTE_VISITS, intent.action)) t.spendMinutes(actionMinutes(intent), intent.npcId);
      else {
        const hurt = intent.action === "help" ? t.toil(["physical"]) : undefined;
        t.spendSlots(1, intent.npcId);
        if (hurt) t.injure(hurt);
      }
      return { state: s, events: t.events };
    }
    case "attend":
      return t.attend(intent.choice);

    case "answer": {
      const marked = answerQuestion(s, content, intent.text);
      if (!marked) return t.refuse("There's no question waiting for an answer.", false);
      const { path, text, answer, correct } = marked;
      const steps = correct ? t.credit(path, marked.steps) : 0;
      t.emit("question_answered", { pathId: path.id, question: text, correct, answer, steps });
      t.spendMinutes(ANSWER_MINUTES);
      return { state: s, events: t.events };
    }

    case "eat": {
      const portion = intent.portion ?? "meal";
      eat(c, portion);
      const { minutes } = NEEDS.portions[portion];
      t.emit("ate", { minutes, portion });
      t.spendMinutes(minutes);
      return { state: s, events: t.events };
    }

    case "sleep": {
      t.sleep(intent.minutes);
      return { state: s, events: t.events };
    }

    case "rest": {
      if (c.needs) restSlot(c);
      t.emit("rest", {});
      t.spendSlots(1);
      return { state: s, events: t.events };
    }

    case "breakthrough": {
      const path = own(content.paths, intent.pathId);
      const p = own(c.paths, intent.pathId);
      if (!path || !p) return t.refuse(`You have not unlocked ${intent.pathId}.`, false);
      if (path.inherited) return t.refuse("Inherited Paths require an alchemical ritual.",false);
      if (p.status !== "active") return t.refuse(`${path.name} is not active.`, false);
      const next = p.tier + 1;
      if (next > maxTier(path) || p.steps < tierThreshold(path, next)) {
        return t.refuse(`You are not at a breakthrough point on ${path.name}.`, false);
      }
      const missing = checkGates(c, path.tierGates?.[next], path.id);
      if (missing.length) return t.refuse(`Breakthrough blocked: ${missing.join("; ")}.`, false);
      t.climb(path);
      t.spendSlots(1);
      return { state: s, events: t.events };
    }

    case "unlock_path": {
      const path = own(content.paths, intent.pathId);
      if (!path) return t.refuse(`There is no path called ${intent.pathId}.`, false);
      if (own(c.paths, path.id)) return t.refuse(`You already have ${path.name}.`, false);
      if (path.inherited) return t.refuse("This lineage can only be inherited at birth.",false);
      const missing = checkGates(c, path.unlockGates, path.id);
      if (missing.length) return t.refuse(`${path.name} is not open to you: ${missing.join("; ")}.`, false);
      t.unlock(path);
      t.spendSlots(1);
      return { state: s, events: t.events };
    }

    case "drop_path": {
      const path = own(content.paths, intent.pathId);
      const p = own(c.paths, intent.pathId);
      if (!path || !p || p.status !== "active") return t.refuse(`${intent.pathId} is not an active path.`, false);
      const lost = p.steps - tierThreshold(path, p.tier) + (p.reserve ?? 0);
      p.steps = tierThreshold(path, p.tier); // completed tiers are kept, partial progress is lost
      p.reserve = 0;
      const workLost = p.work ?? 0;
      delete p.work;
      p.status = "dormant";
      t.emit("path_dropped", { pathId: path.id, tier: p.tier, stepsLost: lost, workLost });
      return { state: s, events: t.events };
    }

    case "reactivate_path": {
      const path = own(content.paths, intent.pathId);
      const p = own(c.paths, intent.pathId);
      if (!path || !p || p.status !== "dormant") return t.refuse(`${intent.pathId} is not a dormant path.`, false);
      if (p.tier >= maxTier(path)) return t.refuse(`${path.name} is already complete.`, false);
      if (activePathCount(c) >= MAX_ACTIVE_PATHS) return t.refuse(`All ${MAX_ACTIVE_PATHS} path slots are full.`, false);
      p.status = "active";
      t.emit("path_reactivated", { pathId: path.id });
      return { state: s, events: t.events };
    }

    case "allocate": {
      const n = intent.amount;
      if (n < 1 || n > c.unallocated) return t.refuse(`You have ${c.unallocated} unallocated point(s).`, false);
      if (ADVANCED_ATTRIBUTE_IDS.includes(intent.target as AdvancedAttribute)) {
        const attribute = intent.target as AdvancedAttribute;
        const previous = c.advanced[attribute];
        if (previous === undefined) return t.refuse(`You have not awakened ${attribute}.`, false);
        if (n > 100 - previous) return t.refuse("Advanced attribute limit is 100.", false);
        c.advanced[attribute] = previous + n;
      } else if (STAT_IDS.includes(intent.target as StatId)) {
        const stat = intent.target as StatId;
        const room = 100 - c.stats[stat];
        if (n > room) return t.refuse(`${stat} can only take ${room} more point(s).`, false);
        c.stats[stat] += n;
      } else {
        return t.refuse(`Cannot allocate to ${String(intent.target)}`, false);
      }
      c.unallocated -= n;
      t.emit("allocated", { target: intent.target, amount: n });
      return { state: s, events: t.events };
    }

    case "free": {
      // Flavor only. The text is the player's claim, never a fact: nothing mechanical changes.
      t.emit("free_action", { description: intent.description.slice(0, MAX_FREE_TEXT), status: "player_claim" });
      // One new skill at a time, so each can be explained.
      const found = intent.uses?.find((id) => own(content.paths, id)?.pickup && !own(c.paths, id));
      if (found) t.pickUp(found);
      // Questions within an unresolved decision never advance past its deadline.
      if (!pending) t.spendMinutes(actionMinutes(intent));
      return { state: s, events: t.events };
    }
  }
}
