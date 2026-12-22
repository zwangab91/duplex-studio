---
name: duplex-architecture
description: Trace or redesign the end-to-end Duplex Studio call lifecycle, compare modular and native digital humans, or plan an integration across browser, server, voice and avatar boundaries.
---

# Trace a duplex call

Start with the exact task, mode, brief, model, renderer, inputs and observed failure. A complaint about “lag” could refer to connection setup, late speech, stale mouth motion after an interruption, or disagreement between audio and video. Define the two events that bound the delay.

1. Use [the call map](references/call-path.md) to draw the active path. Read the relevant symbols in the current checkout before editing. Leave inactive providers out of the diagnosis.
2. Locate four boundaries separately. Who owns conversation state? Which track is audible? What can send a performance cue? Which process holds durable credentials?
3. Remove one component at a time. Test direct voice for turn-taking, Mirror for live rendering, Sync test for fixed input and Nuplex for the overall experience. A native comparison changes several variables.
4. For a change, describe what happens on normal start, cancellation at each await, failure after upstream allocation and repeated shutdown. Identify the first irreversible or billable request. Keep optional cue failures off the audio path.
5. Rebuild the worker, validate the artifact and run tests. Include a targeted failing case when changing behavior. Distinguish local evidence from observations that require a live provider.

Return a compact call trace with file and function names, the smallest discriminating experiment, tradeoffs and any unverified steps. For a new product concept, separately mark working features, proposed extensions and external dependencies. The v6 session history is in `docs/session-history.md` when using this repo.
