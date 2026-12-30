# Speech and listening direction

## Build a falsifiable take

Use the six-second phrase recorder, headphones and one portrait with a neutral starting pose. Keep the waveform, partner voice, provider model, intensity and viewing conditions fixed. Randomize the order of the two returns where possible. A reviewer should see only the return video.

| Test | Spoken example | Observable event |
| --- | --- | --- |
| Concern → relief | “I’m sorry those hurt.” Pause. “Good news, you can return them!” | Smile recedes during concern, cheeks and eyes brighten with relief, then settle |
| Curiosity → warmth | “Is it a gift?” Pause. “Oh, that’s so thoughtful.” | Question invites a mild brow change, then a small coordinated smile |
| Lip closure | “Maybe Bob picked a pair of blue headphones.” Repeat. | Check M, B and P closures without scripted expressions |

`phraseTiming` computes RMS in 20 ms windows, gates at the greater of .006 and 7.5% of the peak, then ranks interior pauses of at least 160 ms with speech on both sides. A midpoint fallback can be wrong. Adjust **Change expression at** to the first sound of the second clause. `phrasePlan` assigns two offsets. It does not predict emotion from loudness.

## Three clocks

| Source | Clock shown in scorecard | What can diverge |
| --- | --- | --- |
| Fixed take | Seconds from the prepared sequence | Renderer prebuffer and delivery jitter |
| Live caption | Seconds within the PCM utterance, with a turn identifier | Caption availability and actual playout differ |
| Camera gesture | Seconds from session readiness | Recognition delay and renderer idle behavior |

A matching log time and playback timestamp can be coincidental. For actual audiovisual skew, compare the visible closure with its corresponding audio in a synchronized recording, using a consistent sign convention and frame-rate uncertainty. The app's audio round trip compares two audio envelopes only.

## Live rule path

`Captions` sends accepted agent deltas to `FaceDirector.transcript`. `phraseCue` uses English and Chinese phrases for concern, relief or happiness, support, curiosity, warmth and surprise. It considers partial boundaries, nearby negation and repeated punctuation. It cannot reliably handle irony, all languages or every partial correction. No additional language model sits on this path.

- Start a new text window when the item changes or the gap exceeds 1.5 s. Keep 110 trailing characters. Reject timestamps more than 450 ms behind the prior stamp.
- Hold a pre-audio intent for less than 800 ms. Suppress an immediate trailing update within 200 ms of completing a turn. Deduplicate a repeated tag within a turn and rate-limit different tags to 720 ms apart.
- Cancel pending direction on interruption and block stale events briefly for 250 ms. Keep any REST calls asynchronous. Store at most 200 requests. A failed control can increment an error counter without interrupting the voice.
- A camera suggestion maps smile movement to warm, brows to curious and a nod to supportive. Only allow an enabled, compatible, listening GPT session. Suppress while talking, within 950 ms of text or speech end, within 450 ms of returned playback or within 2.3 s of a prior visual reaction. Reset the listener state after 2.6 s where supported.

## Provider translation

**Anam.** Optional style prompts distinguish speaking from idle listening. Expressivity maps subtle, natural and strong to 0.40, 0.58 and 0.76. `sendDataMessage` sends `message_type:"director_note_cue"` with `cue:{tag}`. Prepared takes use `at_seconds` within the sequence. Live and listening requests use `in_seconds:0`. Idle effects can carry into speech.

**Anam to voice.** `Session.switchToVoice` disables the director, clears its port, stops local camera reactions and detaches avatar playback. Captioning and any shared camera or screen can continue. The saved cue log covers the avatar segment. Use `voiceFrom` to mark the switch in seconds from readiness.

**LemonSlice flagship.** When the provider supplies a session ID, `lemon/cue` accepts a known room, an allowed tag and optionally `idle:true`. Studio binds the mapping to the tab and room for `max(240, selected seconds + 60)` seconds. A ten-minute GPT call therefore gets an eleven-minute control window. The Vercel cue cookie also depends on the active LemonSlice credential. Replacing a key or starting another room can invalidate control earlier. This window cannot extend the media session. The server sends `update-agent-prompt` or `update-idle-prompt` with a 2.8 s timeout. Each queue retains the newest pending intent. Playback does not wait.

**CWM-1 and Lite.** Request the natural action engine. Target reliable LiveKit data only to the renderer. `ls.action` maps warm → smile, happy → excited, curious or surprised → raise_eyebrow, concerned → lean_slow, supportive → explain or listen when idle. Release with `clear_action`. `ls.user-state` reports speaking after at least 120 ms above the mic threshold and idle after 360 ms of quiet. Supplied body actions can be broad. Check distracting motion.

LemonSlice take playback advances up to 640 ms ahead in 80 ms blocks, with a 40 ms pump. Both conditions use the same pacing. Simli receives audio without this cue protocol. Nuplex handles its own behavior. Mirror lacks agent captions.

## Grade what a human sees

Use 1 for absent or distracting, 3 for plausible but inconsistent and 5 for natural throughout. Leave unobservable criteria blank. Ask a blinded reviewer for a transition time before revealing the plan. Record false smiles, repeated nods and wrong-way changes. If a cue is logged but the face is flat, verify the control channel with a scripted take before making the language rules more aggressive.
