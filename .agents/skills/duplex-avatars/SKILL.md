---
name: duplex-avatars
description: Integrate, switch or debug Simli, Anam, LemonSlice and LiveKit renderers, portrait creation, PCM conversion, audio buffering, playback and session cleanup in Duplex Studio.
---

# Make one renderer behave predictably

Determine whether the input is a live model track, microphone or recorded take. Use [renderer contracts](references/renderers.md) to identify the audio framing, readiness condition, playback owner and stop command. Consult the live provider specification before changing a pinned integration.

1. Reproduce with an existing preset and Sync test before paying for a custom face. Reuse exactly one take across settings. Record the actual received resolution and dropped frames.
2. Try Mirror if streaming fails but a buffered take works. Add a voice model only after the return path is sound. If speech is doubled, trace every audible player and leave just one copy of the returned sound.
3. For custom portraits, confirm permission, dimensions, format and provider account scope. Separate uploading, provisioning, checking status and using an ID. Do not duplicate an ambiguous creation attempt.
4. For long GPT calls, compare the Studio timer, renderer request and provider quota. Exercise **Whole call**, a shorter scheduled Anam segment and an early disconnect. Verify exactly one audible track before and after a switch.
5. Test interruption, partial startup, late resolution and stop twice. A paid session can survive a closed browser tab. Check the provider dashboard when cleanup is uncertain.

For a new adapter, specify local routes, session material returned, input frames, sequence boundaries, readiness, cue capability, recording tracks, interruption and teardown. Mock each path without real credentials. Report which timing or quality claims still need a controlled clip or live test.
