---
name: duplex-voice
description: Configure or debug Duplex Studio voice models, WebRTC signaling, transcript attribution, conversation briefs, reply timing and interruption behavior for OpenAI, Gemini or native Nuplex.
---

# Work on a voice session

Collect the provider, mode, brief, failing step and redacted status. Use [the v6 contracts](references/voice-contracts.md) for the sequence and event names. Treat them as the requests made by this code. Check current vendor documentation and account access before changing an endpoint or model.

- **Refusal or wrong role.** Inspect `src/app.js` for the selected brief, edits and actual prompt passed by `describe()`. Reproduce in Open conversation and the constrained preset. The renderer cannot remove a catalog constraint.
- **No connection.** Separate missing local credentials, signaling failure, SDP rejection, missing readiness event, missing remote track and blocked playback. Inspect the appropriate stage before trying another paid session.
- **Bad timing.** Compare voice only with the same spoken test and eagerness. Then add the face. Distinguish the user stopping, the model stopping and queued avatar playback ending.
- **Wrong words drive the face.** Verify role mapping, interim suppression and timestamps on synthetic events before adjusting cue rules. Keep raw personal transcripts out of fixtures.

For a patch, mock the upstream response, assert only the required fields reach the browser, simulate a delayed event after cancellation and run the full suite. Return the active route, the first failing boundary, the smallest fix and the live test still needed.
