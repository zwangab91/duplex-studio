# Studio environments and reproducible releases

## Match the site to its credential store

| Surface | Where credentials live | First check |
| --- | --- | --- |
| [Vercel production](https://duplex-studio.vercel.app/) | One-hour tab cookie or opt-in 30-day cookies for individual provider fields | Check the production host, browser profile, expiry labels and temporary overrides. |
| [GitHub Pages](https://zwangab91.github.io/duplex-studio/studio/) | No keys | Open live Studio for rendering. A recorded take stays in its original tab. |
| Private Codespace | Server RAM per tab, one hour idle or until a restart | Open private forwarded port 4173 in a browser. The adapter ignores provider environment variables. |
| Local Node | Tab RAM, then Mac Keychain when available, then local environment | Open the private link for the current process. Different ports have separate browser preferences. |

### Hosted request path

`api/studio.js` handles `POST /api/studio`. Match `X-Studio-Action` and `X-Studio-Tab` with the route in `src/api.js`. A 503 before setup can mean the deployment is outside production or is missing its production domain or session secret. A 403 can mean the host, Origin or tab ID failed validation. A 428 means a required provider field is unavailable. For 413 check the 4 MiB hosted portrait limit and multipart overhead. Check configuration by name and presence only.

**Use for 1 hour** stores temporary overrides for this tab. **Remember on this device** sends `storage: "remember"` with the `keys` action. When `includeTemporary` is true it moves this tab’s temporary fields into remembered storage alongside the new values. Each saved field gets its own 30-day expiry. Reading status or editing a different field leaves that date alone. A temporary override masks the remembered entry. **Forget** and **Forget all saved keys** remove browser entries via `forgetDevice`. A running call and a temporary override can both survive forgetting a saved field.

The server encrypts cookies and returns presence and expiry metadata. The browser stores numeric call preferences separately from credential cookies. A restored duration does not establish key availability. Use a separate test profile with synthetic inputs to check refresh, a fresh tab, temporary precedence, individual removal, expiry and profile isolation. Never print or export cookie contents. Use `tests/hosted.test.mjs` for repeatable cases without provider calls.

For Nuplex, a successful **Check key** verifies a usage request. Resolve any limit warning before **Check brief**. The latter requests and discards a single-use token, with no microphone or live conversation. A brief rejection alone is no reason to replace a working key.

## Local launch diagnosis

Use Node.js 22.13 or newer. The source launcher changes into its own directory, adds common Homebrew locations and runs `node server.mjs --open`. The package uses only built-in runtime modules locally. Remote SDKs, thumbnails, optional model downloads and live services need connectivity.

| Symptom | Check | Recovery |
| --- | --- | --- |
| Old version still visible | Page title and Terminal header | Use the newest v6 tab. Multiple listeners can coexist on different ports. |
| UI loads, API calls fail locally | Current private launch URL, original browser tab and session storage | Open the current link from that Terminal. A new server produces a new value. |
| Downloaded duplicate blocked by macOS | Source provenance and whether an original trusted checkout is available | Dismiss the duplicate. Use the known local source checkout and its standard launch instructions. Leave security controls in place. |
| Saved inputs appear empty | Provider presence label | Empty inputs preserve entries. Check the selected providers and temporary override first. |
| Camera blocked | Browser permissions, OS camera or screen-recording access, secure context | Re-request from an explicit click after resolving permission. Preserve voice. |
| Avatar missing with working voice | Separate renderer entitlement, quota, CDN access and autoplay | Isolate with Sync test when a paid trial is intended. |
| Save partially fails | Per-field statuses and login keychain availability | Verify which entries succeeded before retrying. A batch is not atomic. |

`server.mjs` binds `127.0.0.1` starting from `DUPLEX_PORT` or 4173. It retries ten successive ports on address conflicts. It validates the Host and request target, caps the HTTP body at 5,300,000 bytes and delegates to the bundled worker. The browser moves the launch fragment into session storage and removes it from the address bar. Treat launch and tab IDs as private. Avoid Terminal screenshots.

## Local credential lifetime

`POST /api/status` returns provider presence, local storage availability, saved, temporary, environment and lock state. Presence reflects configuration, not validity. `POST /api/keys` supports temporary, save, promote and forget. Require matching Origin and `X-Studio-Tab` plus the current `X-Studio-Launch` locally. Ordinary requests use JSON with a 110,000-byte application cap. The three portrait upload routes take multipart with a larger cap.

| Source | Lifetime and behavior |
| --- | --- |
| Temporary tab override | Highest priority. RAM map keyed by random tab ID, up to 64 entries. One hour idle expiry. Same-tab refresh needs session storage. Server restart clears it. |
| macOS Keychain | One version-independent item per provider under `com.duplex-studio.local.credentials.v1`. v4–v6 share entries on the same account. |
| Environment | Last fallback. Source server reads local `.env` when available. Standalone reads exported variables only. `GOOGLE_API_KEY` can back up `GEMINI_API_KEY`. |

`macKeychain` uses the system security utility with fixed argument lists. It checks item metadata for the initial status, passes writes as hexadecimal data via stdin, serializes edits and verifies each write or removal. A locked lookup can fail instead of silently changing accounts. Never inspect secret values to demonstrate persistence. The user can save entered fields, promote temporary values, clear temporary overrides or forget individual saved items. Forgetting an item does not revoke it at the vendor. Never promote environment credentials automatically.

The browser has to receive newly typed values briefly in the dialog. The service should return only scoped material. Avoid raw upstream errors, SDP, tokens, signed socket URLs and actual key material in logs. API 403 can mean local launch or origin rejection. Local 428 means a required field is absent. A sanitized 502 can include the provider's own HTTP status. Check authentication, balance, access, model or face, concurrency and timeout in that order as indicated.

## Build and publish

For each sync, compare recent changes with the README, operator guide, decision history and relevant repo skills. Update examples, request fields, timeouts, credential lifetimes and scorecard interpretation together with the code they describe. Record the evidence for a live claim separately from mock coverage.

From the repository root use the following.

~~~sh
npm run build
npm run validate
npm test
npm run package:mac
npm run build:vercel
npm run build:pages
git diff --check
git status --short
~~~

The bundler recreates `worker/index.js`. The server imports that module on startup. Restart after changes. Build also recreates `dist/` and uses an empty manifest when no local hosting configuration exists. Do not publish a machine's hosting project ID. The artifact validator imports a data URL to check ESM parsing and `default.fetch`.

The standalone command inlines the bundled handler and adapter and strips local dotenv loading. The browser check is for preview, mic tests and manual scoring only. Neither artifact contains saved runtime keys. Keep `dist/` out of `main`. Track the regenerated `worker/index.js` with application source changes. For a clean release verify the executable bit, shell syntax on macOS, JavaScript syntax, private startup behavior and equality of current source and generated worker.

| Target | What to publish when it changes | How to verify |
| --- | --- | --- |
| GitHub `main` | Reviewed source, bundled worker, tests, guides and repo skills | Confirm the intended origin and branch. Compare `git rev-parse HEAD` with `git ls-remote origin refs/heads/main`. Inspect any divergence before pushing. |
| Vercel production | Hosted client from `scripts/vercel.mjs` plus `api/studio.js` and the shared handler | Verify the canonical URL serves the corresponding assets. Check status in an isolated browser and confirm absent keys stay absent. No provider call is needed. |
| GitHub `gh-pages` | Only files built into `dist/pages/` | Compare that directory with the branch tree. Verify the static Studio preview and both research links after publication. |

For documentation and analysis-only edits, verify the production inputs and preview outputs are unchanged. Avoid republishing identical builds or rotating `STUDIO_SESSION_SECRET`. Rotation invalidates both temporary and remembered cookies.

For a public repository, review the entire staged tree including generated text. Exclude credentials, local hosting state, real scorecards, private research, user assets and browser captures. Preset thumbnails are remote examples. Respect provider rights independently of repository visibility. A public source repository is not an authenticated multi-user service.
