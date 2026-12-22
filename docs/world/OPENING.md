# Opening: Between the Bells

How a new game starts. Data: [`content/world/opening.yaml`](../../content/world/opening.yaml). World: [`WORLD.md`](WORLD.md).

## The idea

You reincarnate as a young child, the way *Gifted* opens with a reborn soul growing up in a remote frontier home, but in our own world and with our own people. You died somewhere else and were born in **Lowbell** on the Long Night of 1184 AR, the bell-keeper's second child. For three years your old life sat under a fog. Three days of fever burned it away, and you wake on **Ringing Day 1188** remembering everything, in a body that can barely manage the loft ladder, in a world you know nothing about, able to read your private Tally like the other children counted four. What sets you apart is knowing how to use it.

Why start at four instead of at birth? Readers of *Gifted* love the earned growth but the most common complaint is the long infant stretch. Starting at four keeps the "reborn small" feeling (you can't talk properly, can't walk far, can't be taken seriously) while giving the player real choices from turn one. A **cradle start** at age 0 is there for anyone who wants the infancy.

| Start | Age | Clock | Starting paths | Stats (Body/Mana/Mind/Spirit/Presence) |
|---|---|---|---|---|
| **Awakening** (default) | 4 | Ringing Day 1188, Matin bell | Footing I, Letters I | 4 / 6 / 22 / 10 / 4 |
| **Cradle** | 0 | Long Night 1184, Vesper bell | none (memories fogged until the fever at three) | 2 / 4 / 18 / 10 / 1 |

Mind is high because you have an adult's mind; Body and Presence are a small child's; Spirit is low because Unmoored souls are loosely anchored. Every child also grows a little each Ringing Day (more on paths practised 40+ days that year), so academy stat gates are reachable by honest training.

## Character creation

The setup screen asks three things: a name (the family is Fenwick unless you add a surname), how the story should refer to you, and what you were good at in your old life. The hint under the last one changes with the answer and comes from `gives` in opening.yaml, so keep it true to what the engine grants.

An optional fourth question asks for one thing from that life you'd give anything to see again. It has no mechanical effect. The narrator is given it rarely (a birthday, after a long skip, otherwise about every three weeks) and may let something ordinary recall it.

`creation.questions` also holds two questions the game doesn't ask: who you were, and how you died.

Two things carry over from the old life, the way *Gifted*'s hero wakes with Numerology and his old language rather than stat bumps:

- **Your old language**: a setting, English for now (later from the browser's language), not a question. Known fluently, shown under "From your old life". Nobody in the Bellreach speaks it.
- **What you were good at**: knowledge from Earth, never this body's skills or this world's. Earth knowledge a grown mind brings whole starts as a finished Basic path (tier 10 of 10); the rest is a faster start. A path is only given if a four-year-old body passes its unlock gates, and carried tiers pay no stats. Every child starts with Letters 1, a four-year-old's speech.
  - *Numbers* (accounts, science, engineering): Numeracy, tier 10
  - *Noticing* (police, research, nursing): Observation, tier 10
  - *Stillness* (meditation, music, prayer): Breath, tier 2 (sitting still and counting; feeling the Wellspring is this world's and opens at seven)
  - *Words* (study, teaching, languages): +10% steps on Letters, this world's language
  - *Your body* (sport, labour, dance): +10% steps on Walking
  - *Your hands* (building, repair, machines): +10% steps on the Bell, which opens at five

## Prologue (read before the first turn)

The prologue and the first scene live in `content/world/opening.yaml` (`prologue`, `first_scene.text`); that file is canon.

### Style rules for opening and narration copy

Written to read like a person wrote it (Dec 2026 rewrite):

- Second person, present tense in scenes. Short paragraphs, 60-180 words a turn, the first scene a little longer.
- Concrete nouns and plain verbs; at most one simile a passage. Use two senses, sometimes three.
- The child knows nothing of this world but follows what people say. Show places and customs through what people do. No "as you know" exposition, and no vocabulary lessons.
- Dialogue sounds spoken: short, interrupted, with things left unsaid.
- Avoid the common AI tells: "not X but Y" contrasts, lists of three, stacked metaphors, stock phrases ("a long moment", "somehow", "the weight of", "something shifted"), and closing on a one-line dramatic paragraph.
- Don't repeat the player's action back to them. Start with what happens next.
- Don't show love or worry as a look or touch that lasts "longer than it needs to". Give the person something to do or say.
- Plain text, no asterisks.
- End a scene on the situation, not an instruction. Suggestions are separate.
- The out-of-character guide is plain and brief, like help text a person wrote.

The narrator's full instructions are in `packages/dm/src/narrator.ts`. `styleNotes` there spots slips in the last few turns and tells the narrator before the next one, so the player never waits for a rewrite over style.

## First scene

`Age 4 · Firstbell morning, Week 1 of Seedtide, 1188 AR · Fenwick house · Clear and very cold`

A family name replaces Fenwick for the whole family in every name and scene (`personalizeWorld`); a first name alone keeps Fenwick. A short out-of-character guide then explains that the character knows nothing of this world and how to play.

The scene text lives in `content/world/opening.yaml` (`first_scene.text`). It is written for a player with no knowledge of the world: the player learns names from what people call each other, the fever explains why the child knows nothing, and every place and person is named as it's pointed at. The child knows only Bryn and Hesper at the start; anyone else is introduced when met in a scene or spoken to (`GameState.known`), and the narrator and the Ideas line never name a stranger.

Suggested actions: *Ask Bryn where you are.* · *Shut your eyes and try to read it.* · *Ask your mam what happened while you were sick.* · *Ask what the bell is.* · *Try to climb down the ladder on your own.*

Narrator notes: show the player their real sheet when they read the Tally (paths, steps, stats as letter grades). Hesper senses the child changed after the fever and won't say so. Oswin is up in the tower and comes down at the Noon bell with honey cake.

## Being four

The narrator has to keep the player inside a child's limits. These are data (`child_limits` in opening.yaml) so the consistency check can enforce them:

- **Speech follows the Letters path.** At *Listening* you have single words and gestures. At *Speaking*, short sentences, and adults start noticing you're oddly articulate. At *Reading*, fluent speech, and your precocity draws real attention. This makes learning the language a real early goal instead of a skipped formality.
- **Body**: no adult tools or weapons; you can't outrun or overpower adults or older kids until Footing and Body say so. Bodily thresholds wait for birthdays (Footing's first threshold needs age 5).
- **Freedom grows with age**: house and green in sight of an adult or Bryn until 6; the village and heath up to the stones until 10; Harrowgate with an adult from 14.
- **Adults** don't believe a small child without proof, and they get *worried*, not impressed, by one who acts too old.
- **Secrecy**: acting like an adult, knowing things a child couldn't, or describing the Tally in detail is witnessed conduct. It spreads through Maud Tenney's inn and ticks the Unclosed Hour front.

## The first year

The engine schedules these as story beats. Blocking beats stop a training montage, so you can't skip past them.

| When | Beat | What's at stake |
|---|---|---|
| Seedtide wk 3 | **The Spring Census** | Sister Ilse checks every child's soul for echoes with her glass. Yours shows a faint second line. What she does depends on how you've behaved for three weeks. |
| Suntide wk 2 | **The Count's progress** | House Aubrecht's retinue stops in Lowbell. Corisande, four, gets stuck in the millpond. Tamsin laughs. Let her handle it, call Bryn or quietly point out the plank. Tamsin was already at the Census. |
| Frosttide wk 2 | **An old comrade** | Aldric Varen, your mother's old sergeant (and your future Swordsmanship instructor), comes to supper. A spoon clatters on the floor before Bryn lets go. |
| Frosttide wk 18 | **The first Long Night** | Bells all night. Two boundary stones go dark for an hour. Only you and Sister Ilse seem to see it. The Dimming Stones front begins. |

## Growing up (ages 5–15)

| Ages | Chapter | Focus |
|---|---|---|
| 4 | Wake | Learn the language, relearn walking, read the Tally, survive the Census unnoticed |
| 5–6 | The Edge of the World | The Bell opens; Bryn and Tamsin; the stones; first Marks |
| 7–9 | Shrine School | Breath's threshold opens at 7; Sister Ilse's lessons; the Dimming Stones come to a head; Midsun Fair or the stone watch at 8 |
| 10–12 | Roaming | The heath, the Wardens' drill yard; Swordsmanship can open; Bryn leaves for Greywatch; Rhodri; the Choir census at 12 (Aveline) |
| 13–14 | Merit | Work, Harrowgate, the merit trial at 14, the Writ fight; Aether Shaping opens with Breath V and Letters V |
| 15 | The Causeway | Thornwall's entrance trial, Seedtide 1199. Three academy years (15–17); the class graduates aged 17–19 on the Ringing Day you turn 18. |

Childhood arc beats on NPC sheets (`arc` with `when: { age: N }`) give each year a few authored moments: Hesper teaching you how to fall, Bryn showing you "the edge of the world" at the stones, Tamsin hiding from the rent collector in your bell tower, Sister Ilse asking very quietly whether you can see the stones' light.

## What the engine does today

Working now (`packages/engine`, tests in `test/world.test.ts`):

- `loadWorld("content/world")` reads and cross-checks the whole bible: every place, NPC, faction, schedule, path gate, Mark and beat reference must resolve, or loading fails with a list of errors.
- `newGameFromWorld(compiled, { seed, name, start, knack })` builds the awakening or cradle start and binds the campaign to the `bellreach@11` ruleset.
- `routine` plays a weekly plan for up to 18 weeks (a whole season) through the same per-slot rules as manual play, stopping at blocking events (the Census, reviews, exams); `attend` resolves them. Mentor reviews decline with what's missing, and you can retake them next year. NPCs move on dated years (Bryn to Greywatch in 1194, everyone to Thornwall in 1199).
- `resolve(state, intent, content)` plays with the world's paths and Marks. Childhood training works; academy paths are refused to a four-year-old however they're asked; Footing holds at its first threshold until age 5.
- The engine ages the player at Ringing Day and logs a `birthday` event.
- `romanceAllowed(world, state, npcId)` hard-gates every romance or attraction track: both the player and the NPC must be 18+ and the NPC romanceable. Because Thornwall runs from 15 to 17, both childhood and academy relationships are platonic; romance can only begin after graduation. The relationship module must call it before moving attraction or a romance stage.
- `formatWorldDate` prints the childhood status header; `whereIs(world, npcId, clock)` answers where any Lowbell NPC is from their schedule, with no LLM call.

The DM presents the available choices at blocking beats. A player can ask questions or propose a plan during a live choice without advancing the clock. See [running a decision](ADVENTURES.md). The engine applies the selected outcome, including the Census reading and Bryn’s enlistment. Direct engine callers that omit a choice take the first available option. Visits, promise deadlines, faction turns, NPC practice and dated portents run on the same clock during routines.
