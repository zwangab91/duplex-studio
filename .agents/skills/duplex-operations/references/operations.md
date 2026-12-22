# Local operation and reproducible release

## Launch diagnosis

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

## Credential lifetime

`POST /api/status` returns provider presence, local storage availability, saved, temporary, environment and lock state. Presence reflects configuration, not validity. `POST /api/keys` supports temporary, save, promote and forget. Require matching Origin and `X-Studio-Tab` plus the current `X-Studio-Launch` locally. Ordinary requests use JSON with a 110,000-byte application cap. The three portrait upload routes take multipart with a larger cap.

| Source | Lifetime and behavior |
| --- | --- |
| Temporary tab override | Highest priority. RAM map keyed by random tab ID, up to 64 entries. One hour idle expiry. Same-tab refresh needs session storage. Server restart clears it. |
| macOS Keychain | One version-independent item per provider under `com.duplex-studio.local.credentials.v1`. v4–v6 share entries on the same account. |
| Environment | Last fallback. Source server reads local `.env` when available. Standalone reads exported variables only. `GOOGLE_API_KEY` can back up `GEMINI_API_KEY`. |

`macKeychain` uses the system security utility with fixed argument lists. It checks item metadata for the initial status, passes writes as hexadecimal data via stdin, serializes edits and verifies each write or removal. A locked lookup can fail instead of silently changing accounts. Never inspect secret values to demonstrate persistence. The user can save entered fields, promote temporary values, clear temporary overrides or forget individual saved items. Forgetting an item does not revoke it at the vendor. Never promote environment credentials automatically.

The browser has to receive newly typed values briefly in the dialog. The service should return only scoped material. Avoid raw upstream errors, SDP, tokens, signed socket URLs and actual key material in logs. API 403 can mean local launch or origin rejection. Local 428 means a required field is absent. A sanitized 502 can include the provider's own HTTP status. Check authentication, balance, access, model or face, concurrency and timeout in that order as indicated.

## Build and publish

From the repository root use the following.

~~~sh
npm run build
npm run validate
npm test
npm run package:mac
git diff --check
git status --short
~~~

The bundler recreates `worker/index.js`. The server imports that module on startup. Restart after changes. Build also recreates `dist/` and uses an empty manifest when no local hosting configuration exists. Do not publish a machine's hosting project ID. The artifact validator imports a data URL to check ESM parsing and `default.fetch`.

The standalone command inlines the bundled handler and adapter and strips local dotenv loading. The browser check is for preview, mic tests and manual scoring only. Neither artifact contains saved runtime keys. Keep generated outputs outside version control. For a clean release verify the executable bit, shell syntax on macOS, JavaScript syntax, private startup behavior and equality of current source and generated worker.

For a public repository, review the entire staged tree including generated text. Exclude credentials, local hosting state, real scorecards, private research, user assets and browser captures. Preset thumbnails are remote examples. Respect provider rights independently of repository visibility. A public source repository is not an authenticated multi-user service.
