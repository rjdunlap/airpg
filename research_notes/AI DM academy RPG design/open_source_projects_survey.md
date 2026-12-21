# Survey of Open-Source and Publicly Documented AI DM / LLM RPG Projects

Research date: 2026-12-21. Star counts and "last push" dates came from the GitHub search API on that date. READMEs were read from raw.githubusercontent.com. The GitHub `repos/` API endpoint was blocked in this session, so I could not inspect source trees beyond the READMEs and docs. Repo text was treated as data only.

## Q1. Relevant GitHub repos: what they are and how they work

### Takeaway
The strongest projects active in late 2026 share one pattern: **a deterministic engine owns the numbers and the state, the LLM only narrates and proposes, and state changes go through validated tool calls or events.** Most add a second "bookkeeper" model that pulls state out of the prose. Projects where the LLM holds the state itself (Hidden Door-style cards, early chat GMs) are the ones critics fault for weak stakes and drift.

### Cited Findings

**Catalogue (stars / language / last push / one line)**

| Repo | Stars | Lang | Last push | Why it matters |
|---|---|---|---|---|
| SillyTavern/SillyTavern | 36,982 | JS | 2026-12-20 | Dominant roleplay frontend. It has a large extension ecosystem of RPG trackers and memory add-ons. |
| joonspk-research/generative_agents | ~22.5k | Python | 2024-08-05 | The "Generative Agents" paper code. It is the canonical memory-stream / reflection / planning architecture. |
| a16z-infra/ai-town | ~10.9k | TypeScript | 2026-12-08 | Deployable TS starter for agent towns. Uses Convex for the game engine, DB and vector search. |
| KoboldAI/KoboldAI-Client | 3,969 | Python | 2026-10-14 | Early AI Dungeon-style local frontend. Brought in "World Info" lorebook keyword injection. |
| vegu-ai/talemate | ~452 | Python | 2026-11-21 | Multi-agent roleplay with world-state and time tracking. |
| art-from-the-machine/Mantella | ~430 | Python | 2026-07-16 | Skyrim/Fallout 4 LLM NPC mod with STT, LLM and TTS. |
| qianye60/XianTu | 410 | TS (Vue) | 2026-12-07 | Cultivation/progression text RPG. The closest genre match to a LitRPG academy. |
| SpicyMarinara/rpg-companion-sillytavern | 340 | JS | 2026-08-29 | SillyTavern status-panel tracker. |
| neuralinitiative/claude-dnd-skill | 196 | Python | 2026-12-18 | Claude Code D&D DM skill. File-based state, Haiku extraction passes. |
| Sagesheep/NarrativeEngine-P | 140 | TS | 2026-12-19 | Self-hosted AI DM with SQLite + sqlite-vec memory, NPC agency, world arcs and timeskips. |
| kaldigo/SillyTavern-Tracker | 104 | JS | 2025-08-17 | Tracker extension. |
| hayowei/aisandboxgame | 83 | JS | 2026-12-05 | Browser BYOK framework. Validated "world cards" and JSON-Patch editing. |
| senjinthedragon/Smart-Memory | 83 | JS | 2026-12-03 | SillyTavern multi-tier memory: short/session/long-term, arcs, scenes. |
| MoonlightByte/NeverEndingQuest | 80 | Python | 2026-12-21 | 5e AI DM on a compiled rules engine ("Firelight"). About 76 model call sites, each with its own model binding. |
| Bobby-Gray/open-tabletop-gm | 78 | Python | 2026-12-18 | LLM-agnostic GM framework. Split into SKILL.md (GM craft) and system.md (rules). |
| 1A7432/loreweaver | 72 | Python | 2026-12-01 | Self-hosted AI Keeper. Four actors, more than 2,200 offline tests, secret-leak tests. |
| vossenwout/llm-rpg | 71 | Python | 2025-12-27 | Early-stage LLM battle RPG. Small, little architecture to learn from. |
| electronistu/Project_Infinity | 49 | Python | 2026-10-19 | 5e RPG with an MCP rules server, in-memory SQLite, phased mechanics-then-narration turns and a CI gate. |
| jschm42/taleweaver | 31 | Python | 2026-12-20 | Two-pass loop (deterministic mechanics, then narration). SQLite. MCP authoring server. Auto-play agent for testing. |
| yukinorin775780/BG3-LLM-Agent | 1 | Python | 2026-10-24 | Small, but clearly architected. LangGraph, DomainEvent → EventDrain, golden evals. |
| maxwelljens/mythras-ultra | 0 | Go | 2026-12-04 | Terminal TTRPG. A deterministic Go engine exposes 37 tools. Engine refusals come back as "IMPOSSIBLE:". |
| west132/AI-GM-Engine | 8 | Python | 2026-12-16 | Ruleset plus a Python helper for any chat AI. "Narration can't change the state." |
| mcp-tool-shop-org/ai-rpg-engine | 11 | TS | 2026-12-17 | Deterministic event-sourced engine with a handbook. |

Sources for the table: GitHub search API results run 2026-12-21 (e.g. [NarrativeEngine-P](https://github.com/Sagesheep/NarrativeEngine-P), [NeverEndingQuest](https://github.com/MoonlightByte/NeverEndingQuest), [Project_Infinity](https://github.com/electronistu/Project_Infinity), [open-tabletop-gm](https://github.com/Bobby-Gray/open-tabletop-gm), [loreweaver](https://github.com/1A7432/loreweaver), [mythras-ultra](https://github.com/maxwelljens/mythras-ultra), [taleweaver](https://github.com/jschm42/taleweaver), [BG3-LLM-Agent](https://github.com/yukinorin775780/BG3-LLM-Agent), [XianTu](https://github.com/qianye60/XianTu), [aisandboxgame](https://github.com/hayowei/aisandboxgame), [talemate](https://github.com/vegu-ai/talemate), [ai-town](https://github.com/a16z-infra/ai-town), [generative_agents](https://github.com/joonspk-research/generative_agents), [Smart-Memory](https://github.com/senjinthedragon/Smart-Memory), [rpg-companion](https://github.com/SpicyMarinara/rpg-companion-sillytavern), [claude-dnd-skill](https://github.com/neuralinitiative/claude-dnd-skill), [AI-GM-Engine](https://github.com/west132/AI-GM-Engine), [Mantella](https://github.com/art-from-the-machine/Mantella), [SillyTavern](https://github.com/SillyTavern/SillyTavern), [KoboldAI-Client](https://github.com/KoboldAI/KoboldAI-Client)).

Note: ai-town's star count differed between two search queries (about 10.9k by name search). The 26k figure in my scratch output was a file byte count, not stars. Treat star numbers as approximate.

**Per-project details**

*Sagesheep/NarrativeEngine-P (TypeScript, Node 20, SQLite)* — the most feature-complete open-source AI DM for long campaigns:
- Memory and archive:
  - **Lossless scene archive.** Every turn is stored verbatim.
  - **Two-phase deep archive search.** First, LLM chapter overviews pick the relevant sealed chapters. Then scenes in those chapters are retrieved with local embeddings (mxbai-embed-large via ONNX/transformers.js, stored in `sqlite-vec` through `better-sqlite3`) and injected verbatim. — [README](https://github.com/Sagesheep/NarrativeEngine-P)
  - **Auto-condensation** with Tight/Smart/Deep strategies. The last 8 messages are always verbatim. Dice rolls, HP/MP and proper names survive compression exactly. Players can pin memories. — [README](https://github.com/Sagesheep/NarrativeEngine-P)
  - **"Divergence Register."** After each turn it extracts structured facts (locations, NPC events, promises & debts, world state, party facts, lore) with semantic dedup. Facts carry `knownBy` scoping (player / npc / faction) so NPCs cannot metagame. Witness tracking records who was present in each scene. — [README](https://github.com/Sagesheep/NarrativeEngine-P)
- Token control: a live gauge for SYS/HIS/FREE usage, a lite/pro/max "AI tier" that turns background LLM work on or off, and per-module token caps. — [README](https://github.com/Sagesheep/NarrativeEngine-P)
- NPC agency:
  - Six personality axes from −3 to +3 that drift with events.
  - Short-, medium- and long-term goals advanced by a per-turn "heartbeat" dice roll. Goal collisions are resolved with dice and surface as rumours.
  - NPC↔NPC relationship edges, plus pressure counters for whether the player ignores or engages each NPC.
  - NPCs tiered as Recurring, One-shot or Walk-on. Inactive NPCs are archived automatically. — [README](https://github.com/Sagesheep/NarrativeEngine-P)
- World simulation:
  - **World Arcs** are 5–12 rung ladders that advance by dice whether or not the player acts. The engine tracks the player's stance toward each arc (opposing / aiding / ignoring / fleeing / unaware). Ignoring an arc writes a permanent consequence fact.
  - **Event engines** use DCs that fall each quiet turn: surprise DC 95 falling 3/turn, encounter DC 198 falling 2/turn, world event DC 498 falling 2/turn.
  - **Timeskip simulation**: typing "three weeks later" runs background ticks for NPC goals and factions. — [README](https://github.com/Sagesheep/NarrativeEngine-P)
- Dice: "Dice Fairness" pre-rolls d20 pools each turn for 7 skill categories at three advantage tiers and injects them, so the GM must use real rolls. There is also a `roll_dice` tool that returns a tier (Catastrophe → Critical). — [README](https://github.com/Sagesheep/NarrativeEngine-P)
- Inventory changes are **staged**: the GM proposes them and the player confirms. "The GM never silently edits your gear." — [README](https://github.com/Sagesheep/NarrativeEngine-P)
- Steering: Swipe (regenerate), Continue, a one-turn "Absolute Command" override, an event injector, a "Lore Check" QA pass that cross-references lore and returns consistent / unsupported / contradicts with citations, and **Rollback** that cascades world state back with the scene. — [README](https://github.com/Sagesheep/NarrativeEngine-P)
- The GM ruleset is a swappable Markdown "AI_GM_OS" with difficulty variants: v3.2 Protagonist Easy, v3.4 Normal, v5.0 Immersive. — [README](https://github.com/Sagesheep/NarrativeEngine-P)

*electronistu/Project_Infinity (Python, FastAPI/WebSocket, MCP server + in-memory SQLite)*:
- "The engine is authoritative." A local MCP server with an in-memory SQLite DB is seeded from a `.player` file. All dice, checks and state changes are tool calls. HP is clamped. The engine, not the GM, rolls death saves. Illegal actions (attacking with a weapon not in hand) are refused **and the action is spent: "No do-overs."** — [HowItWorks.md](https://raw.githubusercontent.com/electronistu/Project_Infinity/HEAD/HowItWorks.md)
- **Phased turns.** The GM batches mechanics tool calls first, emits a pause token, then writes prose. The engine composes the "Mechanics panel" from tool results: "Nothing in that panel is generated by the model." If a turn ends with no prose or no place declaration, the engine runs a recovery round. — [HowItWorks.md](https://raw.githubusercontent.com/electronistu/Project_Infinity/HEAD/HowItWorks.md); [README](https://github.com/electronistu/Project_Infinity)
- The engine injects a lean character sheet into each session, so the GM reads state from the DB, not from memory. The timeline file holds event entries, "state pages" (goal, hooks, clocks, debts, secrets, canon, unpaid foreshadowing), a compacted chronicle and bounded "legends" of at most 1,200 characters. — [HowItWorks.md](https://raw.githubusercontent.com/electronistu/Project_Infinity/HEAD/HowItWorks.md)
- Every age is dated to one exact year: "A period would let the Game Master drift." — [HowItWorks.md](https://raw.githubusercontent.com/electronistu/Project_Infinity/HEAD/HowItWorks.md)
- The **verification gate** (`tools/verify.py`) includes a **token-budget gate on the static prompt prefix** (`tools/budgets.yml`), a GM-input snapshot tool, dice suites and web tests that need no network. — [HowItWorks.md](https://raw.githubusercontent.com/electronistu/Project_Infinity/HEAD/HowItWorks.md)
- There is no autosave; progress persists only when the player saves. — [README](https://github.com/electronistu/Project_Infinity)

*maxwelljens/mythras-ultra (Go TUI)*:
- "A GM who can be talked into anything is … a yes-man." Every roll, test, wound, item and world flag is a typed move in a pure-Go engine that "knows nothing about LLMs".
- The harness exposes 37 tools and turns engine refusals into `IMPOSSIBLE:` results the GM must respect. The rulebook is embedded and searchable so the GM cites the section it applies.
- An optional small **"decision model"** decides whether an action needs a check, so "the storyteller does not get to skip the roll because a roll would spoil his scene."
- Seeded d100. Sessions resume with the same seed. State is a file, not context. — [README](https://github.com/maxwelljens/mythras-ultra)

*1A7432/loreweaver (Python)*:
- Four actors; only the Keeper writes fiction.
- A **Scribe** was added after a playtest in which "a strong storytelling model ran an entire module without once updating the game's state: every tracker sat at its starting value while the story raced three days ahead." The Scribe only proposes; the engine checks the numbers and clamps them. Re-running the same module with the Scribe, the trackers kept up and the table "rolled several times as many dice."
- The **Director** sees only the player's-eye view. Players receive a *projection* with secrets stripped. "One set of tests exists purely to catch leaks: each one names a particular secret and fails if it [appears]."
- Rule systems are YAML data, and house rules are YAML patches (`extends: coc7`).
- Memory: chronicle documents fold into a running summary when context goes past a threshold, until it is back under 40%. The last four turns are never folded.
- More than 2,200 offline Python tests with a scripted Keeper and seeded dice, plus a self-play test. — [README](https://github.com/1A7432/loreweaver)

*MoonlightByte/NeverEndingQuest (Python)*: built on a compiled rules engine ("Firelight") for SRD 5.2.1. "When it gets one wrong, the engine refuses." About 76 AI call sites (DM turn, combat referee, summaries, validation, module generation, NPC coherence) are each bound to a model and reasoning tier in `model_registry.py`, chosen by "blind quality/cost" testing per site. Cheaper models regressed on combat refereeing, so those sites kept the stronger model. Every API call is logged to JSONL. — [README](https://github.com/MoonlightByte/NeverEndingQuest)

*Bobby-Gray/open-tabletop-gm and neuralinitiative/claude-dnd-skill (Python scripts + Markdown state)*:
- A GM-craft file (`SKILL.md`) is kept separate from the rules module (`systems/<x>/system.md`, `ui.json`). The standing prompt stays lean at about 2,300 tokens, and SKILL.md is loaded lazily. Dice and combat scripts refuse unknown systems "rather than given D&D arithmetic." — [open-tabletop-gm README](https://github.com/Bobby-Gray/open-tabletop-gm)
- claude-dnd-skill stores state in `state.md / world.md / npcs.md / session-log.md / characters/` and has `/save`, `/end`, `/abandon` (discard unsaved) and `/recap`.
- A relationship **graph** has edges with `--since` / `--at-session` validity. A Haiku pass proposes new edges from the session log on a "review-then-apply" basis.
- Each archived session adds a 3–5 bullet summary to a Continuity Archive. In one campaign `state.md` grew from about 20 KB to 129 KB in two weeks, which led to an opt-in "cold archive" that is read on demand.
- Racial bonuses are computed by script "rather than remembered." — [claude-dnd-skill README](https://github.com/neuralinitiative/claude-dnd-skill)

*jschm42/taleweaver (Python, SQLite)*: "Pure LLM text games often suffer from hallucinated world states: keys unlock doors that never existed … puzzles can be bypassed with arbitrary persuasion prompts." Each turn has two passes: a deterministic engine validates moves, locks, inventory, dice and sandboxed Python scripts, then the LLM narrates. It includes a Play-Agent auto-play "for automated testing," an MCP authoring server and Claude Code skills. — [README](https://github.com/jschm42/taleweaver)

*yukinorin775780/BG3-LLM-Agent (Python, LangGraph, FastAPI, ChromaDB)*: "LLM output never directly mutates world state — all consequences pass through `DomainEvent` → `EventDrain` → deterministic `physics.py`." NPCs get filtered `ActorView`s. Memory has private and party-shared scopes. 50+ pytest cases plus a "Golden Eval regression suite" and real-LLM latency and prompt-budget benchmarks. Maintained extractions separate scripted golden replay from a four-case live LLM benchmark. — [README](https://github.com/yukinorin775780/BG3-LLM-Agent)

*vegu-ai/talemate (Python)*:
- Separate agents for dialogue, narration, summarization, direction, editing and world-state tracking, each with its own client and model.
- "Long-term memory, layered history summaries and tracking of the passage of time."
- Character knowledge: characters know only passages they were present for, with Learn / Never Learn exceptions.
- An optional decision model gives probability answers so agents can skip full requests.
- Scene revisions let you fork a save from any message. Every prompt is an overridable Jinja2 template. — [README](https://github.com/vegu-ai/talemate)

*senjinthedragon/Smart-Memory (SillyTavern extension)*:
- Memory tiers:
  - Long-term facts per character, consolidated and deduplicated. When a new fact describes a change, the old one is **retired**.
  - Session memory scoped to the current chat.
  - A rolling short-term summary that folds in only new messages.
  - Scene summaries triggered by time skips and location changes.
  - Open "story arcs" (promises, goals, mysteries) tracked until closed, then summarized.
- Uses a separate model for memory work. Default memory budget is 3,750 tokens, with a per-tier usage bar and **auto-tune of budgets to observed demand +15%**. — [README](https://github.com/senjinthedragon/Smart-Memory)

*SpicyMarinara/rpg-companion-sillytavern*: a status panel with stats, inventory, an info box (date, weather, time, location), present characters with "internal thoughts," live editing, and per-swipe tracker storage. Trackers can be generated together with the reply or separately. — [README](https://github.com/SpicyMarinara/rpg-companion-sillytavern)

*hayowei/aisandboxgame (browser JS)*: `GameState` / `EventBus` / `ServiceRegistry`. A world-card engine builds cards through clarify → plan → approve → construct → validate. An editor with schema lookup, consistency checks and **reviewable RFC 6902 JSON Patch** ops with undo. A per-turn coordinator returns `turnResult` and `nextSave`. — [README](https://github.com/hayowei/aisandboxgame)

*qianye60/XianTu (Vue 3 + TS, FastAPI, SQLite/Postgres)*: a xianxia cultivation text RPG with realm breakthroughs, techniques and NPC relations. Its "smart judgment system" computes outcomes from realm, attributes, equipment and techniques. It supports Claude, Gemini and OpenAI, and can run embedded in SillyTavern. — [README](https://github.com/qianye60/XianTu)

*west132/AI-GM-Engine*: three overriding rules: "Narration can't change the state," "Trust the dice" (the helper computes rolls and arithmetic), and dice-picked mystery shapes so mysteries vary. The GM saves every 10 rounds: a readable save plus a hidden "capsule" for resuming in a new chat. — [README](https://github.com/west132/AI-GM-Engine)

*a16z-infra/ai-town / generative_agents*: ai-town's stack is Convex (game engine, DB, vector search), llama3 by default, and mxbai-embed-large embeddings. — [ai-town README](https://github.com/a16z-infra/ai-town). generative_agents runs a separate environment server and simulation server, forked from base simulations. — [README](https://github.com/joonspk-research/generative_agents); paper: [arXiv 2304.03442](https://arxiv.org/abs/2304.03442)

*mcp-tool-shop-org/ai-rpg-engine*: keeps objective sim state separate from the player's presented view (the narrator may distort the presentation, never the sim). Every meaningful change is a deterministic event, which makes record/replay and testing possible. Content is validated data. — [Handbook ch.2](https://mcp-tool-shop-org.github.io/ai-rpg-engine/handbook/02-engine-philosophy)

*Mantella*: Skyrim/Fallout 4 NPC voice chat (Moonshine/Whisper STT → LLM → Piper TTS). Its README says little about architecture. — [README](https://github.com/art-from-the-machine/Mantella)

### Inferences
- The common architecture: **Engine (code, authoritative) ↔ Tools/Events ↔ Narrator LLM**, plus a **Scribe/extractor** model and a **memory consolidator**. Five independent projects (NarrativeEngine, Project_Infinity, mythras-ultra, loreweaver, taleweaver) reached essentially the same design, so it is the safe default.
- "Refuse and spend the action" (Project_Infinity, mythras `IMPOSSIBLE:`) is the anti-cheat primitive best suited to the "don't let me be OP" requirement.
- The loreweaver Scribe story suggests the narrator alone cannot be trusted to call state tools. Some post-turn extraction, or a forced decision step, is needed.

### Gaps
- I could not read source files (the repos API was blocked; raw README/docs were readable), so prompt templates and DB schemas are known only from README descriptions.
- None of the repos found is a LitRPG / academy life-sim with path-XP progression. XianTu is the closest (cultivation realms). The "litrpg ai" search returned only 0–1 star toys.
- Searches for "TaleSpire" and "Warden" found nothing relevant that I could verify.

## Q2. Closed products: published lessons

### Takeaway
Public write-ups from closed products point the same way. Friends & Fables found that *less, better-selected context* beats dumping everything, and it uses many specialised medium-sized models. Critiques of Hidden Door and the Intra prototype show what happens without objective state: easy success, hallucinated facts, choices that go nowhere, and hackable free text.

### Cited Findings
- **Friends & Fables (Franz):**
  - One player message can trigger "a dozen different requests to various LLMs purpose built for certain tasks," mostly **medium-size models** because frontier ones are "too slow and costly."
  - A research step searches long-term memories, lore and entities before narrating.
  - Separate post-processing LLMs update location and inventory; the company admits these updates are "probabilistic." — [How Franz works](https://fables.gg/blog/how-franz-works)
- **Franz 2.0 (2025-08-28):**
  - A player-visible, editable **Working Context** drawer holds typed context blocks (Instruction / Memory / Entity / Lore / Misc). Each block is Active, Idle (over budget) or Archived, with priority ordering, expirations and per-group % budgets.
  - The plot summary and plan are rewritten every turn. Long-term memories are created every 5 messages; they are not injected directly but pulled in by research.
  - The old 50–100 message summaries were replaced by a rewritten plot. On-the-fly quest generation was removed.
  - Stated lesson: "less context is better… right context at the right time." Projected cost increase of 33–100%. — [Franz 2.0 patch notes](https://fables.gg/patch-notes/franz-20-working-context-lore-improved-planning-and-more)
- **Hidden Door (critique by Ian Bicking, Aug 2025):**
  - Three suggested actions plus free text; vague choices ("I have a plan, follow my lead") with nothing behind them.
  - Overreaching input gets rewritten into milder actions. The player "almost always succeeds," so tension is low.
  - "No hidden truth": a chest has no trap until someone checks. Objectives appear and complete in the same passage. Characters know things they shouldn't.
  - Card-based state overindexes on single traits and allows contradictory attributes.
  - Recommendations: objective world state, decide outcomes before writing choices, fixed dice and difficulty rules, consequential failure. — [Ian Bicking: Hidden Door design review](https://ianbicking.org/blog/2025/08/hidden-door-design-review-llm-driven-game)
  - Hidden Door has since launched a "narrative world model" for studios to run stories within IP canon. — [GamesBeat](https://gamesbeat.com/hidden-door-launches-narrative-world-model-for-studios-to-run-fan-driven-stories-within-ip-canon/) (headline only; not read in full)
- **Intra (Ian Bicking's open prototype, Jul 2025):**
  - State: ground truth lives in code; state is shown as tagged markup that doubles as the schema; entities keep the same title strings everywhere rather than abstract IDs.
  - Rules are injected only when relevant, e.g. the unlock rule only while in the Foyer.
  - **Guided thinking**: a fixed question list for each action (is it possible? trivial? success and failure outcomes, difficulty, roll). Trivial actions skip resolution.
  - **Intent parsing**: player text becomes an *attempted* action, which filters manipulation. In single-player, prompt hacking is low priority.
  - Message roles: system = rules, user = **the engine's request** (not the player), assistant = event history. Event logs are filtered per NPC.
  - Time: **discrete-event time** where each event advances the clock by a variable amount.
  - Failures: ungrounded outcomes (a sound behind a door with nothing decided behind it), reactive "zombie" NPCs, too many responders. Proposed fix: cap responders at about 3 per turn. — [Ian Bicking: Intra](https://ianbicking.org/blog/2025/07/intra-llm-text-adventure)
- **Infinite Worlds:** each turn sends genre, character info, skills, an ongoing-events synopsis, recent actions and expected narrative progression. The model returns narrative, image prompts and **three action options**, and the player can write their own. — [Decrypt](https://decrypt.co/217340/infinite-worlds-generative-ai-text-adventure-game)

### Inferences
- The Friends & Fables Working Context is a good UI model for showing "what the DM remembers" to the player, and it doubles as a debugging tool.
- Hidden Door's "almost always succeed" problem is exactly the OP failure the user wants to avoid. It is a design argument for engine-computed DCs and visible dice.

### Gaps
- I found no reliable public postmortems for 1001 Nights, Suck Up!, Vaudeville, AI Realm or Inworld in this pass. The Game Developer "Vaudeville pre-mortem" link resolved to an unrelated listing page. Academic papers on 1001 Nights exist (e.g. [arXiv 2308.12915](https://arxiv.org/pdf/2308.12915.pdf)), but I did not read them.

## Q3. Cross-cutting best practices: state, turn loop, prompts, testing, cost, UI

### Takeaway
Copy this loop: **parse intent → engine decides whether a check is needed and resolves it → narrate from the results → extract and validate state deltas → consolidate memory at session end.** Test it with seeded-dice golden replays, secret-leak and cheat tests, and token-budget gates.

### Cited Findings
- **State schemas.**
  - Engine-owned DB (SQLite) with typed moves — [mythras-ultra](https://github.com/maxwelljens/mythras-ultra), [Project_Infinity](https://raw.githubusercontent.com/electronistu/Project_Infinity/HEAD/HowItWorks.md).
  - Facts with `knownBy` scoping and categories — [NarrativeEngine](https://github.com/Sagesheep/NarrativeEngine-P).
  - Relationship edges with validity intervals — [claude-dnd-skill](https://github.com/neuralinitiative/claude-dnd-skill).
  - Clocks, debts, secrets and "unpaid foreshadowing" on per-scope state pages — [Project_Infinity](https://raw.githubusercontent.com/electronistu/Project_Infinity/HEAD/HowItWorks.md).
  - Rules as YAML data with patches — [loreweaver](https://github.com/1A7432/loreweaver).
- **Turn loop.**
  - Mechanics first, then narration — [Project_Infinity](https://raw.githubusercontent.com/electronistu/Project_Infinity/HEAD/HowItWorks.md), [taleweaver](https://github.com/jschm42/taleweaver).
  - A separate decision model for "is a check needed?" — [mythras-ultra](https://github.com/maxwelljens/mythras-ultra), [talemate](https://github.com/vegu-ai/talemate).
  - Pre-rolled dice pools — [NarrativeEngine](https://github.com/Sagesheep/NarrativeEngine-P).
  - Post-turn Scribe extraction, clamped by the engine — [loreweaver](https://github.com/1A7432/loreweaver).
  - LLM proposals as DomainEvents — [BG3-LLM-Agent](https://github.com/yukinorin775780/BG3-LLM-Agent).
- **Anti-cheat.**
  - Refused actions are spent with no do-overs — [Project_Infinity](https://raw.githubusercontent.com/electronistu/Project_Infinity/HEAD/HowItWorks.md).
  - The `IMPOSSIBLE:` contract — [mythras-ultra](https://github.com/maxwelljens/mythras-ultra).
  - Item grants staged for player confirmation — [NarrativeEngine](https://github.com/Sagesheep/NarrativeEngine-P).
  - Intent parsing into "attempted" actions — [Intra](https://ianbicking.org/blog/2025/07/intra-llm-text-adventure).
  - Explicit OOC override commands kept separate from in-fiction input — [NarrativeEngine "Absolute Command"](https://github.com/Sagesheep/NarrativeEngine-P), [mythras IC/OOC switch](https://github.com/maxwelljens/mythras-ultra).
- **Memory.**
  - Verbatim archive plus hierarchical retrieval; keep the last N turns verbatim (8 in NarrativeEngine, 4 in loreweaver) — [NarrativeEngine](https://github.com/Sagesheep/NarrativeEngine-P), [loreweaver](https://github.com/1A7432/loreweaver).
  - Fact retirement when facts change — [Smart-Memory](https://github.com/senjinthedragon/Smart-Memory).
  - Plot and plan rewritten each turn, with long-term memories every 5 messages pulled in by research — [Franz 2.0](https://fables.gg/patch-notes/franz-20-working-context-lore-improved-planning-and-more).
  - Session-end archive summaries with a cold archive to cap prompt growth — [claude-dnd-skill](https://github.com/neuralinitiative/claude-dnd-skill).
- **World time.**
  - Discrete-event clock — [Intra](https://ianbicking.org/blog/2025/07/intra-llm-text-adventure).
  - Timeskip background ticks and per-turn NPC goal heartbeats — [NarrativeEngine](https://github.com/Sagesheep/NarrativeEngine-P).
  - Talemate tracks the passage of time — [talemate](https://github.com/vegu-ai/talemate).
  - Exact dates prevent drift — [Project_Infinity](https://raw.githubusercontent.com/electronistu/Project_Infinity/HEAD/HowItWorks.md).
- **Testing and eval.**
  - 2,200+ offline tests with a scripted Keeper and seeded dice; secret-leak tests; self-play — [loreweaver](https://github.com/1A7432/loreweaver).
  - Golden eval regression plus live LLM benchmark — [BG3-LLM-Agent](https://github.com/yukinorin775780/BG3-LLM-Agent).
  - Auto-play agent — [taleweaver](https://github.com/jschm42/taleweaver).
  - Token-budget gate and GM-input snapshots — [Project_Infinity](https://raw.githubusercontent.com/electronistu/Project_Infinity/HEAD/HowItWorks.md).
  - Blind per-call-site quality/cost tests — [NeverEndingQuest](https://github.com/MoonlightByte/NeverEndingQuest).
  - Lore Check consistency verdicts — [NarrativeEngine](https://github.com/Sagesheep/NarrativeEngine-P).
- **Cost control.**
  - Per-call-site model binding — [NeverEndingQuest](https://github.com/MoonlightByte/NeverEndingQuest).
  - Medium models for most tasks — [Franz](https://fables.gg/blog/how-franz-works).
  - lite/pro/max tiers and per-module token caps — [NarrativeEngine](https://github.com/Sagesheep/NarrativeEngine-P).
  - Lean static prefix of about 2.3k tokens with lazily loaded docs — [open-tabletop-gm](https://github.com/Bobby-Gray/open-tabletop-gm).
  - A static prefix identical every turn, measured and gated — [Project_Infinity](https://raw.githubusercontent.com/electronistu/Project_Infinity/HEAD/HowItWorks.md). This is cache-friendly.
- **UI patterns.**
  - An engine-composed mechanics panel and combat bar — [Project_Infinity](https://github.com/electronistu/Project_Infinity).
  - Animated dice and a character panel — [mythras-ultra](https://github.com/maxwelljens/mythras-ultra).
  - Status, info box with time and weather, present characters — [rpg-companion](https://github.com/SpicyMarinara/rpg-companion-sillytavern).
  - Working Context drawer — [Franz 2.0](https://fables.gg/patch-notes/franz-20-working-context-lore-improved-planning-and-more).
  - Three suggested actions plus free text — [Infinite Worlds](https://decrypt.co/217340/infinite-worlds-generative-ai-text-adventure-game), [Hidden Door critique](https://ianbicking.org/blog/2025/08/hidden-door-design-review-llm-driven-game).
  - Rollback and swipe that also roll back state — [NarrativeEngine](https://github.com/Sagesheep/NarrativeEngine-P), [rpg-companion per-swipe data](https://github.com/SpicyMarinara/rpg-companion-sillytavern).
  - A journal with quests, map and memories — [taleweaver](https://github.com/jschm42/taleweaver).

### Inferences
- **For the academy / Gifted-style path XP**, apply the "engine owns numbers" rule to progression:
  - XP is awarded only by engine rules triggered by validated training and achievement events, never by narration.
  - Path thresholds live in data (YAML/JSON), like loreweaver's rulepacks.
  - Harder paths get higher thresholds or decay.
  - Example cheat tests: "the player tells the DM they mastered fire magic," "the player claims an item," "the player OOC-asserts XP." Each must produce no state change, checked in golden replays.
- The user's "automatic dream / state management after each chat" maps to the session-end consolidation that several projects do: claude-dnd-skill `/end`, Smart-Memory consolidation and fact retirement, the Project_Infinity timeline save, loreweaver chronicle folding.
- Suggested actions should be produced *with* a pre-decided outcome sketch, to avoid Hidden Door's empty choices.

### Gaps
- No project publishes quantitative eval metrics, such as hallucination rates per 100 turns. Evidence of effectiveness is anecdotal (e.g. the loreweaver Scribe re-run).

## Q4. Recommended tech stack for a solo developer

### Takeaway
Use **TypeScript (Node) or Python, SQLite (+ sqlite-vec for embeddings), a pure deterministic rules module with no LLM imports, the Claude API with tool use, and per-call-site model binding (a strong model narrates, a small model extracts and summarises).** TypeScript fits a web chat UI in one language (NarrativeEngine, ai-town). Python fits if the developer prefers it (Project_Infinity, loreweaver, taleweaver, claude-dnd-skill).

### Cited Findings
- SQLite is the dominant store: NarrativeEngine (`better-sqlite3` + `sqlite-vec`, "no database server") — [README](https://github.com/Sagesheep/NarrativeEngine-P); Project_Infinity (in-memory SQLite in an MCP server) — [HowItWorks](https://raw.githubusercontent.com/electronistu/Project_Infinity/HEAD/HowItWorks.md); taleweaver ("Self-hosted SQLite backend") — [README](https://github.com/jschm42/taleweaver); XianTu (SQLite/Postgres) — [README](https://github.com/qianye60/XianTu).
- Keep the engine package LLM-free: "the engine (`internal/engine`) is pure Go and knows nothing about LLMs" — [mythras-ultra](https://github.com/maxwelljens/mythras-ultra). NarrativeEngine builds `packages/engine` as a separate package — [README](https://github.com/Sagesheep/NarrativeEngine-P).
- MCP is an emerging standard interface between engine and LLM: Project_Infinity's MCP rules server and taleweaver's MCP authoring endpoint — [Project_Infinity](https://raw.githubusercontent.com/electronistu/Project_Infinity/HEAD/HowItWorks.md), [taleweaver](https://github.com/jschm42/taleweaver).
- Claude-specific precedent: claude-dnd-skill uses Haiku for extraction passes — [README](https://github.com/neuralinitiative/claude-dnd-skill). Talemate, XianTu and NarrativeEngine support Anthropic as a provider — [talemate](https://github.com/vegu-ai/talemate), [XianTu](https://github.com/qianye60/XianTu).
- Overridable prompt templates (Jinja2) — [talemate](https://github.com/vegu-ai/talemate). Ruleset/GM persona as swappable Markdown — [NarrativeEngine](https://github.com/Sagesheep/NarrativeEngine-P), [open-tabletop-gm](https://github.com/Bobby-Gray/open-tabletop-gm).

### Inferences
- A concrete recommendation, synthesised from the above:
  - TypeScript monorepo: `packages/engine` (pure, seeded RNG, zod schemas, event-sourced state in SQLite), `packages/dm` (Claude tool-use loop and prompt templates), `apps/web` (chat plus status panel).
  - Models: Sonnet/Opus for narration. Haiku for intent parsing, the "is a check needed?" decision, Scribe extraction and post-session "dream" consolidation.
  - Use prompt caching on a fixed static prefix, gated by a token-budget test.
  - Tests: Vitest, seeded-dice golden transcripts, and cheat/leak suites.
- A Python equivalent (FastAPI + SQLite + pydantic) is just as valid. Choose by developer familiarity. The architectural split matters more than the language.

### Gaps
- No surveyed project publishes per-session API cost figures, apart from Friends & Fables' projected 33–100% cost increase for Franz 2.0. Current Claude pricing and caching details were not checked here; see the claude-api docs.
