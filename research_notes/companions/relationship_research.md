# Research: believable companions and earned relationships

> Research date: 2026-12-21. Feeds [`docs/COMPANIONS.md`](../../docs/COMPANIONS.md). Sources were read through web fetches and, for Lumencia Academy, the official OOC story page and its companion guide page in a browser.

## 1. Lumencia Academy (OOC: The Playable Anime)

### Findings
- The official story page lists the title as "Creator Custom Prompt · Male-oriented · Romance", tags #academy #fantasy #harem #game #textGame #simulation, a cast of 32 and 192 images, and about 62.5M plays (Dec 2026). — [ooc.ai story page](https://ooc.ai/story/69f414d90abbab6f6a2c8131)
- Its prologue shows the per-turn INFO block: `Tier | Affiliation`, `Rank | Status`, `Skills`, `Stats` (Body, Mana, INT, Divinity), path icons, `Condition`, inventory, and **`Relationships:`**. The status header format is `D+0 | Mon, 03/01/1285 | 8:40 AM | weather | location`. — same page
- The companion guide stores each character as structured data with: `line` (one-sentence hook), `traits` (3–6 adjectives), `voice` (one line on how they speak), `note` (goal, burden or secret), `ties` (typed links with a one-line opinion), station, department, year and rank. — [w-img.org guide](https://w-img.org/ooc/lumencia_academy/htmls/html_b241b2aa.html)
- The relationship chart ("Vincula") groups ties as houses and bloodlines, rivalries, mentorships and faith. — same
- Examples of how the cast is built around pre-existing conflict (paraphrased from the guide's data):
  - The First Princess (Student Council President) uses the academy as her power base; her younger sister, the Second Princess, enrolled to gather a faction. They are rivals for the throne.
  - The elder Caldwin daughter is arrogant and high-strung and openly looks down on her younger sister; the younger is quiet and introverted and burdened by constant comparison.
  - A cadet-branch knight wants to prove skill over bloodline and is jealous of the main house's youngest, who herself cares about strength, not honour.
  - A commoner knight is cynical, realistic and prickly; a commoner valedictorian is a lazy genius who wants maximum efficiency for minimum effort; a merchant's daughter runs a guild and is "honest about her desires, yet two-faced".
  - The Saintess is benevolent *and* calculating, enrolled because an oracle told her to.
- Robert reports (from play) that Lumencia codifies relationship values with NPCs **and factions**, and that progress is slow and realistic. The scale and tier names weren't visible on the public pages.

### Takeaways
- Every character is defined in a few fields (hook, traits, voice, goal, ties). That's compact enough to inject per turn and rich enough to feel like a person.
- Pairing virtues with flaws ("benevolent, calculating") and giving characters conflicts with *each other* is what makes the cast feel alive before the player does anything.

## 2. Relationship systems in games

- **Persona 3/4/5.** Bonds progress by spending limited free time; characters keep schedules; some bonds need the player's social stats. P3 links can reverse or break (wrong answers, missed time, being caught on a date with someone else); P4 lets you choose friendship or romance; P5 links can't break and every confidant grants a perk. A Game Developer critique calls P5's perks a way of reducing characters to tools, and suggests removing point values from dialogue. — [Game Developer: comparing social links](https://gamedeveloper.com/design/same-but-different---comparing-the-social-link-system-in-persona-3-4-5)
- **Baldur's Gate 3.** Approval reflects how companions feel about your actions. A writer says it exists so players can't break party members. Trusting companions agree; with low trust, persuading them becomes a dice roll, made easier by approval. — [PC Gamer](https://www.pcgamer.com/games/baldurs-gate/baldurs-gate-3-writer-says-its-dragon-agey-rep-system-is-there-to-stop-you-totally-breaking-the-npcs-but-it-becomes-a-dice-roll-at-points-to-keep-romance-natural/); [bg3.wiki Approval](https://bg3.wiki/wiki/Approval)
- **Kindness coins critique.** Michelle Clough: gift-and-compliment romance is "like seducing a vending machine" and denies NPCs agency; proposes attraction built from who the player character is, plus randomness (Monster Prom). — [Game Developer](https://www.gamedeveloper.com/marketing/old-school-romance-mechanics-sell-players-characters-and-game-developers-short)
- **Nivalis.** Hides romance mechanics (no tone-marked dialogue) to create a "what did I say wrong?" experience and avoid transactional romance. — [PC Gamer](https://www.pcgamer.com/uk/games/life-sim/i-was-nice-to-you-three-times-in-a-row-so-can-i-have-one-sex-please-why-nivalis-nights-intentionally-avoided-transactional-romances/)
- **Crusader Kings III.** Opinion is a sum of named modifiers that decay over time, with trait compatibility and values setting a baseline. (Well documented in the game's UI and wiki; general context: [ACOUP on CK3](https://acoup.blog/2022/10/07/collections-teaching-paradox-crusader-kings-iii-part-iii-constructivisting-a-kingdom/).)
- **Dwarf Fortress.** 50 personality facets on 0–100; 40–60 is neutral and unreported (about 78% of values); extremes drive behaviour; one creature > 60 and another < 40 on a relationship facet feeds grudges; facets shift slowly with memories. — [DF wiki: Personality](https://dwarffortresswiki.org/Personality)
- **Comme il Faut / Prom Week.** Traits (44), statuses (34), relationships (3) and three bidirectional scalar networks (buddy, romance, cool); a social facts database of past events; social exchanges with intents and accept/reject instantiations; volition from summed influence rules (5,000+ in Prom Week); hard preconditions vs soft weights. — [McCoy et al. 2014](https://cs.uky.edu/~sgware/reading/papers/mccoy2014cif.pdf)
- **Fire Emblem: Three Houses.** Support levels raised by shared activities and battles, with paired endings. — [Fire Emblem Wiki: support](https://fireemblemwiki.org/wiki/support)

## 3. AI agents and LLM characters

- **Generative Agents** (Park et al., 2023). Memory retrieval = recency (decay 0.995 per sandbox hour) + importance (1–10, LLM-rated) + relevance (embedding cosine). Reflection triggers when summed recent importance exceeds 150. In a 25-agent, two-day run, acquaintance network density rose from 0.167 to 0.74, with 1.3% hallucinated awareness. Ablation: full architecture TrueSkill 29.89 vs 21.21 without memory/planning/reflection. Failure modes: retrieval misses, embellishment, overly formal speech from instruction tuning. — [arXiv 2304.03442](https://ar5iv.labs.arxiv.org/html/2304.03442)
- **Persona vectors** (Anthropic, 2025): character traits such as sycophancy correspond to directions in activation space that shift over a conversation, and can be monitored. Relevant as evidence that persona drift and sycophancy are real, measurable tendencies we must design around at the prompt and engine level. — [Anthropic](https://www.anthropic.com/research/persona-vectors); [arXiv 2507.21509](https://arxiv.org/abs/2507.21509)
- Companion-persona surveys describe "persona drift" (the initial persona prompt losing influence over long chats) and recommend anti-sycophancy guardrails, without quantified results. — [arXiv 2511.02979](https://arxiv.org/html/2511.02979v1)

## 4. Academy and harem fiction

- Korean academy web novels (e.g., *The Extra's Academy Survival Guide*) are praised for character dynamics, while reviewers also call some heroines clichéd and the harem element polarising. — [Novel Translator review page](https://noveltranslator.com/library/the-extras-academy-survival-guide-54122)
- Inference: what readers praise is heroines with arcs that predate the protagonist and bonds that form as a by-product of the protagonist being competent and present. What they criticise is heroines who exist only to fall for him. The design leans into the first and blocks the second by giving every NPC her own wants, boundaries and romantic openness.

## Gaps
- Lumencia's in-play relationship scale, tier names and pacing aren't on any public page. A screenshot from Robert would close this.
- No published numbers for "how long a friendship should take" in any of the games above; the pacing in COMPANIONS.md §3.3 is a starting point to tune in play.
