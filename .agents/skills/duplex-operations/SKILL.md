---
name: duplex-operations
description: Run, verify or publish Duplex Studio on Vercel, GitHub Pages, Codespaces or a local Mac. Diagnose repeated API-key prompts, remembered credentials, provider checks and release mismatches.
---

# Operate and verify Duplex Studio

Work in the intended repository. Use [the operating checklist](references/operations.md) for launch, key persistence, packaging and failure signatures. Do not request secrets or a complete private launch link in chat.

1. Identify the site, revision, browser profile and tab. Vercel handles live setup. GitHub Pages is a preview. Codespaces and local Node run private servers. On a Mac, check the port and launch link before diagnosing credentials.
2. Use presence and expiry labels. Check temporary overrides, remembered fields, the active provider and safe error codes. Preserve the operator’s keys. Use synthetic values in an isolated test profile.
3. Rebuild from a clean checkout and run validation and tests. For the Mac launcher use the [packaging helper](scripts/package-mac.mjs). Run hosted builds after packaging because the main build recreates `dist/`.
4. Review exactly what will be published. For a repository sync, compare local HEAD with the remote branch before and after a normal push. Report the live release separately. A docs-only sync needs no change to running sessions or provider settings.

Report the revision, targets checked, tests and remaining gaps. Distinguish opening the UI, finding credentials, completing an offline simulation and making a live provider call.
