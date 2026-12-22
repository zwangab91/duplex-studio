# Duplex Studio · Decisions and evidence

[Project](../README.md) · [Operating guide](field-guide.md) · [Pilot protocol](pilot.md) · [Implementation map](../.agents/skills/duplex-architecture/references/call-path.md)

This is a reconstruction of the prototype work through v6. The repository starts from that source snapshot. The version labels below describe successive experiments, without implying that the earlier versions exist as Git tags. The examples are fictional. No participant transcript, key, portrait upload, private launch URL or recording is part of this record.

## What started the work

Could one founder combine a full-duplex model with an interchangeable portrait and streaming animation, sell an interactive salesperson and deliver the same practical value as Nuplex? Modular software is attractive when a customer wants a particular identity, brief, language or backend. The early assumption that any photograph would be instant, costless and unrestricted proved too strong. Face generation can be asynchronous. Consent, commercial rights, retention, access, concurrency and cost depend on the provider.

The most revealing systems test is a correction. A caller says Saturday, then changes it to Sunday while the agent speaks. Does the model keep listening? How long does the old voice continue? Does the mouth still say Saturday after the audio stops? Would a booking system make exactly one confirmed appointment? v6 can exercise conversation and media. There is no booking system. Its future design would need explicit confirmation, current availability and safe retries.

## How each iteration changed the question

| Stage | What prompted it | What changed | What remains uncertain |
| --- | --- | --- | --- |
| v1 | Try two live voices behind the same face in a browser | GPT and Gemini alternatives, Simli, a headphone catalog, voice-only and Mirror controls, native Nuplex reference | The first operator judged the synthetic appearance obvious and lip timing poor relative to the reference. No measured offset was recorded. |
| v2 | Determine whether rendering caused the gap | Added Anam, LemonSlice and LiveKit, custom-face paths, replay of a fixed take and clip review | Different faces, voices and network conditions confound a casual comparison. |
| v3 | The expression must make sense above the mouth | Directed speaking and listening styles, an adjustable two-phrase test, local caption rules and provider-specific controls | A later operator report described much improved realism and voice-linked facial changes. The specific cause was not isolated. |
| v4 | Refresh lost entered secrets and dashboards often reveal a secret only once | Per-provider macOS Keychain items, tab-local temporary overrides, promotion and selective removal | A status badge checks configuration. A real call is needed to establish access. |
| v5 | The assistant kept steering a restaurant question back to headphones. Visual context also became important. | Open conversation became the default. Added editable coworker, character and shop presets, GPT camera or screen, reply timing and optional listening reactions | Video perception and expression direction are independent. A longer pause setting alone can imitate improved listening. |
| v6 | A coworker should see the task and the person at once | Composited two sources into one outgoing video track, independent stop controls, four practice datasets, actual overlap timing and a comparison table | Fine print, brief gestures, latency and real user value still need controlled testing. |
| Launch follow-up | A downloaded duplicate was blocked by macOS while an older server was running | The locally built launcher matched source and the source archive. Opening that original in Finder produced a v6 Chrome tab on another loopback port. | The check confirmed startup only. It did not benchmark a call or verify the blocked copy. |

## Questions that were answered

**Why only headphones?** The original fictional salesperson could answer only from its catalog and redirect unrelated requests. It followed that instruction even when the caller repeatedly said they were changing topics. The diagnostic is to change the brief while keeping the model and renderer constant. General conversation still has no live local search. Switching personas cannot provide restaurant availability.

**Why is a secret missing after refresh?** A password field intentionally looks empty after saving. Status reports presence. Early temporary-only sessions could be lost. In v6 a saved Keychain item survives restarts on the same Mac account. A masked dashboard entry or tracking ID cannot be used as the original value. For an unsaved, lost secret, replace it once through the provider, verify the new one, and retire the old one through that provider.

**Why did the two visual inputs compete?** The original client switched the source attached to one video sender. v6 creates a single outgoing picture with both views. The face receives less detail and the dashboard has fewer usable pixels. This is a client choice. It does not establish a universal limit on model inputs.

**Will the avatar read expressions?** The voice model can use the shared view. Independently, a local detector can request a small listening reaction from compatible renderers. The prototype never establishes a person's internal state from an expression. A camera cue cannot establish attention or consent.

**Why can a model sound interruptible while the avatar talks over someone?** The renderer buffers audio already emitted by the model. Clearing that queue cannot retract a played frame or prevent later model speech. Use voice-only and the same recorded take to locate the delay before changing prompts.

## What counts as evidence

| Evidence | It supports | It cannot establish |
| --- | --- | --- |
| Operator feedback, including the early failure and later improvement | Which defects to reproduce first | Provider rankings, causality, parity or retention |
| Original 74 synthetic tests, repeatable bundle and local startup | Wiring, selected edge cases, transformations and reproducibility | Credentials, real network timing, visual quality or billing |
| Cue log, RTP progress, returned frame stats | A request was made or media moved | Whether a change was visible, understood or appropriate |
| Scorecard with an answer check | A single participant's judgments and some task outcomes | A population effect or willingness to pay |
| Buyer interviews, priced offers, independent transfer tests | Proposed next sources of evidence | No such results are claimed here |

## Where the product discussion landed

1. **Interactive sales** remains plausible where a qualified, attended consultation is valuable. Compare against the current page and strong voice assistance. A form often wins when the task is straightforward.
2. **Coworker** is the current diagnostic. Screen awareness could be valuable even if the face adds little. An always-on-top floating avatar was requested and explicitly parked. Side-by-side windows are the current workaround. The application can observe a selected view but cannot control it.
3. **Rehearsal** gives a silent facial reaction a concrete job. A learner who misses a client's hesitation can practice repairing the interaction. The proposed first buyer is a client-services lead at a paid-media agency. [The pilot](pilot.md) separates practice, transfer and renewal.
4. **Characters, groups and social worlds** could sell continuity, licensed personalities or shared stories. Measure repeat participation and human invitations. AI-to-AI traffic has no standalone customer value. The lighthouse character is an exploratory prompt, with no persistent world or memory service.
5. **Robotics** could use a duplex model for dialogue and visual grounding. No robot control was built. Perception uncertainty, independent motion safety and hardware support make this a different business.

The broader [opportunity map](../.agents/skills/duplex-product/references/market-map.md) covers the full set of 24 concepts and the original economics exercise. The decision remains open. A useful screen-aware voice product, a stylized character, or a narrow human-supervised workshop could outperform a photorealistic general assistant.

## Resume the work

Start by naming the variable you want to change. For lip timing, replay one take. For perception, switch the report silently. For expression, compare directed versus default, muted first. For business value, score performance in a later encounter with a new partner. Add any future evidence with the revision, conditions, denominators and limitations. Keep private participant files outside Git.
