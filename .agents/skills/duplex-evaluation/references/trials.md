# Trial protocol

## Choose the right contrast

| Hypothesis | Matched pair or design | Primary observable |
| --- | --- | --- |
| Screen access saves explanation | Ordinary voice and spoken numbers vs same voice with screen | Time and effort to a verified correct decision |
| Camera improves conversational timing | Screen vs screen plus camera, both voice only | Premature interruptions and recovery after the same deliberate pause |
| Seeing a face helps | Same inputs and voice with vs without avatar | Preselected task result and additional latency |
| A short introduction captures most of the benefit | Same total time and inputs, compare voice only, a fixed Anam opening and full-session Anam | Verified task outcome, observed switch time, premature exits and billed cost per completion |
| Directed movement matters | Same portrait and exact PCM, default vs Match speech | Blind transition recognition and wrong-way reactions |
| Local listening cues help | Same camera-on GPT avatar call, gesture control off vs on | Visible appropriate listening responses and false cues |
| Photorealism matters | Compare equally expressive stylized and realistic returns | Transfer, preference or payment at matched timing. A stylized control needs additional material. |
| Full experience competes | Native Nuplex vs the assembled system | Same task and rubric. Several components differ. |

A useful diagnostic in v6 is a 2 × 2 trial with **screen always on**. A is voice with screen, B adds camera to A, C adds a face to A, D has both inputs and the face. The face contrast is C−A or D−B, camera is B−A or D−C, interaction is (D−B)−(C−A). Add ordinary voice with no visuals as a separate fifth condition. Keep gesture direction off for the initial factorial test so D does not silently introduce a third intervention. Test it in another pair. The dual canvas can change dashboard legibility.

Use the four practice sets with fresh calls. Rotate set assignment independently from order. One balanced order scheme is A B D C, B C A D, C D B A, D A C B. Ask for the best ad, silently switch weeks and ask again. Some decisions hold. Log the set and actual conditions privately. Every participant seeing A first or the easiest dataset only in D can invalidate the comparison. Keep the pre-check trust rating unchanged after revealing the answer.

## Scorecard contract

`src/app.js` exports `{version:6, units, results}` with newest results first. Preserve the file privately before a reload. The table compares up to six recent GPT desk runs. The full export can include other modes and manually entered Emma ratings. The analyzer handles one file at a time because repeated exports of a tab can overlap.

- `startup` covers permissions plus readiness and uses different provider endpoints. `seconds` is connected time. A failed start may have no row.
- `limit` is the total ceiling, `anamLimit` the optional shorter video allocation and `voiceFrom` the observed time that direct GPT playback took over. These three values use **seconds**, even when the export’s units label omits the last two. Missing `voiceFrom` means no switch was recorded. Zero is a recorded switch within the first half-second.
- `gap` is the per-call median of positive gaps from `GapMeter`. Mic RMS must exceed .022 over at least 140 ms, with 100 ms of quiet and no active answer when the candidate is set. Output threshold is .011. Only eligible 100–5,000 ms gaps count. `samples` is their count. Overlaps need explicit annotation. A missing gap is not zero.
- `delay` uses audio energy correlation between input to the renderer and its audible return. `AudioLab` observes approximately every 20 ms. `matchDelay` needs at least 250 samples and discards weak, edge, silent or ambiguous peaks. A tab scheduling pause can invalidate a window. This cannot measure lip skew. The buffered Sync path skips the estimate.
- Video dimensions, presented fps and dropped frames reflect delivery. `cues.requests` and failures represent requested control, with separate camera and utterance clocks. `vision.seconds.both` indicates actual shared duration. A momentary overlap deserves different interpretation from a full trial.
- Rate Voice, Interruptions, Lip sync, Eyes & brows, Cheeks & head, Meaning, Timing, Listening, Uses view, Waits for you, Usefulness, Engagement and Trust where applicable. Unavailable criteria stay missing. Verification is a separate manual task label for the desk preset. High trust on an incorrect answer indicates a risk even when satisfaction rises.
- The analyzer reports medians of observed **call-level** values and counts, never raw text. It cannot verify custom voices, unique prompts, identical portraits, task order, test-take equality, skill transfer or independent participants. Grouping by gesture setting reflects the run configuration. The operator can change the toggle mid-call. Small aggregates can still be sensitive.

### Interpreting the local summary

The [summary script](../scripts/summarize.mjs) groups selected durations in `condition.limitSeconds` and `condition.anamLimitSeconds`. Missing or unrecognized durations become `null`. Each group reports `voiceFromSeconds` with a count and a median. For example, the following rows all have a 600-second ceiling.

| Planned Anam segment | Observed switch | Output group | Interpretation |
| --- | --- | --- | --- |
| Whole call | Absent | `anam` | The avatar was the only output path. The call could still have ended early. |
| 180 seconds | Absent | `anam` with a 180-second allocation | The caller may have ended first. This group remains separate from whole-call Anam. |
| 180 seconds | 140 seconds | `anam-to-voice` | The switch occurred early. Check provider or network interruption. |
| 180 seconds | 180 seconds | `anam-to-voice` | The switch matched the plan. These two switched examples have a median of 160 seconds. |

The reply gap on a switched call combines both playback paths. The cue log and renderer delay describe the avatar portion. Splitting results by observed path is diagnostic. Keep original assignments and count early exits when evaluating a randomized experiment. Otherwise a comparison can favor participants who stayed long enough to switch.

## Replay and scoring

Record up to ten seconds of returned media. The latest four captured clips stay in tab memory. The returned stream excludes an extra microphone track and shared camera/display tracks. A mirrored voice or reply can still contain personal information. Reuse voice copies available pre-render GPT or Gemini audio into a separate take, up to 250 frames. The window can lead the recorded video by the renderer delay. Manual Emma and native Nuplex have no corresponding external source take. Save a clip separately only when authorized.

At normal speed, score closure and interruption. Muted, have a blinded reviewer mark the visual transition. With sound, check meaning and timing. For a measured offset use frame timestamps and paired audio landmarks from the same recording, then repeat at the beginning and end to distinguish constant offset from drift. Include frame resolution in the uncertainty.

## Interpreting a decision

A proposed original engineering screen used 20 scenarios × three complete systems × two network conditions × two minutes = 240 connected minutes before retries. Example gates were at least 90% correct handling for both backchannels and corrections, median extra reply delay below 300 ms and p95 absolute A/V skew below 100 ms. These were design targets, never reported measurements. Native and modular modes should share the same task but differ in voices. Use separately annotated media for skew and enough repetitions for tails.

For a real product, keep natural latency in the buying test. A delay-matched or recorded control helps isolate mechanism. Include a neutral idle face and equally expressive stylized face when testing realism. If screen plus voice solves the task, count that as a successful discovery. For skill transfer, randomize learners, assess a fresh interaction with a different human later and blind the scorer to training arm. Predefine a stopping rule for serious errors or increased confident mistakes.
