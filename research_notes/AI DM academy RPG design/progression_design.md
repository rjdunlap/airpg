# Progression & XP System Design for a Training-Heavy, Achievement-Gated Academy RPG

Scope: quantitative patterns for XP toward "paths" earned mainly through training, practice and achievements, with harder paths costing more and no shortcuts to being overpowered. Researched December 2026. Fifteen web lookups were made. Sources are game wikis (OSRS Wiki, UESP, uo.com, Fire Emblem Wiki, Wandering Inn Wiki), a Let's Play archive and a Reddit author thread. Many fiction-specific questions could not be sourced well; see the Gaps sections.

## 1. Use-based skill progression models (Elder Scrolls, RuneScape, Ultima Online): formulas and tuning

### Takeaway
The three classic use-based systems share one design. Each use of a skill gives a small fixed amount of XP. The cost of the next level rises polynomially (Elder Scrolls, exponent 1.5–1.95) or exponentially (RuneScape, roughly doubling every 7 levels). Hard throttles stop macroing: per-level trainer caps in Elder Scrolls, real-time gain timers and total-skill caps in Ultima Online. Together these make high mastery cost tens of thousands of actions or many real hours.

### Cited Findings
**RuneScape (exponential curve)**
- Exact formula: Experience(L) = ⌊¼ · Σ_{ℓ=1}^{L−1} ⌊ℓ + 300·2^(ℓ/7)⌋⌋. Level 2 = 83 XP, level 10 = 1,154, level 50 = 101,333, level 92 = 6,517,253, level 99 = 13,034,431 — [OSRS Wiki: Experience table](https://oldschool.runescape.wiki/w/Experience_table)
- Once the exponential term dominates (around level 30), the XP needed roughly doubles every 7 levels. Example: level 75 = 1,210,421 and level 82 = 2,421,087. Level 92 is "nearly the exact halfway mark" to 99 (the "92 is half of 99" rule) — [OSRS Wiki: Experience table](https://oldschool.runescape.wiki/w/Experience_table)

**Oblivion (polynomial curve, class multipliers)**
- XP needed to go from one skill level to the next: 0.25883 × skill_level^1.5. The general form is FSkillUseMinor × (FSkillUseFactor × level)^FSkillUseExp — [UESP: Oblivion Increasing Skills](https://content2.uesp.net/wiki/Oblivion:Skill_Boosting)
- Multipliers by class fit: base ×1.0, specialization ×0.75, major ×0.6, specialization + major ×0.45. Level 30→31 costs 42.53 XP for a base skill, 25.51 as major, and 19.12 as specialization + major — [UESP](https://content2.uesp.net/wiki/Oblivion:Skill_Boosting)
- XP per action differs a lot by activity: Acrobatics jumps 0.3 XP, damaging falls 3.0 XP, Athletics running 0.03 XP per second, Alchemy 5 XP per potion. Raising a base skill from 5 to 100 takes 34,059 Acrobatics jumps or 94.6 hours of running — [UESP](https://content2.uesp.net/wiki/Oblivion:Skill_Boosting)
- Character level rises after 10 points of major-skill gains. Trainers can raise a skill at most 5 times per character level, and unused sessions don't carry over. Mastery tiers are Novice 0–24, Apprentice 25–49, Journeyman 50–74, Expert 75–99, Master 100. Temporary "Fortify" buffs do not unlock abilities that need a true 75 — [UESP: Oblivion Skills](https://en.uesp.net/wiki/Oblivion:Skills)

**Skyrim (polynomial curve, harder skill gains give more character XP)**
- Skill XP to reach the next level: Skill Improve Mult × (level−1)^1.95 + Skill Improve Offset. Most skills use Mult 2, Offset 0. Smithing, Pickpocket, Lockpicking and Enchanting use Mult 0.25–1 plus offsets. Example: Lockpicking 15→20 costs about 1,815.5 XP, about 86 broken picks. UESP marks these formulas "verification needed" — [UESP: Skyrim Leveling](https://en.uesp.net/wiki/Skyrim:Leveling)
- XP per use: Skill Use Mult × base XP + Skill Use Offset — [UESP: Skyrim Leveling](https://en.uesp.net/wiki/Skyrim:Leveling)
- Character XP per skill level gained equals the new skill level, so Alchemy 20→21 gives 21. The next character level costs (level + 3) × 25, and the total to level N is 12.5N² + 62.5N − 75. Raising low skills gives "only a low amount of character XP" — [UESP: Skyrim Leveling](https://en.uesp.net/wiki/Skyrim:Leveling)
- Trainers can give 5 skill points per character level across all skills. Cost rises steeply, quoted as "25,000+ gold" for the 5 points at high levels — [UESP: Skyrim Leveling](https://en.uesp.net/wiki/Skyrim:Leveling)

**Ultima Online (time-gated gains, total skill cap)**
- Guaranteed Gain System: a 0.1 gain is guaranteed after a wait that depends on the skill's level and the character's total skill points. Only successful uses count. With 700 total points, skill 0–4.9 waits 5 minutes, 80–84.9 waits 15 hours, and 115–120 waits 51 hours. With 350 total points, 80–84.9 waits only 3 hours — [uo.com: Guaranteed Gain / Rate Over Time](https://uo.com/?p=6342)
- Rate Over Time (Siege Perilous/Mugen shards, skill above 70): 0.1 per 5 min at 70–79.9, per 8 min at 80–89.9, per 12 min at 90–99.9, per 15 min at 100–109.9. One stat gain per 15 minutes. Resets daily — [uo.com](https://uo.com/?p=6342)
- UO has a total skill cap; search results describe it as a 700-point cap with skill-cap increases on some shards — [UOGuide: Skill Cap](https://uoguide.com/Skill_Cap) (search listing; page not fetched)

### Inferences
- **Polynomial vs exponential:** Oblivion's L^1.5 makes skill 5→100 cost about 10,220 base XP (my sum of 0.25883·L^1.5). RuneScape's 2^(L/7) puts half of all XP for max level into the last 7%. For a narrative game with tens to hundreds of sessions, a polynomial with exponent 1.5–2 is easier to tune and explain. Exponential curves suit open-ended MMO grinds.
- **Class fit as a cost multiplier** (Oblivion's 0.45–1.0) fits "aptitude" directly. A character's natural affinity could make a path 25–55% cheaper, with no change to the path's base difficulty.
- **Cap XP per session, not just per action.** Without a cap, an AI DM can't stop a player saying "I practice fireball 500 times." Applying UO-style timers to in-game time (e.g. at most one meaningful gain per skill per training block, with longer waits at higher ranks) closes this off.
- **"Total points" throttling** (UO's 700-point table) is a natural anti-OP lever. The more total mastery a character has, the slower any one skill grows. This stops a "master of everything" build.
- **Buffs don't count as mastery** (Oblivion's "true 75" rule). Rank-gated content should check base rank, never temporarily boosted values.

### Gaps
- I did not fetch the exact UO skill-gain chance formula. In the RunUO emulator it is commonly given as (cap − skill)/cap plus difficulty terms, but this is unverified.
- No sourced data on RuneScape daily XP rates or "fatigue" mechanics. Fatigue/rested-XP systems (e.g. WoW's rested bonus, Lord of the Rings Online) were not researched.

## 2. XP curve shapes and scaling cost by path difficulty or rarity

### Takeaway
Use one shared curve shape for all paths and scale it by a per-path difficulty multiplier. The cited games show multipliers of about 0.45×–1.0× (Oblivion class fit) and per-skill offsets (Skyrim). A tiered multiplier of about 1×/1.5×/2.5×/4× for Common/Uncommon/Rare/Legendary paths gives harder paths visibly more required work without changing the feel of progress.

### Cited Findings
- Oblivion scales one curve (L^1.5) by skill-fit multipliers of 1.0/0.75/0.6/0.45 — [UESP](https://content2.uesp.net/wiki/Oblivion:Skill_Boosting)
- Skyrim gives different skills different Improve Mult values (about 0.25–2) and flat offsets (e.g. Lockpicking Offset 300) on a shared (L−1)^1.95 curve — [UESP: Skyrim Leveling](https://en.uesp.net/wiki/Skyrim:Leveling)
- Skyrim character level is quadratic (12.5N² + 62.5N − 75) — [UESP](https://en.uesp.net/wiki/Skyrim:Leveling)
- RuneScape is piecewise in practice: near-linear early (level 2 = 83 XP), then exponential past about 30 — [OSRS Wiki](https://oldschool.runescape.wiki/w/Experience_table)
- The Wandering Inn (fiction) describes levels getting "exponentially harder, especially near capstones," with qualitative rarity benchmarks: level 20 common, 30 less common, 40 a true accomplishment, 50 world-famous, 60 world-shaking — [Wandering Inn Wiki: Class](https://wiki.wanderinginn.com/Class)

### Inferences (worked design proposal, my calculations)
- Suggested formula: XP_to_next(L) = 10 × D × L^1.6, where D is the path difficulty multiplier. Cumulative XP required:

| Path tier | D | Cumulative to L10 | to L20 | to L30 |
|---|---|---|---|---|
| Common (e.g. Swordsmanship) | 1.0 | 1,337 | 8,688 | 25,496 |
| Uncommon (e.g. Elemental Mage) | 1.5 | 2,006 | 13,032 | 38,244 |
| Rare (e.g. Spatial/Healing) | 2.5 | 3,343 | 21,719 | 63,740 |
| Legendary (e.g. Time/Soul) | 4.0 | 5,349 | 34,751 | 101,985 |

- If a good training session gives about 30–60 XP before diminishing returns (see section 4), Common L10 takes about 25–45 sessions and Legendary L30 takes about 1,700–3,400. Rare and Legendary paths then *require* achievement XP and breakthrough events, not just drilling, which matches the brief.
- Piecewise "soft walls": multiply cost by ×1.5–×2 for the last 2–3 levels before each tier gate (every 10 levels, as in Wandering Inn capstones). This creates the "bottleneck" feel before a breakthrough.
- Use an aptitude multiplier, Oblivion-style (0.6–1.0), on top of D, so that natural talent matters but never cancels path difficulty: minimum effective D = 0.6 × D.

### Gaps
- No sourced numeric XP curves from Gifted, Lumencia Academy, Mark of the Fool or Arcane Ascension (web novels/books with no public formula pages found).

## 3. Achievement and milestone gating: breakthroughs, trials, mentor approval, prerequisites, bottlenecks

### Takeaway
Progression fiction and games make power feel earned by pairing continuous XP with *discrete gates* that XP alone can't open. Examples: Cradle's requirement of a revelation of will at Underlord, Wandering Inn's capstones at every 10th level that need life-changing experiences past level 50, Long Live the Queen's breadth requirement before depth, and Three Houses' "budding talent" after a fixed count of instructions. Readers in r/ProgressionFantasy say progress feels hollow when the world scales with the hero (the "progression treadmill"). Fixed power scales and concrete feats are their fix.

### Cited Findings
- **Cradle:** ranks are Foundation → Copper → Iron → Jade → Lowgold/Highgold/Truegold → Underlord/Overlord/Archlord, with Sage/Herald as separate routes. Gold commonly needs taking a compatible Remnant into one's core. Underlord needs soulfire *and* a personal revelation about why one practices. Overlord needs a further revelation. Sage needs manifesting an Icon. A "Path" bundles madra, techniques, training and philosophy, and technique use depends on compatible madra. Rushing rank is not always best; foundation matters — [Books of Brilliance: Cradle sacred arts explained](https://booksofbrilliance.com/2026/12/08/cradle-sacred-arts-explained/)
- **The Wandering Inn:** classes come from actually doing the profession (Innkeeper after cleaning an inn; no Tactician class from chess played only as a game). Levels come from learning and deeds, and people who stop challenging themselves stop leveling. Every 10th level is a capstone with a rarer Skill. Classes change or specialize at 10-level intervals, and changes between intervals ("off-classes") are seen as substandard. Classes can consolidate (Warrior + Strategist = Commander). Classes can be lost if requirements aren't met, and resurrection can cost about 10 levels. No one has reached level 100 in one class; the closest was a level 93 Mage — [Wandering Inn Wiki: Class](https://wiki.wanderinginn.com/Class)
- **Long Live the Queen:** a skill can't go above 50 until every other skill in its set is at 25 or higher. Reaching 25 in a whole set unlocks an outfit giving +10 to that set — [LP Archive: Long Live the Queen Update 01](https://lparchive.org/Long-Live-the-Queen/Update%2001)
- **Fire Emblem: Three Houses:** budding talents need 4 instructions per star and 12 to unlock. That turns a weakness into a strength and grants an ability — [Fire Emblem Wiki: Lesson](https://www.fireemblemwiki.org/wiki/Lesson)
- **Oblivion:** rank-gated abilities need a true (unbuffed) skill of 75 — [UESP](https://en.uesp.net/wiki/Oblivion:Skills)
- **Reader/author view:** Sarah Lin's "progression treadmill" post argues gains feel meaningless when the world scales with the hero. Her fixes: a fixed power scale, growth grounded in concrete feats, power tied to society/economy, and non-linear advancement where each skill is a distinct accomplishment. Commenters add: set a visible ceiling early (e.g. Cradle's Suriel), use asymmetric/affinity matchups (Mage Errant), add resource costs and constraints, keep the protagonist below the top, and show contrast by revisiting weaker areas — [r/ProgressionFantasy: The progression treadmill](https://lr.sudovanilla.org/r/ProgressionFantasy/comments/ff1i15/the_progression_treadmill_thoughts_on_a_potential)
- Wikipedia describes progression fantasy as a cousin of LitRPG where characters "level up" through the world's magic system, and lists Dungeon Crawler Carl and The Wandering Inn as examples — [Wikipedia: Progression fantasy / LitRPG](https://en.wikipedia.org/wiki/Progression_fantasy)

### Inferences (design patterns for the AI DM)
- **Two-currency gate:** a rank advance needs (a) XP ≥ threshold **and** (b) one gate condition: a passed trial/exam, mentor sign-off, a narrative "insight" (Cradle-style revelation), or a required achievement. The DM refuses a breakthrough when XP is full but no gate is met, so the "bottleneck" state is visible to the player.
- **Breadth before depth** (Long Live the Queen): e.g. a path skill can't exceed rank 5 until its sibling fundamentals are at rank 3. This stops one-stat min-maxing.
- **Achievement XP should be large and one-time:** e.g. a first-time feat gives 5–20× a normal session's XP but can never repeat. This rewards variety and story deeds over drilling (cf. Wandering Inn: levels come from deeds, not rote).
- **Classes from behaviour, not declaration:** the DM grants a path only after logged in-fiction actions meet its criteria (Innkeeper-from-cleaning), never because the player says "I become a Time Mage."
- **Loss conditions:** paths can be suspended or lose progress if their tenets are broken, or after severe events (Wandering Inn class loss, ~10 levels lost on resurrection). This gives choices weight.
- **Fixed, visible power scale:** publish NPC benchmark ranks early (e.g. "the Headmistress is rank 60") so player progress is measured against a fixed ceiling rather than a scaling world.

### Gaps
- No sources fetched for Dungeon Crawler Carl's achievement/box system, Mother of Learning's time-loop training, Mark of the Fool, Arcane Ascension (Andrew Rowe's attunement/Climb), Gifted, or Lumencia Academy (OOC). These are mostly paywalled novels or lack mechanics wikis I could reach in budget. My background knowledge (DCC: achievements award loot boxes graded by tier; MoL: skill gains carry across loops only in the soul, so training is repeated but mana capacity is fixed; Arcane Ascension: attunements gate spell types and the Judges' Spire tests gate advancement) is unverified and not cited.
- No sourced data on what share of XP should come from achievements versus training in any published system.

## 4. Anti-grind and anti-exploit design: diminishing returns, variety, time budgets, risk, opportunity cost

### Takeaway
The surveyed systems resist exploits with four levers: (1) per-period caps (Elder Scrolls 5 trainings per level; UO gain timers and daily reset), (2) gains that depend on success and quality (UO counts only successful uses; Three Houses multiplies by result quality ×0.5–×2), (3) state penalties such as mood and motivation (Long Live the Queen's mood modifiers; Three Houses' motivation budget of 4 instructions per week), and (4) total-mastery throttles (UO's gain wait rises with total skill points). A fixed calendar adds opportunity cost: every slot spent training one thing is not spent on another.

### Cited Findings
- UO gains are guaranteed only after real-time waits that grow with skill level (5 min → 51 h per 0.1 at 700 total points) and with total skill (80–84.9 takes 3 h at 350 total vs 15 h at 700). Only successful uses count — [uo.com](https://uo.com/?p=6342)
- UO Rate Over Time: at most 0.1 per 5–15 minutes above skill 70, with a daily reset — [uo.com](https://uo.com/?p=6342)
- Elder Scrolls: paid training is capped at 5 per character level, and unused sessions are lost — [UESP Oblivion](https://en.uesp.net/wiki/Oblivion:Skills); [UESP Skyrim](https://en.uesp.net/wiki/Skyrim:Leveling)
- Three Houses: motivation 0–100 in steps of 25; each instruction costs 25, so at most 4 per week. Results multiply XP by Bad ×0.5 / Good ×1 / Great ×1.5 / Perfect ×2. Bad results are possible only at ≤50 starting motivation. Aptitude changes base XP (instruction Good: +2 Weakness / +4 Neutral / +6 Strength). Weekly goals give +24/+28/+32 on Normal and +16/+20/+24 on Maddening. Focusing one subject gives ×1.5 — [Fire Emblem Wiki: Lesson](https://www.fireemblemwiki.org/wiki/Lesson)
- Long Live the Queen: base 2 points per studied day (10 per 5-day week). Mood modifiers shift this, e.g. depressed gives −2 to Conversation (0/day) and +1 to Expression (3/day) — [LP Archive](https://lparchive.org/Long-Live-the-Queen/Update%2001)
- Skyrim gives little character XP for raising low skills, which discourages padding with trivial skills — [UESP](https://en.uesp.net/wiki/Skyrim:Leveling)
- Reader commentary recommends resource costs, temporary power loss and environmental constraints as ways to keep power from feeling unbounded — [r/ProgressionFantasy](https://lr.sudovanilla.org/r/ProgressionFantasy/comments/ff1i15/the_progression_treadmill_thoughts_on_a_potential)

### Inferences (proposed rules, my numbers)
- **Repetition decay:** the k-th repeat of the same drill in one in-game day gives base × 0.8^k (1.0, 0.8, 0.64, 0.51, 0.41…). Infinite repetition is capped at 5× one session (my geometric sum), so spamming is pointless. Reset daily, or decay by 0.5 per rest day.
- **Novelty/variety bonus:** ×1.25 for the first session of a new drill type in a week, and ×1.5 for training under a qualified mentor (cf. Three Houses instruction, Elder Scrolls trainers). Mentor sessions are capped per week, like the 5 trainings per level.
- **Quality roll:** session XP = base × aptitude × outcome multiplier (0.5/1/1.5/2, after Three Houses), with the outcome decided by a DM roll on skill vs drill difficulty. Too-easy drills (difficulty far below rank) give ×0.25 (Skyrim-style low value). Too-hard drills risk failure or injury.
- **Fatigue/motivation pool:** 4 "effort" units per day (Three Houses' 100/25). Each training block costs 1, and high-intensity blocks cost 2 with a ×1.5 XP and injury chance. Rest, social scenes and good sleep restore it.
- **Total-mastery tax:** effective cost × (1 + total_ranks_across_paths / K), UO-style, so multi-path builds slow down.
- **Injury risk:** high-intensity or dangerous training (e.g. combat magic) sets an injury/overdraw chance that removes training days. This makes the trade-off real.

### Gaps
- No fetched data on WoW/FFXIV rested XP or other fatigue numbers. No published diminishing-returns formulas from academy sims.

## 5. Academy-sim game references: time structure, classes, stat training, exams

### Takeaway
Academy sims structure growth around a **fixed calendar of discrete time slots** with a finite total, so every choice has an opportunity cost. Examples: Persona's day and evening slots, Three Houses' weekly lessons plus free days, Long Live the Queen's one AM and one PM class per week until a deadline. Stats are trained in chunks modified by mood or motivation and aptitude, and checked at fixed events (exams, battles, story skill checks).

### Cited Findings
- **Persona 5 Royal:** "everything runs on a timer," and lost time can't be recovered. Time-consuming activities include Confidants (bonus abilities, XP boosts, sometimes stat gains), studying at the library, batting practice, movies (social stats), and Mementos runs. Social stats are Knowledge, Guts, Charm, Kindness, Proficiency — [Samurai Gamers: P5R time mechanics](https://samurai-gamers.com/persona-5/irremediable-point-persona-5/)
- Persona 5: The Phantom X's developers found it "very difficult to convince the team" to drop the series' calendar system, which shows how central the calendar is to the formula — [PC Gamer](https://www.pcgamer.com/games/rpg/persona-5-the-phantom-x-had-a-hard-time-doing-away-with-the-series-iconic-calendar-system-it-was-very-difficult-to-convince-the-team) (headline from search; article not fetched)
- Metaphor: ReFantazio uses Persona's calendar system, but its developers said players needn't worry about missing activities because of time constraints — [GamesRadar](https://gamesradar.com/games/jrpg/metaphor-refantazio-borrows-personas-iconic-calendar-system-but-devs-say-players-dont-need-to-worry-about-missing-out-on-activities-due-to-time-constraints) (headline from search; not fetched)
- **Fire Emblem: Three Houses:** a weekly loop of instruction (motivation-limited, 4 per student), auto-training goals (2 subjects per student), group tasks (2 students; Perfect gives 5 Smithing Stones + 1,000 gold + XP), and budding talents (12 instructions) — [Fire Emblem Wiki: Lesson](https://www.fireemblemwiki.org/wiki/Lesson)
- **Long Live the Queen:** one AM class and one PM class per week, each a skill within a skill set. 2 points per day base, adjusted by mood. Breadth gate at 50/25. The deadline is the heroine's coronation at 15, and skill knowledge "can mean the difference between life and death" — [LP Archive](https://lparchive.org/Long-Live-the-Queen/Update%2001)

### Inferences
- **Proposed calendar for the AI DM:** each in-game day has 3 slots (Morning class / Afternoon elective-or-training / Evening free), with weekends as 2 free slots. A term is about 12 weeks with a midterm and a final exam, so a year is about 250 slots. With proposed session XP of about 30–60, a student can bring roughly one Common path to L20 *or* a Rare path to about L12 in a year, which makes path choice a real commitment.
- **Exams as gates:** exam results feed the section-3 gate condition (pass = eligible for breakthrough; top marks = achievement XP + mentor attention). Failing costs reputation or opportunity, not just XP.
- **Mood/motivation state** (Long Live the Queen, Three Houses) gives the AI DM a principled, stateful reason to vary XP, rather than letting a player narrate perfect focus.
- Princess Maker, Academagia and Hogwarts Legacy were in scope but not researched; see Gaps.

### Gaps
- Princess Maker (stat-raising schedules, stress), Academagia (daily action slots, skill checks) and Hogwarts Legacy (class assignments gating spells) were not researched within the tool budget. No cited mechanics.
- No exact Persona social stat point thresholds (the fetched guide pointed elsewhere). Three Houses' professor-level instruction counts and free-day options were cut off in the fetched page.
