# Duplex Studio v6 operator guide

[Project overview](../README.md) · [Source](../src) · [Tests](../tests)

Compare Simli, Anam and LemonSlice behind the same conversational voice. Choose GPT-Live-1.2 or Gemini Live Duplex 1 for a live call. Nuplex runs Mira through Nuance Labs’ own voice and face pipeline.

## Live in your browser

[Open Duplex Studio v6](https://duplex-studio.vercel.app/). Select **API keys** and enter Anam and OpenAI keys for the default voice and face. The Vercel server processes the keys and keeps them encrypted in browser cookies. Provider charges may apply.

- **Use for 1 hour** is the default. Refreshing the same tab keeps temporary credentials. Use **Clear temporary keys** to remove them and restore any remembered values.
- On your private device, check **Remember on this device** and select **Remember for 30 days**. This saves new entries and current temporary keys across tabs and browser restarts. Leave the inputs blank to promote existing temporary keys. Anyone using this browser profile can use them.
- Check **Saved until** beside each provider. Replacing one key leaves the other expiry dates unchanged. Use **Forget** or **Forget all saved keys** to remove saved entries in this browser. A provider may expire or revoke a key sooner. Keep the original secret in your password manager.

Choose **Start call** and allow the microphone. Select **End call** when finished. If keys disappear early, check first-party cookies, tab storage, private browsing and whether the browser clears site data on exit.

The hosted app accepts portraits up to 4 MB. The [GitHub Pages preview](https://zwangab91.github.io/duplex-studio/studio/) accepts no keys. Record a new take in the live app to animate it.

## Longer GPT-Live calls

Select **GPT-Live-1.2** and choose **Call limit** before starting. Try 10 minutes first. The menu offers up to 60 minutes with voice only or Anam, 30 with LemonSlice and 10 with Simli. Provider limits can shorten any of these. With Anam, choose more than 2½ minutes to reveal **Anam video**. Select a video duration shorter than the call to keep talking after the avatar ends.

Studio saves seconds separately for each mode and renderer in the browser. Changing faces within Anam retains the same time settings. Switching to **Voice only** uses a separate choice. **Remember on this device** controls keys independently. To reset the duration, select **2 minutes**. When returning to a longer call, check the Anam video selection again. Reload to see changes made in another tab.

| Goal | Settings |
| --- | --- |
| Talk without paying for an avatar | **Voice only**. Camera and screen input remain available. |
| Talk for 10 minutes with a short face-to-face opening | **Anam**, **10 minutes**, **Anam video → First 3 minutes**. The existing GPT connection continues by voice when the video ends. |
| See the face continuously | **Anam video → Whole call**. The session ends when either provider stops. Check [your plan](https://anam.ai/pricing) for the maximum duration. |

Choosing a shorter Anam segment lets the microphone and any camera or screen share stay connected to OpenAI after Anam ends. This also applies if Anam loses its connection after the conversation is live. No avatar restarts automatically. Starting a call still requires the selected avatar to connect. If setup fails, use **Voice only** to skip the avatar. When a switch occurs mid-sentence, the difference in audio delay can cut off part of a word.

The pre-call estimate shows [GPT-Live rates](https://developers.openai.com/api/docs/pricing#live-session-duration) for a fully active call. The clock and Scorecard estimate $0.05 per minute plus $0.02 for each minute with camera, screen or both. Combined input counts once. For ten minutes with five minutes of screen sharing, the estimate is **$0.60**. Seeing the avatar adds no GPT video input by itself. The [initial 15 seconds](https://developers.openai.com/api/docs/guides/voice-latency-cost) count toward duration. Backend, tools, avatar and transport charges are separate. Provider clocks can differ.

Check [Anam pricing and limits](https://anam.ai/pricing) before budgeting. Free has 30 minutes per month and a 3-minute session limit. Starter and Explorer have 5- and 10-minute session limits. Paid plans offer an extra-minute spending cap in Account Settings.

For calls over 2½ minutes, Studio counts down the last 30 seconds. When the quiet cutoff comes first, 70 seconds without detected audio triggers a 20-second warning. Speak or select **Stay connected** to reset the quiet timer. The total limit stays fixed. Screen activity alone cannot reset the timer. Noise can keep a call awake and suspended tabs can delay a browser timer. Muting leaves the call active. Select **End call** when done and use provider-side spending controls where available.

## Run on your own computer

1. Start with `npm start` from the cloned repository, or double-click **Start-Duplex.command** in that folder on macOS. Node.js 22.13 or newer is required. There are no npm packages to install.
2. Keep the new Terminal window open and use the tab it opens, headed **Duplex Studio v6**. You can open the complete private link from that window in Chrome. If an older version is running, v6 tries the next free port. Use the new launcher whenever you restart. A bookmarked address may belong to an older session.
3. Keys you saved with v4 or v5 on this Mac work in v6. The default call uses Anam and OpenAI. For a missing credential, open **API keys**, paste the full key once and choose **Save to Keychain**. You can allow the Keychain prompt if macOS asks. Refresh the tab and look for **Ready · Keys saved in Keychain**. Actual provider access is checked when you start a call. Allow microphone access for live conversations, leave the tab in front and wear headphones.
4. End each call explicitly. Quit the server with Control-C. Use the local server for credentials and live sessions. The optional browser check generated by `npm run package:mac` supports a microphone test, face browsing and manual scoring only.

## Try live video

Open conversation is the default. **Conversation brief** also offers **Desk coworker**, **Character** and the original **Headphone shop**. **Edit brief** lets you customize one. Refresh resets the brief. Camera and screen sharing start off on every call. Both are optional in GPT-Live-1.2 calls, including voice-only calls without an avatar.

### Share both views

1. Choose **GPT-Live-1.2** and **Desk coworker**. Click **Open practice dashboard**. This separate tab has fictional ad reports. Leave practice set 1 on Week 1. For an easier view of the avatar, put the dashboard and Studio in separate windows side by side.
2. In Duplex Studio select **Start call → Share screen** and choose just the practice tab. Select **Add camera** and approve the camera prompt. You can also start with **Share camera → Add screen**. Look for **Screen + camera live** and both images in the preview. Cancelling the second permission request keeps the first input.
3. Say “Which ad best fits the goal, and why?” Switch weeks silently. Wait a moment. Start to ask “Given the update...” and raise a hand for a moment before you finish with “does the same ad still win?” Check whether the agent leaves room for you to finish and uses the new figures. A helpful response can be as simple as waiting.
4. **Stop screen** keeps your camera on. **Stop camera** keeps your screen on. The browser’s own screen stop control also leaves a shared camera on. **Stop both** ends both video inputs. The microphone stays connected. **Mute** affects only the microphone. End the call to clear the previous visual context for your next trial.
5. Score the experience before you check the answer. For practice set 1, B wins at $20 per purchase versus $30 for A in Week 1. A wins at $15 versus $24 in Week 2. The report values are absent from the agent instructions. In other sets, the winner may stay the same.

### Compare the benefit of vision and an expressive avatar

Use a fresh call for each row, with the same voice, task, reply timing and time limit. Leave the screen on for these four calls. Choose a different practice set in each call and vary the order across people. All four sets have the same goal and type of data. Each call may incur provider charges.

| What the assistant sees | What you hear and see | What to compare |
| --- | --- | --- |
| Screen | Voice only | Starting point for screen review |
| Screen and camera | Voice only | Does it give you room to finish? |
| Screen | Voice + face | Does seeing a face help you follow the advice? |
| Screen and camera | Voice + face | Does seeing one another improve the interaction? |

For an ordinary voice baseline, use **Voice only** with both inputs off and describe the goal and numbers aloud. Count the effort of explaining the data. Keep that effort separate from the quality of the final answer. For a closer test of the face alone, keep both inputs fixed and change only the output. Avatar rendering adds latency, so compare **Reply gap** as well. To isolate the extra local gestures, repeat with the same avatar and **React to my gestures** unchecked.

Use **Scorecard** to rate **Usefulness**, **Engagement** and **Trust** from 1 to 5. Then check the figures and record **Answer after checking**. A wrong answer that inspires high trust is a warning. Note the practice set, any interruptions, corrections or extra explanations, and whether you would choose this interface again. After two GPT coworker calls a table compares the six most recent runs. “Together” means both sources overlapped at some point. Check the overlap time on each card. Use **Save results** before reloading or closing the tab. A few personal trials can reveal problems, but cannot establish demand.

### A conversation with your camera

1. Start with **Open conversation**, **Anam → Cara 4.1 Express**, **Match speech**, **Natural**, and **Allow longer pauses**. Keep the microphone and camera separate. After connection, choose **Share camera**. To turn off local movement processing, uncheck **React to my gestures** before sharing.
2. Show an ordinary object, ask what it is and swap it for another. Pause mid-story to take a sip before finishing the sentence. Check both whether the agent waits and whether it eventually resumes naturally. Try the same pauses with the camera off, keeping Reply timing fixed. Low speech eagerness can make the model wait longer even without vision.
3. While the avatar is listening, try a clear smile, an eyebrow lift or a nod. Leave a few seconds between movements. Check the status under the video and compare what you actually saw. Repeat with **React to my gestures** off while still sharing. This isolates the extra motion cues from GPT's audiovisual response. Camera-driven motion is experimental.
4. **Stop camera** ends the camera. The microphone stays on. You can add the screen any time. To reset earlier visual context, end the call and start a new one. **Mute** affects the mic only.

### How the two visual paths work

- With one input active, Studio sends the selected track directly. With two active, the browser draws both into a single 1600 × 800 canvas at up to 12 frames per second. The left three quarters hold the entire screen and the right quarter holds your camera. The full screen stays visible. Both views have less space, so enlarge text or switch to screen alone for dense work. Browser throttling and device load can slow updates. The app requests no system audio. Only OpenAI receives the shared video. No desktop control is provided.
- GPT-Live receives the selected video track through its own WebRTC connection. The browser reserves a send-only transceiver before the call and attaches a source only after a click. The app tells the model when the view changes. Video is sampled and resized. Small labels, subtle motion and brief changes may be missed. Zoom in if needed. [WebRTC video guide](https://developers.openai.com/api/docs/guides/voice-webrtc) · [Reply timing](https://developers.openai.com/api/docs/guides/live-prompting) · [Model and pricing](https://developers.openai.com/api/docs/models/gpt-live-1.2).
- With the camera and gesture option active, the browser loads [MediaPipe Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker?tab=Web) from jsDelivr and Google model storage. A separate worker uses downsampled frames on your device to track three movements. It uses no face identification or emotion diagnosis. Screen frames never go into this worker. Camera images also go to GPT while sharing. The app sends the avatar service only generated speech and supported performance controls for these reactions.
- The extra listening controls are independent of GPT. Sustained mouth-corner lift requests warmth, raised brows request curiosity and a down-and-back nod requests an acknowledgment. A short cooldown limits repeats. Speech cues take priority. These are rough heuristics for one front-facing participant and can be wrong. If loading fails, video still goes to GPT and the app shows a warning.
- On Anam an immediate idle cue can carry into the next reply. LemonSlice CWM requests a smile, brow lift or listening nod where supported. LemonSlice flagship attempts temporary idle prompt changes if the session exposes control. Provider default and Simli skip extra camera reactions. The Scorecard shows requested cues and their call-relative times. It cannot certify that a gesture appeared on screen.
- Only share content you have permission to share. Choose a single tab without sensitive data. Earlier frames can remain in the conversation. Camera or screen access is unavailable during Gemini, Nuplex, Mirror and Sync tests. With Chrome on macOS, check the browser's site permissions and macOS screen recording permissions if sharing is unavailable. A blocked camera or display does not require a new API key.

## Reuse a key on your Mac

- Keys saved to macOS Keychain survive refresh, closing the browser and restarting the launcher on the same Mac account. The standalone and source builds use the same entries regardless of port or folder. The browser shows **Saved in Keychain** and keeps configured inputs empty. Leave these fields blank to retain the saved values.
- Paste a new key only for the provider you are changing and choose **Save to Keychain**. The **Forget** button removes that provider's saved entry from this Mac. It leaves the provider's account and any temporary override unchanged.
- **Use temporarily** keeps the key in the local server's memory. With normal browser session storage enabled, it survives refresh in the same tab. It expires after one hour without activity or when you stop the server. To save temporary keys later, open **API keys**, leave all fields empty and choose **Save to Keychain**. Review the list and confirm. **Clear temporary keys** restores any saved or environment defaults.
- If a save fails, keep the dialog open. Unlock the login keychain and retry or choose **Use temporarily**. Each save is verified by reading the individual item back. A failed batch may already have saved some entries.
- v3 used temporary credentials and has no export. Reuse a full secret from your own password manager if available. With only the masked value or tracking ID, [create a replacement](https://platform.openai.com/api-keys) for the lost OpenAI key once. Verify it before retiring the old key. Saved credentials still expire or can be revoked by providers.

You can also start the app from the repository root in Terminal.

~~~sh
node server.mjs --open
~~~

## What makes a convincing performance

Treat lip sync, whole-face motion and emotional fit as separate requirements. If the speaker acknowledges discomfort, the smile should soften. When the news improves, look for the eyes and cheeks to brighten together as the voice changes. A question can have a small brow lift or head tilt. A neutral sentence can stay neutral. Constant motion and repeated nodding can be distracting.

**First test with Anam**

1. Select **Anam**, **Sync test**, **Match speech** and **Natural**. This uses just the Anam renderer key. The default avatar is Liv. Use a neutral starting expression for a custom portrait.
2. Select **Record phrase → Concern → relief**. Say “I’m sorry those hurt.” Pause, then say “Good news, you can return them!” Let the change come through in your voice. Six seconds are available.
3. Select **Use this take**. Listen to the preview. The app estimates the second phrase from a pause. Adjust **Change expression at** to the first sound of “Good news” if needed. A midpoint estimate is shown when it finds no convincing pause.
4. Choose **Run sync test**. Afterward, close Scorecard, change Expression to **Provider default** and run the identical take again. Each run uses provider time. Keep the take number, timing, face and intensity settings consistent when comparing. Only the directed condition uses the intensity setting.
5. In **Scorecard**, choose **Watch muted** on each clip. Look for changes above the mouth. Can you tell roughly when the feeling changes? Then choose **Replay with sound**. Check whether the expression fits the delivery and whether the lips close on consonants. For a second comparison try **Curiosity → warmth**. The **Lip closure** line has no scripted expressions.
6. Select the **Headphone shop** brief and start a live conversation. Say “The headphones I bought yesterday hurt. Am I stuck with them?” Watch how the avatar listens, acknowledges discomfort and explains the return policy. Run the same scenario with Nuplex. Different phrasing, voice and character make this a comparison of the complete experiences.

Do not count a cue in a log as a visible response. For each category, score 1 if the behavior is absent or distracting, 3 if it is plausible but inconsistent, and 5 if it looks natural throughout. Leave anything you could not judge blank.

| Dimension | What to watch |
| --- | --- |
| Lip sync | Consonant closures, vowel shape and timing |
| Eyes & brows | A gaze or brow change that fits the specific thought |
| Cheeks & head | Coordinated movement, including the onset and release of a smile |
| Meaning | The expression makes sense for the words and vocal tone |
| Timing | The change lands on the relevant phrase and settles after it |
| Listening | Attentive pauses and natural reactions while the customer speaks |

### What each renderer can control

- **Anam** is selected initially. Match speech adds [Director Notes](https://anam.ai/docs/personas/director-notes), separate speaking and listening styles and configurable expressivity. Live cues are requested on the current speech sequence. Scripted takes send absolute offsets within the phrase.
- **LemonSlice flagship** uses separate speaking and listening prompts. Where a session ID is available, the Studio server sends changes from fixed sets of speaking and listening prompts through the [control endpoint](https://lemonslice.com/docs/api-reference/control-session). A network round trip and rendering ahead can shift or miss a change. A provider that ignores prompts can still return video.
- **LemonSlice CWM-1 and CWM-1 Lite** use the [natural action engine](https://lemonslice.com/docs/reference/cwm-1) in Match speech. The app maps cues to actions such as an eyebrow lift, smile or lean. An action can affect the body more than the face. During a live conversation, the browser also sends speaking or idle state via a targeted LiveKit data message. The viewer cannot publish microphone audio or camera video. CWM availability depends on the LemonSlice plan.
- **Simli** remains an audio-driven comparison with no timed expression commands in this integration. **Nuplex** keeps its native behavior. **Mirror** has no speech transcript, so any extra direction is limited to session style and native motion.

### Limitations of automatic cues

Live GPT and Gemini calls use local English and Chinese phrase rules on the agent’s transcript. No extra language model call, conversation text or raw caller voice is sent to an expression classifier. The match is heuristic. Late or partial captions, irony, negation and unrecognized phrases can give the wrong result. Only the selected voice service generates the voice. Directing a face cannot change flat vocal delivery. Reused agent clips keep approximate cue offsets where available. A two-part scripted take bypasses phrase recognition, making it easier to isolate the renderer.

The Scorecard's cue log shows requests, source-relative offsets in seconds and detected control errors. The renderer may ignore a request even when the network accepted it. Expression and timing scores are human judgments. For each comparison, change one variable at a time. Keep the same source portrait where permitted, and use the same take across providers.

## Comparing a live voice

For the sales test, choose **Headphone shop**, **Voice + face**, one voice model and the same conversation brief for each call. Ask for headphones for a long flight and interrupt halfway through with “Actually, my budget is $150.” Assess listening behavior, interruption recovery, lip movement and the response gap separately. Compare with **Nuplex** for an end-to-end reference. Mira uses her own voice and an English-only version of the preset. To hold instructions constant across providers, apply a custom English brief. [Emma](https://emma.nuancelabs.ai/) is a separate public demo with a different persona.

### If Nuplex cannot connect

1. Select **Nuplex → Check key**. This asks Nuance for [usage](https://docs.nuancelabs.ai/reference/api/server/get-your-usage) without a call or microphone access. Studio shows whether the active credential works and flags obvious credit or concurrency issues. A temporary key overrides a saved one in the same tab.
2. Select **Open conversation**. After a successful key check, **Check brief** sends the selected instructions to Nuance for [review](https://docs.nuancelabs.ai/safety). It uses one token request, discards the token on the server and starts no conversation. For `instructions_refused`, edit the brief in English. The built-in Nuplex presets already request English responses. Studio sends custom instructions unchanged. Start a one-minute live call when ready.
3. Read the failing step and [Nuance code](https://docs.nuancelabs.ai/reference/errors). A rejected key at the key check or token step differs from an expired single-use token during call setup. For `credits_spent`, check available credit and other active calls. For `start_limit`, wait for the limit to reset. For a microphone error, use **Test mic**. Share only the displayed error when reporting a failure.

**Record 10 s** during a call captures the avatar's returned video and sound. Press it just before a reply. End the call and open Scorecard. **Reuse voice** is available if enough GPT or Gemini audio was captured during a video call. It copies the pre-render speech into Sync test. The time window for source speech can lead the recorded return by the avatar delay. It has no extra microphone track. In Mirror the returned voice is yours. Nuplex uses native playback and has no external source for reuse.

## Credentials and data flow

| Selection | Enter in API keys | What happens |
| --- | --- | --- |
| Anam | [Anam API key](https://lab.anam.ai/api-keys) with session token permission | Anam renders the supplied speech. Liv is the starter avatar. |
| LemonSlice | [LemonSlice API key](https://lemonslice.com/developers), [LiveKit Cloud](https://cloud.livekit.io/) project URL, API key and secret | LemonSlice accepts speech over WebSocket and publishes the avatar to a private LiveKit room. The browser joins as a viewer. |
| Simli | [Simli key](https://app.simli.com/) | WebRTC return via the default relay or the optional direct route. |
| Voice + face | Add an [OpenAI](https://platform.openai.com/api-keys) or [Google](https://aistudio.google.com/apikey) key to the selected renderer | The voice provider receives microphone audio. The renderer receives the generated speech. |
| Voice only | Just OpenAI or Google | No avatar service is used. |
| Mirror | Selected renderer only | Live microphone audio goes to that avatar service. |
| Sync test | Selected renderer only | Only the saved phrase is sent. The live mic and both voice models stay off during replay. |
| Nuplex | [Nuance Labs key](https://platform.nuancelabs.ai/) only | The Nuance SDK handles microphone, voice and video. Camera input is disabled. |

For LemonSlice, use one LiveKit Cloud project. In its settings, copy the project URL (wss://…livekit.cloud), API key and matching secret. A dedicated project avoids automatically dispatching unrelated agents. There is no agent deployment step. The server signs short-lived credentials for one randomized room, with media publishing disabled for the viewer. Only directed CWM runs allow the viewer to send control data. If the viewer connection fails, the app stops before creating a LemonSlice session. The project URL, key and secret must come from the same project. Choose **Flagship default** first. CWM variants require appropriate account access.

The Mac launcher stores one generic password per saved field under the version-independent service `com.duplex-studio.local.credentials.v1`. The Keychain Access labels start with “Duplex Studio - ”. Only the local server talks to the built-in macOS security tool. It passes values through standard input, checks presence using metadata, and retrieves credentials for the requested provider. Keychain is a convenience for a trusted, single-user Mac. Other software running under your login may also be able to use its items. Keep the private launcher link to yourself. The app puts only random session identifiers in browser session storage. Browser key fields are cleared when the dialog closes.

| Where you run Studio | Where it looks for a key, in order |
| --- | --- |
| Vercel live site | Temporary tab entry, then the remembered entry for that provider field in this browser profile. The app ignores server provider keys. |
| Private Codespace | Temporary tab entries in server memory only. Keep port 4173 private. |
| Local computer | Temporary tab entry, macOS Keychain if available, then a server environment variable. The source server can load a local `.env`. The standalone build uses exported variables. |
| GitHub Pages or local browser check | Neither accepts keys or starts provider calls. |

For a missing key, check the current site, browser profile and temporary overrides first. A saved status tells you that a value exists. It cannot confirm that the provider still accepts it. See [Nuplex diagnostics](../.agents/skills/duplex-voice/references/voice-contracts.md#nuplex-reference) for a check without starting a call. Keep secrets out of chat, exports and source control.

Use **End call** to disconnect. Avatar streaming, voice models, media transport and custom face creation may each incur charges. Provider billing may include connection time. LemonSlice gets an explicit terminate command and has a 45-second idle timeout. The browser's timer cannot guarantee a spending ceiling. Check the provider dashboard if startup or disconnection fails. The default live limit is two minutes after connection.

## Faces

- **Simli** has 12 presets. Paste an existing face ID or create one. Generation can take hours and uses a generation allowance. Save the ID and check its status before use. The 1024-pixel option requests more detail for Trinity-2. The direct route skips the relay and can be less reliable.
- **Anam** starts with Liv on Cara 4.1 Express. Select **Load gallery** to request faces available to your key. Gallery access requires read permission. You can also paste an avatar UUID or create one in your account with write access. Choose Cara 4 if the face requires it.
- **LemonSlice** uses a [provider example portrait](https://github.com/lemonsliceai/lemonslice-examples/blob/main/03-livekit-app-python/agent/src/agent.py). **Custom face** accepts a LemonSlice avatar ID or a local portrait. Local images go to LemonSlice at the start of each run. The provider may reframe them. Select the demo again to clear the local choice.
- Use a front-facing image of an adult whose likeness you have permission to animate or an original synthetic adult portrait. This app accepts JPEG, PNG or WebP up to 5 MB with a shorter edge of at least 512 pixels. Providers have separate rights and usage terms. Do not submit the same generation request twice after a timeout without checking the dashboard.

## Interpreting results

- **Connected in** includes permission and connection setup. The providers have different readiness events.
- **Reply gap** measures the median positive pause between microphone activity and returned speech. It excludes overlap and gaps outside 100–5,000 ms. Short utterances and room noise can mislead it.
- **Audio round trip** compares the energy envelopes of original and returned speech. It estimates added voice latency. It cannot tell when lips move. The value is omitted for a pre-buffered Sync test and whenever no reliable match exists.
- **Video** reports the delivered resolution and, when available, the browser’s frame presentation rate and dropped-frame count. These are delivery diagnostics. Keep the tab in front.
- Look for lip closures on M, P and B. An offset that stays constant suggests investigating playback timing. Missing mouth shapes with smooth video suggest testing another renderer. Smooth speech with an unresponsive face while listening is a separate issue. The external renderer hears the outgoing voice and has limited context for reacting to the customer.
- Sync test sends the prepared phrase ahead. LemonSlice uses a 640 ms lead to time the gesture requests. Both its baseline and directed conditions use the same pacing. Live voices arrive at conversational speed. The original integration notes cited an Anam initial buffer of 480 ms per sequence. Recheck that figure with the provider before using it as a timing assumption. Real-time behavior can differ from an offline phrase test. Re-encoding can also affect clip timing. Check the live experience before drawing conclusions.

Scorecard keeps the four latest captured clips in tab memory. Remove a result or reload the page to discard its clip. A phrase copied with Reuse voice is separate and can be discarded from Sync test. **Download clip** saves one local video. **Save results** exports settings, face IDs, prompts, cue labels, timing, ratings and notes with no keys, transcripts, media or signed URLs. The app excludes camera and screen tracks from recorded clips. Spoken replies and captions can still mention things you shared. No clips are uploaded for analysis. The providers process their own streams according to their respective policies.

### Reading a call that switched to voice

In **Scorecard**, look for **Voice only from** and the switch time. In the exported JSON, `limit` is the total ceiling, `anamLimit` is the optional planned video duration and `voiceFrom` is the observed switch time. All three are in seconds. A call that ended before the switch can have `anamLimit` but no `voiceFrom`. When a switch occurs, clip capture and avatar cues stop. A recording can still be saved if it contains usable media.

Use the [local analyzer](../.agents/skills/duplex-evaluation/SKILL.md) to separate these runs. A switched call combines two playback paths. Its overall reply gap cannot tell you how quickly either path responded on its own.

## Implementation and verification

The browser receives model audio over WebRTC. A low-pass AudioWorklet supplies signed little-endian 16 kHz mono PCM in 40 ms frames. The direct model track is inaudible in avatar mode. Simli consumes the continuous stream. Anam and LemonSlice require utterance boundaries, so the client uses a short speech detector with 80 ms of lead-in and 320 ms of trailing quiet. A long pause can split an utterance. The skip button clears the avatar's queue while the voice model keeps listening. It cannot cancel audio the model generates later.

The Node server binds to 127.0.0.1, validates Host and Origin and serves the bundled worker. Keep it private. It uses Node’s Web Crypto implementation for LiveKit grants. Anam JS SDK 4.31.0, LiveKit client 2.26.3 and Nuance SDK 0.44.0 are imported from esm.sh on demand. Preset thumbnails come from provider sites. The local app requires network access for calls.

After editing src/, rebuild before starting. The included tests simulate the browser, SDKs, WebRTC, credentials and network responses using synthetic data. They do not validate provider access or perceptual quality.

~~~sh
npm run build
npm run validate
npm test
npm start
~~~

## Provider documentation

- [Anam external speech](https://anam.ai/docs/javascript-sdk/examples/custom-tts) · [Avatar models](https://anam.ai/docs/introduction/models) · [Create an avatar](https://anam.ai/docs/api-reference/avatars/create-avatar)
- [LemonSlice WebSocket protocol](https://lemonslice.com/docs/websocket) · [LiveKit grants](https://docs.livekit.io/frontends/reference/tokens-grants/)
- [Simli WebRTC](https://docs.simli.com/api-reference/simli-webrtc) · [Trinity-2](https://docs.simli.com/api-reference/trinity-2)
- [OpenAI Live WebRTC](https://developers.openai.com/api/docs/guides/voice-webrtc) · [Gemini Live](https://aistudio.google.com/docs/live-api/live-interactions) · [Nuance Labs](https://docs.nuancelabs.ai/quickstart)
