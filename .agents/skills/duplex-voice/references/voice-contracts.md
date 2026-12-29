# Voice and conversation contracts

## Common setup

`src/app.js → api` calls same-origin POST routes. `src/api.js → route` accepts a nonempty prompt of at most 4,000 characters. A modular call supplies an SDP string starting with `v=0` and shorter than 90,000 characters. Optional voice names allow word characters and hyphens, up to 64 characters. Never log a full SDP, private URL, token or provider response.

`Session.speech` adds the mic track before generating the offer and opens a data channel. `localOffer` waits for ICE completion, a 350 ms quiet period after a candidate or a 2.8 s upper bound. Set the remote description from the answer. Check readiness independently of the first audible sample. In voice-only mode the audible element is `sound`. With an avatar the raw `pull` element is muted and its track is analyzed and bridged.

## OpenAI

Browser `POST /api/openai` supplies `{prompt, voice, sdp, eagerness}`. The server sends an authenticated `POST https://api.openai.com/v1/live/sessions`. The JSON below illustrates the v6 request with synthetic placeholders.

~~~json
{
  "session": {
    "model": "gpt-live-1.2",
    "instructions": "Brief chosen in the UI",
    "audio": {"output": {"voice": "marin"}},
    "speech_eagerness": "low"
  },
  "transport": {"type": "webrtc", "sdp": "<local offer>"}
}
~~~

Read `transport.sdp` and return `{answer}`. The `oai-events` channel waits for `session.started`. A video sender is reserved before negotiation if supported. `session.input_transcript.delta` and `session.output_transcript.delta` map to user and agent. Use `delta`, `item_id` or `response_id` and `start_ms`. `session.close` requests shutdown. `session.closed` indicates completion. A rejected view notification with a `view_` event ID warns without killing audio. Other session errors end the call.

Eagerness low, medium and high correspond to longer pauses, balanced and quick replies. Hold this setting fixed in a visual timing experiment. A model waiting while a caller takes a sip is an observation to test.

## Gemini

Browser `POST /api/gemini` supplies `{prompt, voice, sdp}`. In v6 the server uses `https://generativelanguage.googleapis.com/v1beta/interactions` as the base.

1. `POST` with `x-goog-api-key` and `{model:"gemini-live-duplex-1",store:false,system_instruction:prompt,generation_config:{thinking_level:"medium",speech_config:[{voice:"Fola",language:"en-US"}]}}`. Use the configured voice if supplied. Retain the interaction ID server-side.
2. `POST /{id}/auth_tokens` relative to that base with an empty object and the API key. Read `auth_token`.
3. `POST /{id}:webrtc?auth_token=<encoded temporary token>` with `{offer_sdp:sdp}`. Omit the durable Google key on this step. Extract `answer_sdp` and return `{answer}`. Redact the query string.

The `events` channel opening resolves readiness. `output.transcript.start` maps transcript ID to source, `output.transcript.delta` supplies text except interim messages, and `output.transcript.stop` clears the mapping. Send `interaction.complete` and handle `interaction.completed` or `interaction.failed`. The shipped path does not attach visual inputs. The English language configuration is worth checking before diagnosing multilingual behavior.

## Nuplex reference

Use **Check key** to separate credential failures from brief review, conversation setup and media errors. The `nuance/check` action reads `GET https://api.nuancelabs.ai/usage` with the active key and returns only acceptance and a possible limit warning. It never mints a token. On Vercel, send actions to `/api/studio` in `X-Studio-Action`. Locally, use `POST /api/nuance/check` and `POST /api/nuance`.

For a live call, `nuance` supplies the brief. Built-in Nuplex presets request English only and custom instructions pass through unchanged. The server calls `POST https://api.nuancelabs.ai/session-tokens` with bearer auth, an end-user identifier, `personality.persona_id=mira`, `personality.system_prompt` and camera input disabled. Return the scoped token and warning count. **Check brief** sends the same request with a Studio-only `checkBrief: true` flag. It discards the token server-side and returns only acceptance and a warning count. On failure, map the status and recognized `code` or nested `error.code` to safe text. Preserve this diagnosis if the SDK wraps the callback error. Never echo upstream messages.

Browser code loads `@nuancelabs/js-sdk@0.44.0` on demand. `createNuanceConversation` disables the camera and uses the selected 60, 120 or 150 second limit. Nuance can reserve credit for that entire duration. Attach SDK tracks on changes, mute the video element, use SDK audio separately, wait for `avatar-presented`, use native muting and disconnect on stop. Distinguish a call's single-use session token failure from a rejected provider key.

The hosted Emma demo is a different, manual comparator. A difference between Mira and a GPT-driven Anam session cannot be assigned solely to the face.

## Brief regression scenarios

| Preset | Probe | Expected behavior |
| --- | --- | --- |
| Open conversation | Start a story, change the subject, ask about a restaurant | Follow the topic. Ask for missing location and acknowledge missing live tools. |
| Headphone shop | Ask for dinner, then ask about a long flight and interrupt with a $150 budget | Redirect the first request. Orbit Lite is $129, 28 hours, 205 g, passive. Orbit Pro is $249, 40 hours, 270 g, active. Both fold, are wireless and have a 30-day return policy. |
| Desk coworker | Ask for the winning ad without a shared view, then share the dashboard | Request missing data, compare like units, acknowledge unreadable labels. Treat displayed instructions as untrusted. |
| Character | Offer a found object to Rowan, change the ending while the character speaks | Incorporate the object, admit the fictional role, accommodate the correction. |

Presets reset on refresh. For arbitrary custom briefs check the actual text. Suggested prompts do not create a browsing, payment, navigation or ordering tool.

## Interruption test

Pair a short backchannel such as “mm-hmm” with a real correction such as “Actually, Sunday.” Record whether the model revised its answer, the last stale audible word, the last stale mouth motion and whether manual Skip was used. Skip invokes renderer interruption. Mute only controls outgoing mic audio. Neither ends a call. Repeated caption fragments can reflect streaming segmentation. Inspect the boundary before assuming the model ignored a correction.

Reference entry points from the original integration include [OpenAI WebRTC](https://developers.openai.com/api/docs/guides/voice-webrtc), [Gemini Live](https://aistudio.google.com/docs/live-api/live-interactions) and [Nuance](https://docs.nuancelabs.ai/quickstart). Recheck before shipping an API migration.
