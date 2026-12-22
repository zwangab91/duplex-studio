---
name: duplex-operations
description: Start, verify, package or troubleshoot a local Duplex Studio checkout, macOS launcher, repeated API-key prompts, Keychain, environment settings and release hygiene.
---

# Operate a local build

Work in the intended repository. Use [the operating checklist](references/operations.md) for launch, key persistence, packaging and failure signatures. Do not request secrets or a complete private launch link in chat.

1. Identify the build, runtime, tab and server. Use the source launcher in a trusted checkout or `npm start`. A previous version can continue on another port. Do not close unrelated calls.
2. Diagnose access with masked state and provider names. Distinguish a missing launch value, missing credential, provider rejection and lack of model access. Preserve the operator's existing saved values.
3. For source or release changes run `npm run build`, `npm run validate` and `npm test`. To reproduce the v6 standalone launcher and preview, run `npm run package:mac` in this repo. The [packaging helper](scripts/package-mac.mjs) uses the current source and fails on unknown template changes.
4. Inspect the exact tracked tree for secrets, generated private material and machine-specific configuration. Verify a fresh clone or clean source copy before describing a release as reproducible.

Report version, tests and actual local readiness. Distinguish browser startup, configured credentials and a successful provider session. Creating a local package conveys no signing, notarization or public hosting status.
