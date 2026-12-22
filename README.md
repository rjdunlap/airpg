# airpg

A chat-based magic-academy RPG with an AI dungeon master that has to follow the rules. A deterministic engine owns stats, path XP, time and unlocks; the AI only narrates what the engine decided. Progress comes from training and achievements, and harder paths take much more work.

- **Design**: [docs/DESIGN.md](docs/DESIGN.md)
- **Worlds**: a new game starts in Stairhead, an over-the-top comedy ([docs/world/STAIRHEAD.md](docs/world/STAIRHEAD.md)). The Bellreach is still there: pick it on the setup screen, or set `AIRPG_WORLD=bellreach` in the terminal. A saved game keeps its own world.
- **Bellreach world bible**: [docs/world/WORLD.md](docs/world/WORLD.md) (data in [content/world/](content/world/)), opening: [docs/world/OPENING.md](docs/world/OPENING.md)
- **Research report**: [reports/AI DM academy RPG design.md](reports/AI%20DM%20academy%20RPG%20design.md)
- **Research notes**: [research_notes/](research_notes/)

## AI playtesting

Run a short [GPT-6 Luna simulation](packages/playtest/README.md) or read the [river crossing pilot](reports/luna-pilot.md).

## Run the engine tests

```sh
npm install
npm test
```

Use Node 22.13+ for the built-in SQLite memory store. See the [DM integration guide](packages/dm/README.md).

## Play your own campaign

Install dependencies with `npm install`, use Node 22.13 or newer, and sign in to the Codex CLI. Then run:

```sh
npm run game
```

Type what you want to do, `/status` to see your status, and `/quit` to finish the session. A new campaign asks for your name and how the story should refer to you. A family name you give (for example "Wren Ashby") becomes your whole family's surname. Set `AIRPG_NAME` and `AIRPG_PRONOUNS` to skip the questions. Each completed turn saves the game state and narrative scene together in `.airpg/campaign.sqlite`. The folder is ignored by Git. Back up the database to preserve your campaign; `AIRPG_DIR` chooses another campaign folder.

Run the same command to resume. Set `AIRPG_MODEL` to select a different Codex model and, optionally, `AIRPG_SMALL_MODEL` for parsing and memory tasks. To use the OpenAI Responses API instead, set `AIRPG_PROVIDER=api`, `OPENAI_API_KEY`, and the model names; API use is billed separately. Models must support the structured output used by the game. The model sees relevant campaign text, so choose a provider appropriate for your story.

On `/quit`, the game consolidates the session into narrative recall. Interrupted consolidation is retried on startup. The authoritative state and individual scenes are saved per turn even if the process stops unexpectedly; recent scenes remain available on resume. Saves are bound to the world ruleset version and may require a migration after content changes.

## Play on your phone

Connect your Android phone and Mac to the same trusted Wi-Fi. On the Mac, run:

```sh
npm run game:web
```

Open the link printed in the terminal on your phone, including the part after `#`. Keep the Mac awake and that terminal running. The link contains a private access key; anyone on the network with it can play this campaign. A fresh key is generated each time the server starts. The connection uses unencrypted local HTTP, so use a trusted network and don't expose this port to the internet. If the phone cannot connect, check that both devices are on the same network and that the Mac firewall permits Node to accept connections.

Your phone is the screen and keyboard; the Mac runs the game and Codex CLI. This does not yet run a model on the phone. The browser and terminal use the same `.airpg/campaign.sqlite` save (or the directory set by `AIRPG_DIR`); don't run both against the same campaign simultaneously. Every turn is saved. **Skip ahead** is optional: choose how long and what to train first. Tap **Finish for today** before stopping the server for a longer-term recap. You can resume in the browser after starting it again. The `AIRPG_MODEL`, `AIRPG_SMALL_MODEL`, `AIRPG_PROVIDER` and API settings above also apply here. Set `AIRPG_PORT` to use a different port.

To use your signed-in Claude Code subscription for the game master instead of Codex, start the phone server with:

```sh
AIRPG_PROVIDER=claude npm run game:web
```

Claude Sonnet is the default; set `AIRPG_MODEL` or `AIRPG_SMALL_MODEL` to a Claude Code model alias or ID to change it. This sends game instructions, relevant campaign state, and narrative history to Anthropic. The same local campaign is used when switching providers. Sign in with `claude` on the Mac first. Each model request uses a fresh Claude Code session with tools disabled.

Adult intimate scenes (a date between characters who have both lived 18 full years and already dating or partners, gated by the engine) can go to a different provider. Set `AIRPG_ADULT_PROVIDER=codex` (and optionally `AIRPG_ADULT_MODEL`) to send just those narration and check requests to Codex, where they may be written explicitly; everything else stays on `AIRPG_PROVIDER`. Without it, those scenes fade to black:

```
AIRPG_PROVIDER=claude AIRPG_ADULT_PROVIDER=codex npm run game:web
```
