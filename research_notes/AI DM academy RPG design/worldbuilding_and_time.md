# World Building and In-World Time Management for a Persistent AI-DM Magic Academy RPG

Scope: (a) how to structure a large, consistent world bible that an AI DM draws from, and (b) a world clock where time advances by player actions while NPCs and factions keep their own schedules, goals and off-screen lives. Researched 2026-12-21. Every claim below has a source. Items I could not verify are in the Gaps sections. Design suggestions are labelled as inferences.

---

## 1. World bible structure: how GMs, wiki tools and AI chat tools organize setting data, and how canon gets frozen

### Takeaway
The working AI-facing pattern is **many small, keyed lore entries injected only when relevant, under a token budget**. SillyTavern World Info is the most fully specified version and AI Dungeon Story Cards is the simpler one. The tabletop pattern (Dungeon World fronts) adds the missing *dynamic* layer: dangers with impulses, planned future events and open questions. For an academy RPG the bible should be split into frozen canon (versioned, DM-read-only entries) and mutable world state owned by the engine. The LLM gets only the slice that was triggered.

### Cited Findings
**SillyTavern World Info / lorebooks (most detailed spec found)**
- An entry has **Keys**, which are keywords that trigger it. They are case-insensitive by default, and a key wrapped in `/.../` is treated as a regex. An entry can also have an **Optional Filter** of secondary keys with logic AND ANY, AND ALL, NOT ANY or NOT ALL. — [SillyTavern docs: World Info](https://docs.sillytavern.app/usage/worldinfo)
- **Strategy:** an entry can be *constant* (always inserted), *keyword-triggered*, or *vectorized* (matched by embedding similarity to recent messages instead of by keywords). — [SillyTavern docs](https://docs.sillytavern.app/usage/worldinfo)
- **Insertion Order:** higher numbers are inserted closer to the end of the context and so carry more weight. **Insertion Position** can be before or after the character definitions, before or after the example messages, the top or bottom of the Author's Note, or "@ Depth", where depth 0 is the bottom of the prompt. A depth entry can carry the system, user or assistant role. — [SillyTavern docs](https://docs.sillytavern.app/usage/worldinfo)
- **Scan Depth** is the number of recent messages scanned for keys, and it can be overridden per entry. A **Context % / Budget** caps the tokens spent on all World Info. Constant entries go in first, then entries by Order, and once the budget is used up nothing more is activated. — [SillyTavern docs](https://docs.sillytavern.app/usage/worldinfo)
- **Recursion:** an activated entry's text can trigger other entries. Each entry can be set as non-recursable, "prevent further recursion" or "delay until recursion", and recursion runs in levels. — [SillyTavern docs](https://docs.sillytavern.app/usage/worldinfo)
- **Inclusion Groups:** when several entries in a group trigger, only one is picked, either by Group Weight (default 100) or by highest Order. "Group Scoring" ranks entries by how many keys matched. — [SillyTavern docs](https://docs.sillytavern.app/usage/worldinfo)
- **Timed effects**, counted in messages: **Sticky** keeps an entry active for N messages, **Cooldown** blocks it for N messages after it fires, and **Delay** requires at least N messages in the chat before it can fire. A **Probability** (Trigger %) setting makes activation random. — [SillyTavern docs](https://docs.sillytavern.app/usage/worldinfo)

**AI Dungeon Story Cards (simpler consumer version)**
- Fields: Type (mostly unseen by the AI), Name (not seen by the AI, up to 100 characters), **Entry** (the text sent to the AI, up to 2,000 characters), **Triggers** (comma-separated, up to 100 characters total), and Notes (not seen by the AI, up to 10,000 characters). — [AI Dungeon / Voyage help: Story Cards](https://help.voyage.io/faq/story-cards)
- A card activates when a trigger appears in the player's input or the AI's output. Activation is **not instant**: a trigger that appears mid-response only reaches the AI on its next output. Matching is substring-based, so "boat" also matches "boats", and short triggers can misfire inside common words. — [AI Dungeon help](https://help.voyage.io/faq/story-cards)
- **Pinned** cards are sent every turn ahead of triggered cards, as long as they fit. Each entry is prefixed with "World Lore:". Story Cards are **among the first elements removed when the context fills up**. The AI weights the beginning and end of an entry most heavily. — [AI Dungeon help](https://help.voyage.io/faq/story-cards)

**Tabletop: Dungeon World fronts (the dynamic part of a world bible)**
- A front is either a campaign front (spans all sessions, slower portents) or an adventure front (tied to one problem, lasts a few sessions). To build one, you create 2–3 **dangers**, each with an **impulse** and an **impending doom**. You add **grim portents** (1–3 for an adventure front, 3–5 for a campaign front), write 1–3 **stakes questions**, and list the **cast**. — [Dungeon World SRD: Fronts (Roll20)](https://roll20.net/compendium/dw/Fronts)
- Danger types come with impulses. One example is the Ambitious Organization type, whose subtypes include Cult, Corrupt Government and Cabal. The doom types are Tyranny, Pestilence, Destruction, Usurpation, Impoverishment and Rampant Chaos. Grim portents are "planned future events" that happen if the characters don't intervene. Stakes are questions the GM must "play to find out" rather than decide in advance. — [Dungeon World SRD](https://roll20.net/compendium/dw/Fronts)
- The SRD's example front, "The Opening of the White Gate", fits an academy setting well. It has three dangers: the College of Arcanists (Cabal, doom: Usurpation), the White Gate (Dark Portal, doom: Destruction) and the Argent Seraphim (Choir of Angels, doom: Tyranny). — [Dungeon World SRD](https://roll20.net/compendium/dw/Fronts)

### Inferences
- **Recommended data model** (my synthesis of the sources above). Keep canon as structured records, not prose:
  ```yaml
  # canon/entities/npc/prof_varn.yaml   (FROZEN: edited only by the designer or a canon-promotion step)
  id: npc.prof_varn
  kind: npc
  canon_version: 3
  public:            # anything any student could know
    role: "Professor of Warding, House Ember head"
    appearance: "..."
    reputation: ["strict grader", "never misses a lecture"]
  private:           # DM-only; never revealed unless the engine flags it discovered
    secrets: [{id: sec.varn_debt, text: "Owes the Gilded Circle 400 crowns", discover_dc: 15}]
    motives: ["keep tenure", "protect niece (student)"]
  traits: {temperament: stern, speech: "clipped, formal"}
  relationships: {npc.headmistress: rival, faction.gilded_circle: debtor}
  schedule_ref: sched.varn
  lore_triggers: {keys: ["Varn", "Professor Varn", "warding professor"], secondary: [], scan_depth: 4, budget_priority: 60}
  ```
  Mutable state lives in a separate store that the engine updates, for example `state/npc/prof_varn.json` holding `{location, mood, current_goal, knows:[fact_ids], relationship_to_player:+12}`. The LLM reads both but can write only *proposals* to state, never to canon.
- **Trigger mechanism:** use SillyTavern-style keyword plus secondary-key matching, plus vector fallback, with a hard token budget. Also trigger from engine state, not only from text. For example, auto-inject every entity in the player's current location and every NPC present in the scene, so lore appears even when nobody types its name. This avoids AI Dungeon's "not instant" lag, where a trigger only reaches the AI on its next output.
- **Spoiler and secret control:** split public and private fields, and expose a private field to the narrator only when the engine's `discovered` flag is set. This applies AI Dungeon's split between Notes (not seen by the AI) and Entry (seen by the AI) per field.
- **Generate-then-freeze canon:** let the LLM draft new places and minor NPCs during play into a `draft/` tier. A post-session "canonization" pass then de-duplicates, checks each draft against existing canon (contradiction check), assigns IDs, and promotes it to frozen canon with a version bump. After promotion the DM may only *reference* the entry, not rewrite it. This links to the "dream/state management after each chat" the user asked for.
- Use Dungeon World fronts as the format for academy-level plots, for example "The Sealed Library" front with dangers, portents and doom. Store each front's portents as engine clocks (see Section 3), so plot advancement is deterministic and does not depend on the LLM remembering it.
- Inclusion groups map onto **rumor variants**. Store three conflicting rumors about the same event in one inclusion group, so only one surfaces at a time.

### Gaps
- I did not fetch World Anvil or Kanka documentation in this pass. Their entity templates (characters, locations, organizations, timelines, secrets with per-user visibility) are widely known, but I have no fetched source to cite for their field names. Fetch https://kanka.io docs or the World Anvil template list before relying on them.
- I found no published, verified technique specifically for "freezing canon" in LLM games. The canonization pass above is a design proposal, not a sourced practice.
- I did not retrieve Hidden Door's or Friends & Fables' internal world-bible formats. Both are proprietary, and I found no primary technical write-ups in this pass.

---

## 2. Time systems: action time costs, day-part slots, calendars, schedules, training montages

### Takeaway
Successful time-pressure games use **coarse, discrete time slots**, such as day-parts or weekly free days, with one meaningful choice per slot. They layer a fixed calendar of scripted events (lectures, exams, festivals) on top, and keep NPC schedules as **data tables keyed by season, day and weather**. For an LLM game the engine should own the clock: each player action has a time cost, the engine advances the clock, and the narration is told the new time. Training montages are just multi-slot actions resolved in bulk.

### Cited Findings
- **Fire Emblem: Three Houses weekly loop:** Monday is classroom sessions. Other weekdays advance automatically, interrupted by birthdays, support conversations and other events. Saturday summarizes the week's study and group tasks. On the weekend free time you pick **exactly one** of Explore, Seminar, Battle or Rest: "You can only choose one of the following actions." Explore is limited by **Activity Points**. Seminars raise skill experience and motivation, and Rest raises allies' motivation. New quests appear each month, some exclusive to that month. — [SuperCheats: FE3H Calendar](https://www.supercheats.com/fire-emblem-three-houses/walkthrough/the-calendar)
- **Stardew Valley NPC schedules** are data files loaded per character, for example `"Target": "Characters/schedules/Dobson", "FromFile": "assets/schedule.json"`. A schedule "tells the game where the NPC starts and moves based on the time", and schedule dialogue lives in a separate Strings file. — [Stardew Valley Wiki: Modding:NPC data](https://stardewvalleywiki.com/Modding:NPC_data). Festivals and passive festivals are also defined as separate data assets. — [Modding:Festival data](https://stardewvalleywiki.com/Modding:Festival_data), [Modding:Passive Festival data](https://stardewvalleywiki.com/Modding:Passive_Festival_data)
- **Generative Agents hierarchical day plans:** each agent's initial plan for the day has 5–8 broad chunks. It is then decomposed into hour-long chunks, then into 5–15 minute chunks. — [Park et al. 2023, Generative Agents (ar5iv)](https://ar5iv.labs.arxiv.org/html/2304.03442)
- **Blades in the Dark long-term projects** use an 8-segment clock as a basic project. Truly long-term projects can chain 2–4 clocks for different phases. That is a ready-made model for training montages. — [Blades in the Dark SRD: Progress clocks (Roll20)](https://roll20.net/compendium/BITD/Progress%20clocks)
- **Blades mission clocks:** a time-limited clock marks the window for completing a mission. If the countdown runs out, the mission is scrubbed or changes. — [Roll20 BitD](https://roll20.net/compendium/BITD/Progress%20clocks)

### Inferences
- **Suggested clock model** (synthesis of FE3H, Persona-style day-parts and Generative Agents' coarse-to-fine planning):
  ```yaml
  calendar:
    year_structure:
      - {term: "Frostfall Term", weeks: 12, exam_week: 12, midterm_week: 6}
      - {break: "Midwinter Recess", weeks: 2}
      - {term: "Thawbloom Term", weeks: 12, exam_week: 12}
      - {break: "Summer Fieldwork", weeks: 6}
    week: [Mon, Tue, Wed, Thu, Fri, Sat, Sun]
    day_parts: [dawn, morning, afternoon, evening, night]   # 5 slots; class occupies morning+afternoon on weekdays
    fixed_events:
      - {id: ev.founders_day, date: "Frostfall W4 Sat", scope: academy}
      - {id: ev.dueling_cup, date: "Thawbloom W8 Sat-Sun"}
  action_costs:            # in day-part slots
    attend_lecture: 1
    self_study: 1
    sparring_session: 1
    library_research: 1
    travel_to_town: 1      # each way
    expedition_dungeon_L1: 3
    rest: 1                # clears 1 fatigue
    conversation_short: 0  # free in-slot; capped at N per slot
  fatigue:
    max: 5
    gain: {sparring_session: 2, expedition_dungeon_L1: 3, self_study: 1}
    effects: {">=4": "-2 to training rolls", "5": "must rest or collapse event"}
  ```
- **Hard rule for anti-cheating:** the LLM never moves the clock itself. The player's intent is parsed into an action, the engine looks up the action's cost, and the engine advances `world.time`. Narration is then generated with `{now: "Frostfall W3 Tue evening"}` as a fixed fact. If an intent costs more slots than remain in the day, the engine refuses it or splits it across days.
- **Training montage / time skip:** treat it as a batch action. "Train warding every evening until midterms" equals N slots. The engine rolls each session, or a compressed formula for the batch, then fills the relevant progress clocks (8-segment per skill tier, per Blades). It also runs every off-screen tick for the skipped period, *interrupts* the montage if a scheduled event or full clock fires, and the LLM writes a summary montage paragraph from the engine's event log. The interrupt rule is what stops time skips from becoming exploits.
- **NPC schedules as Stardew-style tables:** key each schedule by `{term|break}_{weekday}_{weather}` with a fallback chain (specific key → weekday key → default). Each entry is `{day_part, location_id, activity, interruptible: bool}`. This is deterministic and cheap, and it lets the engine answer "where is Professor Varn on Thursday night?" without an LLM call.
- **Exams as hard gates:** make exam weeks fixed calendar events whose outcomes are computed from accumulated training clocks and skill ranks. This connects time scarcity directly to the user's "lots of training, harder paths need more work" requirement.

### Gaps
- I did not fetch primary sources for Persona's day-part and calendar system, Majora's Mask's 3-day cycle and NPC schedules (Bomber's Notebook), or Stardew's exact schedule string grammar. The `Modding:Schedule data` page did not surface in search. The descriptions above of those games' mechanics are general knowledge and should be verified before being cited.
- No source here gives specific numbers for fatigue or travel time. The values in the YAML are illustrative placeholders.

---

## 3. Off-screen simulation: NPC agendas, faction clocks, storytellers, level-of-detail simulation

### Takeaway
Tabletop games already solved cheap off-screen simulation with **clocks and periodic faction turns**. Each faction has one goal and a small set of stats, and it takes one action per "phase" (monthly, or once per adventure). The outcome is narrated as one or two lines of gossip. This is ideal for an LLM game: deterministic, auditable, cheap, and its output is ready-made rumor text. LLM-agent simulations such as Generative Agents and Project Sid show that richer emergent behavior is possible, but at much higher cost, with occasional hallucination, and without determinism.

### Cited Findings
**Blades in the Dark clocks**
- An obstacle's clock size reflects its difficulty: 4 segments for complex, 6 for more complicated, 8 for daunting. **Danger clocks** tick 1, 2 or 3 segments depending on how severe the consequence is. **Racing clocks** pit two opposed clocks against each other. **Linked clocks**: when one fills it unlocks another. **Tug-of-war clocks** can fill and empty (a riot, a turf war). — [Roll20 BitD SRD](https://roll20.net/compendium/BITD/Progress%20clocks)
- **Faction clocks:** each faction has a long-term goal, and "When the PCs have downtime, the GM ticks forward the faction clocks that they're interested in." PCs can affect NPC faction clocks through their missions, intentionally or not. The page does not specify how many segments a tick advances. — [Roll20 BitD SRD](https://roll20.net/compendium/BITD/Progress%20clocks)

**Stars Without Number–style faction turns** (the source is a fantasy adaptation hosted on GM Binder that calls its currency "FacGold". The original SWN uses "FacCreds". The structure is the same, but treat its exact numbers as the adaptation's.)
- Faction stats are **Force, Cunning and Wealth, each 1–8**, plus **HP** (cohesion), XP, a home and tags. A faction pursues **one goal at a time**, and completing it grants XP equal to the goal's difficulty. Abandoning a goal costs that turn's income and actions. — [GM Binder: Chapter 8 Faction Phase](https://www.gmbinder.com/share/-LHLV_1F1lmVHW4UQBKc)
- Turn procedure: (1) pick a goal if the faction has none; (2) gain income `= ceil(½ Wealth) + floor(¼ (Force + Cunning))`; (3) pay asset maintenance, where unpaid assets can't act and are lost if still unpaid next turn; (4) choose **one action**: Attack, Buy Asset, Change Home, Expand Influence, Refit, Repair, Sell, Seize Region or Use Asset Ability; (5) "The DM narrates the turn in 1-2 lines of gossip or news." — [GM Binder](https://www.gmbinder.com/share/-LHLV_1F1lmVHW4UQBKc)
- Turn order is set by a die roll. Asset count per type is capped by the relevant stat. "As a rule of thumb, a faction phase happens once per month, or once after each adventure." The source recommends 3–6 active factions. — [GM Binder](https://www.gmbinder.com/share/-LHLV_1F1lmVHW4UQBKc)

**Dungeon World fronts as off-screen plot clocks**
- Grim portents are marked off as they happen, either descriptively (seen in play) or prescriptively (used as a hard move). When all of a danger's portents have come to pass, its impending doom sets in. — [Dungeon World SRD](https://roll20.net/compendium/dw/Fronts)

**Generative Agents (Smallville, Park et al. 2023)**
- Every memory is a natural-language record with a creation timestamp and a last-access timestamp. Retrieval score = recency + importance + relevance, each min-max normalized and weighted 1. **Recency** is an exponential decay with factor **0.995 per sandbox game hour** since last retrieval. **Importance** is an LLM-rated integer from 1 to 10 (e.g. 2 for cleaning the room, 8 for asking a crush on a date). **Relevance** is embedding cosine similarity. — [ar5iv 2304.03442](https://ar5iv.labs.arxiv.org/html/2304.03442)
- **Reflection** triggers when the summed importance of recent events exceeds **150**, roughly 2–3 times per game day. It uses the 100 most recent records to generate 3 questions and then 5 insights with cited evidence. — [ar5iv 2304.03442](https://ar5iv.labs.arxiv.org/html/2304.03442)
- The environment is a **tree of containment** (area → room → object) rendered to text, for example "there is a stove in the kitchen". — [ar5iv 2304.03442](https://ar5iv.labs.arxiv.org/html/2304.03442)

**Project Sid (Altera, 2024)**
- The PIANO architecture runs about 10 modules concurrently at different speeds (memory, action awareness, goal generation, social awareness, talking, skill execution and others) over a shared agent state. A **Cognitive Controller** makes high-level decisions through an information bottleneck and broadcasts them, so that talk stays consistent with action. Experiments scaled from 25–50 agents up to 500 for cultural transmission. Runs with more than 1,000 agents exceeded server limits. — [Project Sid (ar5iv 2411.00114)](https://ar5iv.labs.arxiv.org/html/2411.00114); [GitHub repo](https://github.com/altera-al/project-sid)
- Emergent roles appeared without assignment, and **without the social module agents did not specialize**. Agents followed a 20% tax law and voted on amendments. A **frozen constitution** control produced no change. Limitations: poor spatial reasoning, no innate drives, no innovation beyond training knowledge. — [ar5iv 2411.00114](https://ar5iv.labs.arxiv.org/html/2411.00114)

**Level-of-detail simulation**
- "Simulation Level of Detail for Virtual Humans" (2007) is an established academic treatment of simulating NPCs at lower fidelity when they are far from the player. — [Springer chapter listing](https://link.springer.com/content/pdf/10.1007/978-3-642-16958-8_20.pdf); [Springer Professional](https://www.springerprofessional.de/en/simulation-level-of-detail-for-virtual-humans/2882154). I did not retrieve the content of this chapter (see Gaps).
- A June 2026 arXiv paper applies "AI LOD" to ML inference precision by distance (FP32 within 25 m, FP16 at 25–75 m, INT8 beyond). INT8 inference was 9.79× faster with no perceptible difference at far range in a 15-person study. It concerns motion prediction rather than off-screen simulation, but it is evidence for the general distance-tiered compute idea. — [arXiv 2606.06565](https://arxiv.org/html/2606.06565v1)

### Inferences
- **Recommended three-tier LOD for an academy RPG:**
  | Tier | Who | How simulated | Cost |
  |---|---|---|---|
  | L0 – On-scene | NPCs in the player's current location | Full LLM dialogue. Engine checks every claim against state. | LLM per turn |
  | L1 – Near / relevant | NPCs with relationship ≥ threshold, classmates, the player's mentors, anyone with an active quest link | Deterministic schedule table each day-part. A small LLM "daily digest" call once per in-game day writes 1–3 memory entries (Generative Agents–style, importance-scored). | 1 cheap call per NPC per day |
  | L2 – Background | Everyone else, plus factions and fronts | No per-NPC simulation. Faction turns weekly (SWN-style) and clock ticks with dice. Output is 1–2 lines of gossip per turn (as SWN prescribes), stored as rumors. | Pure code |
  NPCs are promoted to L1 when they enter the player's orbit and demoted when they leave it. On promotion, the engine generates a "what you've been up to" summary from the L2 log, so continuity is preserved.
- **Academy faction sheet** (adapting SWN stats to the setting): `{id, name, stats:{Influence(Force), Intrigue(Cunning), Resources(Wealth)}, cohesion_hp, goal:{type, clock:8}, assets:[...], home, relations:{}}`. Factions could include the Student Council, the four Houses, the Faculty Senate, a secret society and an outside threat front. Run a faction phase **weekly in game time** (once per week fits a 12-week term better than SWN's monthly default) and let the player's actions tick their clocks.
- **Clock catalogue to implement:** `progress` (skill training, research), `danger` (suspicion of rule-breaking, a monster incursion), `racing` (rival student vs. player for a tournament slot), `linked` (path unlock chains), `tug_of_war` (house rivalry standings), `mission` (deadline quests). All are just `{id, segments, filled, on_full: event_id, visible_to_player: bool}`.
- **Storyteller / pacing director (RimWorld-style):** a simple tension meter computed from recent events can pick which clock to tick, or whether to inject an incident, so the off-screen world creates pressure without being arbitrary. Treat this as an optional layer on top of clocks.
- Project Sid's result that a frozen constitution produced no change is weak but relevant support for frozen canon: hard-fixed rules really do constrain LLM agents' behavior.

### Gaps
- I did not fetch primary sources for RimWorld's storytellers (Cassandra/Phoebe/Randy and threat-point budgets), Dwarf Fortress world-generation history simulation, Crusader Kings scheme and intrigue mechanics, or Apocalypse World's countdown clocks (Fronts with a 6-segment "countdown"). These are well-known patterns, but no fetched citation backs their specifics here.
- I could not access the AIIDE paper on off-screen NPC LOD (blocked by a bot wall). I also did not obtain the content of the 2007 Simulation LOD chapter, so I have no specific LOD algorithm parameters.
- The GM Binder faction rules are a third-party adaptation. Verify against the official SWN Revised free edition PDF (linked from search: [SWN Revised Free Edition](https://worknate.github.io/galactic-encyclopedia/assets/StarsWithoutNumberRevised-FreeEdition-122917.pdf)) before reusing its exact formulas.

---

## 4. NPC knowledge boundaries and rumor propagation

### Takeaway
LLM agent work shows information spreads realistically through conversation: a party invitation reached 52% of agents and a candidacy reached 32%. But it does so with a measurable hallucination rate. For a rules-first DM, knowledge should be **tracked as explicit fact IDs per NPC**, propagated by engine rules (witnessed → told → rumor with distortion), and the narrator should only be allowed to voice facts in the speaking NPC's `knows` set.

### Cited Findings
- In Smallville, Sam's mayoral candidacy spread from 1 agent (4%) to 8 (32%), and Isabella's Valentine's party from 1 (4%) to 13 (52%), purely through agent conversations. Network density rose from 0.167 to 0.74. Of 453 awareness responses, **1.3% (n=6) were hallucinated**. Five of the twelve agents invited to the party attended. — [ar5iv 2304.03442](https://ar5iv.labs.arxiv.org/html/2304.03442)
- In Project Sid, agents turned conversations into memes. Towns produced more memes than rural areas, with different popular memes per town. A seeded religion spread via 20 priests and had not plateaued after two hours. The paper suggests gossip may shape social judgments but does not test this directly. — [ar5iv 2411.00114](https://ar5iv.labs.arxiv.org/html/2411.00114)
- SWN-style faction turns produce "1-2 lines of gossip or news" per turn, which gives a natural feed of rumors. — [GM Binder](https://www.gmbinder.com/share/-LHLV_1F1lmVHW4UQBKc)

### Inferences
- **Knowledge data model:**
  ```yaml
  fact:  {id: f.0192, text: "Player duelled Aldric behind the greenhouse", truth: true, created: "W3 Tue night",
          witnesses: [npc.aldric, npc.mira], secrecy: 3, salience: 7}
  npc_knowledge: {npc.mira: [{fact: f.0192, source: witnessed, confidence: 1.0, learned: "W3 Tue night"}]}
  rumor: {id: r.044, about: f.0192, text: "Aldric got beaten by a first-year using forbidden magic",
          distortion: 0.4, carriers: [npc.mira, npc.tom], spread_rate: 0.3, decays_after_days: 10}
  ```
- **Propagation rule run at each day-part tick, in code:** for every pair of NPCs co-located per their schedules, if A knows a fact with salience ≥ X and secrecy ≤ A's gossip trait, transfer it to B with probability p, confidence × 0.8, and an optional distortion step (an LLM rewrite of the rumor text that the engine flags as `truth:false`). Set salience from Generative Agents–style importance scores.
- **Narrator guardrail:** when an NPC speaks, the prompt includes only `npc_knowledge[npc]` plus public canon. A post-generation validator checks for facts the NPC shouldn't know, which is the hallucination failure mode measured at 1.3% in Smallville. Teachers know grades, house heads know disciplinary records, and so on, by *role-based knowledge grants* in canon.
- The player's secret actions become `danger` clocks (suspicion) that tick when witnesses with low loyalty exist. Being "found out" is then an engine event, not LLM whim.

### Gaps
- I did not find primary sources on rumor systems in shipped games (for example Ultima's or Watch Dogs' NPC knowledge, or Skyrim's crime witness system), or academic gossip-propagation models specifically for games.
- Rates such as 0.8 confidence decay are illustrative, not sourced.

---

## 5. How LLM-driven projects implement world clocks and NPC schedules

### Takeaway
The best-documented systems are research simulations: Generative Agents uses an LLM-generated hierarchical daily plan, a sandbox clock and a memory stream, and Project Sid uses concurrent modules with a cognitive controller. Both treat the LLM as each agent's mind, which is expensive and non-deterministic. Commercial AI-DM products (Hidden Door, Friends & Fables, AI Dungeon) publish little about their internals. The only publicly documented mechanism among them, AI Dungeon's Story Cards, is pure context injection with no clock at all.

### Cited Findings
- Generative Agents: memory stream plus importance/recency/relevance retrieval, reflection at importance sum > 150, hierarchical planning (5–8 chunks → hours → 5–15 min), and a tree-structured environment. The recency decay is measured in **sandbox game hours**, which implies a simulation clock separate from wall-clock time. — [ar5iv 2304.03442](https://ar5iv.labs.arxiv.org/html/2304.03442)
- Project Sid: modules run at different speeds, with fast reflexes from small non-LLM networks and slow LLM-driven goal generation. A cognitive controller keeps speech and action coherent. — [ar5iv 2411.00114](https://ar5iv.labs.arxiv.org/html/2411.00114)
- AI Dungeon Story Cards have no time mechanism. Triggered cards stay active for a variable number of turns depending on context window size, and they are among the first elements cut when context fills. — [AI Dungeon help](https://help.voyage.io/faq/story-cards)
- SillyTavern World Info's only time concept is **message-count timed effects** (sticky, cooldown, delay), not in-world time. — [SillyTavern docs](https://docs.sillytavern.app/usage/worldinfo)

### Inferences
- **Hybrid recommendation for this project:** combine Generative Agents' *memory scoring and reflection* (useful for the DM's long-term memory and for L1 NPCs) with tabletop *clocks and faction turns* plus Stardew-style *schedule tables* for everything time-related. The LLM proposes what NPCs say and want. Code decides where they are, what time it is, and what happened off-screen.
- Measure memory recency decay in **in-world hours** (as Smallville does), not in chat turns. Then a week-long training montage naturally fades trivial memories, while high-importance ones (exam results, a rival's betrayal) survive.
- A world-tick pipeline per player action could be: `parse_intent → validate (rules, location, time budget) → cost = action_costs[a] → for each elapsed day-part: update NPC locations from schedules; propagate rumors among co-located NPCs; tick danger/mission clocks; if week boundary: faction phase → collect events → narrate (LLM) with {time, scene NPCs, their knows-sets, triggered lore, events}`. After the session, a "dream" pass scores memories, writes reflections, and promotes drafted lore into canon.

### Gaps
- I did not fetch primary technical material on **AI Town** (a16z), **Hidden Door**, **Friends & Fables**, or 2025–2026 papers on LLM game masters with world clocks. The AI Town repo is open source and probably shows its tick/clock loop, so it is worth a follow-up fetch: https://github.com/a16z-infra/ai-town
- I found no data on per-agent LLM cost for Smallville-style simulation in the portion of the paper I read (the fetch truncated before the cost and limitations section).
