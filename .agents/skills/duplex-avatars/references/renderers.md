# Renderer contracts and diagnostic checklist

## Audio contract

`src/pcm.js` averages channels and applies a 47-tap low-pass filter before phase-continuous resampling across worklet blocks. At 16,000 mono samples/s and two bytes/sample, one second is 32,000 bytes. A 40 ms frame is 640 samples or 1,280 bytes, signed little-endian. A transferred buffer gets a new backing allocation. `AudioLab` routes analysis through zero gain. Do not play that branch through the speakers.

`SpeechTurns` in `src/avatars.js` uses RMS thresholds .004 for model speech and .014 for Mirror. It keeps the two preceding frames, starts a sequence at onset and ends after eight quiet frames. This preserves 80 ms of onset and adds 320 ms of trailing quiet. A pause can split a sentence. This detector segments **outgoing audio for a renderer**, independently of the model's conversational turn-taking. The director uses bytes divided by 32 for elapsed milliseconds.

During Sync test the prepared PCM must be even-length, 3,200–320,000 bytes. Replay starts after 750 ms of readiness. Anam uses 2,560-byte slices with an explicit plan. LemonSlice has a paced path. Simli uses slices up to 6,000 bytes. Identical source bytes do not imply identical playout.

## Anam

- `POST /api/anam` accepts face UUID, model, face mode, intensity and optional limit. The server calls `POST https://api.anam.ai/v1/auth/session-token` using bearer authentication. `personaConfig` includes `avatarId`, `avatarModel`, `enableAudioPassthrough:true`, `maxSessionLengthSeconds` and optional `directorNotes`. Use the selected GPT video seconds or the GPT call duration. Absent limits default to 180 seconds. Anam can end a call earlier under its plan or credit rules. Select `cara-4.1-express` by default or `cara-4`. Return `sessionToken` as `token`.
- `openAnam` loads `@anam-ai/js-sdk@4.31.0` and calls `createClient(token,{disableInputAudio:true})`. The SDK owns playback. Wait for both `streamToVideoElement` and `SESSION_READY`. Observe the audio and video stream events separately for recording.
- `createAgentAudioInputStream` takes `pcm_s16le` at 16 kHz, one channel. Use `sendAudioChunk` and `endSequence`. On interruption call `interruptPersona` and end the sequence. Release with `stopStreaming`, including late connections.
- `POST /api/anam/avatars` wraps upstream `GET /v1/avatars`. The adapter filters UUIDs, keeps up to 40 entries and restricts thumbnail hosts. `POST /api/anam/new` maps the local portrait to `POST /v1/avatars` with `displayName`, `imageFile` and `imageProcessing=auto`. Gallery read access and creation access are distinct. The starter is Liv.

### Anam video ending before GPT

Use `tests/core.test.mjs` with simulated providers. Check the requested video time in `openAnam` and the resulting `personaConfig.maxSessionLengthSeconds` at the server. The app requests the shorter `anamLimit` when selected, otherwise the GPT call limit. A provider plan can cut either short.

| Event | Expected behavior |
| --- | --- |
| Anam fails during startup | Clean up. Starting in voice-only mode requires a separate choice. |
| Whole call loses Anam | Stop both sessions and release the microphone and views. |
| Shorter segment expires or loses Anam after readiness | If the model track is available and the call deadline is still open, stop forwarding PCM, release the avatar and route the same model stream to `sound`. Keep mute and shared inputs unchanged. |
| Repeated close event | No duplicate playback, avatar allocation or second switch. |

In an authorized live test, listen across the switch for a missing syllable. The renderer may still be playing older audio when the browser exposes the current model track.

## LemonSlice and LiveKit

For GPT sessions the browser includes the selected `limit` as seconds in the multipart start form. The broker validates it up to 1,800 seconds and uses it to size the flagship cue window. The renderer keeps its separate 45-second idle rule. A five-minute join grant is for admission to the room. See [expression timing](../../duplex-expressions/references/performance.md#provider-translation) when video continues but later gestures stop.

1. `POST /api/lemon/room` validates a LiveKit Cloud endpoint and signs a five-minute viewer grant for a randomized room. Connect `livekit-client@2.26.3` first. If joining fails, avoid creating the renderer. Use one project for URL, key and secret. A dedicated project avoids unintended auto-dispatch.
2. `POST /api/lemon/start` takes multipart room, face, model and face mode. Supply the demo, an avatar ID, or an authorized upload. The broker creates a different grant for the `lemonslice` publisher. The viewer subscribes, cannot publish media, and can send data for directed CWM only. Never give the browser the project secret.
3. The server calls `POST https://lemonslice.com/api/liveai/sessions` with `X-API-Key`, transport `websocket-livekit`, LiveKit URL and publisher grant, `audio_sample_rate:16000` and `idle_timeout:45`. Send one of `agent_image_url`, `agent_id` or `agent_image_base64`. New portraits may be reframed. CWM selection and direction change the action settings. Read the secure `websocket_address`.
4. Wait for socket open and both tracks from the expected publisher. Play one MediaStream. Encode PCM bytes as base64 in JSON with `command:"audio"`, `sampleRate:16000` and `encoding:"PCM16"`. Pair 40 ms packets to 80 ms and flush an odd tail before `audio_end`. Stop if the socket is busy beyond 44,000 queued bytes. Use `interrupt` to discard queued speech.
5. On exit send `terminate` where possible, close the socket and disconnect the room. A canceled, already submitted start deliberately waits for the response so a late socket can terminate immediately. A timeout is ambiguous. Inspect provider usage before retrying.

## Simli

- `POST /api/simli` takes `face`, `size`, `sample` and optional `limit`. Server requests `POST https://api.simli.ai/compose/token` and `GET /compose/ice` concurrently with `x-simli-api-key`. Samples use 30 seconds with 20 idle. GPT uses the selected duration up to 600 seconds. Other live requests default to 180 seconds. Live idle time is at most 150 seconds. Size is 768 or 1024. Missing ICE configuration falls back to STUN.
- `Session.simli` opens a session-authenticated WebSocket at `wss://api.simli.ai/compose/webrtc/p2p`. Keep the query private. `enableSFU` is true for the default relay and false for direct mode. Negotiate receive-only audio and video with an offer and answer. Require both tracks and `START`. Prefer a common original stream when available.
- Send continuous binary PCM, including silence. Over 32,000 queued bytes indicates more than one second of backlog. `SKIP` clears queued speech. Close the socket and peer on teardown. There is no timed expression channel in this adapter.
- `POST /api/faces/new` wraps `POST /faces/trinity?face_name=…`. Store the returned face ID privately and check with `POST /api/faces/status`, which wraps `GET /faces/trinity/generation_status?face_id=…`. Pending and processing are normal. Failed, missing or unknown statuses need investigation before another paid request.

## Portrait and playback checks

The UI accepts JPEG, PNG or WebP up to 4 MiB on Vercel or 5 MiB on a private Node server, shorter edge at least 512 pixels. Use a clear, neutral, front-facing portrait of a consenting adult or an original synthetic adult. Confirm upload rights explicitly. Creation names for Simli and Anam use 2–40 ASCII letters, digits, underscores or hyphens. A locally selected LemonSlice portrait travels with each run. IDs are scoped to their provider.

| Symptom | First isolating check |
| --- | --- |
| First consonant missing | Inspect lead frames and readiness before adjusting voice or persona |
| Video only | Confirm returned audio track, autoplay permission and single-player ownership |
| Lip lag varies | Inspect queue depth, frame drops, CPU pressure and relay route |
| Timing stable but poor shapes | Replay the M/P/B test at one resolution, then change renderer |
| Face loads but does not react | Verify direction capability, cue logs and visible playback separately |
| Startup canceled, cost continues | Check late allocation and teardown paths, then provider status |

Original documentation links include [Anam external audio](https://anam.ai/docs/javascript-sdk/examples/custom-tts), [Simli WebRTC](https://docs.simli.com/api-reference/simli-webrtc), [LemonSlice WebSocket](https://lemonslice.com/docs/websocket) and [LiveKit grants](https://docs.livekit.io/frontends/reference/tokens-grants/).
