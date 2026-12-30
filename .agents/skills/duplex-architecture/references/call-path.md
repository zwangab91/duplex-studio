# v6 call map and design decisions

Use paths relative to the checkout. The paths describe v6. Inspect newer code before applying the details.

## Mode boundaries

| Mode | Input | Conversation | Renderer | Playback |
| --- | --- | --- | --- | --- |
| Voice only | Browser mic, optional GPT visuals | One voice peer | None | Direct voice track |
| Voice + face | Same as voice only | One voice peer | Separate Anam, LemonSlice or Simli session | Renderer's audio and video |
| Shorter Anam opening | Mic and any active shared views continue | Same GPT peer across the switch | Anam ends at the selected video time or earlier | Anam return, then direct GPT audio |
| Mirror | Mic through PCM bridge | None | Selected renderer | Rendered return of the operator's voice |
| Sync | Saved PCM take | None | Selected renderer | Rendered return of the take |
| Nuplex | SDK mic | Nuance native Mira | Native | Separate SDK audio and muted video elements |
| Emma | External demo | External | External | Manual ratings only |

There is no voice-model ensemble or fallback between vendors. The independent renderer does not hear the full conversation by default. Mirror deliberately sends caller speech. A returned clip in Mirror therefore contains the caller's voice.

## Identify the server

| Surface | Request path | State that matters |
| --- | --- | --- |
| Vercel production | `POST /api/studio` with `X-Studio-Action` → `api/studio.js` → `src/api.js` | Encrypted browser cookies and the current tab ID. A fresh invocation rebuilds the credential and cue maps. |
| Private Codespace | `.devcontainer/studio.mjs` → `server.mjs` → `worker/index.js` | Forwarded origin on private port 4173, tab-scoped RAM, no provider environment fallback |
| Desktop | `server.mjs` → `worker/index.js` | Loopback origin, launch ID, tab ID and optional Mac Keychain or local environment |
| GitHub Pages | Static files in `dist/pages/studio/` | Phrase rehearsal in the tab. No provider session or key entry. |

The Vercel function exchanges setup material and handles some expression updates. Live media uses the browser's provider connections. Changing the function execution timeout cannot lengthen an established GPT call.

## Follow a call in source

1. `src/app.js` selects `state()`, `needed()` and `describe()`. The latter snapshots settings, limit, selected take and brief. The call button constructs `Session` with UI and API hooks. The local page must have the current launcher authorization. The operator begins capture with a user gesture.
2. `server.mjs` adapts Node HTTP to Fetch. `scripts/bundle.mjs` packages static assets and `src/api.js` as `worker/index.js`. The server imports this generated file. Editing a source file without rebuilding and restarting can make a correct patch appear ineffective.
3. `src/transport.js → Session.start` creates an interactive audio context and watchdog. A live modular call acquires the mic, creates the PCM bridge if needed, opens the renderer, then connects the voice model. This order protects the first syllables. It can accrue renderer charges while the model connects. A parallel design must bound buffering, cancel partial allocations and measure wasted minutes.
4. `Session.speech` attaches the mic, optional GPT visual sender and events channel before creating the offer. The browser exchanges SDP through a same-origin API route. When audio arrives, `AudioLab.monitor` observes the raw voice in avatar mode and the audible return separately. Keep exactly one audible path.
5. `src/pcm.js` low-pass filters and resamples. `src/avatars.js` handles turn boundaries for two providers. Simli streams directly from `Session`. `src/expression.js` turns agent caption deltas into optional cues without waiting on external prompt updates. `src/vision.js` manages the model's view and sends only local movement signals into the listener logic.
6. `src/app.js → end` snapshots results on a ready session, stops capture and calls `Session.stop`. Failed pre-ready attempts may never appear on the scorecard. Record startup failures separately. `pagehide` requests immediate cleanup.
7. `Session.stop` makes shutdown idempotent. Stop the view, timers and pending operations, release the avatar, send the model close command, silence tracks, disconnect the analysis graph and detach players. Normal shutdown waits up to 1.9 seconds for completions before closing mic, data channel and peers. A late LemonSlice response requires explicit socket termination even after cancellation.

## Timing and ownership

The default call limit is 120 seconds from readiness. The base choices are 60, 120 and 150. GPT-Live adds 180, 300 and 600, up to 1,800 with LemonSlice or 3,600 with voice alone or Anam. Validate saved seconds against the active route. Startup watchdogs are 65 seconds or 85 for LemonSlice. API timeouts, idle timeouts, client limits and provider billing clocks are distinct. Browser timers are fallible when a tab is hidden.

For GPT calls over 150 seconds, check both wall time and monotonic time. Meter activity or Stay connected may postpone the 90-second quiet stop within the original deadline. On an explicitly shortened Anam segment, stop forwarding PCM, stop Anam, detach its playback, disable gesture tracking and play the existing model track once. Preserve the GPT peer, shared inputs, mute state and deadline. Mark the switch in Scorecard. Test both an early avatar close and the requested switch, plus the whole-call case that ends both.

Record monotonic timestamps for operator action, permissions, renderer ready, model ready, first raw speech, first returned speech, first visible movement and last obsolete speech and motion. The current app records only some of those. Instrument missing events before claiming a decomposition. Never add overlapping durations as if they were sequential. Never retain raw audio or network traces by default.

## Decision rules

- **Fast speech, late face** points toward the renderer, turn boundaries, jitter buffer or return player. Compare a fixed take. Sending direct voice early can make perceived sync worse.
- **Stale advice after a correction** can arise in the model, bridge or already queued media. Check transcript and audio separately. Queue flush clears pending renderer work only. A future transactional system should supersede stale actions, reconfirm and deduplicate writes.
- **Natural face, wrong answer** is a grounding or task problem. Fix the prompt or view first. An attractive face increases the importance of calibrated trust.
- **Vendor replacement** can mean acceptable task completion at an acceptable margin. It says little about reproducing how a native vendor conditions its speech, gaze or motion. Compare both task outcomes and experience.
- **Deployment scope.** The public Vercel app uses each visitor’s own provider accounts. The private Node server assumes one operator. A service spending the owner's keys needs separate admission, quotas and durable billing controls. Never substitute shared production keys for a missing visitor credential.
