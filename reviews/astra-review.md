# Astra review of airpg

**Verdict — keep the Bellreach and the deterministic resolver. Block campaign integration until one ruleset can carry a character from awakening through graduation.** In a seeded run the child reached the first Hourglass cap at ten without meeting a teacher. Even with perfect exam scores that character could never earn Blade Adept under the current stat rules. The most urgent balance problem is which accomplishments are possible and when.

## Scope and evidence

The checked-out `main` at `528f877` contains only LICENSE. These are separate Git snapshots. Line numbers below refer to **W** unless marked otherwise. Use `git show 00edc38:content/world/paths.yaml | cat -n` or substitute the indicated revision and path.

| Key | Revision | What it contains |
| --- | --- | --- |
| W | PR #3 `00edc38` | World, opening, YAML compiler, XP engine, tests and companion design |
| P | PR #1 `26da876` | Step engine, path slots, Talent, tests and chapter-based research |
| C | PR #2 `f360060` | Revised platonic relationship policy and graduation timeline |

For readability, `src/` and `test/` are under `packages/engine/`, YAML paths are under `content/world/`, and `notes/` means `research_notes/AI DM academy RPG design/`. I inspected the source and tests and ran targeted in-memory Node probes against the Git blobs, stripping TypeScript and expanding constructor parameter properties. Ruby YAML supplied the parsed data to W's actual `compileWorld` (zero errors on stock content). I did not run Vitest, the package's YAML parser or a live chat pipeline. The latter is still planned (`docs/DESIGN.md:89–107`). Findings about future prompts, persistence and dreams are design risks.

## Who can change the game?

**Critical — a missing argument removes childhood gates.** Create an awakening state with `newGameFromWorld`, then call `resolve(s, {kind:"unlock_path", pathId:"blade"})`. I got Blade level 1 at age four. Passing compiled content correctly refuses. The default demo has empty Blade and Circles prerequisites, and the save carries no ruleset identity (`src/engine.ts:187–195,262–270`, `src/content.ts:8–15,25–31,116`, `src/types.ts:100–109`). The test helper always supplies content (`test/world.test.ts:19–27`). Bind saves to an immutable compiled ruleset and version, and isolate the fixture. This is a caller error a future model adapter could make, with no need to forge XP.

**Critical — the age floor can fail open.** Setting parsed `content_notes.romance_min_age` to `NaN` produced zero compile errors and `romanceAllowed(...,"tamsin_reed").ok === true` at ages four and five. Both comparisons against NaN are false. Test the actual loader with YAML `.nan` too. A missing start birth year becomes NaN, NPC birth years get a type-only check, and a quoted false flag is truthy. The helper trusts cached player age while deriving NPC age from the clock. An undefined age also explicitly passes ordinary age gates (`src/world.ts:111–120,202,318–330,441–460,490–509`, `src/progression.ts:108–109`). Stock content does correctly keep Imogen locked in 1202 (`test/world.test.ts:164–194`).

Require safe integer years and policy thresholds, literal true, valid clock ranges, consistent birth data, and explicit role and kin restrictions. Compute both ages from the same Ringing Day clock. Enforce graduation and staff/student exclusions independently of age. While locked, omit attraction entirely from saves, prompts, reflections and UI, reject romantic evidence before scoring, and permit no retroactive credit. C `docs/COMPANIONS.md:235–245,293–312` describes stronger rules than W implements. Replace C's later-birthday example with Imogen turning 18 on Ringing Day 1203. Everyone ages together (`world.yaml:37–38,55–56`). Test both 17/18 permutations, unknown data, adult staff with a student, family, rollback and an ineligible pair's empty romance state.

**High — content validation leaves numerical authority with the author of a data file.** W `src/world.ts:98–104,230–299,310–340,404–407` checks selected references but casts the mechanics. Duplicate path IDs overwrite definitions. An empty `path_levels.all` satisfies every condition, so a Mark can fire on a refusal (`src/engine.ts:59–64,118–134`). Duplicate Mark IDs can stack bonuses via the filter at lines 137–141. A huge growth value caps a stat in one gain. Starting paths bypass unlock gates. An unbounded tier cap drives a linear loop in `src/progression.ts:31–41`. Validate finite bounded rewards, growth, tiers, starts, prerequisites and unique IDs before compilation. Explicitly specify allowed starting exceptions. Check exam IDs, mentor qualifications, arc predicates and reachability. Reject missing required files and prevent play from partial compiler results (`src/load.ts:17–40`).

**High — the model boundary is incomplete.** Typed OOC and free-text claims grant no direct XP in the existing cheat corpus. Those tests start after classification (`test/engine.test.ts:96–138`). A malformed intent can fall through the switch, an inherited ID like `constructor` can reach a missing drills array, and free text is saved verbatim up to 500 characters (`src/engine.ts:145–150,187–199,274–281`). Parse unknown input strictly, check own IDs and legal actions, and distinguish malformed requests from time-costing in-world failures. Test mixed OOC and action text, counterfeit status headers, commands embedded in names and rumors, and retries. Keep seed, save, clock and content server-owned. Commit once per turn ID and expected save revision. Narration retries must reuse the committed outcome and RNG position (`src/rng.ts:12–22`, `notes/llm_game_master_architecture.md:133–143`).

**Relationship values are exposed at the proposal boundary.** Ten identical +50 proposals for a fictitious NPC yield ten accepted +3 entries. There is no relationship writer yet, so this is a dangerous contract, not a demonstrated +30 change. The test requires acceptance (`src/proposals.ts:4–36`, `test/engine.test.ts:124–138`). Retire deltas as specified in `docs/COMPANIONS.md:177–208,302–318`. Even the replacement lets the model specify witnesses, polarity and due dates. Derive those from committed scenes, accepted promises and co-location. Deduplicate by source event, recipient and effect across retries, hearsay and direct observation. Never turn a rumor, invented minor NPC or prior-life answer into a credential, mentor or deed.

## Progression and pacing

W uses cumulative XP, levels and a separate breakthrough index. P has basic/advanced/elite ladders, active/dormant paths and allocation, with hard-coded definitions and no age gate (W `src/types.ts:20–65`, P `src/types.ts:30–84`, P `src/engine.ts:23–52`). Use P's categories with W's world restrictions. Define which named thresholds map to each tier and migrate gate direction explicitly. W checks on leaving a tier, P on entering one. P `notes/gifted_mechanics_from_chapters.md:3,11–27,40–43` supersedes the uncertainties in `notes/gifted_paths.md:42–49`. Keep airpg's own slot count and tune against playable time.

### W — one legal childhood run

Seed 7, awakening, no knack, compiled content on every call. Use normal single sessions to the listed level, unlock new paths explicitly, break through at Letters 5 immediately, Footing 5 at five and Breath 5 at seven. Rest one slot at a time until each necessary birthday, including ten. No state edits, exams or witnesses.

| Age | Drill and target | Sessions |
| --- | --- | ---: |
| 4 | Letters reading to 5, then 10 | 4 + 31 |
| 4 | Breath feeling_the_well to 5, Footing heath_runs to 5 | 9 + 2 |
| 5 | Footing heath_runs to 10 | 36 |
| 7 | Breath feeling_the_well to 10, Circles glyphs to 10 | 68 + 50 |
| 10 | Blade sparring to 10, Hourglass stillness to 10 | 28 + 551 |

The run ended in Frosttide 1194, week 4. Circles needs levels alone, so neither reading fluency nor the Breath 10 breakthrough matters. Dual Foundations repeats the two level checks. Dask intervenes only after 551 sessions of forbidden practice (`paths.yaml:41–44,59–61,87–109,124–138,184–187`, `world.yaml:89`). Give illicit study a real access cost, witnesses and consequences, or require supervised access. Preserve the intended age-ten Blade introduction (`opening.yaml:155–157`).

**Hard ceilings even after exams are implemented.** Awakening starts at Body 4 and Mana 6. Max Footing and Novice Blade yield 4 + 18×0.5 + 9 = **22 Body** against 30. Max Breath and First Circle yield 6 + 14×0.5 + 9 = **22 Mana** against 30. Cradle Footing starts at unlock level 1, giving 1 + 9×0.5 = **5.5 Body** at its Body 8 gate. Wards needs Spirit 25. Even granting all Breath and Bellcraft gains gives 10 + 3.5 + 9.5 = **23**, making forbidden Hourglass the only remaining pre-Wards Spirit source. See `opening.yaml:17–39`, `paths.yaml:10–25,46–78,81–129`, `src/progression.ts:128–136`. Add earned physical maturation and an independent ward-service route, then prove both starts can graduate.

**Drill and achievement exploits.** High-design drills give full credit immediately. In a fresh seed-7 run one heath run takes Footing 2 to 5 via First Steps. Reading works before speech. A Whole Sentence offers 200 XP exactly at the cap and banks **zero**. Perfect requires a stat of at least 20, so The Count Holds cannot occur on the early Breath drills. Capped single sessions still emit training while montages stop. Seven scattered sparring days satisfy “forms without a miss,” and evening runs count as Dawn Habit (`src/engine.ts:96–115,145–176,215–229`, `src/world.ts:388–407`, `src/progression.ts:44–56`, `paths.yaml:143–183`). Price verified challenges, gate drills by actual ability and access, and pay capped Marks with a defined next-tier benefit. Three slots and four effort allow a hard session plus two normal ones every day. Injury immediately burns one of its three slots (`src/engine.ts:66–80,172–176`). Specify whether it costs two or three future actions and test exactly that.

### P — the academy budget

Seed 7, fresh state per path, consecutive normal single actions, one repeated drill. The last two columns inject only that path's exam pass before action 120 to isolate pacing, as the suite manually supplies passes (P `test/engine.test.ts:118–134`). These are slot budgets, not simulated class timetables.

| Drill | 250 actions, as shipped | 250 with pass | 756 with pass |
| --- | --- | --- | --- |
| Blade sparring | V, 400 | VII, 961 | VIII, 1,995 |
| Circles glyphs | V, 600 | VII, 1,307 | VIII, 2,338 |
| Footwork ladder, no exam | V, 353 | V, 353 | VII, 992 |

P `docs/DESIGN.md:45–55,63` budgets ~250 free slots per year. Blade VIII arrived at action 509 and Circles VIII at 714. Their combination for Hourglass already exceeds three years of discretionary slots on this strategy. Classes need to grant meaningful practice. Footwork outgrows its only drill at III. Sparring pays 9 versus forms' 6 from day one. Hourglass never outgrows stillness before completion. Total thresholds for rare Wards (3,750) and legendary Hourglass (4,800) are below uncommon Circles (6,000). Measure prerequisites and post-unlock sessions separately before increasing multipliers (P `src/progression.ts:13–34,46–84`, `src/content.ts:9–76`). Early Bloom's global +10% encourages rushing one path. Its year-one check would refer to age four if ported literally (P `src/content.ts:117–121`).

**Slots and rewards.** Six authored paths cannot fill eight slots. Steadfast gains 10 per other completion, so even five completions only reach I (50), never II (300) or III (1,200). Dropping partial credit can make even I unreachable. Completion frees a slot before automatic meta activation and the triggering completion itself counts. Test that ordering, a dormant meta path, full-slot manual unlock/reactivation, repeated drop cycles, and exactly-once rewards. Allocation spends all requested points even above the 100 cap. Reject excess or charge only the increase (P `src/engine.ts:101–107,151–181,329–378`, `test/engine.test.ts:89–116,143–153`).

## The clock must settle consequences before the next action

The Census is slot **52** from the opening, calculated as (14 + 3) × 3 + 1. Two 21-slot montages cannot reach it. The test passes on a bottleneck (`test/world.test.ts:127–136`). Start one slot before it with a trainable character. Assert the exact event ID, landing slot and pending decision. Repeat with rest, free, illegal attempts, training, a montage ending exactly there and simultaneous events. Today only montages inspect blockers. Resting through the event silently discards the opportunity. Nonblocking school never fires. Neither ruleset provides a real exam or approval action. W schedules only opening beats and accepts arbitrary exam IDs (`src/engine.ts:180–185,202–244`, `src/world.ts:235–257,462–463`, `test/engine.test.ts:68–87`, P `src/engine.ts:263–326`).

Eleven years mean **8,316 slots**, then another week to the entrance trial. Implement seasonal routines as interruptible weekly plans using the same slot transition as manual play. Resolve deadlines, birthdays, moves, classes, daily needs and weekly faction actions exactly once. Record attendance, absence, results, retakes and mentor decisions. Compare manual and batched projection, RNG and ordered mechanical events across New Year. Repeatedly cloning the full log and scanning training history scales poorly (`src/engine.ts:193`, `src/world.ts:392–402`). Index distinct practice days and snapshot projections. Record committed intents, content version, elapsed slots and RNG position. Current events share references with the returned log and refusals omit the time charge (`src/engine.ts:59–64,131–135`).

**Schedules need exceptions and life changes.** Bryn is at the shrine during her own bedside scene. Varen defaults to Thornwall during supper in Lowbell. Tamsin stays at the mill through school and Ilse never transfers (`opening.yaml:79–104,135–136`, `schedules.yaml:19–38`, `src/world.ts:479–488`). Give dated events precedence over era schedules, then weekday, season and home. Track player location and travel too. Harrowgate is two days away, yet the age-eight fair and age-twelve Census conflict with the prose's travel rule from fourteen (`geography.yaml:71`, `docs/world/OPENING.md:70,91–94`). Author escorted exceptions. Specify whether Hollow time affects local experience only so it cannot bypass birthdays (`geography.yaml:37–42`).

## Memory and the automatic dream

Keep the recent transcript, dated facts and rebuild-from-source recap (`docs/DESIGN.md:56–83`, `notes/memory_and_dream_consolidation.md:23–32,149–153,233–242`). The proposed maximum prompt totals **20k** against ~16k. Reserve space for authoritative state, present characters and unresolved commitments first. Trim lower-priority recollections, deduplicate retrieved scenes against recent turns and test a crowded assembly.

**A session boundary must have zero mechanical effect.** Dream step 7 and `docs/COMPANIONS.md:265–269` assign simulation, decay and promise outcomes to consolidation. Closing chat twice could advance a front twice, while continuing uninterrupted could postpone a penalty. Move all elapsed-time work into the engine. The dream worker gets a read-only snapshot and permission to write only versioned memory drafts, summaries and reports. Never let dream facts feed gates, witness lists, social evidence, faction standing or discovery. Keep factual claims from free actions, character creation and rumors attributed to their speaker.

- Archive turns at commit. Explicit close or idle timeout queues one durable job keyed by campaign, branch, session and final event sequence. Recover abandoned jobs on startup. Publish atomically only against the matching history. On resume, use the last valid recap plus uncovered turns. On rollback invalidate descendant memories and embeddings.
- Filter by audience, discovery, time interval and branch **before** retrieval. Require source IDs for extracted facts. Never merge a minor NPC into an authoritative identity by name. Exclude future and private facts from narrator cards, including “doesn't know” lists. Ilse's sheet already assumes a smudged register before the player's choices (`npcs/lowbell.yaml:9,21–23`, `opening.yaml:131–132`). Store that as a conditional outcome.
- Test duplicate, failed, stale and malicious dreams against identical full engine state and log, including RNG and social axes. Quiz against independent event truth. Ask who witnessed the stopped bell, what Ilse recorded on each branch, and what Maud could know two days later. Require abstention when evidence is absent (`history.yaml:16`, `npcs/lowbell.yaml:70–85`, `notes/worldbuilding_and_time.md:178–188`).

## Bellreach, childhood and Thornwall

Keep **Lowbell**, **Old Tamar**, **Thornwall** and **Tally**. Brass filings, bread and the missing stroke make the clock personal. “Circles” is clear if each threshold has a distinct visible cost. Keep the cozy scenes between threats (`geography.yaml:51–65`, `opening.yaml:57–77`, `docs/world/WORLD.md:220–225`). Reconcile the newborn's clear adult memories in `world.yaml:16–18` with the fever at four. Cradle needs a real awakening event and prior-life visibility flag. Born on the final evening of 1184, the child is three elapsed years old at Ringing Day 1188 and four by local reckoning. Say “the night before you were counted four.” Distinguish the first Great Bell in year zero from the wider protective network after 880 (`history.yaml:3–7`).

**Faction motives are strongest when someone has to pay.** The Crown needs officers, Aubrecht needs status and debt relief, Saltash wants a road, and the Marchwardens need funds (`factions.yaml:5–25,63–82`, `nations.yaml:12–14,26–28`). Let Saltash offer to refinance Aubrecht in return for a road survey. A Warden escort then leaves fewer guards for Lowbell. Give Castellane a named advocate and the Moot a veto price. Separate the Choir's detection from the Court's search. Weekly action selection needs resources, prerequisites, targets, counterplay and observable consequences. Four Writ portents cannot simply advance one per week across 396 childhood weeks. Anchor them to the 1191 illness and 1198 trial. If funding fails, let service or a sponsor preserve age-15 entry at a cost (`fronts.yaml:4–19,38–50`, `history.yaml:21–27`).

| Player age | Playable decision and later consequence |
| --- | --- |
| 4–6 | Tell Ilse about the stones or protect Oswin's secret. Spend a season repairing the escapement and earn his witness. |
| 7–9 | Test Bryn's report against the missing sheep. Decide who accompanies the fair trip and who stays to watch the stones. |
| 10–12 | Back Bryn's enlistment against Hesper's wishes. Carry Rhodri's letters or keep the patrol route confidential. Give Aveline's silence a cause. |
| 13–14 | Choose between wages for the mill, merit preparation and helping a rival testify about fees. Let the result determine sponsorship terms. |

These build on `npcs/family.yaml:16–30,45–59,84–87` and `opening.yaml:129–157`. Resolve the duplicated two-dark-stones climax in 1188 versus the age 7–9 payoff by making the first outage temporary and the later failure persistent (`fronts.yaml:29–36`). Clarify why a twelve-year-old attends an under-twelve Census, perhaps as a clerk (`world.yaml:57`).

**Thornwall needs nine playable terms.** The treaty and three halls supply a credible reason to mix rivals (`history.yaml:10–13`, `geography.yaml:81–94`). I suggest year one placement, shared foundations and practical exams, year two mixed-nationality field teams and a disputed road mission, year three supervised specialisation, licensing and a public defence of the Concord. Set an actual weekly class budget, exam weeks, remediation, service alternatives and a Ringing Day 1202 graduation event. Stagger peer cohorts by birth year or explain exceptions. Tamsin is 16 and Imogen 14 in 1199 (`docs/world/WORLD.md:202–210`). Keep published graduate benchmarks visible after mapping to tiers (`world.yaml:101–116`, `notes/lumencia_academy.md:55–60`).

## Would trust feel earned?

Directional trust, respect and affection, named reasons and the talk ceiling are worth keeping. The proposed thresholds require deeds, but several scenes require the stage they should earn (`docs/COMPANIONS.md:145–162,199–224`). Give beats explicit entry conditions, resulting stage, refusal and repair routes. Validate the graph at compile time.

- **Tamsin** has the best continuity from rent to scholarship. Let her refuse cash but accept a shift swap that costs the player training. Restore the missing Theory and stipend scenes from `docs/COMPANIONS.md:91–95` to `npcs/lowbell.yaml:48–68`. Carry childhood trust forward even if Acquaintance was passed years ago.
- **Corisande and Imogen** should disagree over who controls the debt letters. Corisande's Friend beat depends on a Close friend secret. Let her share a redacted page first. Imogen can refuse to expose a client even after a successful library break-in (`npcs/companions.yaml:20–36,52–66`).
- **Rhodri** needs a dated fostering move before four years of homesickness. His third beat already requires Close friend. **Aveline** needs Confidant for the fourth beat that earns it. Let her choose a truthful omission at Close friend, with consequences from her commander. Dask requires Confidant and has no arc at all (`npcs/companions.yaml:79–95,111–127`, `npcs/academy.yaml:45–63`).
- **Pacing needs a budget.** Three bonds at two slots weekly consume 216 of 250 free slots annually, five consume 360. Define maintenance versus active pursuit. Dwell alone totals ten weeks, short of the term-two Confidant floor. Test optimal rotation, neglect, betrayal and repair. Faction standing needs thresholds and one bounded member-opinion contribution recalculated weekly so unchanged friendships cannot mint reputation forever (`docs/COMPANIONS.md:175,236–238,320–325`, `research_notes/companions/relationship_research.md:18–22,46–48`).

## Top 10 improvements by impact

Proposed new files carry a **+**. Each row includes an acceptance check.

| Rank | Change and proof | Files touched |
| ---: | --- | --- |
| 1 | Bind one versioned step ruleset to each campaign. A world save cannot use demo gates or silently change rules on reload. | `src/{types,engine,content,progression,world}.ts`, `paths.yaml`, `docs/DESIGN.md` |
| 2 | Centralize age and role eligibility. Malformed ages and both underage permutations produce no attraction state or prompt fields. | `src/{world,progression,types}.ts`, `test/world.test.ts`, `docs/COMPANIONS.md`, + `packages/dm/src/cards.ts` |
| 3 | Validate unknown intents and all content before use. Reject duplicate IDs, inherited keys, invalid numbers, empty predicates and unapproved starts. | `src/{load,world,engine,proposals}.ts`, `test/{engine,world}.test.ts` |
| 4 | Route every action and routine through one scheduler. Census, exams, mentor decisions and retakes resolve once under manual and batched play. | `src/{calendar,engine,types}.ts`, + `src/scheduler.ts`, `opening.yaml`, `test/world.test.ts` |
| 5 | Repair stat ceilings and class budgets. Prove both starts can progress through legal training to graduation, including a Wards route without Hourglass. | `opening.yaml`, `paths.yaml`, `world.yaml`, + `test/campaign.test.ts` |
| 6 | Gate drills, reward qualifying deeds and tune effective sessions across seeds. Test cap waste, dormant paths, full slots and Steadfast completion. | `src/{progression,engine,content}.ts`, `paths.yaml`, `test/engine.test.ts` |
| 7 | Replace deltas with verified social events. Repeated talk cannot earn Friend, duplicate evidence pays once and standing stays stable without new deeds. | `src/{types,proposals}.ts`, + `src/relationships.ts`, `factions.yaml`, + `test/relationships.test.ts` |
| 8 | Separate simulation from automatic recall. Replaying a dream leaves every engine field unchanged and a rollback cannot leak future knowledge. | `docs/{DESIGN,COMPANIONS}.md`, + `packages/dm/src/{memory,dream}.ts`, + `packages/dm/test/dream.test.ts` |
| 9 | Give NPCs dated moves and factions constrained weekly turns. Verify Bryn's departure, Maud's rumor delay and divergent Writ outcomes. | `src/world.ts`, + `src/worldTick.ts`, `schedules.yaml`, `fronts.yaml`, `factions.yaml`, `history.yaml` |
| 10 | Complete peer and mentor arcs and all nine terms. Every mandatory beat has a reachable entry and a tested consequence for refusal. | `npcs/{family,lowbell,companions,academy}.yaml`, `opening.yaml`, + `academy.yaml`, `docs/world/{WORLD,OPENING}.md` |

The first end-to-end test I would ship is one family promise, one witnessed drill and one Census decision. Replay it manually, by routine and across a session close. The same actions must leave identical stats, time, relationships and knowledge, including who has yet to learn the secret.
