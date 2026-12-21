# DM integration

Use Node 22.13+ and a TypeScript host. Set the Anthropic API key in the host environment. Keep one live Chat per campaign branch and persist the returned engine state separately from the memory database.

```ts
import Anthropic from "@anthropic-ai/sdk";
import { loadWorld } from "@airpg/engine/load";
import { newGameFromWorld } from "@airpg/engine";
import { Chat, Memory, claude } from "@airpg/dm";

const game = loadWorld("content/world");
const model = claude(new Anthropic(), {
  narrator: process.env.NARRATOR_MODEL!,
  small: process.env.SMALL_MODEL!,
});
const memory = new Memory("memories.sqlite");
await memory.recover(model);
const chat = new Chat(game, newGameFromWorld(game, { seed: 11 }), model, memory,
  { campaign: "lowbell", branch: "main", session: "morning-one" });
const reply = await chat.turn("I spend the morning brewing tea.", chat.state.revision);
console.log(reply.header, reply.prose, reply.library);
await chat.close();
```

Use a fresh session ID for each session. Closing triggers consolidation. Recover interrupted jobs on startup. Memory is advisory. Never use a summary to reconstruct a save. The reply's classTally field contains the private Class record and currently offered choices. Choose a Class explicitly with a command such as `/class class_marchguard`. The private attributeTally and magicTally fields show earned offers and learned spell patterns. Accept a named offer or use `/attribute channelcraft`. The economyTally and magicTally fields show the player's actual balances, available tasks, inventory, ritual recipes, affinity slot limit and spell costs. The relationships and factions fields show changes from the preceding turn. Adult companions can agree to a nonexclusive arrangement through the discuss_partners visit action. The status reveals their recorded agreement and which partners have been disclosed. Chat.sessionStatus gives a read-only comparison with the start of the session. NPC Tally details stay in the host's private engine state. Bellreach version 7 requires a fresh game or an explicit migration from earlier versions.

Show the full library outside the model prompt. Use `/drop everyday_brewing` to confirm a drop. A natural language request to drop returns an error describing the permanent step loss. Only unfinished dormant Paths can be reactivated. At ten active Paths, discoveries enter the library dormant with zero steps. Show the unlock and let the player choose when to make room and reactivate it.

The adapter is covered with injected model responses. Provider credentials and live model compatibility need a deployment smoke test. Retrieval currently uses recent turns, recap and text matches. Private NPC dream journals, semantic search and the automatic canon quiz remain future work.
