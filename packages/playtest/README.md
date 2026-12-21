# Bellreach playtests

Run from the repository root with Node 22.13+ and the workspace dependencies installed. The default provider uses a signed-in Codex CLI with structured output, separate ephemeral calls, a temporary working directory and shell execution disabled. It uses your account allowance. To run without any live model calls, use `npm test -w @airpg/playtest`.

```sh
npm run playtest -- --help
npm run playtest -- --scenario river-crossing --profile inventor --turns 3 --max-calls 18
npm run playtest -- --scenario ford-regression --turns 1 --max-calls 7
npm run playtest -- --scenario ford-replay --max-calls 12
npm run playtest -- --verify latest
npm run playtest -- --scenario fair --branch --turns 3
npm run playtest -- --scenario opening --campaign childhood --profile speedrunner --turns 20
```

## Reading a run

Each invocation writes a timestamped directory in `reports/playtests/`. Open `summary.md` first. The folder is ignored by Git because it contains private game state. It includes the exact starting checkpoint, settings, model call timings and token usage, plus one JSONL journal per run. Each journal line contains the player request, parsed action, narrated text, committed events, selected state and warnings. A completed `.run.json` adds the player's private feedback and stop reason. The seed controls the engine's dice. Model replies may differ across runs.

The player sees only a public introduction, recent dialogue, personal notes, clock, own active Paths, available actions and decision labels. The simulation deliberately offers hints. It tests whether actions work when offered, not whether players can discover them without prompting. Private notes, engine flags, NPC secrets and reviewer feedback do not enter the other role’s context. The DM uses `Chat.turn` with real parsing, resolution and checked narration. Every eight turns it closes and reopens the session with consolidated memory. The final session closes before player feedback.

## Experiments

- Choose one of twelve profiles or `--profile all`. `--runs N` repeats each profile on N consecutive seeds beginning at `--seed` (default 7). Counterparts share cloned starting saves. The character is Wren Fenwick with the maker knack throughout.
- Checkpoints use legal rest routines and default attendance up to the requested encounter. They represent a low-training playthrough. Use `--scenario opening` for an organic history. A focused scenario stops on resolution or at the turn cap. `--campaign childhood` continues to enrolment and `--campaign full` to graduation, subject to the cap and stall detection.
- `--branch` gives different first-turn goals at the fair or ford. Check the committed choices in the report, since the player or DM may deviate. Combine with a campaign to compare later consequences. `ford-regression` instead fixes the exact disputed utterance after one clock comparison. It tests parsing and narration, not autonomous action selection.
- Default play uses GPT-6 Luna for both roles. Set `--dm-model` and `--player-model` independently. For the Responses API use `--provider api` with `OPENAI_API_KEY` in the environment. API calls are billed separately. The CLI adds substantial input overhead per call. Measure the provider before scaling up.
- `--max-calls` is a hard request cap across the invocation, not a token or price limit. A normal turn requires four model calls plus occasional retries, session consolidation and feedback. An interrupted run retains the journal. A turn cap of three is the default. A large campaign or all-profile sweep can consume substantial quota.
- Optional `--review latest` or `--review RUN_ID` sends excerpts of the recorded actions, dialogue, parsed intents and introduced flags to the selected reviewer. Only use with a provider and model approved for those transcripts. The default reviewer is Luna. `--review-model` selects another. Each batch scores up to 12 turns, omits unobserved categories from the denominator and checks the cited turn numbers. The weights are agency 20, characters 15, progression 15, consistency 15, pacing 10, creativity 10, consequences 10 and narration 5. Review files are separate from play data.

Automated checks cover time, revisions, resources, stalls, refusals, repeated replies, fallback narration and the specific crossing regression. They cannot establish narrative quality or detect every contradiction. Inspect the transcript before treating a finding as a defect.

## Replay without spending model calls

New runs save a local `.tape.jsonl` of structured responses and request fingerprints. Keep it private alongside the seed and run files. Use `npm run playtest -- --verify latest` or specify a run ID. Verification reruns the production DM pipeline and engine from the saved checkpoint. It never falls back to a model. The role, task, schema, context and instructions must match for each recorded response. The verifier compares turns, events, initial and final snapshots, feedback and stop reason. A changed request invalidates the recording. Make a new live run when testing a changed prompt. Older runs without tapes cannot be verified this way.

For the original river incident, `--scenario ford-replay` sends the three original player actions in order through a live DM. It preserves the conversation between turns, unlike the isolated closure test. It skips player generation, the final memory summary and the player debrief. The last action mentions a clock document that should not exist in the corrected history. Check that the narrator respects the signed track survey and that the engine closes the ford. A replay checks repeatability. Use autonomous runs to test player behaviour.
