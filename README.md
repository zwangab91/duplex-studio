# Duplex Studio

**Can seeing an AI partner change how well a conversation goes?** Duplex Studio is a browser-based test bench for that question. It connects a live voice model to a customizable talking face, lets the model see a camera and a shared screen, and includes controls for testing each part separately.

**[Open Duplex Studio v6 for live calls](https://duplex-studio.vercel.app/)** · [Try the preview without keys](https://zwangab91.github.io/duplex-studio/studio/)

Open the live app in a browser and bring your own provider keys. The default is **GPT-Live-1.2 + Anam** with an open conversation. No download, GitHub account or terminal is required. The hosted server processes the keys you submit. Your providers may charge for use.

The GitHub Pages preview lets you record and replay a phrase, adjust expression cues and explore the practice dashboard for free. The portrait stays still. Record in the live app if you want to animate a take.

**Try the research tools in your browser** · [Digital Human Economics](https://zwangab91.github.io/duplex-studio/Digital-Human-Economics.html) · [Duplex Decision Lab](https://zwangab91.github.io/duplex-studio/Duplex-Decision-Lab.html)

[Quick start](#quick-start) · [Longer calls](#longer-gpt-live-calls) · [Operator guide](docs/field-guide.md) · [What changed in v6](docs/session-history.md#v6-updates) · [Reusable skills](#reusable-skills) · [Founder research](#founder-research)

## How the project started

The first hypothesis was that a solo founder could assemble an interactive salesperson from a duplex speech API and a portrait renderer, without training a proprietary model. Nuance Labs’ Nuplex was the reference experience. A modular design lets a buyer choose a face, switch voices and compare costs. It also puts two independently buffered media systems in the same conversation.

In the first comparison, the operator found the Simli result conspicuously synthetic and the mouth timing poor. Later they noticed much better realism and facial movement that changed with the voice. Those observations motivated a more useful question. **What does the face contribute when the voice, task and visual information are held fixed?** A vivid face that makes a wrong answer more persuasive would be a bad outcome.

The prototype now supports three distinct experiments.

| Question | Change only | What to watch |
| --- | --- | --- |
| Can the assistant see the work? | Screen off vs on, in voice-only mode | Correct decisions, time spent explaining, recognition of a silent change |
| Does seeing the caller help? | Add the camera to the same shared screen | Interruptions, pausing, resumption and loss of screen detail |
| Does a visible partner help? | Voice only vs voice plus a face, with identical inputs | Task outcome, willingness to repeat, trust after checking and extra delay |

A separate **Sync test** replays the same speech through different renderers. Use it when the issue is performance quality. The **Nuplex** path runs a complete native conversation with Mira. It changes several variables at once.

For **Nuplex**, save a [Nuance Labs API key](https://platform.nuancelabs.ai/) and select **Check key**. This reads [usage](https://docs.nuancelabs.ai/reference/api/server/get-your-usage) without opening the microphone or starting a session. A valid key can still face a credit limit or a [brief refusal](https://docs.nuancelabs.ai/reference/errors). Use **Check brief** to test the instructions with one token request and no call. The built-in Nuplex briefs use English only. **Edit brief** shows the exact instructions.

## Quick start

### Live in your browser

1. Open [Duplex Studio v6](https://duplex-studio.vercel.app/) in a full browser tab. For the default **Voice + face** setup, open **API keys**, enter keys from [Anam](https://lab.anam.ai/api-keys) and [OpenAI](https://platform.openai.com/api-keys), and choose how long to keep them. **Use for 1 hour** works in the current tab. On a private device, check **Remember on this device** and choose **Remember for 30 days** to use the keys across tabs and browser restarts. **Voice only** needs only a voice provider key.
2. Select **Start call**, allow your microphone and say hello. Camera and screen sharing are opt-in. Choose **End call** when finished. Setup, connected time and custom avatar creation can incur provider charges.
3. Open **API keys** to see when each saved entry expires. To keep existing temporary entries, leave the fields blank, check **Remember on this device** and choose **Remember for 30 days**. Use **Forget** for one saved entry or **Forget all saved keys** for this browser profile. **Clear temporary keys** removes the current tab's one-hour overrides.

Studio processes credentials on Vercel. Anyone with access to this browser profile can use its saved keys. Keep a separate copy in a password manager. The app cannot display them again or extend a provider's expiry date. A provider can revoke a key before the browser's 30 days are up. To keep credentials on your own computer, use the local version below.

### Longer GPT-Live calls

Select **GPT-Live-1.2** and set **Call limit** before starting. The default is two minutes. Studio remembers durations in this browser by mode and renderer, independently of the **Remember on this device** option for keys. Changing the portrait or named voice keeps the same limit. Switching from Anam to voice only loads a separate preference.

| What you want | Try these settings | What ends the call |
| --- | --- | --- |
| A longer conversation without avatar charges | **Voice only → 10 minutes** | The GPT session or Studio timer ends. Camera and screen sharing remain available. |
| A face for the opening, then voice | **Anam → 10 minutes → Anam video → First 3 minutes** | GPT continues on the same connection when Anam stops. The microphone and any shared views stay active until you stop them or end the call. |
| A face throughout | **Anam → 10 minutes → Anam video → Whole call** | If Anam stops early, Studio ends the conversation too. Check [Anam plan limits](https://anam.ai/pricing). |

Studio offers up to **60 minutes** for GPT voice only or GPT with Anam, **30** with LemonSlice and **10** with Simli. Providers can end a session sooner. The Anam video menu appears for GPT calls over 2½ minutes. Gemini, Nuplex and Mirror retain the 1, 2 and 2½ minute choices. Sync tests follow the recorded take.

Ten active minutes cost about $0.50 for GPT-Live audio or $0.70 with camera or screen input throughout at [standard rates](https://developers.openai.com/api/docs/pricing#live-session-duration). The timer estimates only GPT-Live duration. Avatar, tool and backend charges are separate. Calls longer than 2½ minutes stop after 90 quiet seconds and warn before disconnecting. See the [cost controls](docs/field-guide.md#longer-gpt-live-calls).

### Developer options

#### GitHub Codespaces

1. [Create a GitHub Codespace](https://codespaces.new/zwangab91/duplex-studio) on `main`. This starts a copy of the server in your own GitHub environment. GitHub sign-in is required. [Codespaces compute and storage](https://docs.github.com/en/billing/concepts/product-billing/github-codespaces) and provider calls can incur charges.
2. Studio should open in a browser tab. If it does not, go to **Ports**, check that **4173** is **Private** and choose **Open in Browser**. Use a full browser tab for microphone and screen access. If the server has stopped, run `node .devcontainer/studio.mjs` in the Codespace terminal.
3. In that tab, select **API keys** and enter keys for your chosen providers. This server ignores environment credentials, including Codespaces secrets. It keeps the keys you enter in memory, scoped to the tab, until one hour of inactivity or a server restart. Keep the port private, clear the temporary keys when done and stop or delete the Codespace.

#### On your own computer

In a terminal with Git and Node.js 22.13 or newer, run the following. No npm dependencies are required.

~~~sh
git clone https://github.com/zwangab91/duplex-studio.git
cd duplex-studio
npm start
~~~

The checked-in worker lets a fresh clone start immediately. On macOS you can also double-click [Start-Duplex.command](Start-Duplex.command) in the **cloned folder**. Keep Terminal open. Use the new private launch link printed there if a tab does not open automatically. The default is loopback port 4173, with up to ten additional ports if occupied. Check the tab says **Duplex Studio · v6**. A bare address or an old bookmark may load a page without authorizing the session.

### Conversation settings

1. Start with **Voice only** and a single voice provider, or use the default **GPT-Live-1.2 + Anam**. Use headphones. Open **API keys** for the required fields and dashboard links.
2. On a trusted Mac, choose **Save to Keychain** once. v4–v6 share entries. Saved fields appear blank. For other systems, use **Use temporarily** or configure a private local `.env` from [.env.example](.env.example).
3. Select **Open conversation** for free discussion, **Desk coworker** for a shared task, **Character** for collaborative fiction or **Headphone shop** for the original constrained sales demo. The original catalog instruction explains the restaurant refusal. Editing a brief changes the current tab only.
4. Select **Start call**. Mic access is required for a live conversation. Camera and screen start off. Use **End call** to release the session, then **Scorecard → Save results** before refreshing. Stop the server with Control-C when finished.

**Without keys** you can inspect the UI, open the fictional practice dashboard, run the automated suite or review the trial protocols. Provider calls, avatar generation and connected idle time can cost money. The two-minute default starts after connection and cannot cap billing. Never paste keys or private launcher links into GitHub.

## Pick a route

The table describes what this revision requests. Provider access, model names, SDK compatibility, pricing and portrait rights must be checked for each deployment.

| Mode | Credentials | Media path |
| --- | --- | --- |
| Voice only | OpenAI or Gemini | Mic into the voice model, direct reply to speakers |
| Voice + face | One voice provider plus one renderer | Generated speech drives the renderer. Play its returned audio and video together |
| Mirror | Renderer only | The caller’s mic directly drives the face. Useful for isolating streaming latency |
| Sync test | Renderer only | One previously recorded or reused take. No live mic or voice session during replay |
| Nuplex | Nuance Labs | Native SDK handles Mira, mic, speech and face, with camera disabled |
| Emma | Separate public demo | Manual scorecard entry only. Different persona and conditions |

| Renderer | Select or supply a face | Performance controls |
| --- | --- | --- |
| Anam | Liv, gallery, UUID or create from a portrait | Cara 4.1 Express or Cara 4, session style and Director Notes |
| LemonSlice | Example, avatar ID or portrait supplied per session | Flagship prompts or CWM actions. Requires a matching LiveKit Cloud URL, key and secret |
| Simli | 12 presets, face ID or asynchronous generation | Continuous audio-driven motion, 768 or 1024 request, relay or direct route |

Only use original synthetic adults or consenting adults whose likeness you have the right to animate. A new face may need provider-side processing, plan access, time and fees. The application itself trains no models.

## How a call works

~~~mermaid
flowchart TD
    UI["Browser controls"] --> Broker["Vercel function or private Node server"]
    Broker -->|"Session setup and SDP"| Voice["OpenAI or Gemini"]
    Broker -->|"Scoped session setup"| Face["Anam, LemonSlice or Simli"]
    Mic["Microphone"] -->|"WebRTC"| Voice
    Camera["Camera"] --> View["Optional video sender"]
    Screen["Shared tab or window"] --> View
    View -->|"OpenAI path only"| Voice
    Camera -->|"Optional local processing"| Director["Movement and speech cues"]
    Voice -->|"Agent captions"| Director
    Voice -->|"Generated audio"| Bridge["Browser PCM bridge"]
    Bridge --> Face
    Director -->|"Supported cues"| Face
    Voice -->|"Voice only or after Anam ends"| Play["Playback and scorecard"]
    Face -->|"Returned sound and video"| Play
~~~

1. **Setup.** The browser requests sessions through the selected backend. The hosted function checks the production domain, request origin and tab ID. The desktop launcher also requires a per-launch value. The server exchanges credentials for SDP answers, short-lived grants or session material. Live media generally flows between the browser and providers. See [API implementation](src/api.js).
2. **Speech.** While the avatar is active, the raw model track stays muted. A worklet filters and resamples it to 16 kHz, mono, signed little-endian PCM. Forty-millisecond packets feed either a continuous stream or an utterance detector. Only the rendered return is audible. At a planned switch to voice, Studio stops the renderer, recording and local gesture processing, then plays the existing GPT track directly.
3. **Performance.** English and Chinese caption rules request expression changes. A separate optional local camera worker detects sustained smile movement, brow lifts and nods during listening gaps. These are motion cues. Their timing and visual effect need human review.
4. **Vision.** For GPT calls a single reserved video sender carries either input directly. With both active, a 1600 × 800 canvas places the whole screen on the left and the camera on the right at up to 12 fps. This avoids covering content and reduces space for small text. Disable the camera when fine detail matters.
5. **Review.** The scorecard keeps per-run measurements and ratings in the tab. Audio correlation estimates the delay of the audio path. Lip alignment requires a visual check. Clips, cue logs and answer verification support different parts of the evaluation.

## Two reproducible first trials

**The controlled take.** Choose Anam → Sync test → Match speech → Concern → relief. Record the line once, check the suggested transition by ear, then render it. Repeat with **Provider default** using the same take and face. Watch muted first. Can you place the transition using eyes, cheeks and head motion? Replay with sound and check the consonant closures. Change renderer only after that comparison.

**The coworker.** Select GPT → Desk coworker → Open practice dashboard. Use a fresh call per condition. Share just that tab and ask which ad wins. Change weeks without saying so. In set 1 the lower cost per purchase changes from B ($20 vs $30) to A ($15 vs $24). Add the camera, pause mid-thought and stop one input at a time. Record trust before checking the answer. The [operator guide](docs/field-guide.md) includes the full four-condition comparison and troubleshooting.

## Reusable skills

Each directory under [`.agents/skills`](.agents/skills) contains a task-specific `SKILL.md`, invocation metadata and an implementation or experiment reference. Open this checkout as the project in Codex. Invoke a skill by name or read its entry point directly. The skills travel with this repository. For example, ask `Use $duplex-evaluation to design a four-call test of camera input and visible output.`

| Skill | Example request |
| --- | --- |
| [`$duplex-architecture`](.agents/skills/duplex-architecture/SKILL.md) | Trace a correction from mic to last stale video frame and propose where to instrument it. |
| [`$duplex-voice`](.agents/skills/duplex-voice/SKILL.md) | Explain why the agent refuses a topic or why a WebRTC handshake stalls. |
| [`$duplex-avatars`](.agents/skills/duplex-avatars/SKILL.md) | Add a renderer or diagnose a portrait, missing audio or duplicate playback. |
| [`$duplex-expressions`](.agents/skills/duplex-expressions/SKILL.md) | Determine why the mouth moves while the rest of the face stays flat. |
| [`$duplex-vision`](.agents/skills/duplex-vision/SKILL.md) | Test concurrent camera, screen and listening reactions, including cancellation. |
| [`$duplex-operations`](.agents/skills/duplex-operations/SKILL.md) | Fix repeated key prompts or reproduce the standalone Mac launcher. |
| [`$duplex-evaluation`](.agents/skills/duplex-evaluation/SKILL.md) | Compare scorecards, check a proposed 10× claim and design a fair trial. |
| [`$duplex-product`](.agents/skills/duplex-product/SKILL.md) | Pressure-test a paid pilot, competitive advantage and unit economics. |

## Founder research

| Research question | Report | Interactive tool |
| --- | --- | --- |
| Can a voice model and a customizable face replace Nuplex for a sales consultation? | [Nuplex feasibility · 9 pages](research/Nuplex-Feasibility.pdf) | [Digital Human Economics](https://zwangab91.github.io/duplex-studio/Digital-Human-Economics.html) compares provider costs, monthly contribution and break-even visits. |
| When does seeing a partner change the outcome? | [When a Face Matters · 25 pages](research/When-a-Face-Matters.pdf) | [Duplex Decision Lab](https://zwangab91.github.io/duplex-studio/Duplex-Decision-Lab.html) ranks 24 opportunities, estimates trial size and generates fictional rehearsal cases. |

Both [interactive tools](https://zwangab91.github.io/duplex-studio/) run in your browser without a download, API key or Studio server. The [research folder](research) also includes offline copies. The research is dated December 19, 2026. Recheck pricing and product availability before budgeting.

The [decision history](docs/session-history.md) tracks six iterations, from the first Simli trial to concurrent screen and camera sharing. The [opportunity map](.agents/skills/duplex-product/references/market-map.md) compares 24 product directions. The [reading list](docs/reading-list.md) indexes 60 public references from the original research. Costs and conversion targets are planning assumptions.

The [proposed pilot](docs/pilot.md) is a rehearsal for a paid-media agency preparing a difficult client review. The face has a job if a hesitant client makes the trainee pause and find a missing fact. Grade the trainee later with a new human partner. The dashboard in v6 tests a **coworker**. A **simulated client** needs a separate brief, controlled cues and independent scoring. The pilot includes a fictional case, a scoring rubric, cost assumptions and stopping rules.

## Hosted deployment

The live site serves a [static build](scripts/vercel.mjs) and a [Node.js function](api/studio.js). It supports the same provider choices as the local app. Hosted portraits are limited to 4 MB. Local uploads can be up to 5 MB. Only session setup, avatar management and some expression updates pass through the backend. The browser exchanges live media with the providers.

To deploy your own copy, create a Vercel project from the repository root using [vercel.json](vercel.json). Enable system environment variables. Add a **Production** secret named `STUDIO_SESSION_SECRET` with a fresh 32-byte random value encoded as 64 hexadecimal characters. Use the canonical production URL from `VERCEL_PROJECT_PRODUCTION_URL`. Previews and other domains cannot create live sessions. The function ignores server-side provider keys. Keep provider credentials out of builds and logs.

For an already linked project, use the following once to provision the secret and deploy.

~~~sh
node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))" | vercel env add STUDIO_SESSION_SECRET --environment production --sensitive --yes
vercel deploy --prod
~~~

The server encrypts credentials with AES-256-GCM in Secure, HttpOnly, SameSite=Strict cookies. Temporary keys are bound to the production origin and tab identifier for one hour. Duplicating a tab may also copy that identifier. Remembered credentials have separate cookies bound to the origin and provider field, each with a fixed 30-day lifetime. Merely using a key or replacing another key does not renew it. The server checks expiration on every use. Temporary keys override saved ones in that tab.

Studio keeps no provider-key database. Forgetting an entry deletes the browser copy. It cannot revoke a copied cookie, end a running call or cancel a provider key. For suspected exposure, revoke the key with its provider. Rotating the production secret and redeploying invalidates all previous sessions.

## Development

~~~sh
npm run build
npm run validate
npm test
npm run package:mac
npm run build:vercel
npm run build:pages
~~~

The build requires Bash. It regenerates [worker/index.js](worker/index.js) from `src/` and recreates `dist/`. Commit the regenerated worker with source changes. The validator imports the deployment artifact and checks its fetch handler. The offline suite exercises media, provider requests, hosted key handling, portable tools and internal documentation links with synthetic inputs. Provider access, perceptual quality and market demand need separate evidence. Packaging rebuilds `dist/` with an unsigned Mac launcher and a browser-check page. Run the Vercel and Pages builds after packaging to keep both outputs.

The [release checklist](.agents/skills/duplex-operations/references/operations.md#build-and-publish) covers source, Vercel and GitHub Pages. A commit to `main` confirms source history. Check the public deployment separately when the application changes.

| Where | Responsibility |
| --- | --- |
| [api/studio.js](api/studio.js) · [vercel.json](vercel.json) | Hosted API, production origin checks, encrypted cookies and per-tab expression controls |
| [server.mjs](server.mjs) · [Codespaces](.devcontainer/studio.mjs) · [src/api.js](src/api.js) | Private Node entry points, local key handling, shared routes, provider requests and safe errors |
| [src/app.js](src/app.js) · [src/index.html](src/index.html) · [src/style.css](src/style.css) | Briefs, faces, permissions, controls, run descriptions, ratings and export |
| [src/transport.js](src/transport.js) · [src/media.js](src/media.js) · [src/pcm.js](src/pcm.js) | Call lifecycle, peer connections, caption normalization, measurement and resampling |
| [src/avatars.js](src/avatars.js) · [src/faces.js](src/faces.js) · [src/expression.js](src/expression.js) | Renderer adapters, presets, speech segmentation and performance direction |
| [src/vision.js](src/vision.js) · [src/composite.js](src/composite.js) · [src/gesture-worker.js](src/gesture-worker.js) | Capture permissions, canvas, outbound track switching and local landmarks |
| [src/review.js](src/review.js) · [src/practice.html](src/practice.html) | Returned clips, reusable PCM takes, frame observations and fictional tasks |
| [tests](tests) · [scripts](scripts) | Offline regression tests, bundling and artifact validation |

To review one private v6 scorecard export locally, supply its path to the [summary tool](.agents/skills/duplex-evaluation/scripts/summarize.mjs). It reports sample counts, timing medians, ratings and high-trust errors. It separates call limits, planned Anam durations and observed switches to voice (`anam-to-voice`). A planned switch alone cannot show how much video a caller saw. See the [scorecard contract](.agents/skills/duplex-evaluation/references/trials.md#scorecard-contract). Free text, face IDs and file paths stay out of the report.

~~~sh
node .agents/skills/duplex-evaluation/scripts/summarize.mjs /path/to/Duplex-runs.json
~~~

## Privacy and limits

- The hosted app relies on each visitor’s own paid accounts. Only enter keys on a deployment you trust. The call timer is a convenience and cannot cap your provider invoice.
- The desktop server assumes one trusted operator and binds to loopback. The [Codespaces adapter](.devcontainer/studio.mjs) accepts API requests only from the configured forwarded origin. Keep that port private. Neither server should be published as a shared service.
- Sharing a camera sends frames to the selected GPT session even with local gesture processing off. Screen share requests no system audio. Muting the mic leaves video active. Start a fresh call to reset conversational context. Provider retention policies still apply.
- The JSON export includes prompts, notes, face IDs and cue labels. Clips can repeat private content. Inspect files before sharing. Never commit real participant data, recordings, secrets, signed URLs or dashboard screenshots.
- A floating always-on-top window was discussed and parked. Desktop control, live business integrations, robotics and autonomous social agents remain outside v6. The current evidence supports a working prototype and qualitative preferences. Nuplex parity, incremental value, profitability and a 10× uplift remain open questions.
