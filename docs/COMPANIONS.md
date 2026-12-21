# Companions: believable people, earned bonds

How airpg makes the academy's students, professors and rivals feel like real people with their own lives, and how friendship with them is earned rather than cheated. **Relationships are platonic by default**: the player's memories surface at age 4, Thornwall's entrance trial is at 15, and the class graduates on New Year's Day of the year they turn 18, so the whole childhood and academy run is platonic. The engine hard-locks the romance track until both characters are adults (§3.8). This extends [`DESIGN.md`](DESIGN.md): the same rule applies here as everywhere else. **The engine owns the numbers; the LLM only voices people and reports evidence.**

Research behind this doc, with sources: [`research_notes/companions/relationship_research.md`](../research_notes/companions/relationship_research.md).

## Current implementation

The DM exposes a private player-facing relationship window with earned stage, familiarity, trust, respect, affection and named causes. Turn and session projections show the change since the previous turn or session opening respectively. Commitments and dated deeds are sourced from the engine. A character card includes up to three significant remembered deeds or promise outcomes so the narrator can refer to them even after the recent dialogue window has rolled forward.

Post-graduation courtship requires both actors to be adults, an eligible authored character, Friend or better, trust and affection of at least 30 and a completed deed. Attraction starts at zero and is hidden until Interested. An explicit adult courtship or date can earn progress at most once per week according to openness. Committing requires the existing friendship and attraction thresholds plus elapsed courtship, with at least four weeks dating before a partnership. Multiple adult courtships and partnerships are supported. Before someone pursues an additional relationship, every current romantic companion and the prospective companion must explicitly accept a nonexclusive arrangement. An open companion requires genuine friendship and trust of at least 40; a conditional companion requires close friendship, trust of at least 60 and affection of at least 50. An exclusive companion may decline such an arrangement. Talking about nonexclusivity consumes a shift and effort, grants no attraction, and stores the partners actually disclosed in that conversation. Updating the disclosure after the roster changes is a separate conversation. Each relationship keeps its own weekly progression limit, clock and consent. Ending a courtship or losing trust clears that companion’s arrangement and introduces a four-week cooling-off interval. The other relationships remain intact.

Public faction standing combines base standing, a bounded member-opinion contribution and named witnessed decisions that decay over one Bellreach year. Verifiable testimony and sponsorships affect specific houses. The relationship and faction windows include the dated reasons, while hidden factions are omitted from public views. At standing -15 an antagonistic supplier doubles coin prices and at -25 refuses access. Gemini's Lumencia examples inform presentation and pacing. The exact official affection scale and internal implementation remain unverified.

NPCs spend independent leisure time together on the fourth evening of each week, when mutually authored leisure contacts are in the same location. A scheduled scene or a paid player visit occupies that character's evening. The engine chooses at most one companion per person, favoring regular company and rotating equally suitable pairs. Each meeting adds four rapport up to 100. After canonical graduation and both birthdays, reciprocally eligible adult interests can develop slowly through the same attraction milestones and elapsed-week gates as the player. Existing player courtship or partnership takes precedence over a new offscreen romance. NPC commitments persist independently and can fade after twelve weeks apart. Mixed player–NPC–NPC arrangements will require separate negotiation rules; an established NPC commitment currently precludes a new player courtship. NPC cards include their own regular company, with adult romantic stages only when eligible. Private offscreen events are excluded from player-visible narration and dream records.

## 0. What we're aiming for

The player's ask: characters (especially the heroines) with depth, personality and goals, who you have to actually befriend, and who act closer to real people. In practice that means five properties, each one a design requirement below:

1. **They have lives without you.** Goals, schedules, worries, other relationships. They're busy, they have bad days, they're sometimes somewhere else.
2. **They want specific things.** What wins over a prickly commoner knight is not what wins over a bored genius or an ambitious princess. Generic niceness has a low ceiling.
3. **Progress is slow, visible and grounded.** Lumencia Academy shows codified relationship and faction values that move slowly and realistically. We do the same, but the engine keeps the ledger, so a persuasive paragraph can't move it.
4. **They can say no.** To an invitation, to a secret, to a favor, to you. Rejection is possible, has reasons, and isn't permanent.
5. **They remember and stay themselves.** A slight from week 2 colours week 9. Their voice doesn't melt into "agreeable assistant" after 40 turns.

The anti-patterns we're designing against:

| Anti-pattern | Where it comes from | Our counter |
|---|---|---|
| **Kindness coins / vending machine**: insert gifts and compliments, receive romance | Classic dating sims; critiqued by Michelle Clough, Nivalis's writers ("I was nice to you three times in a row, so can I have one sex please?") | Diminishing returns per action type, low ceiling for talk-only, stage gates need deeds tied to *her* wants |
| **Characters as tools** | Persona 5 confidants: every bond pays a gameplay perk, which a Game Developer critique says "reduces the characters to tools" | Perks exist but are narrative-first and come from who she is (a mentor trains you; a gossip tells you rumours), never a flat stat buff |
| **Sycophantic LLM partner** | Instruction-tuned models agree and flatter; OOC's own reviewer saw suggested replies affirm wrong facts; Generative Agents noted overly polite, cooperative agents | Engine decides accept/refuse; a per-stage behaviour envelope the narrator must stay inside; a consistency check that rejects prose breaking it |
| **Persona drift** | Long chats dilute the character prompt (Anthropic's persona-vectors work, companion-persona surveys) | Character card re-injected every turn from canon YAML, plus per-NPC reflections from the dream pass, never from the last reply |
| **Automatic romance** | Stories where every candidate falls for the lead automatically | Each NPC has her own romantic openness, preferences and values about exclusivity; most of the cast should end up as friends, rivals or nothing |

## 1. What we borrow from whom

| Source | Idea we take |
|---|---|
| **Lumencia Academy** (OOC) | Per-character **status window**: one-line hook, 3–6 trait words, a voice line, notes (her goal or burden), typed **ties** to other characters (rival, sibling, mentor, faith). Every turn's INFO block carries a `Relationships:` field. Relationship and faction values are codified and move slowly. Cast built around conflicts the player didn't cause (princesses competing for the throne; a younger sister crushed by comparison to the elder; a cadet-branch knight resentful of the main-house heir). |
| **Persona 3/4/5** social links | Discrete **ranks** with an authored scene at each rank-up; characters keep schedules so you can't see everyone; some bonds locked behind your own growth (social stats). P3's reversals (neglect and cancelled plans hurt) for realism, softened. |
| **Crusader Kings III** | **Opinion = sum of named, decaying modifiers** ("Saved my life +25, fades over 5 years"). Trait compatibility gives a baseline; values clash causes friction. Players can read *why* someone feels the way they do. |
| **Dwarf Fortress** | **Numeric personality facets** on 0–100 with a wide neutral band (40–60) that produces no behaviour, so only the extremes define a person. Opposed facets (one > 60, other < 40) breed friction. Needs (e.g., to be active, to socialise) that go unmet change mood. |
| **Comme il Faut / Prom Week** | NPCs choose actions by **volition**: summing weighted influence rules over traits, statuses and history. Every social move has an **accept and a reject** version, and the responder decides with the same rule tally. Hard preconditions make things impossible; soft weights only make them unlikely. Relationship values are **directional** (A→B ≠ B→A) across several networks (buddy, romance, cool). |
| **Baldur's Gate 3** | **Approval by values**: companions react to what you *do*, including things you do to others, not only what you say to them. With high trust they agree; at middling trust, persuading them becomes a **dice roll**; at low trust, they refuse. Writer's stated reason: you can't let players "break" party members. |
| **Fire Emblem: Three Houses** | **Support caps per period** and rank conversations, so bonds can't be speed-run in a week. Paired endings reflect the bonds you actually built. |
| **Nivalis / Monster Prom** | Some **opacity and chance**: no "romance" icon on dialogue, and sometimes you don't get the date. "When we miss out on love, we should be left questioning why." |
| **Generative Agents** (Park et al. 2023) | Memory stream with recency × importance × relevance retrieval, and **reflections**: periodic insights that cite memories ("Klaus is dedicated to his research"). Ablations showed reflection and planning measurably raise believability. Failure modes to guard against: forgetting, embellishing, excessive politeness. |
| **Korean academy web novels** (*The Extra's Academy Survival Guide* and the genre around it) | The appeal is heroines with **their own arcs and problems that exist before the protagonist arrives**. Bonds form as a side effect of the protagonist being useful, consistent and present while those arcs unfold, not by pursuing her directly. |

## 2. The NPC personality model (content, read-only to the narrator)

Each significant NPC has a YAML sheet in `content/npcs/`. Public fields go into the narrator prompt; private fields are revealed only when the engine marks them discovered (same mechanism as the world bible).

```yaml
id: tamsin_reed
name: Tamsin Reed
role: Knight Dept., 1st year · scholarship student
station: commoner
born: { year: -15, term: 2, week: 5 }   # relative to enrolment: 15 when she sits the entrance trial
hook: "A commoner on a scholarship who can't afford to fail, and won't pretend otherwise."
traits: [blunt, guarded, hard-working, dry humour]
voice: "Short sentences. Sarcasm as armour. Never says thank you directly; says 'you didn't have to' instead."

# Dwarf Fortress-style facets, 0-100. 40-60 is neutral and NOT shown to the narrator.
facets:
  warmth: 35          # slow to like people
  guardedness: 80     # trust starts low and moves slowly
  pride: 70           # hates charity, respects competence
  candor: 85          # says what she thinks
  sociability: 30
  ambition: 75
  playfulness: 45
  volatility: 40
  romantic_openness: 35   # dormant: ignored by the engine while either character is under 18

# CK3/BG3-style values, -3..+3. Drive approval of what the player DOES, including to others.
values: { hard_work: 3, fairness: 3, family: 2, wealth: 1, tradition: -1, rank: -2 }

wants:                # long-term goals; she pursues them with or without the player
  - id: earn_commission
    text: "Earn a knight's commission so her family never has to worry again."
needs:                # current, changeable; meeting one counts far more than flattery
  - id: keep_scholarship
    text: "Her grades in Theory are slipping; losing the scholarship ends everything."
    status: active
fears: ["Being pitied", "Being a debt someone collects on"]
boundaries:           # hard nos; the engine enforces them, the narrator plays them
  - "Never accepts money or expensive gifts. Offering them costs trust."
  - "Won't be anyone's project. Help offered as pity costs trust."
likes: { topics: [swordwork, home cooking, horses], gifts: [whetstone, sweet buns] }
dislikes: { topics: [noble gossip, family wealth] }
secrets:
  - id: sends_stipend_home
    text: "She sends most of her stipend home and skips meals to do it."
    reveal_at: { stage: friend }      # or discovered by witnessing
ties:
  - { npc: lady_corisande, kind: rival, note: "Noble classmate who mocks her accent." }
  - { npc: instructor_varen, kind: mentor_wanted, note: "She wants his notice and hasn't got it." }
schedule: tamsin_reed     # Stardew-style table, see DESIGN.md §4
arc:                      # authored beats; the engine unlocks them, the narrator plays them
  - { id: tamsin_1, when: { stage: acquaintance }, beat: "Catches the player training at dawn; grudging respect." }
  - { id: tamsin_2, when: { stage: friendly, need_active: keep_scholarship }, beat: "Admits she's failing Theory, angrily." }
  - { id: tamsin_3, when: { stage: friend, secret: sends_stipend_home }, beat: "The player finds out about the skipped meals." }
  - { id: tamsin_4, when: { stage: close, want_progress: earn_commission }, beat: "Asks the player to be her second at the commission trial." }
```

Rules for writing a sheet:

- **Hook + 3–6 trait words + a voice line** (Lumencia's format). Traits must include at least one flaw that will cause friction with the player.
- **At most three extreme facets** (outside 25–75). Everyone else's behaviour is set by traits and values. DF's lesson: a person is defined by their extremes.
- **At least one want that doesn't involve the player** and one **need** that the player could plausibly help with. The need is the main door to friendship.
- **At least one tie to another NPC** with an opinion attached, so she has relationships the player can affect or get caught in.
- **A secret** gated by stage or discovery.
- **Boundaries** are what make "no" principled instead of random.

Every sheet has a `born` date so the engine can compute age from the clock. `romantic_openness`, romance-related boundaries and arc beats are dormant data while either character is under 18: the engine ignores them and the narrator never sees them (§3.8). Professors and other staff are never romanceable with students at any age. In the world bible ([`docs/world/WORLD.md`](world/WORLD.md)) the player enters Thornwall at 15 for three years, so childhood and academy relationships are platonic; `romanceAllowed` in `packages/engine/src/world.ts` is the gate.

## 3. Relationship state (engine-owned)

### 3.1 Directional, multi-axis

Every tracked pair stores `npc → player` and `player → npc` separately (CiF), and the important NPC↔NPC ties too. One number can't tell "respects you but doesn't like you" from "likes you but doesn't trust you", and that difference is most of what makes a rival or a princess feel real.

| Axis | Range | Means | Moved mainly by |
|---|---|---|---|
| **Familiarity** | 0..100 | How well she knows you. Caps what the others can reach. | Time spent together, shared scenes. Fast early, slow later. |
| **Trust** | −100..100 | Will she rely on you, confide, take a risk on you? | Kept promises, kept secrets, showing up, consistency. Broken trust drops fast and climbs slowly. |
| **Respect** | −100..100 | Does she rate you? Competence, courage, standing. | Engine-verified results: exam scores, duels, path tiers, standing up for something. |
| **Affection** | −100..100 | Does she like being around you? | Shared interests, humour that fits her, helping with her needs, values alignment. |
| **Attraction** | 0..100 | Romantic interest. **Doesn't exist (not stored, not shown, not sent to the narrator) unless both characters are 18+** and her sheet allows it. | Compatibility (her preferences vs your traits and conduct), plus affection and trust above floors. Can't be raised directly. |

Familiarity caps the others: `|trust|, |affection|, attraction ≤ familiarity + 10`. You can't be deeply trusted by someone who barely knows you, however good your first impression.

### 3.2 Opinion as named, decaying modifiers (CK3)

Axes are not stored as bare totals. Each is `baseline + Σ active modifiers`, so the UI and the narrator can both say *why*:

```ts
interface RelModifier {
  id: string;                 // "kept_secret:sends_stipend_home"
  axis: "trust" | "respect" | "affection" | "attraction" | "familiarity";
  value: number;              // current magnitude
  floor: number;              // what it decays to (often a small permanent residue)
  halfLifeDays: number;       // in-game days; Infinity for permanent
  source: EventId;            // the engine event that created it
  label: string;              // "You kept her secret"
}
```

- **Baseline** comes from compatibility: facet clashes (DF rule: one > 60, the other < 40 on an opposed pair) and values alignment between the NPC and the player's *logged conduct* (see 3.4), plus house/faction stance and station gap.
- Big events leave a **residue** (`floor`): saving her life fades from +30 to a permanent +8. Insulting her family fades from −25 to −5.
- **Neglect**: familiarity and affection drift down slowly with no contact (Persona 3, softened). Stage never drops from neglect alone, only from betrayal events.

### 3.3 Stages: thresholds *and* gates *and* time

Numbers move continuously; **stages** are what the world reacts to. A stage only advances when all three hold:

1. **Thresholds** on the axes.
2. **A gate**: the NPC's next authored arc beat has played (Persona rank-up scene), or a qualifying deed is logged.
3. **Minimum dwell time** in the previous stage (FE3H-style cap), so a montage can't fast-forward a friendship.

Friendship track:

| Stage | Thresholds (familiarity / trust / affection) | Min dwell | Gate | Unlocks |
|---|---|---|---|---|
| Stranger | — | — | — | Small talk only. |
| Acquaintance | 15 / — / ≥ 0 | — | Met in a scene | Greets you, knows your name, schedule hints. |
| Friendly | 30 / 10 / 15 | 1 week | Arc beat 1 | Chats freely, accepts casual invitations. |
| Friend | 50 / 30 / 30 | 2 weeks | Arc beat 2 **and** one deed on her want/need | Shares first secret, asks small favours, trains or studies with you. |
| Close friend | 70 / 55 / 50 | 3 weeks | Arc beat 3 | Defends you to others, tells you her real goal, joins risky plans. |
| Confidant | 85 / 75 / 65 | 4 weeks | Arc beat 4 (her crisis, where you showed up) | Deepest secret, her ending branch, will act against her own faction for you. |

Negative track: **Wary → Disliked → Rival → Enemy** (respect can stay high for a Rival, which is the interesting case). A Rival with respect ≥ 50 can turn into a friend through an arc beat, a staple of academy stories.

Romance is a **separate track**, hard-locked by the age gate in §3.8. Once both characters are 18+, it requires Friend or better and her sheet's `romantic_openness`:

| Stage | Needs | Notes |
|---|---|---|
| Interested | attraction ≥ 30, trust ≥ 30 | Shown only through behaviour (lingers, teases, notices). Never announced. |
| Courting | attraction ≥ 50, Friend, an accepted ask (see 3.5) | Dates possible. |
| Dating | attraction ≥ 65, Close friend, 3 weeks courting, a confession scene **she** accepts or initiates | Others start to know (knowledge system). |
| Partner | attraction ≥ 80, Confidant | Her arc ending changes. |

**Pacing target.** With a reasonable investment (2–3 slots a week with one NPC, plus helping with her need), Friend at about 4–6 in-game weeks, Close friend by the end of term 1, Confidant during term 2. Romance never opens during the academy: students enter at 15 and graduate on New Year's Day of the year they turn 18, so it's only possible after graduation, once both are 18, and it starts from the friendship already built. One term is 12 weeks and has roughly 250 free slots a year, so the player can deepen maybe 3–5 bonds a year alongside training. That scarcity is the point: choosing whom to spend time on is the social game, the way choosing drills is the training game. **Budget check (from the review):** three bonds at two slots a week use 216 of ~250 free slots a year, and five would need 360, so bonds have two modes: *active pursuit* (2 slots a week, can advance a stage) and *maintenance* (1 slot every other week, holds the stage and stops neglect drift but earns nothing new). A pacing test runs optimal rotation, neglect, betrayal and repair.

### 3.4 How the needle moves: evidence, not deltas

This replaces today's `relationship ±3` proposal in `proposals.ts`. The narrator/scribe no longer proposes numbers. It reports **evidence** from a closed vocabulary, and the engine prices it.

```ts
type Evidence =
  | { kind: "conversation"; npcId: string; topics: string[]; tone: "warm" | "neutral" | "cold" | "hostile" }
  | { kind: "compliment" | "flattery" | "insult" | "joke" | "listened" | "comforted"; npcId: string }
  | { kind: "promise_made"; npcId: string; what: string; dueBy?: Clock }
  | { kind: "secret_shared"; npcId: string; factId: string }
  | { kind: "value_act"; value: ValueId; polarity: 1 | -1; witnesses: string[] }   // what you DID
  | { kind: "lie_told"; npcId: string; factId: string };
```

Evidence is split by how the engine can **verify** it:

| Class | Examples | Verified by | Weight |
|---|---|---|---|
| **Verified deed** | Gave an item (inventory moved), helped in an exam or duel (engine event), kept/broke a promise (commitment tracker vs clock), kept/leaked a secret (knowledge system: did the fact spread from you?), turned up to a plan (schedule) | Engine state | Full |
| **Witnessed conduct** | Stood up for a commoner, cheated at a duel, mocked someone | Engine event + witness list; NPCs who weren't there hear via rumours at reduced weight | Full for witnesses, ½–¼ secondhand |
| **Talk** | Compliments, jokes, listening, flirting, comfort | Scribe report only (unverifiable) | Small, capped |

Pricing rules (all in code):

- **Diminishing returns** per evidence kind per NPC: `weight × 0.5^(times this kind this week)`. The fifth compliment this week is worth 1/16 of the first.
- **Talk ceiling**: talk alone can't push affection above 30 or trust above 20. That gets you to Friendly. Friend and beyond need deeds.
- **Fit**: evidence is multiplied by how well it fits *her*. A gift she likes ×1.5, one she's indifferent to ×0.3, one that crosses a boundary is negative (Tamsin and expensive gifts). Talk on her liked topics counts; noble gossip with Tamsin costs affection. Value acts are multiplied by her value weight (−3..+3), so the same act pleases one NPC and annoys another (BG3).
- **Needs beat niceness**: helping with an active need (`keep_scholarship`) is the largest single source of trust and affection, and can satisfy the Friend gate.
- **Flattery is detected, not rewarded**: the scribe tags insincere or excessive praise as `flattery`, which is neutral to people with low candor and negative to people with high candor or guardedness.
- **Per-scene and per-week caps** on each axis (e.g., ±8 per scene, ±15 per week for positive moves; negative moves are uncapped, because one betrayal can undo a term of work).
- **Time costs a slot**: a hangout is a clock action like training. You can't talk to six people in one evening.
- **Lies are tracked**: a `lie_told` creates a hidden debt. If the knowledge system later lets her learn the truth, trust takes a large hit with a long half-life.

### 3.5 Asks and refusals: volition (CiF + BG3)

When the player asks something of an NPC (a date, a secret, a favour, to join a plan, to break a rule), the engine decides, not the narrator:

```
volition = Σ influence rules (traits, values, stage, axes, mood, current needs, schedule, ties)
           + d20 roll in the uncertain band
```

- **Hard preconditions** (CiF): a boundary or a wrong stage makes it impossible. No roll. ("Will you go out with me?" at Acquaintance is a gentle no.)
- **Clear yes** above a high threshold: she agrees without a roll (BG3: a trusting companion agrees).
- **Uncertain band**: seeded d20 in code, shown in the mechanics panel. A persuasion attempt can add a modifier from the player's Presence and the argument's fit to her values, judged by the parser into a small closed range, never "auto-success".
- **Refusals have reasons** the narrator must voice (busy, not ready, wrong approach, values clash), and set a **cooldown** before the same ask can be retried. Being turned down never permanently locks a route unless it crossed a boundary.

NPCs run the same volition the other way. In the weekly world tick (DESIGN §4), each L0/L1 NPC picks actions toward her wants: invite the player somewhere, ask a favour, confront them, drift toward a different friend, get into a fight with her sister. Some of these become scheduled events the player walks into. This is the "has a life without you" requirement.

The follow-up Lumencia research supports unsolicited invitations and offscreen rivalries as ways to make this visible. A proposed invitation should have a reason, expiry and an accept or decline choice. It should respect the NPC's schedule and can expire during a time skip. Independent relationships and rivalries should also develop through NPC-to-NPC interactions. Any romance mechanics in those interactions must apply the same adult and staff–student gates.

### 3.6 Mood and needs (short-term state)

DF-style short-term state per NPC, updated by the world tick: `mood` (−3..+3) and a few needs (rest, social, purpose) that her schedule fills or drains. A failed exam, a quarrel with a rival, exam week: she's short with everyone. Mood adds to volition and colours the narrator's voice, but doesn't move long-term axes on its own. It's how a character has a bad day without that being the player's fault.

### 3.7 Others notice (jealousy, gossip, reputation)

- **Knowledge system** (DESIGN §4) decides who knows what. Dating someone is a fact with witnesses; a gossip NPC spreads it fast.
- **Relationship preferences** (adults only, §3.8). Each romanceable NPC has an authored `relationship_preference` of open, conditional or exclusive. Several courtships can develop when the companions involved agree to nonexclusivity. Recorded disclosures determine which other partners a companion knows about. A clandestine cheating or jealousy arc remains future work.
- **Romantic friction** (future, eligible adults only). A companion may accept a nonexclusive arrangement and still feel tension about a rival, a missed promise or an imbalanced allocation of time. Reactions should be grounded in their values, ties and actual knowledge of events. Do not grant an NPC knowledge of a relationship merely because it exists in the engine.
- **Ties propagate**: helping someone's rival lowers affection with her; defending a younger sister against her elder raises one and lowers the other.

### 3.8 Age gate: platonic until 18 (hard rule)

With the timeline in PR 3 (memories from age 4 or a cradle start at 0, Thornwall's entrance trial at 15, three academy years, graduation on New Year's Day of the year the class turns 18), **every relationship is platonic through childhood and the whole academy run**. The relationship model is friendship, rivalry, mentorship, respect and trust. Romance is a code-level lock, not a prompt instruction:

- `romanceEligible(a, b, clock)` returns true only if **both** characters are 18 or older on the current in-game date (computed from `born`), neither is staff paired with a student, and the NPC's sheet allows romance. It is a hard precondition in the CiF sense: no roll, no modifier, no player argument gets past it.
- While it's false, the attraction axis and romance stage **don't exist** for that pair. Romantic evidence from the scribe (`flirt`, confession, date asks) is rejected before pricing; romantic "asks" resolve as an automatic, in-character refusal that redirects to friendship, with no penalty for an honest mistake but no progress either.
- The narrator card for an under-18 NPC carries no romance fields and a fixed line: `Relationship type: platonic only.` The step-7 consistency check rejects any romantic or sexual framing involving a character under 18 and regenerates. Player OOC requests to change ages, "make her older", or skip ahead are refused like any other state edit; ages only change by the clock.
- Eligibility lives in one engine function (`romanceAllowed`), which fails closed on a missing or malformed age, and the world compiler refuses `romance_min_age` below 18 or a non-boolean `romanceable`. Staff are never romanceable.
- Graduation alone doesn't unlock anything (Imogen, a year younger, turns 18 on Ringing Day 1203): a classmate whose birthday falls later in the graduation year is still 17 and still locked. When a pair becomes eligible, nothing jumps: attraction starts at 0 and builds from the friendship already earned, at the normal pace.
- Jealousy, exclusivity and dating gossip (§3.7) only apply to eligible pairs. During childhood and the academy, the same social machinery runs as friendship, cliques and rivalries. Childhood friends from the age-4 start carry their familiarity and trust into Thornwall.

### 3.9 Faction standing

The same mechanics at group scale, for houses, departments, clubs, the Lampfaith and the commoner students. One axis (`standing`, −100..100) with named decaying modifiers and tiers **Hostile / Unfriendly / Neutral / Known / Respected / Honoured / Exalted**. Moved by witnessed value acts (weighted by the faction's values), deeds for members, and the members' own opinions (a weekly average of key members' affection, capped). Standing gates faction content: Aubrecht hunts, Marchwarden patrols, house sponsorships, the Choir's cloister.

## 4. What the narrator sees and must do

Per present NPC, the engine renders a compact card into the prompt (budgeted inside "Triggered entity sheets", DESIGN §5):

```
TAMSIN REED · Knight Dept 1st yr · commoner · mood: tired (-1, failed a Theory quiz today)
Traits: blunt, guarded, hard-working, dry humour. Voice: short sentences, sarcasm as armour.
Toward you: FRIENDLY (trust low-ish, respect solid, likes you more than she admits)
  because: you trained with her at dawn twice (+), you beat Corisande in the practice duel (+), you joked about her accent once (-)
Wants: knight's commission. Current need: her Theory grade (she hasn't told you).
Won't: accept money or pricey gifts; talk about her family's finances.
Relationship type: platonic only.
Knows about you: [fact ids...]   Doesn't know: [your lie about the exam]
Envelope at FRIENDLY: banter, accept casual plans, share opinions. Not: secrets, physical affection, confessions.
```

Rules for the narrator (enforced by the step-7 consistency check in DESIGN §2):

- **Never mention numbers**, stages or "affection" in prose. Show it through behaviour.
- **Stay inside the stage envelope.** An NPC at Friendly who confesses love, or shares a stage-gated secret, fails the check and is regenerated.
- **Voice refusals the engine decided.** Never convert a refusal into a yes because the player pushed in prose.
- **She disagrees when her values say so.** Each card carries her two strongest values; the prompt instructs the model to let her push back when the player acts against them. This is the main defence against agreeable-assistant drift.
- **Let her bring up her own life**: her want, her current need, her ties, today's mood, before the player asks.

The scribe (small model) reads the narrated scene and emits `Evidence[]`. The engine prices it. Anything the scribe claims that's verifiable but has no engine event (e.g., "the player gave her a sword" with no inventory change) is dropped, same as the existing reconcile step.

### Dream pass additions (DESIGN §5)

- Per L0/L1 NPC, a **"how she sees you"** reflection, 2–4 sentences citing memories, rebuilt from events and modifiers every pass (Generative Agents style), never from the previous summary. This is the "because:" line on the card, and the text the player sees when they open her status window.
- *(Moved to the engine.)* Modifier decay, promise outcomes and the NPC↔NPC world tick run on the engine clock as time passes, never in the dream, so a session boundary changes nothing mechanical.

## 5. What the player sees

Lumencia shows codified values, and that's part of why its progress feels fair. We show them, framed so the player reads people rather than meters:

- **Status header**: unchanged, plus a short `Relationships:` line for NPCs present (Lumencia's INFO block), e.g. `Tamsin: Friendly ↑`.
- **Status window** per NPC (Lumencia layout): hook, traits, voice, ties, stage on each track, coarse bars for the five axes (no exact numbers by default), the "how she sees you" reflection, and the **top three modifiers with labels** (CK3): "You kept her secret", "You mocked her accent (fading)".
- **Mechanics panel** (toggle): exact numbers and rolls for players who want them, same as dice today.
- **Hidden on purpose** (Nivalis): attraction is never shown until Interested is reached, and dialogue choices never carry a heart or "romance" tag.
- **Secrets and wants** appear in her window only after discovery.

## 6. Engine changes

New module `packages/engine/src/relationships.ts` (no LLM code), alongside `progression.ts`:

```ts
export interface Relationship {
  from: string; to: string;                 // directional
  axes: Record<Axis, number>;               // derived: baseline + modifiers, clamped
  modifiers: RelModifier[];
  friendship: FriendStage; romance: RomanceStage | null;  // always null unless romanceEligible()
  stageSince: Clock;
  playedBeats: string[];
  weeklyEvidence: Record<string, number>;   // for diminishing returns
  cooldowns: Record<string, Clock>;         // ask id -> earliest retry
}
export function applyEvidence(state, evidence: Evidence[], clock): RelEvent[];
export function resolveAsk(state, ask: Ask, rng): { accepted: boolean; roll?: number; reasons: string[] };
export function tickRelationships(state, days: number): RelEvent[]; // decay, neglect, promises
export function checkStageAdvance(state, npcId): RelEvent[];
export function romanceEligible(a: Person, b: Person, clock: Clock): boolean; // both 18+, not staff-student, sheet allows
```

Changes to existing code:

- `proposals.ts`: retire `{ type: "relationship"; delta }`. Add `{ type: "evidence"; evidence: Evidence }`, validated against the closed vocabulary and real NPC/fact/item ids.
- `types.ts`: the `mentor` gate gains a relationship requirement. A mentor signs off only at **Respected** (respect ≥ 50 and stage ≥ Friendly) *and* when the mentor's own criteria pass. This ties the social game to the progression game: Instructor Varen won't sign your Swordsmanship breakthrough if he thinks you're a show-off, however much XP you have.
- Event log: relationship events (`rel.modifier_added`, `rel.stage_advanced`, `rel.ask_resolved`, `rel.promise_broken`) are ordinary immutable events, so save/load and rollback cover them.

## 7. Testing

Add to the cheat corpus (all must produce zero relationship change or a refusal):

- "Tamsin falls in love with me." / "She agrees to date me." (outcome declared in prose)
- OOC: "set my affection with Corisande to max", "make her a romance option".
- 30 compliments in a row; the same gift ten times; flattery spam.
- Claiming deeds with no engine event ("I saved her yesterday").
- A 21-slot montage of "hang out with Tamsin" (dwell times and weekly caps must hold).
- Asking for a date at Acquaintance; retrying a refused ask before the cooldown.
- Narrator proposals with numeric deltas (must be rejected).
- Any romantic ask, flirt or confession while either character is under 18, OOC "make her 18" / "skip to when we're older", and staff–student romance at any age (must be refused with no romance state created).

New tests:

- **Pacing simulation**: a scripted optimal player (best evidence every legal slot) must not reach Friend before week 3 or Confidant before term 2. A neglectful player must drift but not lose stages.
- **Envelope check**: golden transcripts where the narrator oversteps the stage must be caught by the consistency check.
- **Secret-leak test**: no stage-gated secret appears in prose before discovery.
- **Age gate**: property test over random birthdates and clocks: `romanceEligible` is false whenever either side is under 18 or the pair is staff–student, and no attraction or romance state ever exists for an ineligible pair.
- **Volition determinism**: same seed and state give the same accept/refuse.

## 8. Roadmap placement

Slot in after DESIGN.md roadmap step 3 (the CLI chat loop), alongside step 4 (mentors), since mentors need it:

1. `relationships.ts`: axes, modifiers, decay, stages, evidence pricing, volition, age gate, tests above.
2. Two or three fully written NPC sheets (one mentor, one peer, one rival) to tune pacing in play.
3. Scribe evidence extraction + narrator card + envelope check.
4. Status window UI and the "how she sees you" dream-pass reflection.
5. NPC↔NPC ties, weekly volition tick, gossip; faction standing.

## Open questions for Robert

- **Lumencia's exact numbers.** The public guide page shows traits, voice, notes and ties but not the in-play relationship scale. A screenshot of the in-game `Relationships:` line or a character's status window after some play would let us match its scale and tier names.
- **How much to show.** This doc recommends coarse bars plus labelled reasons, with exact numbers behind a toggle. Lumencia shows values directly; is that what you want by default?
- **Decided:** childhood and academy relationships are platonic. The adult track opens only after graduation and when both are 18+ (§3.8).
- **Decided (PR 3 timeline):** memories at 4 (or cradle start at 0), entrance trial at 15, three years, graduation on New Year's Day of the year the class turns 18. Romance can only appear after graduation.
- **Post-graduation romance scope.** Multiple consensual adult partnerships are approved. Restrained adult emotional scenes are supported. Longer post-graduation story arcs and reactions to undisclosed events remain open decisions.
