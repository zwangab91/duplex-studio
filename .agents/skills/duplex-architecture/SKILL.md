---
name: duplex-architecture
description: Trace or redesign the end-to-end Duplex Studio call lifecycle, compare modular and native digital humans, or plan an integration across browser, server, voice and avatar boundaries.
---

# Trace a duplex call

Start with the exact task, mode, brief, model, renderer, inputs and observed failure. A complaint about “lag” could refer to connection setup, late speech, stale mouth motion after an interruption, or disagreement between audio and video. Define the two events that bound the delay.

1. Use [the call map](references/call-path.md) to trace the active path. Identify Vercel, Codespaces, local Node or a static preview. Read the relevant symbols in the current checkout before editing.
2. Locate four boundaries separately. Who owns conversation state? Which track is audible? What can send a performance cue? Which process holds durable credentials?
3. Remove one component at a time. Test direct voice for turn-taking, Mirror for live rendering, Sync test for fixed input and Nuplex for the overall experience. A native comparison changes several variables.
4. Trace startup, cancellation, allocated resources and repeated shutdown. On GPT with a shorter Anam segment, also trace the switch to direct audio. Check that one GPT peer, one audible output and the original deadline survive. Distinguish ending the avatar from ending microphone and screen capture.
5. Rebuild the worker, validate the artifact and run tests. Include a targeted failing case when changing behavior. Distinguish local evidence from observations that require a live provider.

Return a compact call trace with file and function names, the smallest discriminating experiment, tradeoffs and any unverified steps. For a new product concept, separately mark working features, proposed extensions and external dependencies. The v6 session history is in `docs/session-history.md` when using this repo.
