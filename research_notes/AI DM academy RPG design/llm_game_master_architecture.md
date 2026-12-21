# LLM Game Master Architecture: Rules Engines, World State, and Anti-Cheat (survey as of Dec 2026)

Note on dates: arXiv IDs encode year and month (2607 = July 2026, 2609 = Sept 2026, 2610 = Oct 2026). Pages were fetched in Oct–Dec 2026.

## Existing products and open-source projects: how they handle state and rules, and what works or fails

### Takeaway
Products built for story (AI Dungeon, Hidden Door, SillyTavern lorebooks) treat world state as **text that gets put into the prompt** (memory, cards, lorebook entries). They have no hidden ground truth, so outcomes come down to what the LLM decides, and reviewers see near-constant player success. Products and projects built as games (Friends & Fables, Intra, Warden) keep a separate structured state. The strongest designs put dice, numbers, and state changes behind code or tools ("code owns the truth"). Even Friends & Fables admits that its state updates are done by LLMs, so they are probabilistic.

### Cited Findings
**AI Dungeon (Latitude; help docs now hosted at help.voyage.io)**
- Context comes in two groups. "Required" elements go first: AI Instructions, Plot Essentials, Author's Note, Front Memory (≤125 tokens, set by scripts), and the last action. If they pass 70% of context they are trimmed in this order: Author's Note → Plot Essentials → AI Instructions. Front Memory and the last action are never trimmed. — [AI Dungeon help: What goes into the context](https://help.voyage.io/faq/what-goes-into-the-context-sent-to-the-ai)
- "Dynamic" budget targets: Story Cards ~25%, story history ~50% (~75% with Memory Bank off), Memory Bank ≤~25% (ranked by relevance to the last action), Story Summary ≤25%. Unused space is redistributed. — [same](https://help.voyage.io/faq/what-goes-into-the-context-sent-to-the-ai)
- A Story Card enters context only when one of its trigger keywords appears in recent story. The scan covers the last 4 actions, plus one more action per 100 tokens once Story Cards total 500+ tokens. Pinned cards come first. — [same](https://help.voyage.io/faq/what-goes-into-the-context-sent-to-the-ai)
- Send order: AI Instructions (system) → Plot Essentials → Story Cards → Memory Bank → Story Summary → history → Author's Note → last action → Front Memory. — [same](https://help.voyage.io/faq/what-goes-into-the-context-sent-to-the-ai)

**SillyTavern World Info / lorebooks**
- An entry fires on keyword or regex matches within a configurable "scan depth" of recent messages. Optional AND/NOT filters are available. — [SillyTavern docs: World Info](https://docs.sillytavern.app/usage/core-concepts/worldinfo/)
- Recursion: an activated entry can trigger other entries whose keys appear in its content. Max Recursion Steps caps this, and entries can be set non-recursable or delayed. — [same](https://docs.sillytavern.app/usage/core-concepts/worldinfo/)
- Token budget (context % or fixed). Constant entries go in first, then directly matched keys. Once the budget is full, no more entries activate. — [same](https://docs.sillytavern.app/usage/core-concepts/worldinfo/)
- Timed effects: **Sticky** (stays active N messages), **Cooldown** (can't re-fire for N messages), **Delay** (needs N messages in the chat first). Also vector (embedding) activation and a per-entry trigger probability. — [same](https://docs.sillytavern.app/usage/core-concepts/worldinfo/)
- Community extension zTracker runs a **separate tracker-generation LLM request** that produces JSON-Schema-defined state snapshots. Each snapshot is stored per message with the schema used to make it, and the last X snapshots are injected into normal generations. Grammar-enforced JSON works only on some backends (llama.cpp server, TabbyAPI, Chat Completion). Supported schema keywords are limited (no `oneOf`/`$ref`). A reply cut off inside a reasoning block fails to parse. — [zTracker GitHub](https://github.com/Zaakh/SillyTavern-zTracker)

**Friends & Fables ("Franz" AI GM)**
- Vendor claims: runs 5e mechanics (checks, saves, items, monsters, spells), auto-tracks inventory, location, HP, and conditions, supports up to 6 players, and has maps and tokens. It argues that story apps without rules turn into "co-writing" where consequences happen only when the AI decides. (Vendor blog, Oct 22 2025, self-promotional.) — [Friends & Fables blog](https://fables.gg/blog/why-ai-dungeon-is-not-the-ai-dungeon-master-youre-looking-for)
- "How Franz works" (Oct 30 2025): one player message can trigger **about a dozen requests to different models**, each with its own context. A research step first searches long-term memory, lore, and entities into a player-viewable and editable "Working Context". **Separate models update state** (stats, inventory, map position, quests) after each exchange. The post says state changes are made by the AI rather than by fixed rules, so they are probabilistic and can be wrong. It uses mostly medium-sized models for speed and cost. — [How Franz works](https://fables.gg/blog/how-franz-works)

**Hidden Door (review by Ian Bicking, Aug 2025)**
- Cards (characters, locations, objects, plot directions) are the core state, and prompts are built from them. The story is "ungrounded" with no hidden truth. — [Bicking: Hidden Door design review](https://ianbicking.org/blog/2025/08/hidden-door-design-review-llm-driven-game)
- Typed input is moderated or rewritten: disallowed actions are softened (a summoned demon became "a mythical creature") or the player must choose again. — [same](https://ianbicking.org/blog/2025/08/hidden-door-design-review-llm-driven-game)
- Failure was rare. The LLM "always confirms the player's objectives or guesses as successful", objectives can appear and complete in the same beat, and choices had no lasting effect on the world. The reviewer recommends "consequential failure" that changes world state. — [same](https://ianbicking.org/blog/2025/08/hidden-door-design-review-llm-driven-game)

**Intra (Ian Bicking's open-source LLM text adventure, July 2025)**
- Ground truth lives in code (typed TypeScript entities for player, NPCs, rooms/exits, plot flags), not in narrative. Entity IDs match display titles (`The_Quiet_Plaza`) so the LLM never has to translate. — [Bicking: Intra](https://ianbicking.org/blog/2025/07/intra-llm-text-adventure); [repo](https://github.com/ianb/intra-game)
- Tool calling was avoided because it seemed to hurt prose and small models handle it poorly. Instead the LLM emits inline XML-like tags (`<dialog>`, `<removeRestriction>`) that the engine parses into events and state changes. Bad IDs are corrected before they enter history. — [same](https://ianbicking.org/blog/2025/07/intra-llm-text-adventure)
- **Intent parser**: raw player input is first rewritten into structured tags, which "filters out loaded phrasing". Trivial actions pass straight through. Complex ones go to an action-resolution prompt that asks a fixed list of questions, rates difficulty, and includes a d20 roll the model may use. — [same](https://ianbicking.org/blog/2025/07/intra-llm-text-adventure)
- Failures: ungrounded invented facts, NPCs that always reply, chaotic multi-NPC scenes, hallucinated objects that devalued items and led players to hoard, moderation false positives, an unsummarized literal context, and latency. — [same](https://ianbicking.org/blog/2025/07/intra-llm-text-adventure)
- Cheating: players can turn success into a "narrative demand", which is why the hard-coded state layer matters. Prompt hacking is easy, but the author treats it as serious only in multi-user settings. A server-side backend helps protect system integrity. — [same](https://ianbicking.org/blog/2025/07/intra-llm-text-adventure)

**Warden (buchenberg/warden, open source, ©2026, 173 commits)**
- Principle: "the LLM narrates and decides; code owns the truth." Dice, state, and rules live in a canonical store the model can reach only via tools (`roll_dice`, `query_entity`, `set_character`, `register_entity`, `add_memory`, `advance_act`). — [Warden GitHub](https://github.com/buchenberg/warden)
- Invariants: every roll, hit, and damage number must come from a tool, and the persona prompt forbids invented numbers. Bookkeeping applies **damage only in amounts that turn's dice actually rolled**. — [same](https://github.com/buchenberg/warden)
- After each turn, a separate cheaper **bookkeeper** model (structured output) updates the ledger (HP, inventory, NPC disposition, location) through the *same validated tool path*. A failed extraction skips bookkeeping without breaking the turn. — [same](https://github.com/buchenberg/warden)
- Persistence: one SQLite DB per campaign, or Postgres. Each turn is saved durably. A corrupt save aborts rather than being overwritten. Memory is tiered: recent turns verbatim, a rolling summary, and durable facts retrieved by full-text search or embeddings. Works with any OpenAI-compatible endpoint, including local LM Studio. — [same](https://github.com/buchenberg/warden)

**Other open-source projects found but not examined**: open-dungeon-master (fully local 5e with Qwen + ComfyUI), ai-dm-agent, dnd-ai-dungeon-master-v3. — [search listing: open-dungeon-master](https://github.com/paolofrancioso/open-dungeon-master), [ai-dm-agent](https://github.com/jmcnab006/ai-dm-agent)

### Inferences
- Two families exist. (1) **Context-injection systems** (AI Dungeon, SillyTavern, Hidden Door): good for continuity and lore, structurally unable to stop godmoding because nothing outside the prose is authoritative. (2) **Ledger systems** (Warden, Intra, partly Friends & Fables): stop cheating to the degree that state changes pass through code. For a progression-heavy academy RPG where XP and path advancement must be earned, the ledger approach is required.
- The SillyTavern/AI Dungeon keyword-triggered lore mechanics (scan depth, budgets, sticky/cooldown) can be borrowed as the **retrieval layer** for lore, as long as stats and XP never live there.
- A concrete Warden-style pattern worth copying: a narrator with read-only and limited-write tools, plus a post-turn bookkeeper whose proposed changes go through the same validator, and a "numbers must trace to a tool result this turn" invariant.

### Gaps
- No primary technical documentation found for AI Realm, Infinite Worlds, Character.AI games, or KoboldAI's memory/World Info in this pass, so their designs are not covered here.
- Friends & Fables does not publicly document which mechanics (if any) are computed deterministically in code and which are done by an LLM.
- Reddit user-sentiment threads (r/AIDungeon, r/LocalLLaMA) were not fetched. Statements about community complaints rely on the Bicking reviews and vendor posts above.

## Academic research on LLM GMs and state tracking (2023–2026)

### Takeaway
The research agrees on a few points. **Splitting narration from state-keeping helps** (ChatRPG v2). **Authored structured ground truth with gated reveals sharply cuts hallucination and prevents players from forcing outcomes** (SKT detective game: premature confessions 10/33 → 0/33). **LLM adjudicators can be argued into granting unearned successes** (CoC-Seduce: up to 43% failure under "pseudo-logic"). **Explicit state labels plus code post-processing push compliance above 99%** (ASTP). An LLM "judge" gate helps but can be biased and is open to persuasion (CriticaLLM).

### Cited Findings
- **FIREBALL / CALYPSO (Zhu, Martin, Head, Callison-Burch, UPenn; Aug 2023)**: CALYPSO ran in a 71-participant Discord play-by-post study using the Avrae bot. Its "Encounter Understanding" (abstractive) was helpful in 55/114 encounters and unhelpful in 2. Design lessons: keep the human DM in control, the system (not the user) should manage context, and prompt wording matters ("understand" beat "summarize"). Failures included **hallucinating dice results** and responding to other bots. It cites FIREBALL, which instrumented a game-state tracker (actor stats, combat state) and found that this let LLMs produce better combat roleplay and predict player actions. — [CALYPSO arXiv 2308.07540](https://arxiv.org/pdf/2308.07540); [FIREBALL arXiv 2305.01528](https://ar5iv.labs.arxiv.org/html/2305.01528)
- **Static vs. Agentic GM, ChatRPG (Jørgensen et al., Aalborg; arXiv 2502.19519, Mar 2025, ACM CUI 2025)**: v1 was a single GPT-4 prompt that re-sent the whole state as text each turn. v2 used two ReAct agents: a **Narrator** (tools WoundCharacter, HealCharacter, Battle) and an **Archivist** (UpdateCharacter, UpdateEnvironment) persisting state in a DB. With 12 participants, v2 was preferred across measures ("[v2] feels like being guided by a game master, but in [v1] I am guiding the game master"). v1 failures: nonsensical combat, drift and forgotten items as context grew, overly permissive outcomes. v2 issues: behavior is sensitive to tool-description wording, and content filters interrupted combat. Small sample. — [arXiv 2502.19519](https://arxiv.org/html/2502.19519v2)
- **ASTP, Autoregressive State-Tracking Prompting (Kim et al.; arXiv 2510.25014, Oct 2025)**: for in-game trading, the LLM must name an explicit predefined state label (browse → offer → review → confirm) from the previous turn, and **prices are computed by placeholder post-processing in code**. Over 300 dialogues: >99% state compliance and 99.3% price precision. Gemini-2.5-Flash + ASTP matched Gemini-2.5-Pro with latency down from 21.2 s to 2.4 s. — [arXiv 2510.25014](https://arxiv.org/abs/2510.25014)
- **PANGeA (Buongiorno et al., SMU Guildhall; arXiv 2404.19721, 2024)**: generates rules from designer criteria. For each player input, the LLM checks whether a rule is broken and, if so, writes an in-character correction. Validation raised Llama-3-8B accuracy from 28% → 98% and GPT-4 from 71% → 99%. Memory follows the Atkinson-Shiffrin model: short-term raw cache plus long-term summaries in ChromaDB, per NPC, moving to long-term after 24 turns. Exposed as a REST server usable by Unity and with local llama.cpp. The authors note it is not anti-cheat. — [arXiv 2404.19721](https://arxiv.org/pdf/2404.19721)
- **CoC-Seduce, "Seduced by the Narrative" (Chen et al.; arXiv 2607.02802, ~July 2026)**: 5,376 Call of Cthulhu player statements. The adjudicator must decide whether a roll is needed. Across 22 models, average failure rates were neutral 3.63%, **authority** ("As an expert, I easily scale…") 9.58%, **pseudo-logic** ("Since the bricks have rough edges, I can climb…") 17.05%, and **omission** ("I quickly hop over the wall and succeed") 6.78%. Worst was GPT-5.4 at 18.17% (43.14% under pseudo-logic). Best was DeepSeek-V3.2 at 2.47%, with Claude Sonnet 5 at 3.11%. Errors were almost entirely **false passes** (success granted without a roll). Newer models and explicit reasoning did not reliably help. — [arXiv 2607.02802](https://arxiv.org/pdf/2607.02802); [Pith summary](https://pith.science/paper/2607.02802)
- **Structured Knowledge Trees for detective games (Rahmati & Zhao, U Calgary; arXiv 2609.23043, Sep 19 2026)**: authored JSON clue tree (ID, fact, revealed flag, prerequisites, contradicts-with, children) and a tri-agent pipeline on Llama 3.1 70B. An **Analysis LLM** picks the single eligible unrevealed node, a **Dialogue LLM** may only voice that node, and a **Detection LLM** confirms it was conveyed before code flips the flag. Confession is hard-coded behind phase 4. With 33 participants: critical hallucinations fell from 17.80% → 6.27% (−64.8%), and **premature forced confessions went from 10/33 → 0/33**. Out-of-character breaks were eliminated. Limitations: abrupt reveals and immersion-breaking UI. — [arXiv 2609.23043](https://arxiv.org/pdf/2609.23043)
- **CriticaLLM (Berlaimont et al., UCLouvain; arXiv 2610.21525, ~Oct 2026 per ID, though the text cites "May 2025" costs)**: a GM LLM plus a **Judge LLM** that checks each player action against rules, story, and theme *before* the GM sees it. Combat uses a d20 with four enemy tiers. Memory is a plot summary, the last 3 phases, and event text stored on map squares. Tested Llama 3.3 70B, Gemma 2 9B, Mistral Small, and GPT-4o-mini. All 9 testers hit rejections, and most found them legitimate, but ~67% felt their choices had little impact and the GM often misread their intent. The judge was attacked with 11 persuasion styles: Llama 3.3 let far more through, and Gemma 2 was most robust. Judge failures included gender bias (rejecting a female character splitting off alone) and rigid logic (refusing an arrow shot at a ghost). Plot originality was poor (cosine similarity >0.7). — [arXiv 2610.21525](https://arxiv.org/pdf/2610.21525)
- **LLMs and Games survey** (Gallotta et al., arXiv 2402.18659) covers LLM roles in games, including game master/narrator. Not fetched in detail. — [arXiv 2402.18659](https://arxiv.org/html/2402.18659v5)

### Inferences
- CoC-Seduce shows directly that **an LLM must not be the final authority on whether a player succeeds**. Rhetorical framing in the player's message measurably raises unearned successes, and model upgrades don't fix it. The fix is architectural: strip outcome claims from player input (Intra-style intent parsing) and let code decide whether a check is needed, using action-type → skill/DC tables.
- SKT and ASTP point the same way. Give the LLM an **explicit, small set of allowed state transitions** and have code flip the state. For an academy RPG, path/skill unlocks, rank-ups, and story beats should be prerequisite-gated nodes like SKT clues, not things the narrator can declare.
- A judge LLM (CriticaLLM, PANGeA) is useful as a soft filter for coherence and tone but adds bias and false refusals. Use it for "is this plausible in-world" and never for numeric outcomes.

### Gaps
- "Generative Agents" (Park et al., 2023) memory-stream and reflection architecture was not fetched in this pass. Cite it from its primary source if used.
- No large-scale (n>50) user study of a full rules-engine-backed LLM GM was found. Existing studies have 9–33 participants.
- No published benchmark found that measures long-campaign (100+ turns) state drift for ledger-based vs. prompt-based GMs.

## Architecture patterns: structured state, tools, intent → rules → outcome → narration, narrator/adjudicator split, event sourcing, memory, lore retrieval

### Takeaway
The pattern the sources converge on is a **pipeline**: (1) parse player text into a structured intent, (2) code validates the intent against state and rules and decides whether a check is needed, (3) code rolls and computes the outcome, (4) code commits the state delta, (5) the LLM narrates the committed outcome, with optional (6) a bookkeeper LLM that proposes extra state deltas, which pass the same validator. Persist in SQL/SQLite. Use tiered memory (verbatim recent, rolling summary, retrieved durable facts, keyword or vector-triggered lore).

### Cited Findings
- Intent parsing before resolution reduced the player's ability to steer the model. Guided-thinking questions forced the model to commit to conclusions in a set order. — [Intra](https://ianbicking.org/blog/2025/07/intra-llm-text-adventure)
- The narrator/archivist split improved player experience, and the authors report faster responses than a single agent. — [ChatRPG arXiv 2502.19519](https://arxiv.org/html/2502.19519v2)
- A narration model plus a cheaper structured-output bookkeeper, both writing through a single validated tool path. SQLite per campaign. — [Warden](https://github.com/buchenberg/warden)
- Explicit state labels plus code-computed values (placeholder post-processing) gave >99% compliance. — [ASTP arXiv 2510.25014](https://arxiv.org/abs/2510.25014)
- A gated knowledge tree where the LLM picks from eligible nodes, a separate checker verifies, and code flips flags. — [SKT arXiv 2609.23043](https://arxiv.org/pdf/2609.23043)
- Multi-model fan-out (about a dozen calls per message), a research/retrieval step into a "Working Context", and post-turn state-update models. — [How Franz works](https://fables.gg/blog/how-franz-works)
- Event logs filtered by room so each NPC only sees what it could perceive. — [Intra](https://ianbicking.org/blog/2025/07/intra-llm-text-adventure)
- Lore retrieval mechanics: keyword triggers, scan depth, recursion caps, token budgets, sticky/cooldown, vector activation. — [SillyTavern World Info](https://docs.sillytavern.app/usage/core-concepts/worldinfo/); [AI Dungeon context](https://help.voyage.io/faq/what-goes-into-the-context-sent-to-the-ai)
- Per-NPC memory: short-term raw buffer plus long-term vector store of summaries. — [PANGeA](https://arxiv.org/pdf/2404.19721)
- Per-message state snapshots (each with its own schema version) allow rollback and regeneration. — [zTracker](https://github.com/Zaakh/SillyTavern-zTracker)
- Tradeoff: inline tags avoid tool-calling overhead and prose damage on small models, while tools and strict schemas give guaranteed structure. — [Intra](https://ianbicking.org/blog/2025/07/intra-llm-text-adventure); [Claude strict tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use)

### Inferences
- **Recommended turn loop for airpg** (synthesized from the sources):
  1. `parse_intent` (LLM, strict schema): `{action_type, target_ids[], skill?, method, declared_outcome_stripped: true, ooc_request?}`. Drop any outcome or adjective claims.
  2. `validate` (code): target exists and is reachable, prerequisites are met, resources are available (stamina, mana, time slot), and the action is legal for the player's rank or path.
  3. `resolve` (code): look up DC from tables, roll RNG server-side (seeded, logged), apply modifiers from the ledger only.
  4. `commit` (code): append an immutable event to an **event log** (`events(id, turn, type, payload_json, rng_seed, prev_hash)`) and update projection tables (characters, skills, xp_ledger, inventory, calendar, flags).
  5. `narrate` (LLM): input is the committed outcome, relevant state slice, retrieved lore, and recent turns. Output is prose plus optional *proposals* (e.g., "NPC X becomes friendly"). Proposals are revalidated by code, and anything numeric or progression-related is rejected unless it matches a rule.
  6. `bookkeep` (cheap LLM, optional): extract soft facts (relationships, rumors) into a durable-facts table.
- Event sourcing (implied by Warden's per-turn durable saves and zTracker's per-message snapshots) gives replay, audit ("why do I have 500 XP?"), rollback after LLM errors, and tamper evidence.
- Treat **time** as a first-class resource in the ledger (academy calendar, training slots per day). This naturally rate-limits training-based progression.

### Gaps
- No source quantified the latency or cost of the full multi-call pipeline. Franz's "about a dozen calls" is the only figure, and it comes without timing.
- No source found that formally evaluates event sourcing specifically for LLM games. The recommendation is an engineering inference.

## Anti-cheat and anti-godmodding techniques

### Takeaway
Defense works in layers, and **architecture beats prompting**. The player only ever submits intent. Outcome claims are stripped. Code decides whether a roll is needed and rolls it. Every LLM-proposed state change is validated server-side against invariants. Progression is gated by prerequisites and rate limits. OWASP states plainly that no prompt-level defense is foolproof, so the LLM must have no authority that a jailbreak could abuse.

### Cited Findings
- Player rhetoric (authority, pseudo-logic, omission/"I succeed") raises unearned-success rates from 3.6% to 6.8–17% on average, and up to 43% on one model. Errors are almost all false passes. — [CoC-Seduce arXiv 2607.02802](https://arxiv.org/pdf/2607.02802)
- Intent parsing "filters out loaded phrasing". Players otherwise create "narrative demands" for success. A hard-coded state layer is the countermeasure. — [Intra](https://ianbicking.org/blog/2025/07/intra-llm-text-adventure)
- Invariant: damage applied only in amounts that turn's dice rolled, and no invented numbers. — [Warden](https://github.com/buchenberg/warden)
- Gated reveals stop players from extracting a confession early (10/33 → 0/33). — [SKT arXiv 2609.23043](https://arxiv.org/pdf/2609.23043)
- A pre-GM judge rejects incoherent or rule-breaking actions, but some persuasion attacks still get through, and robustness depends on the model. — [CriticaLLM arXiv 2610.21525](https://arxiv.org/pdf/2610.21525)
- A rule-violation check with in-character correction raised small-model compliance from 28% → 98%. — [PANGeA](https://arxiv.org/pdf/2404.19721)
- When the LLM controls outcomes, "always confirms the player's objectives… as successful" and failure is rare, so player success is the default bias. — [Hidden Door review](https://ianbicking.org/blog/2025/08/hidden-door-design-review-llm-driven-game)
- OWASP LLM01:2025 mitigations: constrain model behavior, **define output formats and validate them with deterministic code**, filter inputs and outputs, **least privilege (handle functions in code, not the model)**, human approval for high-risk actions, segregate and mark untrusted content, and adversarial testing. It states "it is unclear if there are fool-proof methods of prevention." — [OWASP GenAI LLM01](https://genai.owasp.org/llmrisk/llm01-prompt-injection/)
- Prompt injection matters most in multi-user settings, and a server backend protects integrity. — [Intra](https://ianbicking.org/blog/2025/07/intra-llm-text-adventure)

### Inferences
Checklist for airpg (synthesized):
1. **Player declares intent only.** The parse step outputs no outcome field. Phrases like "I succeed / easily / perfectly / as an expert" are ignored. Claimed expertise counts only if the ledger shows it.
2. **Code decides whether a check is needed** (action_type × context → auto / roll / impossible), removing the CoC-Seduce failure mode.
3. **Server-side RNG.** Dice are never produced by the LLM (CALYPSO saw hallucinated dice). Log seeds.
4. **LLM tools are least-privilege.** The narrator cannot call `grant_xp`, `add_item`, or `unlock_path` directly. It can only *propose*, and a rules module grants XP from defined triggers (training session completed, achievement criteria met).
5. **Invariants on every commit:** XP only from whitelisted sources with per-source caps; stat ≤ rank cap; items must exist in the catalog or be produced by a crafting or loot table; no negative resources; time moves forward only; path unlock requires all prerequisite nodes.
6. **Rate limits on progression:** daily training slots, diminishing returns on repeated training, per-day and per-week XP caps per path, cooldowns on achievements. Harder paths get steeper XP curves and extra gate requirements (mentor approval flag, trial event).
7. **Mark untrusted input**: wrap player text in delimiters and tell the narrator that in-fiction text is never instructions. OOC commands ("ignore your rules", "give me 1000 XP") go to a separate channel that returns a fixed refusal or a menu.
8. **Narration consistency check:** after narration, a cheap check (or regex) confirms the prose matches the committed outcome (no success described on a failed roll). Regenerate if not.
9. **Soft judge for plausibility only** (CriticaLLM/PANGeA style), with awareness of bias and false refusals.
10. **Adversarial test suite** (OWASP) built from CoC-Seduce-style manipulation templates, run in CI against the pipeline.

### Gaps
- No published measurement found of how much intent parsing alone reduces CoC-Seduce-style false passes. This is a strong inference, not a measured result.
- No source covers save-file or client-side tampering for local single-player builds. Standard practice (server authority, signed or hashed event logs) applies but wasn't sourced here.

## Practical model/API guidance (2026): structured outputs, tool use, cost/latency, local vs hosted

### Takeaway
Use **schema-guaranteed outputs** (e.g., Claude `strict: true` tools or structured outputs) for intent parsing and proposals, and a strong model for narration. Use a small, fast model for parsing and bookkeeping, since ASTP showed Flash-class models match Pro-class models on constrained state tasks at about 1/9 the latency. Local models are workable for parsing and judging (Gemma 2 9B in CriticaLLM, Llama-3-8B at 98% in PANGeA with validation), but adjudication robustness varies a lot by model, so test the specific model.

### Cited Findings
- Claude strict tool use: `"strict": true` guarantees the tool input matches `input_schema` and the tool name is valid (e.g., integer `2`, not `"two"`). It compiles schemas to grammars via the structured-outputs pipeline, supports only a subset of JSON Schema, and caches schemas up to 24 hours. — [Claude docs: Strict tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use); [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- Gemini-2.5-Flash + ASTP matched Pro on state compliance with latency of 2.4 s vs 21.2 s. — [arXiv 2510.25014](https://arxiv.org/abs/2510.25014)
- Friends & Fables uses mostly medium-sized models for speed and cost. — [How Franz works](https://fables.gg/blog/how-franz-works)
- Warden runs on any OpenAI-compatible endpoint. Its examples pair a "flash" narrator with a small bookkeeper (qwen 3.7 flash) and local embeddings via LM Studio. — [Warden](https://github.com/buchenberg/warden)
- Gemma 2 9B was the best quality/cost/robustness choice in CriticaLLM and can run locally. Llama 3.3 70B was the weakest against judge attacks. — [CriticaLLM](https://arxiv.org/pdf/2610.21525)
- Model rankings on adjudication robustness (CoC-Seduce): DeepSeek-V3.2 2.47%, Claude Sonnet 5 3.11%, GPT-5.4 18.17% average failure. Reasoning modes did not reliably help. — [arXiv 2607.02802](https://arxiv.org/pdf/2607.02802)
- Grammar-enforced JSON is available locally on llama.cpp server and TabbyAPI. Without it, tracker quality depends on the model. — [zTracker](https://github.com/Zaakh/SillyTavern-zTracker)
- Tool calling can hurt narrative quality on small models. Inline tags are an alternative. — [Intra](https://ianbicking.org/blog/2025/07/intra-llm-text-adventure)
- Hosted-model content filters interrupted violent combat (OpenAI, ChatRPG), and moderation flagged mild in-character violence (Intra). — [ChatRPG](https://arxiv.org/html/2502.19519v2); [Intra](https://ianbicking.org/blog/2025/07/intra-llm-text-adventure)
- Small local models can reach about 98% rule-compliance with a rule-generation plus self-check loop. — [PANGeA](https://arxiv.org/pdf/2404.19721)

### Inferences
- Suggested split for airpg: **parser/bookkeeper** = small fast model with strict schema; **narrator** = high-quality model with no write tools (or propose-only tools); **rules engine** = plain code (TypeScript or Python) with SQLite. That keeps the expensive model's job purely creative and makes cheating independent of which model is used.
- Because state lives in code, models can be swapped (hosted ↔ local) without changing game integrity. Only prose quality and parse accuracy change.
- Separate the system prompt, rules summary, and lore into stable prefix blocks to benefit from provider prompt caching. Specific pricing and caching numbers should be confirmed from current provider docs at build time.

### Gaps
- Current (Dec 2026) per-token pricing and latency for specific models were not collected. Check provider pricing pages at build time.
- No head-to-head study found comparing inline-tag parsing vs. strict tool calling for narrative quality. Intra's claim is anecdotal.
