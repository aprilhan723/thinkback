# ThinkBack 0.2.1 Release Notes

Status: released and deployed on 15 August 2026.

## Why this maintenance release exists

Five real testers voluntarily told the maintainer that they completed the fictional Mellow Cup walkthrough. The reports covered iPhone/Safari, Galaxy/Chrome Mobile, Mac/Chrome, Windows/Edge, Korean, and English. They were relayed by the maintainer, not independently observed or inferred from analytics.

## Changes

- The active Practice prompt now appears before Risk Radar, reducing mobile scrolling before the answer field.
- The six-step state uses a visible native progress bar and a compact two-column mobile navigator.
- Mobile actions are sticky and safe-area-aware, and small screens receive more breathing room around controls.
- Pending drafts are flushed during route changes, browser history navigation, page hiding, and backgrounding.
- Command/Ctrl+Enter submits the multiline response; ordinary Enter still creates a new line.
- Saving disables Practice navigation and announces a visible saving/comparison state.

## Report triage

| Observation | Disposition |
|---|---|
| Long mobile scroll before answering | Reproduced; accepted and covered by layout tests |
| Mobile keyboard can obscure the next action | Accepted; sticky safe-area actions added; real-device retest remains recommended |
| Progress is too subtle | Reproduced; accepted and covered by unit/E2E tests |
| Enter did not advance a single-line field | Practice uses a multiline field; Command/Ctrl+Enter added without changing ordinary Enter |
| Previous answer is hard to review | Accepted in part; compact step navigation remains available for revisiting answers |
| Long placeholder looked prefilled | Not reproduced; the current Practice answer field has no placeholder |
| Browser Back reset the walkthrough | Reproduced as a pending autosave race; fixed and covered by E2E |
| Selection and memo areas feel tight on small screens | Accepted; spacing and mobile action layout improved |
| Result wait looked unresponsive | Accepted; busy state disables repeat action and shows progress text |

## Verification

- Full release gate passed on 15 August 2026: TypeScript checks and build, 136 Node tests, 3 focused PWA/hosted-header tests, and 14 Chromium E2E tests completed with zero failures or skips.
- GitHub CI run 17 passed for pull request #7, which was squash-merged as commit `92554b11ff48dbc0e23f46f98c9f883dabf2de0b`.
- Production deployment `dpl_H32uNQhdnmci9xeRjtpL9FfoPoEq` reached `READY` and serves [thinkback-eight.vercel.app](https://thinkback-eight.vercel.app).
- A fresh 320px Chromium production pass returned HTTP 200 with zero console/page errors, no horizontal overflow, only the production origin requested, a visible two-column navigator, draft preservation through browser history, Command/Ctrl+Enter submission, and a successful offline reload from `thinkback-shell-v0.2.1`.
- The production deployment error/fatal log scan returned no entries in the first post-deploy hour.
- Known manual limit: automated Chromium checks cannot reproduce the exact iOS virtual-keyboard viewport. The safe-area/sticky-control mitigation is covered structurally, but an iPhone retest remains useful.

## Privacy and data compatibility

No schema, import/export, authored-record, analytics, telemetry, external-AI, or network-origin behavior changes. The static cache name advances to 0.2.1 so clients receive a coherent shell update.
