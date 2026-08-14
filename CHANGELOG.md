# Changelog

All notable ThinkBack changes are recorded here.

## [0.2.1] - 2026-08-15

### Changed

- Place the active Practice prompt before Risk Radar so mobile testers reach the answer sooner.
- Show explicit native progress and a more compact two-column mobile step navigator.
- Keep mobile Practice actions reachable with safe-area-aware sticky controls and more space between answer choices and notes.
- Preserve pending Practice drafts when leaving the route or using browser history.
- Support Command/Ctrl+Enter submission while preserving ordinary multiline Enter behavior.
- Show a busy state during save/compare to discourage repeated submission.

### Evidence

- Triaged five voluntary, maintainer-relayed completion reports across three mobile and two desktop setups.
- Added regression coverage for progress, mobile layout, draft preservation, keyboard submission, and busy-state behavior.
- See [0.2.1 release notes](docs/RELEASE_NOTES_0.2.1.md).

## [0.2.0] - 2026-08-14

- Complete the two-phase Blind Review: preserve process notes before explicit outcome reveal, then record a neutral outcome relationship and reusable lesson.
- Add a direct 5-minute fictional walkthrough using bundled Practice content.
- Add a versioned static-asset service worker, web app manifest, offline status, and cold-start offline coverage.
- Add a production restore UI with local validation, preview, Merge/Replace modes, safety export, transactional commit, and file-size guard.
- Add the public OSS foundation, CI, security/privacy documentation, and release evidence.
- Preserve all existing local-first, immutable snapshot, append-only amendment, Wait/Pass, and no-advice invariants.
