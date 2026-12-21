# Memory Architectures & "Dream" Consolidation for a Long-Running AI DM

Research notes, compiled 2026-12-21. Scope: short- and long-term memory for LLM game masters and long-running roleplay, plus offline "sleep"/"dream" consolidation between sessions. Where it matters, each source carries its date.

## 1. Memory tiers: how projects split working context, summaries, episodic store, semantic facts and entity sheets

### Takeaway
Every mature system splits memory into the same layers, under different names: (a) a small always-in-context core (persona/rules/pinned facts), (b) recent verbatim turns, (c) a rolling compressed summary, (d) a large searchable episodic store (raw turns or chunk summaries, embedded), and (e) a structured semantic layer (facts/entities/relations, sometimes time-stamped). Raw transcripts are always kept as the ground truth that derived layers are rebuilt from.

### Cited Findings
- **Anthropic "Components of agent memory" (Nov 6 2026):** four layers, bottom to top: *transcripts* (searchable event log) → *memory notes* (salient observations written during a session) → *memory representations* (structures built from notes, e.g. wikis of linked pages) → *injected context* (a small set loaded into every new session). The article recommends keeping the injected top layer small, because long instruction files reduce adherence, and moving detail down the hierarchy while leaving links behind. — [Anthropic Engineering](https://anthropic.com/engineering/components-of-agent-memory)
- The same article says transcript search should be the foundation, with wikis added on top, "while watching for accumulated errors." — [Anthropic Engineering](https://anthropic.com/engineering/components-of-agent-memory)
- **Letta/MemGPT:** the primary agent has in-context *memory blocks* (labeled sections of the context window, each with a character limit, shareable across agents) and tools for `conversation_search` (recall memory) and `archival_memory_search` (archival store). — [Letta docs: sleep-time agents](https://docs.letta.com/guides/agents/architectures/sleeptime/index.md)
- **Zep/Graphiti (Jan 2025):** three subgraphs. The *episode subgraph* stores raw messages/text/JSON losslessly. The *semantic entity subgraph* holds entities and relationships extracted from episodes. The *community subgraph* holds clusters of connected entities with summaries, built by label propagation, updated incrementally and rebuilt periodically. Episodes link both ways to the facts derived from them, so every fact can be traced to its source. — [Zep paper, arXiv 2501.13956](https://arxiv.org/html/2501.13956v1)
- **Mem0 (Apr 2025):** extraction uses (i) a database-stored conversation summary refreshed asynchronously, (ii) the last m=10 messages and (iii) the new message pair. Output is atomic "facts" stored in a vector DB. Mem0g adds a Neo4j entity/relation graph. — [Mem0 paper, arXiv 2504.19413](https://arxiv.org/html/2504.19413v1)
- **Generative Agents (Park et al. 2023):** a single *memory stream* of objects (description, creation timestamp, last-access timestamp) holding observations, reflections *and* plans, all retrieved by the same scoring function. — [arXiv 2304.03442](https://arxiv.org/pdf/2304.03442)
- **A-Mem (v9, Jun 2025):** Zettelkasten-style notes. Each holds the original content, timestamp, LLM-generated keywords, tags, a one-sentence context, an embedding and links to other notes. — [arXiv 2502.12110](https://arxiv.org/html/2502.12110v9)
- **Survey (Du, Mar 2026):** frames memory as a *write–manage–read* loop. It classifies memory by temporal scope (working / episodic / semantic / procedural), substrate (context text, vector store, structured store, executable repo, hybrid) and control policy (heuristic, prompted self-control, learned). — [arXiv 2603.07670](https://arxiv.org/html/2603.07670)
- **AI Dungeon (help page updated Dec 18 2026):** *Plot Essentials* and *Author's Note* are always included. *Story Cards* (formerly World Info) are keyword-triggered. *Story Summary* is a rolling auto-summary held in a Plot Component. The *Memory Bank* holds embedded summaries of every ~6 actions. The page states explicitly that the memory system "doesn't track game state such as health, inventory, or quests"; that is a separate feature. — [AI Dungeon / Voyage help: Memory System](https://help.voyage.io/faq/the-memory-system)
- **SillyTavern:** character card and persona are always in context. *World Info/Lorebooks* are keyword-, regex- or vector-triggered. The *Summarize* extension keeps a rolling summary. *Chat Vectorization* handles episodic recall. — [ST World Info docs](https://docs.sillytavern.app/usage/core-concepts/worldinfo/); [ST Summarize docs](https://docs.sillytavern.app/extensions/summarize/)

### Inferences
- For an academy RPG DM, the tiers map naturally to:
  1. **Rules + canonical game state (DB, not memory).**
  2. **Core injected block:** player sheet snapshot, current scene, active quests, in-world clock, ≤ ~1–2k tokens.
  3. **Recent verbatim turns.**
  4. **Rolling "previously on…" session summary.**
  5. **Entity sheets** for NPCs, locations, factions and path/skill lore, injected when triggered.
  6. **Episodic store** of verbatim turns plus per-scene summaries, embedded and BM25-indexed.
  7. **Temporal fact graph/table:** who knows what, relationships, with valid-from/valid-to in in-game time.
  8. **Raw transcript archive**, never deleted.
- Generative Agents' choice to store *plans* in memory maps onto NPC schedules and agendas for the "time management for characters" requirement, but those belong in the structured state DB as well.

### Gaps
- I did not research NovelAI's (Lorebook/Memory/Author's Note), Friends & Fables' or Hidden Door's internals in this pass. No primary documentation was retrieved, so their architectures are not described here.
- I did not research LangMem (LangChain) or the details of OpenAI/Claude consumer memory features beyond the citations in this file.

## 2. Consolidation / reflection / "sleep-time" techniques: what each pass actually does

### Takeaway
"Dreaming" is now a named, mainstream pattern (Letta sleep-time agents 2025; Anthropic "dreaming" Nov 2026). Across systems, a consolidation pass does some subset of: **extract** atomic facts, **dedupe/merge** entities, **resolve contradictions** (prefer invalidating with timestamps over deleting), **reflect** (synthesize higher-level insights with citations to evidence), **re-link/re-index** older notes, **rewrite** the in-context core blocks, and **decay/evict** low-value items. The best-performing systems never throw away raw text.

### Cited Findings
**Generative Agents reflection (2023): an exact recipe**
- Retrieval score = recency + importance + relevance, each min-max normalized to [0,1], all weights = 1. Recency is exponential decay with factor **0.995** per game-hour since last access. Importance is an LLM 1–10 "poignancy" rating assigned at creation. Relevance is cosine similarity to the query. — [arXiv 2304.03442](https://arxiv.org/pdf/2304.03442)
- Reflection triggers when the summed importance of recent events exceeds **150** (about 2–3 times per game day). It then (1) takes the 100 most recent memories and asks for 3 salient high-level questions, (2) retrieves memories for each question, including earlier reflections, (3) asks for 5 insights, each citing supporting memory IDs, and (4) stores them as reflections pointing to the evidence. Reflections form trees with observations as leaves. — [arXiv 2304.03442](https://arxiv.org/pdf/2304.03442)
- Ablation believability scores: full architecture 29.89; no reflection 26.88; no reflection or planning 25.64; no memory/planning/reflection 21.21. The common errors were failing to retrieve the right memory, *embellishing* memories and overly formal speech. — [arXiv 2304.03442](https://arxiv.org/pdf/2304.03442)

**Sleep-time compute (Lin, Snell, Wang, Packer, Wooders, Stoica, Gonzalez; Letta + UC Berkeley; Apr 17 2025)**
- Offline, the model rewrites context *c* into a better representation *c′* by calling `rethink_memory` up to 10 times, then `finish_rethinking`. At query time it answers from *c′* with a much smaller budget. — [arXiv 2504.13171](https://arxiv.org/html/2504.13171v1)
- This reaches the same accuracy with **~5× less test-time compute** on Stateful GSM-Symbolic/AIME. Scaling sleep-time compute raises accuracy by up to 13% / 18%. Amortized over 10 queries per context, cost per query drops up to 2.5×. — [arXiv 2504.13171](https://arxiv.org/html/2504.13171v1)
- Gains are largest when future queries are *predictable* from the context. The approach is less useful for unpredictable queries, and on SWE-Features plain test-time scaling won at high budgets. — [arXiv 2504.13171](https://arxiv.org/html/2504.13171v1); see also [Letta blog, Apr 21 2025](https://letta.com/blog/sleep-time-compute)

**Letta sleep-time agents (product, marked experimental)**
- `enable_sleeptime: true` creates a primary agent plus a background sleep-time agent in a multi-agent group with shared memory blocks. The sleep-time agent reflects on conversation history or files, derives "learned context" and rewrites memory blocks asynchronously. It is triggered every N steps (default 5). The docs recommend 5–10 because frequent triggers cost tokens with diminishing returns. — [Letta docs](https://docs.letta.com/guides/agents/architectures/sleeptime/index.md)

**Anthropic "dreaming" (Nov 2026)**
- Dreaming is an offline process modeled on sleep consolidation. Claude reviews logs to *fix mistakes, write new notes, build representations, and decide what gets preloaded* into future sessions. Recommendations: check notes against transcripts, have one agent write each page to avoid overwriting shared content, focus dreaming on information likely to change, and tune frequency (perhaps by access frequency). — [Anthropic Engineering](https://anthropic.com/engineering/components-of-agent-memory)

**Mem0 update phase (Apr 2025)**
- For each candidate fact, it retrieves the top s=10 similar memories, then the LLM picks a tool call: **ADD** (new), **UPDATE** (augment existing), **DELETE** (contradicted) or **NOOP**. The Mem0g graph variant marks conflicting relations *invalid* rather than deleting them, to support temporal reasoning. — [arXiv 2504.19413](https://arxiv.org/html/2504.19413v1)

**Zep/Graphiti (Jan 2025)**
- *Entity resolution:* candidate duplicates come from embedding cosine similarity plus full-text search, and an LLM decides whether they merge and writes a fuller name/summary. *Edge invalidation:* an LLM compares a new edge against related edges, and for a temporally overlapping contradiction sets the old edge's `t_invalid` to the new edge's `t_valid`. The model is **bi-temporal**: world-time validity plus system ingestion time. — [arXiv 2501.13956](https://arxiv.org/html/2501.13956v1)

**A-Mem memory evolution (2025)**
- When a note is added, the top-k=10 nearest notes go to an LLM, which (a) decides which links to create and (b) may rewrite each neighbor's context, keywords and tags ("evolution"). Self-reported cost is about 1.2k tokens per memory op versus 16.9k for LoCoMo/MemGPT baselines. — [arXiv 2502.12110](https://arxiv.org/html/2502.12110v9)

**AI Dungeon forgetting**
- When the Memory Bank is full, the *least-used* memories are removed ("Forgotten Memories"). Frequently retrieved memories can persist indefinitely, and pinned memories are never forgotten. — [AI Dungeon / Voyage help](https://help.voyage.io/faq/the-memory-system)

### Inferences
**Proposed post-session "Dream" pass for the AI DM.** It runs once after each chat session ends, asynchronously, with a cheaper model where possible. The steps are ordered so that later steps read the outputs of earlier ones:
1. **Archive:** commit the raw transcript (immutable) and chunk it per turn/scene with in-game timestamps.
2. **Reconcile with the rules engine:** diff the session's *engine event log* (XP grants, stat changes, items, clock advances) against the narrative. Any narrative claim of a state change with no engine event becomes a "flavor-only" note or a flag. It is never promoted to a stat.
3. **Extract:** atomic facts, each with subject, predicate, object, in-game valid_from, source turn IDs and confidence. Covers NPC knowledge ("who knows what"), relationships, promises/debts, locations and rumors.
4. **Resolve:** entity resolution (merge "Prof. Vale" with "Professor Elara Vale"), then a Mem0-style ADD/UPDATE/INVALIDATE/NOOP per fact against existing facts. Use Zep-style invalidation (set valid_to), never hard deletion.
5. **Reflect:** a Generative-Agents-style pass per *important NPC* touched this session: 3 questions, then insights citing fact IDs, then updates to the NPC's attitude/goals in their sheet. Do the same for the player's arc: themes, unresolved hooks.
6. **Rewrite core blocks:** regenerate the "previously on" summary (bounded length) and the active-quest digest. Rebuild from the structured facts plus the prior summary, not from the prior summary alone, which limits compounding drift.
7. **Advance off-screen world/NPC schedules:** simulate the time skip until the next session from the in-game calendar. This also covers the user's "time management for characters" requirement.
8. **Decay/evict:** lower the retrieval priority of trivia. *Never* delete raw text or canonical facts. Only demote them from injection.
9. **Validate:** run a contradiction check against canon (and against hard state), then write a dream report the player/dev can inspect and roll back.
- Per Letta's cost guidance, run full consolidation per *session*, not per turn, plus a light Mem0-style incremental extraction per turn if needed.

### Gaps
- No direct comparison was found of per-session versus per-N-turn consolidation frequency for narrative games specifically.
- I did not fetch MemoryOS, MemOS, LangMem or MEMOIR (arXiv 2611.07631, which appeared in search) in detail. They are only named here.

## 3. How consumer RP products handle memory and what users complain about

### Takeaway
Consumer products use *rolling summary + keyword lore + embedded memory chunks*. Users mostly complain about **budget crowd-out** (memories pushing out character cards), **stale or wrong summaries** (the AI summarizing its own output), **duplicate/junk memories**, **name collisions** and **dead characters revived**. SillyTavern's own docs warn that summaries are not reliable long-term memory.

### Cited Findings
**AI Dungeon (Latitude; help page updated Dec 18 2026)**
- Auto-summary folds text that has scrolled out of context into "Story Summary." It can be hand-edited, but edits to earlier story text don't automatically update it. It can also trim recent context once summarized. — [Voyage help](https://help.voyage.io/faq/the-memory-system)
- Memory Bank: one memory per 6 actions on Standard (4–12 on Enhanced). Each is embedded and retrieved by similarity to the *most recent action*, and only once the adventure exceeds context. The top memories that fit become "Used Memories." Bank size by tier: Free 25, Journey 100, Legend 200, Mythic 400, Ultimate 800 (Shadow 1,000–2,000). Pins are sent every turn; pinning beyond the recommended amount "can make the AI lose track of recent events." — [Voyage help](https://help.voyage.io/faq/the-memory-system)
- **User complaints (r/AIDungeon thread "Dungeon AI's memory system is bad", Feb 22 2025):**
  - Memories and history crowd out character cards.
  - Auto-memories pile up as duplicates.
  - Story cards fail to load in long stories despite matching triggers.
  - A summary kept the character in France after they moved to England.
  - Auto-summaries degrade because the AI summarizes its own output.
  - Repeated names ("Isabelle", "Marcus") and a dead character revived.
  - Workarounds: disable auto memory and manage it by hand, keep essentials short, restate key facts in input, add a "names" card.
  - Requested fix: a reserved token quota and priority for character cards.
  
  — [r/AIDungeon via redlib mirror](https://axebps-redlib.hf.space/r/AIDungeon/comments/1ivhg9n/dungeon_ais_memory_system_is_bad)

**SillyTavern**
- *World Info/Lorebook:*
  - Entries fire on keywords, regex or AND/NOT filters within a *scan depth* of recent messages.
  - A *token budget* (% of context or fixed) caps insertion: constants go first, then entries by order. Entries triggered directly by chat outrank recursively-triggered ones.
  - *Recursion:* entry text can trigger other entries, with max steps.
  - *Inclusion groups:* only one entry per group is inserted.
  - *Timed effects:* sticky N, cooldown N and delay N, counted in messages.
  - *Insertion position/depth/order:* a higher order sits nearer the end, which gives it more influence.
  - Optional *vector activation*, which is "less predictable than keyword matching."
  
  — [ST World Info docs](https://docs.sillytavern.app/usage/core-concepts/worldinfo/)
- *Summarize extension:* runs every X messages or X words. It has raw (summary prompt + history + previous summary) or classic modes, and the summary is injected via template at a chosen position/depth. Summaries are stored in chat metadata tied to the last message, and editing or deleting messages reverts to the last valid summary. The docs say summaries "can lose details or hallucinate," should be checked by hand, and should not be treated as true long-term memory. — [ST Summarize docs](https://docs.sillytavern.app/extensions/summarize/)
- The community builds add-ons for the gaps, for example per-message summarization (qvink MessageSummarize) and character-memory extensions. — [qvink/SillyTavern-MessageSummarize](https://github.com/qvink/SillyTavern-MessageSummarize); [sillytavern-character-memory](https://github.com/bal-spec/sillytavern-character-memory)

### Inferences
- The AI Dungeon complaints point directly to design requirements:
  - **Per-tier reserved budgets**, so entity sheets can't be crowded out.
  - **Summaries regenerated from structured canon plus raw text**, not recursively from prior summaries.
  - **A canonical alive/dead/location status in the DB**, injected as hard facts.
  - **A name registry** to avoid collisions.
  - **Dedupe in the dream pass.**
- SillyTavern-style keyword triggers with sticky/cooldown are a cheap, deterministic entity-injection mechanism worth copying for NPC/location sheets. Use vector activation only as a fallback.

### Gaps
- NovelAI, Friends & Fables and Hidden Door were not researched in this pass. I have no sourced claims about their memory systems or user complaints.

## 4. Keeping memory consistent with an authoritative rules/state database

### Takeaway
No memory system surveyed tracks game mechanics. AI Dungeon says so explicitly, and every memory layer is LLM-written and therefore fallible. The safe pattern is to treat memory as *narrative recall only*: numbers, inventory, XP, path progress, alive/dead and time live in a deterministic DB that the LLM reads but changes only through validated tool calls. Use bi-temporal invalidation and provenance links so any memory can be audited back to source turns.

### Cited Findings
- AI Dungeon's memory system "doesn't track game state such as health, inventory, or quests." — [Voyage help](https://help.voyage.io/faq/the-memory-system)
- Zep keeps raw episodes losslessly and links each derived fact to its source episodes (bidirectional citation). Facts carry t_valid/t_invalid, so history is preserved when a fact is superseded. — [arXiv 2501.13956](https://arxiv.org/html/2501.13956v1)
- Mem0g marks conflicting relations invalid instead of deleting them. — [arXiv 2504.19413](https://arxiv.org/html/2504.19413v1)
- Generative Agents' reflections cite the memory IDs that support them, and the paper observed agents *embellishing* memories. — [arXiv 2304.03442](https://arxiv.org/pdf/2304.03442)
- The survey lists "self-reinforcing error and over-generalization in reflective memory," staleness/contradictions/schema drift, and "learned forgetting that deletes safety-critical information" as failure modes. — [arXiv 2603.07670](https://arxiv.org/html/2603.07670)
- Anthropic recommends dreaming check notes against transcripts and have a single writer per page. — [Anthropic Engineering](https://anthropic.com/engineering/components-of-agent-memory)

### Inferences
- **Authority hierarchy:** rules engine/DB > canon fact table (dream-promoted, with provenance) > entity sheets > summaries > retrieved episodic snippets > model priors. Inject DB values in a clearly labeled "AUTHORITATIVE STATE" block every turn, and instruct the DM that narrative memory never overrides it.
- **Hard invariants enforced in code during the dream pass:** a fact extracted from narrative may not reference a stat or item delta unless a matching engine event exists. A dead NPC can't appear in a scene. An item not in inventory can't be used. These are deterministic validators, not LLM checks.
- **Canon vs flavor:** tag each fact `canon` (engine-backed or GM-promoted), `belief` (an NPC's possibly false belief) or `rumor`. Retrieval labels them so the DM doesn't treat rumors as truth. This also supports "who knows what" for NPCs.
- **Single writer:** only the dream pass writes canon, and the live DM writes only proposed notes. This mirrors Anthropic's single-writer advice and prevents mid-session drift.

### Gaps
- I found no published game-specific system that formally reconciles LLM narrative memory with a rules DB. The design above is inference from general agent-memory work.

## 5. Context budgeting, retrieval strategies, prompt caching

### Takeaway
Keep the per-turn prompt small (memory layers like Zep's use about 1.6k tokens versus about 115k for full context, with better accuracy). Reserve budgets per tier, and use hybrid retrieval (embedding + BM25 + graph/entity expansion, then reranking), time-aware query filtering and deterministic keyword triggers for lore. Put stable content first so prompt caching makes it nearly free.

### Cited Findings
- Zep's retrieval combines embedding cosine similarity, BM25 full-text search and BFS graph traversal from seed nodes, reranked by RRF, MMR, mention frequency, graph distance or a cross-encoder. A constructor formats facts *with date ranges*, entities and community summaries. On LongMemEval it used **~1.6k context tokens vs ~115k** for full context, with median latency 2.6–3.2 s versus ~29–31 s. — [arXiv 2501.13956](https://arxiv.org/html/2501.13956v1)
- LongMemEval's design findings: storing *individual rounds* rather than whole sessions helps reading. *Fact-augmented key expansion* (index = extracted facts + original text) gives recall@k +~9.4% and QA +~5.4%. *Time-aware query expansion* (filtering by an LLM-extracted time range) gives temporal recall +~11.3% (rounds), but much less with a weak 8B model. — [LongMemEval, arXiv 2410.10813](https://arxiv.org/html/2410.10813v2)
- **"Fidelity Before Structure" (Tao An, 2026):** in the same pipeline, verbatim chunks beat LLM-extracted artifacts by 15.9 pts on LoCoMo (43.9% vs 28.0%) and 22.0 pts on LongMemEval-S (67.4% vs 45.4%). Artifacts did not beat naive RAG. A chunks+artifacts *union* showed no significant accuracy cost compared with chunks alone. Chunks, however, abstain correctly less often (6.5% vs 15.0% on adversarial questions). The author's recommendation: store verbatim text as primary, add structure alongside it, and never substitute structure for text. — [arXiv 2601.00821](https://arxiv.org/pdf/2601.00821)
- SillyTavern WI token budget: constants are inserted first, then by order, and the budget is a context % or fixed count. Recency position matters (later = more influence). — [ST World Info docs](https://docs.sillytavern.app/usage/core-concepts/worldinfo/)
- Mem0 claims >90% token-cost savings and ~91% lower p95 latency than full context on LoCoMo (abstract claim; I could not see the latency table in the fetched text). — [arXiv 2504.19413](https://arxiv.org/html/2504.19413v1)
- The survey names "attentional dilution": extra memory content weakens recall of material in the middle of long contexts. — [arXiv 2603.07670](https://arxiv.org/html/2603.07670)
- **Claude prompt caching (docs, current):**
  - Cache writes cost 1.25× base input (5-minute TTL) or 2× (1-hour TTL).
  - Reads cost 0.1× for most models, 0.05× for Opus 5.5 / Sonnet 5.5 and 0.025× for Fable 5.x.
  - Default TTL is 5 minutes, refreshed on each hit.
  - Minimum cacheable prefix is 512 tokens on current 5.x models.
  - Up to 4 breakpoints.
  - Prefix order is tools → system → messages, and any change at or before a breakpoint invalidates everything after it.
  
  — [Claude prompt caching docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching.md)

### Inferences
- **Suggested per-turn budget for a ~16k-token DM prompt.** These are starting points to tune, not sourced numbers.
  - **[cached, static]**
    - Tools + DM rules/system prompt + world bible core: 3–5k
  - **[cached, per-session, rewritten only by the dream pass]**
    - "Previously on" summary + active quests + player sheet narrative: 1–2k
  - **[dynamic]**
    - AUTHORITATIVE STATE from the DB (stats, XP/path progress, inventory, in-game time/location, present NPC statuses): 0.5–1k
    - Triggered entity sheets (NPCs/locations in scene), reserved: 1.5–3k
    - Retrieved episodic snippets (verbatim) + canon facts with dates: 1.5–3k
    - Recent verbatim turns: 3–6k
    - Response reserve: 1–2k
- Order the prompt stable-to-volatile so caching covers rules and world bible every turn. Because the session summary changes only between sessions, it can sit behind its own breakpoint. A 1-hour TTL suits play sessions with long pauses.
- **Retrieval query** = the player's latest input + current scene entities + in-game time window. Use hybrid BM25+embedding with RRF, expand one hop via entity links (NPC → faction → location), then rerank. Index each verbatim turn with its extracted facts appended (LongMemEval key expansion).
- **Entity injection:** deterministic name/alias triggers (SillyTavern-style) with sticky N turns, so an NPC sheet stays loaded while the NPC is in scene. Always inject the sheets of NPCs the DB says are *present*, regardless of keywords.

### Gaps
- I found no published token-budget allocation specifically for AI DMs. The numbers above are design suggestions.
- OpenAI caching pricing was not retrieved.

## 6. Evaluation benchmarks and known failure modes

### Takeaway
LoCoMo and LongMemEval are the standard benchmarks. Commercial assistants and long-context models lose 30–60% accuracy on long histories. Memory layers help, especially for temporal and knowledge-update questions, but every published number is vendor-reported and judge-dependent. The recurring failure modes are summarization drift, compounding self-summary errors, stale facts, retrieval misses, embellishment and poor abstention. A game should build its own regression suite of "canon quizzes."

### Cited Findings
- **LongMemEval (ICLR 2025):** 500 human-made questions over five abilities: information extraction, multi-session reasoning, temporal reasoning, knowledge updates and abstention. LongMemEval_S has ~115k tokens per question; LongMemEval_M has 500 sessions, ~1.5M tokens. ChatGPT (GPT-4o) scored 0.577 versus 0.918 offline (~37% drop), and Coze 0.330. Long-context LLMs drop 30–60%. — [arXiv 2410.10813](https://arxiv.org/html/2410.10813v2)
- **Zep on LongMemEval_S:** 63.8% vs 55.4% full context (gpt-4o-mini) and 71.2% vs 60.2% (gpt-4o). The largest gains were on preference, multi-session and temporal questions, and single-session-assistant questions got *worse*. This is a Zep-authored preprint, tested over a network. — [arXiv 2501.13956](https://arxiv.org/html/2501.13956v1)
- **Mem0 on LoCoMo (LLM-judge J):**

  | | Single-hop | Multi-hop | Open-domain | Temporal |
  |---|---|---|---|---|
  | Mem0 | 67.13 | 51.15 | 72.93 | 55.51 |
  | Mem0g | 65.71 | 47.19 | 75.71 | 58.13 |

  Graph memory didn't help single- or multi-hop questions. The adversarial category was excluded. Each method was run 10 times because judge scores are stochastic. — [arXiv 2504.19413](https://arxiv.org/html/2504.19413v1)
- **Conflict:** in Mem0's paper Zep scores 76.60 on open-domain, a category where Mem0 trails. Separately, "Fidelity Before Structure" finds extracted-fact stores (the Mem0/A-Mem style) underperform verbatim chunks. Vendor claims therefore conflict with independent results. — [arXiv 2504.19413](https://arxiv.org/html/2504.19413v1); [arXiv 2601.00821](https://arxiv.org/pdf/2601.00821)
- A-Mem reports LoCoMo multi-hop F1 45.85 versus 18.41 for the baseline (GPT-4o-mini, self-reported). — [arXiv 2502.12110](https://arxiv.org/html/2502.12110v9)
- Zep authors call the DMR benchmark (MemGPT's) small and weakly designed. All systems score about 93–98% on it. — [arXiv 2501.13956](https://arxiv.org/html/2501.13956v1)
- **Failure modes catalogued (Mar 2026 survey):**
  - Summarization drift: repeated compression drops rare but critical details.
  - Attentional dilution.
  - Self-reinforcing reflective errors.
  - Silent orchestration failures, such as evicting the wrong record.
  - "Memory blindness": a fact archived but never retrieved.
  - Staleness, contradictions and schema drift.
  - Harmful learned forgetting.
  
  — [arXiv 2603.07670](https://arxiv.org/html/2603.07670)
- Generative Agents errors: retrieval failure, embellishment, style drift. — [arXiv 2304.03442](https://arxiv.org/pdf/2304.03442)
- AI Dungeon user-observed failures: stale location in the summary, a revived dead character, duplicate memories, crowd-out. — [r/AIDungeon thread, Feb 2025](https://axebps-redlib.hf.space/r/AIDungeon/comments/1ivhg9n/dungeon_ais_memory_system_is_bad)
- Sleep-time compute helps less when future queries are unpredictable. — [arXiv 2504.13171](https://arxiv.org/html/2504.13171v1)

### Inferences
- **Build a game-specific eval in the style of LongMemEval's five abilities.** After each dream pass, auto-generate quiz questions from canon:
  - Extraction: "What did Professor X promise in week 3?"
  - Knowledge update: "Where does NPC Y live now?"
  - Temporal: "How many in-game days since the duel?"
  - Multi-session: questions that need facts from several sessions.
  - Abstention: "What is NPC Z's secret?" when it's unknown to the player.
  
  Run the DM's retrieval stack against the quiz to catch regressions.
- **Mitigate drift** by regenerating summaries from canon facts + raw text each dream pass (not summary-of-summary), keeping raw transcripts forever, and using a deterministic diff against DB state.
- **Mitigate poor abstention** of verbatim retrieval by tagging facts with knowledge scope (player-known vs GM-only) and instructing the DM to say an NPC "doesn't know" when no canon fact exists.

### Gaps
- No independent head-to-head benchmark of Letta vs Mem0 vs Zep vs A-Mem under identical settings was found. All headline numbers come from the authors.
- No benchmark specific to interactive fiction/RPG memory was found in this pass. MemoryAgentBench, MemoryArena and MemBench are named in the survey but were not examined.
