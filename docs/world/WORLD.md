# The Bellreach: world bible, first pass

*Every hour is rung. Some souls arrive between the bells.*

This is the readable version of the canon in [`content/world/`](../../content/world/). The YAML is what the engine loads and what the narrator is fed; this page is for people. If the two disagree, the YAML wins, and this page should be fixed.

The setting is original. It borrows *structure* from Ellake's *Gifted* (a reborn soul growing up slowly in a frontier home, earned path progression, a secret worth hiding) and from OOC's *Lumencia Academy* (an academy between rival powers, romance and companion relationships, and the world and narrative structure). No names, places or text are taken from either.

See [the opening](OPENING.md) and [running a player-led adventure](ADVENTURES.md).

---

## 1. The pitch

Three hundred years ago the sorcerer-kings of Sareth tried to stop time and rule forever. The working broke, and their empire became **the Hollow**: a southern waste where hours run wrong and unmade things walk.

The lands to the north survived by hanging bells. Rung on the hour by sworn keepers, the bells hold time steady against the Hollow's drift. Three nations now share the lake country, and their children study side by side at **Thornwall**, an academy of arms and arts built inside the fortress where their last war ended.

You are one of the rare souls that arrive *between the bells*. You died somewhere else and woke as a newborn in **Lowbell**, a frontier village a day's ride from the Hollow, the bell-keeper's second child. You carry an adult's memories, you can bring adult experience to the Tally all four-year-olds learn to read, and you are exactly what two very different groups have spent three centuries looking for.

**Tone.** Slow, grounded growth: a child is a child, and years pass before power does. Cozy frontier slice of life with a cold edge to the south. Political and personal stakes over spectacle. People have lives that aren't about you.

## 2. Geography

```
                 THE HOLDS OF KAER VAEL  (mountains, Kaer Dun)
                            |
   ARVENNE  --------  LAKE THORNE  --------  TESSALINE LEAGUE
 (Sollen, River Ves)   (Thornwall island)      (Varossa, the coast)
        |
  THE SOUTHERN MARCH  (Harrowgate, Greywatch, Lowbell)
        |
     THE HOLLOW  (ruined Sareth; time runs wrong)
```

| Place | What it is |
|---|---|
| **Lowbell** | The opening village. ~200 people, grey stone and turf roofs, a mill on the Lowe brook, sheep on the heath, a bell tower older than the village (its bell is *Old Tamar*), and nine ward-carved **boundary stones** that glow faintly blue at dusk. The Grey Winter of 1178 reached the stones and stopped. |
| **Harrowgate** | County town two days north. House Aubrecht's keep, the census office, the Midsun Fair, the March merit trial. |
| **Greywatch** | Marchwarden fortress on the Hollow's edge. |
| **Sollen** | Arvenne's capital on the River Ves. The Great Bell, the palace, the Cathedral of the Hours (with the Quiet Choir's cloister underneath). |
| **Varossa** | Largest Tessaline city: canals, banks, the Exchange. |
| **Kaer Dun** | Moot-seat of the Holds, cut into a cliff above a glacier lake. |
| **Thornwall** | Island fortress-academy in Lake Thorne, reached by one causeway. Training Yard, Glyph Spire, Lamp Chapel, Concord Library (with a locked lower stack of Sarethi fragments), three Student Halls. |
| **The Hollow** | Grey dust, still rivers, cities frozen mid-collapse. A day inside can be an hour or a week outside. *Hollowkin* walk out of it, worst in Frosttide. |

Lowbell is mapped down to individual buildings (the Fenwick house, the bell tower, the Lamp shrine, the green, Lowe mill, Reed farm, the heath, the boundary stones, the Wardens' post, Tannery Lane, the Crossed Keys inn), because NPC schedules and the first years of play happen there.

## 3. Nations

| Nation | Government | Character | Pressure points |
|---|---|---|---|
| **Kingdom of Arvenne** (home) | King Aldemar III (68, childless; heir is a grand-nephew) bound by a Council of Great Houses | Old, devout, hierarchical. A bell in every village, a knight in every county, a Lamp sister in every shrine. | The **Writ of Merit** (1172) lets commoners who pass a county trial sit Thornwall's entrance on Crown money; the Great Houses hate it. The March feels forgotten by Sollen. |
| **Tessaline League** | Seven harbour cities, an elected Doge, the Exchange | Mercantile, secular in practice, fond of contracts and clever children. Magic is a licensed trade. | Holds Arvenne's war debts. Wants a trade road along the Hollow's coast that Arvenne forbids. |
| **Holds of Kaer Vael** | Twelve clan holds; a Moot elects a War-Speaker in crisis | Long memories, oath-songs, rune-carving (a sister tradition to Wards). | Split between League trade and the old ways. Their Thornwall students are, under the treaty, still technically hostages. |

## 4. Calendar and time

The engine's clock (3 slots a day, 7-day weeks, 3 terms a year of 17, 17 and 18 weeks, 364 days in all) is this world's real calendar: the three terms *are* the three seasons, and Thornwall's year follows them: classes run in weeks 1-12 of each term, and the rest is holiday.

- **Era**: years *After Ringing* (AR), counted from the hanging of the Great Bell at the end of the Long Dusk. The opening year is **1188 AR**, engine clock year 1.
- **Seasons**: **Seedtide** (thaw, planting, the Spring Census), **Suntide** (long days, the Midsun Fair, hollowkin are slowest), **Frosttide** (harvest, snow, the Long Night).
- **Weekdays**: Firstbell, Ironday, Millday, Lampday (shrine lessons), Marketday, Hearthday, Stillday (rest).
- **Day slots** are named for the bells: *Matin bell* (morning), *Noon bell* (afternoon), *Vesper bell* (evening).
- **Age** is counted at New Year: everyone turns a year older on **Ringing Day**, not their birthday. The engine does the same, which keeps age gates simple and gives the world a nice custom (a child born on the Long Night is "a year old by morning").
- **Festivals**: Ringing Day (Seedtide wk 1), the Spring Census (Seedtide wk 3), Midsun Fair (Suntide wk 9), Harvest Home (Frosttide wk 4), the Long Night (last night of the year, bells ring till dawn in remembrance of the Sundering).

Status header in childhood: `Age 4 · Firstbell morning, Week 1 of Seedtide, 1188 AR · Fenwick house · Clear`.

## 5. Magic: how the world explains the engine

Every soul keeps a **Tally**: a record of what it has truly practised. Practice etches **steps** along a **path**; enough steps carry you to a **threshold**. Children feel their Tally as instinct until they learn to read it at four. Every Tally is private. A **Tally glass** detects soul echoes by touch. Teachers and peers judge ability through observable performance or voluntary disclosure. Nobody can write to a Tally but the soul itself.

Every engine rule has an in-world reason, so the narrator never has to explain a mechanic as a game rule:

| In the world | In the engine |
|---|---|
| **Wellspring**: aether potency, finite core reserve and channel throughput | `mana` stat and the separate magic ledger |
| **Anchor**: how firmly a soul is moored in its hour; resists the Hollow, drives wards | `spirit` stat |
| **Step** | path progress (steps accumulate; tiers are thresholds on a ladder) |
| **Worn paths** are easy, **narrow ways** take far more steps | difficulty multiplier 1x / 1.5x / 2.5x / 4x |
| **Threshold**: steps alone won't carry you over; the soul must be ready | `tierGates`: steps past a failing gate are lost, except a Mark's, which wait in reserve |
| **Witness**: a master watches you cross a threshold, or the step slips back. Masters choose whom they witness. | `mentor` gate (tied to relationship standing in COMPANIONS.md) |
| **Mark**: a moment the soul itself finds remarkable; many steps at once plus a lasting ease | achievement: a one-time block of steps + a small permanent % bonus |
| **Dulling**: the soul learns from strain and novelty, not rote | repeat decay, challenge multiplier |
| **Fullness**: a soul with many steps etches new ones slowly | mastery tax |
| Children's bodies set hard limits, and grow a little each year (more on paths you practised) | `age` gate + yearly maturation |
| You can't declare a path; it opens only on the steps it rests on | unlock gates |
| Talent eases a path, never frees it | talent bonus, capped |

### Paths

**Childhood paths** (new, small numbers, bodily thresholds wait for birthdays):

| Path | Difficulty | What it is | Thresholds |
|---|---|---|---|
| **Walking** (`footing`) | worn | Crawling, then walking. Climbing and Running are skills of their own | Tier III needs age 5, V age 8, VII age 12 |
| **Letters** | worn | Listening, speaking, reading. An Unmoored child knows what a language *is*, but not this one. | III needs the Mark *A Whole Sentence*, IV Sister Ilse's witness, VI age 10 |
| **Breath** | uncommon | Stillness, the first feel of the Wellspring. The Lampfaith teaches a child's well opens at seven. | III needs age 7, V age 10 |
| **The Bell** | worn | The Fenwick trade: clockwork, sun-lines, ringing the hours true. Opens at age 5. | III needs your father's witness, VI age 12 |
| **The Lamp** | uncommon | Shrine service under Sister Ilse, chalking the boundary stones. Firms the Anchor (Spirit). Opens at age 7. The road to Wards that runs through nothing forbidden. | III needs Ilse's witness, VI age 12 |

**Academy paths** (as in the engine, now resting on childhood ones):

Balance, Arithmetic, Observation, Herbalism and Footwork have dedicated childhood drills. Archery, Spearwork and Knifework have their own prerequisites, drills and progression. Swordsmanship measures sword technique. Other weapon styles can be introduced as separate disciplines. At twelve, Observation VIII and Herbalism VIII can open Fieldcraft. From thirteen, Balance VIII, Footwork VIII and Swordsmanship V can open Vanguard. The Tally also records everyday practice such as brewing tea or weaving on demand.

| Path | Difficulty | Opens when | Tradition |
|---|---|---|---|
| **Swordsmanship** | worn | Walking 5 and age 10. VI needs the midterm practical and Body 25; VIII needs *Iron Routine* and Instructor Varen | Arvennish knightly forms, hardened in the March |
| **Aether Shaping** | uncommon | Breath 5 and Letters 5. VI needs the midterm and Mana 25; VIII needs *First Light* and Mind 40 | Shaping stable aether patterns, reconstructed from Sarethi fragments; spells are learned separately |
| **Wards** | rare, advanced (5 tiers) | Aether Shaping V and Spirit 25; III needs Ilse | Kept by the Order of the Lamp: boundary stones, bell-wards, shields |
| **Hourglass** | legendary, elite (3 tiers) | Swordsmanship VIII, Aether Shaping VIII, *Dual Foundations*, age 15, and Master Dask's approval, which he gives only to someone who told him the truth about what they are | Time-working. Heresy without a Lampfaith licence. |

A few families carry inherited Paths. The Aubrecht lineage is associated with endurance, and the Saltash lineage with unusually deep Wellsprings. Even within one house, children vary in aptitude and inheritance. Specific Path and core details are private. Further lineage growth requires rare preparations.

At twelve, a soul can choose a Class shaped by its existing Paths. Marchguards, spellwrights, lampkeepers, clockwrights, heathscouts and clerks are the first available professions. Each Class has its own place in the Tally alongside the ten active Paths.

**Marks** so far: *First Steps, Again*; *A Whole Sentence*; *The Count Holds*; *Dawn Habit*; *Keeper's Hands*; *First Light*; *Iron Routine*; *Dual Foundations*.

### The Unmoored

A soul that died in another world and was born again here. The Unmoored:

- keep fragments or all of a past life;
- bring adult memories and understanding to their own Tally once it becomes readable at four;
- lean toward the Hourglass, which can only open at Thornwall under Master Dask;
- have a weak Anchor (low starting Spirit), which matters near the Hollow;
- show a faint **second line** when a glass examines their soul resonance, like an echo.

What people believe: to most, the Unmoored are a sermon and a folk tale. The **Lampfaith** says they slipped between the bells. The **Quiet Choir** says they caused the Sundering and must be kept silent. The **Last Court** says one of them is the key that would finish the working.

### Reputation and qualifications

Thornwall grades performance in each chosen subject. Martial instructors observe technique and adaptability, aether instructors assess controlled spell patterns and accuracy, and scholarly courses use written and oral tests. Professional licenses and achievements carry public standing. A person's Path tiers, Classes, attributes and Skills remain private.

Renowned figures include **Archmage Selwyn Orrance** (Crown Mage), **Grandmaster Brannoc Hale** (Lord Marshal of the Marchwardens and swordsman), **the Weeping Abbess** (who sealed the Grey Winter breach), and **Provost Kest** (Thornwall's renowned freecaster).


## 6. Factions

Each faction has Force / Cunning / Wealth (1–8), one goal, values that weight how it reacts to what the player does, and a starting standing (COMPANIONS.md §3.8).

| Faction | F/C/W | Goal | Notes |
|---|---|---|---|
| **The Crown** | 6/4/5 | Fill Thornwall and the Marchwardens with merit commoners before the old king dies | Lord Examiner Halvard Thale runs the merit trials |
| **House Aubrecht** | 5/3/4 | Win back the March's old rights; keep commoners out of officer ranks | Overlords of Lowbell. Silver hound on red. *Secretly drowning in debt to House Saltash.* |
| **House Castellane** | 3/6/6 | Become the Crown's indispensable mages | Several faculty are Castellane cousins |
| **The Lampfaith** | 3/5/6 | Keep every bell rung and every soul counted | Order of the Lamp: shrines, wards, healing, the Spring Census. Starts slightly friendly. |
| **The Quiet Choir** | 4/7/3 | Find every Unmoored soul and take it to the cloister | Looks like a contemplative order. *Its Listeners hear Unmoored echoes; those it takes are never seen again.* |
| **The Marchwardens** | 5/3/1 | Hold the Hollow's edge with too few soldiers | Commoner-heavy, beloved in the March. Your mother served. Starts friendly. |
| **Tessaline Counting Houses** | 2/6/8 | Open a trade road along the Hollow's coast | Led by House Saltash |
| **Moot of Kaer Vael** | 5/3/3 | Keep the Holds free of League debt and Arvennish priests | |
| **Thornwall Faculty** | 4/4/4 | Keep the academy neutral, solvent and open | Hates cheating (−3) |
| **The Last Court of Sareth** *(hidden)* | 3/8/4 | Use an Unmoored soul to finish the Sundering's working, with themselves on the throne | Descendants of the sorcerer-kings' household, some of them respectable. Their relic is a stopped Sarethi bell. |

## 7. History

| Year AR | Event |
|---|---|
| 0 | The Long Dusk ends. The Great Bell of Sollen is hung. |
| 312 | Sarethi kings record the first stable aether patterns; Sareth becomes an empire of mages. |
| 861 | Arvenne breaks free under the first King Aldemar. |
| 880 | **The Sundering.** The sorcerer-kings try to hold the hour. Sareth becomes the Hollow overnight; the northern bells keep their lands in time. *(Secret: the working needed a soul from outside time as its keystone, and the one they bound slipped free.)* |
| 902 | The Quiet Choir is founded "to sing the night hours". |
| 954 | The Tessaline League Charter. |
| 1121–1129 | **The Lakeside War** over Lake Thorne. Thornwall is besieged three times. |
| 1130 | **The Thornwall Concord**: each nation sends heirs to live at Thornwall. A hostage-school at first. |
| 1152 | Thornwall becomes an academy of arms and arts, open to any child who passes and can pay. |
| 1172 | **The Writ of Merit.** |
| 1178 | **The Grey Winter.** Hollowkin reach Lowbell's stones; the Weeping Abbess seals the breach; Hesper Fenwick is wounded. |
| 1184 | *The player is born in Lowbell on the Long Night. Old Tamar falls silent mid-stroke for one breath. Only the bell-keeper notices.* |
| 1187 | Lowbell's boundary stones flicker for the first time in living memory. |
| **1188** | **The opening.** The player is four. |

Planned future (happens unless the player changes it): the king falls ill (1191); a Choir Listener tours the March census (1196); March merit trial at fourteen (1198); Thornwall entrance at fifteen (1199); graduation at eighteen (1202).

## 8. Fronts (what moves while you're growing up)

Dungeon World fronts, ticked weekly by the engine (DESIGN.md §4).

- **The Unclosed Hour** (campaign). The Last Court, the Hollow's creep and the Quiet Choir, all converging on the same kind of soul. The Choir listens at the census. The Court can trace the Fenwicks only if the dated page enters the register. **The empty shelf** tracks the theft of Thornwall’s Sarethi fragments independently. *Will anyone learn what you are before you choose to tell them?*
- **The Dimming Stones** (childhood adventure). Lowbell's wards are failing one stone at a time, and something on the moor is testing the fence. *Does the child's presence have anything to do with it?*
- **The Writ of Merit** (campaign). The houses and the banks against the Crown's merit students. *Will a commoner from Lowbell be allowed to sit the entrance trial at all?*

A portent with a `public` line becomes village news two days after it happens (a letter, once you're at Thornwall). The rest stay hidden.

### What the narrator is given

Each turn `packages/dm/src/setting.ts` sends the narrator the text of the player's current place and the areas around it, any festival within a week, and up to four public facts matching what the player said. It reads only public canon: `text` on places, `known_by: public` history whose year has come, factions' `public` lines, nations, the calendar, and magic concepts that have `topics`. `private`, `method`, `secret` and hidden factions are never sent, and sentences naming someone the player hasn't met are dropped. Add `topics` to an entry to give it more words that bring it up.

## 9. People

Full sheets, in the COMPANIONS.md format (hook, traits, voice, facets, values, wants, needs, fears, boundaries, likes, secrets, ties, arc beats), are in [`content/world/npcs/`](../../content/world/npcs/). Each companion candidate also has a short **childhood** note, because you can meet most of them as children.

### Family (Lowbell)

- **Hesper Fenwick**, your mother. Retired Marchwarden scout, herb-grower and midwife, a bad leg from the Grey Winter. Watchful, warm, overprotective. Calls you "Pudding", the name Bryn gave you that the whole house uses. *Wants* her children alive and away from soldiering.
- **Oswin Fenwick**, your father. Bell-keeper and clockwright, gentle, devout, absent-minded. *Secret:* he heard Old Tamar stop on the night you were born, logged it, then cut the page out. Witness for the Path of the Bell.
- **Bryn Fenwick**, your sister, ten. Loud, bossy, fearless, born in the Grey Winter. Wants to be a Marchwarden whatever Mother says. Calls you "pudding" until you make her stop.

### Lowbell

- **Sister Ilse Varrow**, Lamp sister. Kind, exacting, curious, keeps her own counsel. Teaches letters on Lampday, renews the stones. At your first Census she will see a second line in your soul resonance. *Later a Wards instructor at Thornwall.* Witness for Letters and Wards; won't teach wards to a child who lied to her.
- **Maud Tenney**, landlady of the Crossed Keys. Sworn relief keeper. Ordinary gossip travels in two days. Tower business stays in the tower.
- **Sergeant Ada Pike** (Wardens' post) and **Steward Corwin** (Aubrecht's rent collector), minor.

### Companion candidates (your age-mates)

All born 1183–1185, so they enter Thornwall around the same time as you. **Relationships are platonic through childhood and the academy** (Thornwall runs ages 15–17): friendship, rivalry, family. Romance is a hard engine gate (`romanceAllowed`: player and NPC both 18+, fails closed on unknown ages, content can't lower it), so it can only begin after graduation, only with those marked romanceable, and only through the earned stages in COMPANIONS.md. Multiple adult romances can develop when every companion involved agrees to a nonexclusive arrangement. Friendships and rivalries have their own arcs.

| | Who | Hook | First meeting |
|---|---|---|---|
| **Tamsin Reed** (b. 1183) | Miller's daughter; later a Swordsmanship scholarship student | A commoner who can't afford to fail, and won't pretend otherwise | Next door. Challenges you to a race at five, cheats, admits it. |
| **Corisande Aubrecht** (b. 1184) | The count's daughter; later the face of the old houses at Thornwall | Raised to outdo her brothers and reminded daily that she doesn't | Age four: the count's retinue stops in Lowbell and she gets stuck in the millpond. |
| **Imogen Saltash** (b. 1185) | Youngest of the Saltash bank; later a Aether Shaping prodigy | A bored genius looking for something she can't price | At eight if you go to the fair, otherwise at Thornwall. |
| **Rhodri Iskarsson** (b. 1184) | Son of a Kaer Vael hold-chief, fostered with the Marchwardens | A cheerful mountain giant who laughs at everything except oaths, and who is, under the treaty, a hostage | Fostered at nine. Bryn brings him to Lowbell for Harvest Home at ten. |
| **Aveline Marsh** (b. 1183) | Foundling raised by the Quiet Choir, a Listener in training | Trained since infancy to hear souls like yours, and sent to find them | Age twelve, the Choir's census at Harrowgate. She stops dead beside you, then walks on. *She doesn't report you, and doesn't know why.* |

Additional classmates represent the wider curriculum.

| Classmate | Focus | Independent goal |
|---|---|---|
| Maren Wick | Craft and clockwork | Affordable public works for villages |
| Elsbeth Renn | Scholarship and translation | Publish an accurate border-treaty history |
| Finn Torran | Spearwork and surveying | Protect grazing routes from dangerous roads |
| Vera Mallin | Herbs and wards | Establish a fair-priced frontier dispensary |

Master Iria Holt teaches practical craft and champions safe workshops. Crown Auditor Cassian Mere investigates admissions and sponsorship irregularities. These six bring the canonical roster to 19 fully tracked characters and eight named supporting figures. All have original goals and ties, and the tracked characters gain Paths and develop independently.

The cast is built around conflicts that exist before you arrive (COMPANIONS.md §1): Tamsin's family owes Aubrecht rent; Aubrecht owes Saltash; Imogen knows, and Corisande knows she knows; Rhodri is collateral for his father's debt; Aveline's whole life is the hunt you're the target of.

### Thornwall

- **Instructor Aldric Varen** teaches Swordsmanship. Your mother's old sergeant; visits Lowbell each Frosttide. Thinks talent is cheap and showing up is everything. Never witnesses a threshold for a show-off.
- **Provost Aurelian Kest**: Renowned freecaster, charming, evasive, keeping the school neutral. *Has quietly protected two Unmoored students before.*
- **Master Oriel Dask**: one of four people licensed to study the Hourglass. Reclusive, going blind, looking for one student who won't repeat Sareth. Witnesses the Hourglass only for someone who has told him the truth about what they are.

## 10. Open questions for Robert

- **Names and feel.** Are "the Bellreach", "Thornwall" and "Lowbell" the right flavour? Easy to rename now; harder once the narrator has used them.
- ~~The original Circles progression.~~ Aether Shaping measures pattern mastery. Individual spells and weapon Paths develop separately.
- **How much of the hunt.** The Quiet Choir and the Last Court give the childhood real danger. Should discovery be able to end a run (taken to the cloister), or only make life harder?
- ~~Academy age.~~ Decided: enrol at 15 for three years, graduate at 18; relationships stay platonic until then. That's still 11 in-game years of childhood, so the engine needs a season-long time-skip before it's playable (see OPENING.md).
