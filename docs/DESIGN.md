# airpg design

A chat RPG set in a magic academy. An AI DM describes the world and asks what you do next. A deterministic rules engine owns every number, date and unlock, so you can't talk your way into power. Inspired by OOC's *Lumencia Academy* (world bible, companion relationships, romance and the AI RPG architecture) and Ellake's *Gifted* (slow, earned path progression). Original setting and names; neither work is copied.

Companions, relationships and faction standing: [`docs/COMPANIONS.md`](COMPANIONS.md).

World bible (the Bellreach) and the childhood reincarnation opening: [`docs/world/WORLD.md`](world/WORLD.md), [`docs/world/OPENING.md`](world/OPENING.md), data in [`content/world/`](../content/world/).

The engine can hold more than one world (`WORLDS` in `packages/engine/src/load.ts`). Each is a folder of YAML with its own `roles` (home, school, family name, gossip, who you can tell the truth to) and `narration` (pet name, example, comedy rules) in `world.yaml`. Story choices can be written wholly in YAML: a label, a result, trust, standing, flags and `needs`. The second world is [Stairhead](world/STAIRHEAD.md).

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
2. **Validate**: path unlocked, drill exists, time available, not completely spent, not injured, gates met. Illegal → refusal. A failed attempt in the world still spends the slot; asking for a Path that isn't open doesn't, and the player isn't told its requirements.
3. **Resolve**: seeded d20 in code, modifiers from the ledger only.
4. **Commit**: append to the immutable event log, update projections.
5. **Narrate**: from committed events + state slice + triggered lore + recent turns. Suggested actions are generated from legal moves.
6. **Scribe**: proposes evidence, rumors or minor NPCs → `validateProposals`. Anything numeric is rejected.
7. **Consistency check**: reject prose that contradicts the outcome (success on a failed roll), regenerate.

Every turn starts with a status header: `Year 1, Term 1, Week 3, Tuesday afternoon · Training Yard · Clear`.

## 3. Progression (implemented in `progression.ts` + `engine.ts`)

The supplied *Gifted* summaries informed the tier thresholds and reward split. Practice costs, cap handling, challenge adjustments, the Greater seed at V and the specific Elite rewards are airpg tuning decisions.

| Category | Tiers | Base cumulative thresholds | Reward |
|---|---|---|---|
| Basic | I–X | 10, 25, 50, 100, 250, 500, 1,000, 2,500, 5,000, 10,000 | One fixed point each at I–VIII, then one unallocated at IX and two at X |
| Advanced | I–V | 10, 50, 200, 500, 1,000 | One fixed plus two unallocated at I and II, then one Path-specific Minor, Lesser and Greater seed respectively |
| Hourglass | I–III | 10, 100, 500 | Talent at I if absent, then three and five unallocated points |
| Steadfast (demo) | I–III | 1, 6, 24 completions | Three, three and five unallocated points |

Fixed points cycle through one to three stats in YAML order. When a whole point cannot fit, try the next relevant stat. If none can fit, give one unallocated point. Airpg keeps its 0–100 scale. Starting tiers are reflected in the starting profile and never paid again.

Rarity multiplies Basic thresholds. For Advanced Paths it scales training cost instead. Divide the session result by four times rarity before III and eight times rarity thereafter. Save fractional steps between sessions. A rare Advanced Path needs 18,000 units of practice before bonuses, compared with 15,000 for an uncommon Basic. Completing a listed Basic prerequisite while its Advanced successor is active adds six steps once. Elite Paths never accept drills. Each qualifying later Dask review and graduation can grant ten steps to an active licensed Hourglass holder who confided in Dask after his fourth scene. The present calendar provides only enough opportunities for Hourglass I.

**Rules**

- **Practice per session** = drill base × quality (d20 + stat/10 → ×0.5/1/1.5/2) × `0.8^repeats today` × outgrown drill (×0.25 once you're 3+ tiers past it) × hard (×1.5, 8% injury) × mastery tax `1/(1 + activeTiers/50)` × talent × achievement bonus.
- **Exhaustion** replaces any daily training allowance. A day is limited by the time things take and by three meters from 0 (rested) to 100 (nothing left): physical, mental, and aether, which appears once the player first works with it. A standard two-hour session adds 16 to its own kind and 10 to the body and mind otherwise; a hard one doubles that, and being awake adds 2.5 an hour to body and mind. Tired from 35 (−2 on the roll), Exhausted from 70 (−4). A worn-out mind limits aether work too. A night clears everything, a slot of rest takes off 25 and an hour's nap 20.
- **Overexertion**: going on while Exhausted is allowed, at a 15% chance of injury per session at 70 rising to 45% near 100. At 100 that kind of work is refused. An injury stops training for three slots and is physical, mental (burnout) or aether (burned channels). Routines, montages and time skips rest instead of pushing on. Careful play gives about five sessions a day, as the old count of four did in practice, and pushing on earns slightly less over time than stopping.
- **Path slots**: 10 active at most. Every unlock stays in the library, even at tier zero. With all ten slots occupied, a new discovery goes directly to the dormant library. Discovery uses the activity’s time slot without a training roll, exertion or progress. Explicitly slot it later to earn steps. A skill the player finds by simply doing it (`pickup`: Walking, Speech, Climbing and Running) also arrives dormant, even with slots free, so the first ones teach slotting: the game names the skill and offers “Make Walking active”. A skill the player sets out to train takes a free slot by itself. Dropping keeps earned tiers and permanently discards all partial steps and reserves. Reactivation costs no new prerequisites. Finishing frees the slot permanently.
- **Everyday practice** takes a full time slot and follows the Basic payout. Walking retains the ID `footing`. Tea preparation trains Brewing. Unclassified activities use Mind. Generated Paths cannot grant Marks or meta-Path credit. The cost of training through IV is `1 + floor(n/2)²`, where n counts earlier generated I–IV rewards aimed at that stat this year. Dropping cannot reset the counter. A birthday resets it. This discourages inventing new names for easy rewards.
- **Variants** use a subject and verb, such as `sarethi reading`. Each occupies a separate slot. A sibling at IV or above grants a 25% bonus through III for the same verb. Dormant Paths retain prerequisites and can qualify for sibling catch-up. They earn no steps and have no general multiplier. Authored hybrid drills pay 65% per component with independent challenge and repetition checks and a shared roll.
- **NPCs** have private practice counters, seeds, stats, exams and Paths. Each named character rotates through the training plan on their YAML sheet from age four. Enrolled classmates spend alternate mornings on their first specialty. Exam and mentor checks use the canonical calendar. This models one morning practice opportunity a day independently of location schedules.
- **Tier gates**: some tiers also need an exam, mentor sign-off, stat grade or achievement. Steps are held at the threshold, and anything past it is lost, until you break through.
- **Talent** is an advanced attribute that the *Early Bloom* achievement opens (basic tier VII in your first term). Each point adds +1% to all step gains. Only unallocated points raise it, so talent compounds the way it does in Gifted.
- **Unallocated points** from late basic tiers, advanced tiers and elite tiers can go into a stat or into talent.
- **Achievements** are one-time. They give lump steps (boosted by talent), small permanent % bonuses, open advanced attributes, or unlock elite paths.
- **Paths are earned.** Declaring "I become a Time Mage" does nothing.
- **Stats** are 0–100, shown as letter grades (F, E-, E, E+ … A+, S).

**Pacing check.** Across seeds 1–20, a Spirit 30 character with Walking and Letters at I and one focused Wards session each day averaged 14.25 steps over 21 days at entry and 12.9 at III using the interlock drill. This measures a controlled practice schedule, not a full character build. See `packages/engine/test/rewards.test.ts`.

### Discovery and practice

Before age four the Tally records childhood gains automatically. Each week, Speech earns one step from age one and Walking earns one from age two, stopping at I. The same rule applies to young NPCs while the clock is running. The fever remains a blocking event. A pre-awakening routine advances time with no directed drills. The chat hides the library until manual access begins. Afterward a paid conversation adds at most one incidental Speech step a day until II, if slotted. This can trigger a separate one-time Mark.

A four-year-old starts with neither Walking nor Speech. Talking to someone finds Speech, and moving finds the skill that matches what they did, so walking finds Walking, a ladder finds Climbing and a chase finds Running: the parser lists them in a free action's `uses`, and the engine accepts only `pickup` Paths there, one a turn. Walking and Speech (`pickup: first_day`) are found at the end of the first day if still missing. Finding one costs nothing and earns nothing. Spoken and written language are separate: Speech covers listening and talking, and Letters covers reading and writing and opens at Speech II.

An explicit slot of ordinary practice can discover a Basic Path. Trivial motions such as wiggling or flailing are excluded. A familiar pot of tea can still occupy the morning after Brewing III, but improving now requires varying the technique. Each generated drill stops at three tiers above its starting level when a harder drill is available. Authored introductory drills follow the same rule. Other authored drills retain diminishing returns. An outgrown hybrid component earns neither steps nor practice credit. A solo drill prescribed by a pending Mark can still count toward the required days for the usual exertion, with no training steps. This keeps Iron Routine achievable even at the Swordsmanship VIII gate.

The chat lists earned Paths. The parser can recognize eligible discoveries without receiving a checklist. The engine retains detailed eligibility failures for diagnostics. Render the DM's prose and library in player views, keeping raw engine events and saves private.

### Real questions

Some knowledge Paths ask the player, not the character, a real question. The player answers in their own words and earns steps for knowing. The questions and accepted answers are in `content/world/questions.yaml`; Arithmetic makes its own sums. The rules are in `packages/engine/src/questions.ts`.

- **When.** After practising one of these subjects, always. After another ordinary action (talking, eating, looking around), about one time in three. At most one a day, none on the first day, and none during decisions, skips or routines. Subjects in an active slot come first.
- **Difficulty** follows the Path's tier. The hardest question within reach comes first.
- **Marking** is done in code from a list of accepted wordings, never by the model. It ignores filler words, plurals and one slip in a longer word, and rejects lists and "this or that". The model only decides whether the player was trying to answer.
- **Credit** is one good session of the hardest drill in reach (7 steps at tier 3), with no exhaustion. It respects tier gates. A dormant subject earns it too, because remembering isn't practice.
- **One try.** After a miss the right answer is shown, and that question can come back after 60 days. A question answered right never returns. Ignoring one costs nothing: it goes when the morning, afternoon or evening ends.
- The narrator brings the subject up in the scene. The exact words come from the engine and appear below the story, and the answer is never stored in the save or sent before the player has replied.

### Class Paths and Tally privacy

At twelve, earned Path tiers determine available Class Paths, including tiers retained in the dormant library. Six initial Classes cover Marchguard, Spellwright, Lampkeeper, Clockwright, Heathscout and Clerk. The player can defer the choice. A Class occupies its own single slot in addition to ten ordinary active Paths. The engine rejects a second selection. The chat accepts an explicit selection such as Choose Marchguard or the command `/class class_marchguard`. Class selection is permanent.

A day of productive, appropriately challenging practice in a related Path, or a paid shift spent on the Class's authored duty, earns eight Class steps. The daily cap is shared between both activities. Career duties take one slot and tire like one session, including in weekly routines. The Basic Class uses the ten-tier Basic thresholds and completes in 1,250 productive days, roughly five uninterrupted Bellreach years. Completion promotes the Class to Adept. Most Classes award a Lesser Seed at Basic X and a Greater Seed at Adept X. Spellwright instead increases core capacity at Basic X and channel throughput at Adept X. Adept doubles the thresholds, and completing it adds an Advanced Attribute slot. The rewards remain provisional. NPCs choose from their earned Class options according to their training priorities and gain Class steps from qualifying practice. Adult NPC career history before the campaign starts remains unmodelled.

A Tally is private to its owner. The DM receives the player's own Tally as private information and never receives other characters' actual Path tiers, Classes, attributes or Skills from their NPC cards. Schools assess skill and potential through observable exams and performance. Voluntary disclosures may be discussed as claims. The Census glass detects echoes in a soul without displaying its Tally. An Unmoored child's unusual behavior and soul echo can expose their identity.

### Spells and Advanced Attributes

Martial disciplines track their individual weapons, including Swordsmanship, Archery, Spearwork and Knifework. Aether Shaping measures stable pattern practice. Spell knowledge is separate. Internal save and prerequisite IDs `blade` and `circles` still refer to Swordsmanship and Aether Shaping. There is no parallel public power ladder. The academy's subject performance and qualifications assess demonstrated ability.

Available spell patterns are authored in YAML. Each study shift takes one time slot and tires the mind. Earned related Path tiers make a pattern available even when dormant. Bell-light requires three study shifts, Cushion of Air six, Balm of the Lamp eight, and Windwall ten. Casting takes reserve and a time slot, adds aether exhaustion and rolls against the spell's difficulty. A successful effect illuminates, wards against the next physical practice injury, or reduces injury recovery time. Ongoing effects and casting without a useful application cannot generate more familiarity. Useful successful casts improve familiarity once per day, up to 20. Familiarity, Mind and Fine Thread improve casting checks, while Mana influences effect strength or duration.

The initial core has capacity 12, with a reserve that recovers one unit per elapsed slot, and channels permit flow 4. Daily depletion cannot raise the core or channels. Spellwright completion upgrades capacity by four at Basic X and channels by one at Adept X. Casting beyond current flow is refused. Risky overcasting and spell invention require later authored rules. NPCs spend an additional weekly study slot on available spell patterns.

Advanced Attributes occupy two dedicated slots, expanded by one for Adept Class completion. Earned offers include Enduring Step at Walking X, Clear Thought at Letters X, and Fine Thread at Aether Shaping VIII or Wards III. They start at 10 on the engine's existing scale. Enduring Step makes all work less tiring, down to half at 100. Clear Thought adds one study unit per twenty. Fine Thread adds one to a casting check per ten. Unallocated points improve accepted attributes up to 100. Existing Talent rewards still grant Talent automatically if room exists, otherwise the earned offer waits. The player chooses optional offers explicitly.

### Birth features and inherited Paths

Birth profiles are authored in the world and copied into character state at creation. The default core holds 12 units with channel flow 4. Noble birth does not automatically grant a lineage. Corisande inherits Aubrecht Lineage and Enduring Step. Imogen inherits Saltash Lineage with a 20-unit core and flow 5. Tamsin has a 10-unit core and flow 3, and Rhodri has a slightly larger ordinary core. An innate Advanced Attribute uses one of the two ordinary Advanced Attribute slots. These are original sample profiles for tuning the differences between characters.

An inherited Path begins at Tier I, occupies one ordinary active Path slot, and stays in the library if unslotted. Its starting benefit is recorded in the birth profile and cannot be earned again. The private Tally reveals birth features when it becomes readable. No ordinary drill, explicit unlock, or Mark reward advances a lineage. Only a successful verified lineage ritual advances the higher thresholds. Rare ingredients have engine-owned prices and inventory counts. Species-specific biology remains a proposal. Players cannot select or alter a birth profile through narration.

### Affinities, preparations and Merits

An ordinary character starts with one affinity slot, usually empty. Aveline has a private Weak Glow affinity at birth. Saltash Lineage II and completed Adept Spellwright each open one additional slot. The grade ladder is Weak, Moderate, Strong and Potent. Affinities belong to the character independently of Path slots and spell knowledge.

Authored recipes in `content/world/paths.yaml` consume specific ingredients through a paid brewing shift and produce one stored elixir. Affinity recipes require age twelve and Letters V or Herbalism III. Lineage recipes are known to their inheritors from twelve. The engine checks access to the recipe, an evening slot, aether exhaustion and the relevant affinity or inherited Path before consuming that elixir and rolling against the ritual difficulty. A failed attempt consumes it and causes three future recovery slots. Acquisition opens a Weak affinity if room exists. Tempering requires increasingly expensive amber preparations, and raises exactly one grade per successful ritual. A Tempest union replaces Gale and Tide with a hybrid at the lower constituent grade. Related spell costs fall by one or two units, with weaker benefits for constituent affinity magic. The ritual conditions and numerical tuning are original. Weather-dependent alignment and additional ingredient sources need future work.

Lineage II and III require separate progressively expensive elixirs and the current inherited Path to be active. Aubrecht preparations strengthen Enduring Step. Saltash's second awakening adds an affinity slot and its final awakening raises core capacity. NPC inheritors use their own weekly evening opportunities to shop, brew and attempt the next eligible rite with independent rolls.

The economy has separate coin and Merit balances. A paid village job grants two coins per day at most, starting from eight. Enrolled students earn eight Merits for a qualified service shift per week and twelve for each first passed examination. Retakes, claims, and coin payments cannot generate repeat Merit rewards. The academy shop uses Merits for rare reagents. Silverleaf is bought with coins from a house supplier, including at the weekly market during enrollment. A hostile supplier closes access or doubles prices at the documented standing thresholds. No currency conversion exists. These prices are provisional. Class rankings, tuition payments, wider equipment, inventory sale and tutoring remain future work.

### Further design proposals

The supplied research suggests the following directions. These are proposals for later work.

- **Skills.** Offer three original choices tied to a seed's Path and grade. Award practice only for relevant engine-resolved use, independently of Path advancement. Activation alone earns nothing. Test evolution at 100 through Superior before extending the scale. Distinguish fast learned actions and sustained effects from spells with a preparation time. Both draw from the same reserve and channel budget, with sustained effects occupying some flow until released.
- **Development.** Evaluate a separate age-dependent physical baseline against the existing 0–100 stats and birthday growth. A migration must preserve the meaning of gates, exams and starting profiles without counting growth twice.
- **Teachers.** Model scheduled lessons as paid opportunities for discovery and technique instruction. Compare trained and self-taught students on the same calendar. The research supplies no universal tutor multiplier.
- **Magic expansion.** First-contact instruction, risky overcasting, more hybrid spells and spell invention require further rules.
- **Discovery.** For future alternate routes, use authored feats or qualifying sets of Paths. A player's description alone cannot satisfy either condition.

**Not built yet.** Three initial Skill slots, consuming a Seed for one of three choices, skill progress through relevant uses and evolution at 100, retention and trading of unused Seeds, and tutors with a teaching bonus. Learned Skills will be permanent. A rare, costly removal ritual may be considered later as an exceptional authored event. There is no routine Skill deletion, replacement or Class reset. Everyday Marks in Bellreach are distinct from rare, major Boons. Social Paths should gain steps from actual interactions without granting control over another person’s relationships. Tutor pricing, gear and broader trade still need authored rules.

**Academy layer ideas.** Placement exams should measure technique and adaptability as well as results, with separate practical magic and academic tests. Offer electives, limited weekly ranking challenges and merit rewards for placement and service. A challenge should use the actual combat resolver and both participants' independent capabilities. NPCs should be able to challenge each other and rankings should be reconciled on the engine's calendar. Merits buy instruction, study access and supplies. Exam standards govern promotion and attrition. Combat resolution should account for practiced technique, position, equipment, magical throughput and physical capabilities. Weapon reach, defensive choices, preparation time and channel load can allow a technically skilled person to win a difficult matchup. Large combined advantages should remain decisive. Future Boons should apply only to verifiable, exceptional engine events, with explicit conditions and one-time awards; routine injuries, repeated challenges or self-created danger cannot be repeatable reward sources.

## 4. Time and world

- **Clock**: 3 slots/day (morning, afternoon, evening), 7-day weeks, 3 terms/year of 17, 17 and 18 weeks (364 days, 1,092 slots, roughly 250 free for training once classes and events are scheduled). Only the engine advances it.
- **Montage**: train for up to 21 slots in one turn. Stops early at a blocking scheduled event (exams), at a tier bottleneck, or on refusal.
- **Time skips**: always optional. The player picks a length (up to a season, or until the next scene) and up to three things to train, most important first, or none. Mornings and afternoons go to that list (3:2:1), evenings to home, through the same per-slot transition as manual play, so a skip never earns more than playing it out. It stops at a blocking scene and ends on a morning. A skip typed without a training choice asks for one and spends no time.
- **Sleep and hunger**: a night's sleep always ends at the morning bell. Meals at home are implied; hard training burns food, so a full morning of drills leaves you Hungry before noon.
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
| Tools + DM rules + world bible core | 3–4k | yes |
| "Previously on" + active quests + player arc | 1–2k | per session |
| Authoritative state (engine-rendered) | 0.5–1k | no |
| Triggered entity sheets | 1.5–2k | no |
| Retrieved verbatim snippets + dated facts | 1.5–2k | no |
| Last 4–8 turns verbatim | 3–5k | no |

These are target allocations. The current implementation fits the serialized request into 15,000 UTF-8 bytes and checks the provider's input count against 16,000 tokens. Mandatory state comes first, followed by recent turns, recap and distinct retrieved snippets. Oversized mandatory requests fail before resolution.

**Dream pass** (async, cheap model, after every session). **It has zero mechanical effect.** The dreamer gets a read-only snapshot of the engine state and log and may write only versioned memory drafts, summaries and reports. Dream output never feeds gates, witness lists, social evidence, faction standing or discovery. Closing the chat twice, or never, leaves every engine field identical; all elapsed-time work (schedules, faction turns, portents, relationship decay, promise outcomes) runs inside the engine's per-slot clock, the same for manual play and routines.

1. Archive the raw transcript immutably, chunked by scene with in-game timestamps.
2. Reconcile against the engine event log: narrated state changes with no engine event become flavor notes, never stats.
3. Extract atomic facts (subject, predicate, object, valid-from, source turns, canon/belief/rumor, who knows it).
4. Merge duplicate entities; retire contradicted facts with `valid_to` instead of deleting.
5. Per-NPC reflections for L0/L1 NPCs (Generative Agents style: importance-weighted insights citing memories).
6. Rebuild the "Previously on" summary from canon facts + transcripts, never from the last summary.
7. *(Moved to the engine.)* Off-screen time is simulated by the clock as slots pass, never here.
8. Promote draft lore to canon or discard it; decay trivia priority (never delete).
9. Validate, write a human-readable dream report, keep it roll-backable.

Jobs are keyed by campaign, branch, session and final event sequence, recovered on startup, and published atomically only against the matching history; a rollback invalidates descendant memories. Retrieval filters by audience, discovery, time and branch **before** search, and extracted facts must cite source turns.

**Memory tests**: an auto-generated canon quiz (who is dead, where is X, what does NPC Y know) run after each dream pass, with abstention required when evidence is absent, and a replay test: running a dream (or a duplicate, failed or malicious one) leaves the engine state, log and RNG position byte-identical.

### Engine contracts added after the Astra review

- **Ruleset binding.** Every campaign stores `ruleset` (for example `bellreach@14`). `resolve` throws if called with different content, so a world save can never fall back to demo gates. `expectedRevision` rejects stale writes.
- **Strict intents.** Unknown kinds or fields, wrong types and inherited keys are refused without spending time.
- **Routines and attend.** A `routine` intent plays up to 18 weeks of 21 slots through the exact per-slot transition manual play uses (tested identical, including RNG). Scheduled events fire once; a blocking event sets `pending` and stops the routine. Only a final `attend` choice resolves it. While choices are available, `free` permits in-scene conversation without advancing time. In a field encounter, `attend` can spend a move or `attempt` can test an active Path against a supported objective. Both leave the decision pending. Exams roll d20 + stat/10 against a DC; mentor reviews approve or decline with the missing gates.
- **Step ladders.** Use §3 for the ladders and rarity treatment. Drills above your tier are refused. A Mark earned at a held threshold waits in `reserve` and is paid when the gate opens.
- **Maturation.** Children gain small yearly stat growth, plus a bonus for 40+ practice days on a path that year, so academy stat gates are reachable by legal play. `test/campaign.test.ts` plays both starts to graduation with routines alone and checks Swordsmanship VI, Aether Shaping VI and Wards, with the Hourglass still locked.
- **Evidence proposals.** The narrator may only propose `evidence` (closed kinds, about someone present), `rumor` (unverified) or a `minor_npc` that doesn't reuse a canon name. No proposal carries a number.

## 6. Tech stack

TypeScript workspaces, SQLite and Claude strict tool use. Hosts choose the narrator and smaller model IDs. The first memory implementation uses text retrieval. Semantic retrieval and the canon quiz remain planned.

```
packages/engine   rules, step tiers, calendar, event log, dice   (done: first slice)
packages/dm       Claude loop, prompts, memory, dream pass
apps/web          chat UI, status header, mechanics panel, "what the DM remembers" drawer
content/          world bible YAML, paths, NPCs, schedules
```

## 7. Testing

`npm test` runs the engine suite, including a **cheat corpus** (OOC demands, "as a prodigy I succeed", declaring a path, training locked paths, invented drills, absurd montages, narrator proposals of XP/stats/items) that must produce zero progression change. To add: seeded golden transcripts, secret-leak tests, a token budget gate on the static prompt, the canon quiz.

## 8. Roadmap

1. ✅ Engine slice: path categories and step tiers, slots and dormant paths, training, exhaustion, injury, talent, achievements, tier gates, calendar, montage, proposal validator, cheat tests.
   - Next in the engine: skills from Skill Seeds, tutors, electives and combat.
2. SQLite persistence + event-sourced save/load + rollback.
3. `packages/dm`: intent parser → engine → narrator library implemented. CLI pending.
4. Exams and mentors as engine-run scheduled events.
5. Memory tiers + dream pass + canon quiz.
6. World bible YAML, NPC schedules, fronts, faction turns. Implemented in the engine and `content/world/`.
7. Web UI.

## Open questions

- ~~Setting details: name of the academy, departments, factions, starting character creation.~~ First pass in `docs/world/`.
- Share of XP from achievements vs training (no published guidance; tune in play).
