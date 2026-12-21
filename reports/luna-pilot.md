# Luna playtest · The two banks

On December 21, 2026, GPT-6 Luna played Wren and ran the DM in separate contexts. Both runs used the Codex CLI, ruleset 10 and seed 7. The inventor began at a checkpoint reached by resting and attending earlier events. This is a focused regression study. No external model graded the transcript.

## What the player was trying to do

Protect travellers, get Vera’s fever medicine across and secure a bridge. In the private debrief the player said they would continue, but found the repeated attempts to obtain signatures frustrating.

| Turn | Player request | What happened |
|---|---|---|
| 1 | Have the keepers witness the gap in the hoofprints and prepare the medicine. | The parser picked `compare_clocks`. The engine accepted the clock evidence. The narrator introduced another unsigned finding. |
| 2 | Get both keepers to sign the finding. | The request became a free action. The narrator repeated the apparent requirement. |
| 3 | Close the ford using a rope barrier and bring Maren the signed clock record. | The parser picked `rig_line`, which prepares a cargo crossing. The ford stayed open. |

The original automated checks reported no issues. Both the incorrect move and the repeated question were legal engine inputs. Comparing the player's words with the resulting state exposed the mismatch.

## Changes and retest

The DM now distinguishes a final decision from the method used to carry it out. The scene clarifies what the signed record proves, and the rope move describes its purpose. The harness now checks for an ignored explicit closure and language suggesting another signature is required.

I replayed turn 3 using the original utterance and a matching mechanical state after the clock comparison. Luna selected `close_ford`, the decision cleared, and the narration acknowledged sufficient evidence for a bridge. The bridge was not built. The medicine remained undelivered. This was one successful replay without the earlier conversational history. It does not establish that all variations work. The first turn's substitution of clock evidence for tracks remains worth retesting.

| Run | Calls | Input tokens | Cached subset | Output tokens |
|---|---:|---:|---:|---:|
| Three autonomous turns | 14 | 190,795 | 11,904 | 1,623 |
| One fixed regression turn | 5 | 67,520 | 11,648 | 486 |

The high input count includes Codex instructions on every fresh call. Avoid extrapolating API pricing from these CLI totals. Before running a full campaign, measure the same small scenario with the intended provider. See the [playtest guide](../packages/playtest/README.md).

## Full conversation regression

I added a witnessed hoofprint survey as an independent source of evidence and replayed the three original player utterances against GPT-6 Luna, in order, starting at the same seed 7 river checkpoint. This time the DM saw the preceding dialogue.

1. Finn signed the survey before both keepers. The engine recorded `survey_tracks` and left one action. Maren had sufficient evidence.
2. The repeated request cost no action. No extra signature was required.
3. The player referred to the original timeline’s signed clock record. Luna correctly distinguished the existing track survey from the absent document. The engine recorded `close_ford` and concluded the encounter. Vera’s cart remained delayed.

The scripted test used 9 live calls, 126,984 input tokens (23,424 cached) and 921 output tokens. That is 33% less input than the autonomous pilot because the player actions were fixed and the final summary and feedback were omitted. It does not demonstrate a reduction in the cost of a fresh autonomous turn.

I verified the run locally using `npm run playtest -- --verify 2026-12-21T17-19-50-885Z`. All nine recorded responses matched their requests and reproduced the same turns and state without contacting a model. The raw run directory stays local. On another checkout, run `npm run playtest -- --scenario ford-replay --max-calls 12` to record a fresh sample.

For routine checks, run the offline suite first. Use a scripted Luna replay after changing the prompts or encounter, then run fresh autonomous players to look for unanticipated behaviour. This is one successful live replay, not an estimate of the error rate.
