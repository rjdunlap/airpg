# airpg design

A chat RPG set in a magic academy. An AI DM describes the world and asks what you do next. A deterministic rules engine owns every number, date and unlock, so you can't talk your way into power. Inspired by OOC's *Lumencia Academy* (world bible, status header, tiered Arms/Magic ladders) and Ellake's *Gifted* (slow, earned path progression). Original setting and names; neither work is copied.

Companions, relationships and faction standing: [`docs/COMPANIONS.md`](COMPANIONS.md).

World bible (the Bellreach) and the childhood reincarnation opening: [`docs/world/WORLD.md`](world/WORLD.md), [`docs/world/OPENING.md`](world/OPENING.md), data in [`content/world/`](../content/world/).

Full research with sources: [`reports/AI DM academy RPG design.md`](../reports/AI%20DM%20academy%20RPG%20design.md). Raw notes: [`research_notes/`](../research_notes/).

## 1. Separation of powers

| Owner | Owns | Never does |
|---|---|---|
| **Engine** (`packages/engine`, no LLM code) | stats, path XP/levels/tiers, achievements, inventory, clock, schedules, faction clocks, event log, dice | narrate |
| **Narrator** (strong model) | prose, NPC voices, 3 suggested actions | write state, roll dice, decide success |
| **Parser / Scribe / Dreamer** (small model) | intent JSON, soft proposals, post-session memory | grant XP, stats, items, paths |

Why: persuasive phrasing raised unearned successes from 3.6% to 17–43% across 22 models (CoC-Seduce, 2026), and five open-source AI-DM engines independently settled on "the narrator proposes, code disposes".

## 2. Turn loop

1. **Parse**: player text → `Intent` (no outcome field). OOC requests are split off and never touch state.
2. **Validate**: path unlocked, drill exists, effort/time available, not injured, gates met. Illegal → refusal, and the slot is still spent (no do-overs).
3. **Resolve**: seeded d20 in code, modifiers from the ledger only.
4. **Commit**: append to the immutable event log, update projections.
5. **Narrate**: from committed events + state slice + triggered lore + recent turns. Suggested actions are generated from legal moves.
6. **Scribe**: proposes soft deltas (relationship ±3, rumors, minor NPCs) → `validateProposals`. Anything numeric is rejected.
7. **Consistency check**: reject prose that contradicts the outcome (success on a failed roll), regenerate.

Every turn starts with a status header: `Year 1, Term 1, Week 3, Tuesday afternoon · Training Yard · Clear`.

## 3. Progression (implemented in `progression.ts`)

- **Curve**: XP to next level = `10 × D × L^1.6`. D = 1 / 1.5 / 2.5 / 4 for common / uncommon / rare / legendary. Aptitude can cut cost by at most 40%.
- **Session XP** = drill base × quality (d20 + stat/10 → ×0.5/1/1.5/2) × `0.8^repeats today` × challenge (×0.25 if drill is 5+ levels below you) × hard (×1.5, 8% injury) × mastery tax `1/(1 + totalLevels/100)` × achievement bonus.
- **Effort**: 4 per day; normal session 1, hard 2.
- **Achievements**: one-time, 5–20× a session's XP plus a small permanent % bonus (Gifted-style). Rare paths are impractical without them.
- **Two-currency tiers**: XP is held at the tier cap ("bottleneck") until breakthrough gates pass: stat grade, exam, mentor sign-off, achievement or another path's level.
- **Paths are earned**: unlock gates are checked against logged behavior. Declaring "I become a Time Mage" does nothing.
- **Milestones**: each path level grants stat points; stats show as letter grades (F, E-, E, E+ … A+, S).
- **Fixed power scale**: published early (e.g. Third Circle is a strong graduate; a handful of archmages sit at the top), so growth means something.

Starter paths: Blade (common), Circles (uncommon), Wards (rare, needs Circles 5 + Spirit 25), Hourglass (legendary, needs Blade 10, Circles 10 and *Dual Foundations*).

## 4. Time and world

- **Clock**: 3 slots/day (morning, afternoon, evening), 7-day weeks, 12-week terms, 3 terms/year (756 slots, roughly 250 free for training once classes and events are scheduled). Only the engine advances it.
- **Montage**: train for up to 21 slots in one turn. Stops early at a blocking scheduled event (exams), at a tier bottleneck, or on refusal.
- **NPC schedules** (next): Stardew-style tables keyed by term/weekday/slot/weather, so "where is the professor Thursday night?" costs no LLM call.
- **Off-screen world** (next): Dungeon World *fronts* (dangers, impulses, grim portents) and weekly faction turns (Force/Cunning/Wealth 1–8, one goal, one action, 1–2 lines of gossip).
- **Level of detail**: L0 on-scene NPCs get full LLM dialogue; L1 nearby NPCs get schedules plus one daily digest call; L2 everyone else is pure code.
- **Knowledge**: facts have IDs, witnesses and secrecy. NPCs learn by witnessing, being told or role; rumors spread in code. NPCs may only voice facts they know.
- **World bible**: versioned YAML canon (read-only to the narrator), small keyed entries injected under a token budget, triggered by text *and* by engine state (every present NPC's sheet). Public/private fields; secrets revealed only when the engine sets `discovered`. New lore made in play lands in a draft tier.

## 5. Memory and the dream pass

Memory is narrative recall only. The engine database is the authority. Order of trust: **engine DB > canon facts > entity sheets > summaries > retrieved snippets**.

**Per-turn prompt (~16k tokens, stable → volatile so prompt caching covers the prefix)**

| Block | Budget | Cached |
|---|---|---|
| Tools + DM rules + world bible core | 3–5k | yes |
| "Previously on" + active quests + player arc | 1–2k | per session |
| Authoritative state (engine-rendered) | 0.5–1k | no |
| Triggered entity sheets | 1.5–3k | no |
| Retrieved verbatim snippets + dated facts | 1.5–3k | no |
| Last 4–8 turns verbatim | 3–6k | no |

**Dream pass** (async, cheap model, after every session):

1. Archive the raw transcript immutably, chunked by scene with in-game timestamps.
2. Reconcile against the engine event log: narrated state changes with no engine event become flavor notes, never stats.
3. Extract atomic facts (subject, predicate, object, valid-from, source turns, canon/belief/rumor, who knows it).
4. Merge duplicate entities; retire contradicted facts with `valid_to` instead of deleting.
5. Per-NPC reflections for L0/L1 NPCs (Generative Agents style: importance-weighted insights citing memories).
6. Rebuild the "Previously on" summary from canon facts + transcripts, never from the last summary.
7. Simulate off-screen time: schedules, faction turns, front portents for the elapsed days.
8. Promote draft lore to canon or discard it; decay trivia priority (never delete).
9. Validate, write a human-readable dream report, keep it roll-backable.

**Memory tests**: an auto-generated canon quiz (who is dead, where is X, what does NPC Y know) run after each dream pass.

## 6. Tech stack

TypeScript monorepo, SQLite (+ sqlite-vec for embeddings), Claude API with strict tool use. Narrator: Sonnet 5.5 or Opus 5.5. Parser, scribe, dreamer: Haiku 5.5.

```
packages/engine   rules, curve, calendar, event log, dice   (done: first slice)
packages/dm       Claude loop, prompts, memory, dream pass   (next)
apps/web          chat UI, status header, mechanics panel, "what the DM remembers" drawer
content/          world bible YAML, paths, NPCs, schedules
```

## 7. Testing

`npm test` runs the engine suite, including a **cheat corpus** (OOC demands, "as a prodigy I succeed", declaring a path, training locked paths, invented drills, absurd montages, narrator proposals of XP/stats/items) that must produce zero progression change. To add: seeded golden transcripts, secret-leak tests, a token budget gate on the static prompt, the canon quiz.

## 8. Roadmap

1. ✅ Engine slice: paths, curve, training, effort, injury, achievements, tier gates, calendar, montage, proposal validator, cheat tests.
2. SQLite persistence + event-sourced save/load + rollback.
3. `packages/dm`: intent parser → engine → narrator loop in a CLI chat.
4. Exams and mentors as engine-run scheduled events.
5. Memory tiers + dream pass + canon quiz.
6. World bible YAML, NPC schedules, fronts, faction turns. *(Canon, schedules and fronts as data: done, `content/world/`. Next: season-long childhood time-skips, front clocks and faction turns in code.)*
7. Web UI.

## Open questions

- **Gifted's real mechanics**: Royal Road blocks automated chapter reads, so the path/step/milestone model above comes from reader reviews. Reading the Glossary chapter (fiction 181303, "Glossary - Maps") and chapters 0–15 would confirm how paths unlock, steps per milestone and tier names.
- ~~Setting details: name of the academy, departments, factions, starting character creation.~~ First pass in `docs/world/`.
- Share of XP from achievements vs training (no published guidance; tune in play).
