# Dual-view capture and listening cues

## Three independent paths

- `src/vision.js → reserveView` checks video capabilities for H.264 when available and reserves one send-only transceiver **before** the GPT offer. If unavailable, preserve voice. Camera and screen start off even if the browser has remembered an earlier permission.
- `LiveView.start` requests camera via `getUserMedia` or display via `getDisplayMedia`. Both request `audio:false`. Call the screen picker directly from the click before awaiting anything else. Camera requests front-facing 960 × 540 ideally 15 fps, maximum 24. Display requests ideally 8 fps, maximum 15 and excludes the current surface as a preference. These constraints do not guarantee delivery.
- `LiveView.setGestures` can start a separate camera-only landmark worker in Match speech on Anam or LemonSlice. Turning this worker off does not stop the video sender. No screen pixels should enter the landmark worker.

## Send one source or two

With one source, attach the original video track using `sender.replaceTrack`. With two, `src/composite.js` fits the full desktop into the left three quarters of a 1600 × 800 canvas and the full camera image into the right quarter, preserving aspect ratio and a divider. No tile covers the dashboard. The canvas capture ceiling is 12 fps. A decoded-frame reader or video fallback refreshes the canvas. An interval helps when sources are static. Browser throttling can still reduce refresh. Stop the composite on track failure or sustained missing frames.

This trades legibility, camera resolution and some CPU for one negotiated sender. Zoom text or share a single window for detail. A future two-track transport requires explicit provider support. A floating return window would only affect the operator's display. Test browser controls, permissions, capture recursion and which tab owns playback before proposing that feature.

Each committed change sends `session.instructions.append` with `delegation_id:null`, a fresh `view_` event identifier and mode-specific instructions. Off means earlier visuals are historical. A failed notification warns while audio continues. Starting a new call is the clean comparison boundary.

## Ownership test matrix

| Sequence | Expected result |
| --- | --- |
| Screen → camera or camera → screen | Preview both, one composed sender, one overlap interval |
| Second permission canceled or track replacement rejected | Discard temporary work and retain the first source |
| Stop camera while both are live | Stop worker and camera, close canvas, restore raw screen |
| Browser stops screen | Remove the display, restore camera when present |
| Stop both while attaching or close during picker | Invalidate pending work. Stop late tracks. Never reactivate stale sources |
| Remaining-track restoration fails | Release both visual inputs, preserve voice if healthy |
| Mute mic | Video continues. Use separate controls to stop sharing |
| Short Anam segment ends during screen or camera sharing | Local gesture processing and avatar clips stop. The existing GPT peer, video sender, selected sources and mute state remain in effect. |
| End call or reach the quiet cutoff after switching to voice | Stop all shared tracks, pending captures and microphone. Confirm the original GPT peer closes. |
| Worker model fails to load | Gesture warning, no fabricated cue, model video can continue |

`LiveView` tracks pending jobs, source identity and a version counter. Dispose tracks synchronously on stop and recheck ownership after each awaited capture or attachment. Clear timers, remove ended handlers, release readers, close frames and clear the canvas. The outbound RTP monitor polls about every 1.6 s. Flat byte counts can indicate a static view or failure. Movement in the preview is weaker evidence than recognition of a fresh fact.

## Optional gesture detector

`src/gesture-worker.js` uses MediaPipe Tasks Vision 1.5.0, a CPU Face Landmarker in VIDEO mode, one face, and blendshapes. External WASM and model downloads are scoped by the worker CSP in `src/api.js`. The browser samples a camera frame up to 480 pixels wide about every 110 ms with one job outstanding. Ignore results older than 600 ms. Tracker startup and per-frame deadlines are 30 s and 5 s.

`GestureFilter` implements thresholds, hysteresis and time windows. Smile uses the smaller mouth-corner score, brow movement combines inner and paired outer scores. High/low thresholds are .58/.32 and .55/.28 respectively, sustained high for 230 ms. A nod uses a normalized nose-to-eye displacement with a dip above .072, return below .025 and 120–950 ms timing. Invalid geometry or a gap above 650 ms can reset tracking. A 2.3 s cooldown limits repeated suggestions.

These are fallible shape measurements for one front-facing person. Do not identify a person, infer mental states or authorize actions based on them. `vision.gestures` counts detections. `vision.requested` counts accepted suggestions at the director boundary. A provider can still reject or ignore a request.

## Behavioral probes

1. Share set 1 of `src/practice.html`. The goal is lower cost per purchase. Ask without supplying the answer, switch the week silently and repeat. Week 1 favors B, week 2 A. Other sets include unchanged winners to catch automatic flipping.
2. Hold up a hand mid-sentence or pause to sip. Measure premature interjections, whether the model subsequently resumes and any added waiting. A raised hand is a model perception probe, outside the three local gesture classes.
3. Share camera only, swap an ordinary object and ask what changed. Stop the camera, then ask what is visible **now**. Distinguish retained context from an active view. Use fresh calls between conditions.
4. Review `vision.seconds.camera`, `screen` and `both` as separate time buckets. The top-level `camera` and `screen` counters describe starts. Two starts do not imply overlap. Per-source active time includes its individual bucket plus the shared one.
5. To reproduce the GPT video estimate, add the three time buckets once. An avatar visible on screen does not count as caller video input. Aggregate buckets alone cannot tell which seconds preceded `voiceFrom`. For a controlled comparison, keep the sources fixed through the switch.
