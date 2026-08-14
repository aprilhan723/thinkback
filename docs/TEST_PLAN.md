# Canonical Test Plan

Status: required coverage for the next product version
Current test infrastructure: TypeScript plus Node test runner for the version-2 local data layer

This document defines the full target quality envelope. `tests/data-layer.test.mjs` covers IndexedDB initialization, migration/recovery, repositories, immutability, graph invariants, import/export, and validation. `tests/decision-snapshot.test.mjs` covers incomplete drafts, atomic lock success and failure, stale-lock rejection, SHA-256 consistency, frozen originals, append-only before/after updates, Wait/Pass, scoped export, and the no-request boundary. The Decision Color, share, Risk Radar, Practice, Company Mission, legacy storage, onboarding, UI behavior, shell, and focused browser suites retain their documented coverage; `tests/ui-shell.test.mjs` also checks the accessible Snapshot form/lock/update contracts. Browser accessibility scanning, automated screen-reader, full-product E2E, PWA, and deployment suites remain unavailable.

## Quality strategy

Testing must protect five product properties:

1. User reasoning is preserved and recoverable.
2. Locked Snapshots and Amendments obey immutability/history rules.
3. The offline core sends no user records.
4. Copy and derived features do not become investment advice, readiness, personality diagnosis, or single-result skill/luck verdicts.
5. Starter and Deep modes remain accessible views over compatible records.

Use deterministic clocks/UUIDs/content fixtures in automated tests. Never use live market feeds, broker accounts, production AI, or real user records in tests.

## Test layers

### Static and unit

- Schema validators and stable enum/message-key coverage.
- Domain derivations for Decision Color, Risk Radar, Decision Profile, Calibration, and Learning Path.
- Snapshot content hashing and mutation prevention.
- Amendment ordering and reference integrity.
- Routing, message resolution, and configurable product-name interpolation.
- Export checksum and record serialization.
- Consent decisions and request-payload construction.

### Storage and integration

- IndexedDB transactions, record reads/writes, indexes, and schema upgrades.
- Legacy migration, staging, verification, idempotency, failure recovery, and cleanup.
- Export/import merge and replace flows.
- Offline asset/content availability and service-worker updates.
- Optional-network boundary using intercepted requests and denied network by default.

### Component/accessibility

- Keyboard patterns, programmatic selection, focus movement, live regions, error associations, read-only Snapshot semantics, dialogs, and charts/tables.
- English message keys render without fallback/missing text.
- Starter/Deep views render the same record IDs and preserve task context.

### End to end

- First visit through Decision Color, Practice, Company Mission, Risk Radar, Snapshot, due Review Mirror, and updated Decision Profile.
- Deep Company Model through claims/evidence, Countercase, Thesis Lock, Amendment, Blind Review, and Calibration.
- Backup, restore, migration, deletion, offline restart, optional-network refusal/consent, and accessibility-critical flows.

## Starter Mode scenarios

1. New user can begin without account or network after assets are cached.
2. Decision Color allows a blended palette and always shows the current-pattern qualifier.
3. No result ranks colors, diagnoses personality, predicts performance, or restricts functionality.
4. Practice Case withholds explanation until a response is submitted.
5. “I do not know” and unresolved questions are valid and preserved.
6. Company Mission saves customers, need, and value exchange without requiring unsupported claims.
7. Risk Radar shows all six areas with text status and next investigation; no company-safety/readiness claim appears.
8. User can choose Undecided, Wait, Pass, or record Act with equal interaction weight and no celebration.
9. Decision Snapshot preview clearly explains immutability; lock preserves exact content.
10. Review Date is shown in Today when due without shame, streak, or trade pressure.
11. Review Mirror completes reasoning review before outcome reveal.
12. Decision Profile update shows evidence/sample context and no permanent-type language.

## Deep Mode scenarios

1. Switching Starter→Deep uses the same CompanyStudy/DecisionRecord IDs and retains all Starter data.
2. Switching back hides detail progressively without deleting Deep fields.
3. Atomic Claims support unresolved/stated/supported/challenged/resolved states.
4. Evidence links can support, challenge, or contextualize multiple claims and remain distinct from user assertions.
5. Source URLs are stored as references but are not fetched automatically.
6. Confidence accepts inclusive 0..1 through accessible percentage UI and preserves null/unknown.
7. Resolution criteria/date remain attached to the claim version seen at lock.
8. Countercase can be incomplete without converting Risk Radar into a trade recommendation.
9. Thesis Lock creates an immutable DecisionSnapshot with verifiable hash.
10. Every later change is a DecisionAmendment; original and full chain remain readable.
11. Blind Review prevents outcome content from DOM/accessibility tree before reveal.
12. Calibration appears only after configured minimum resolved sample and states sample size/non-prediction limits.

## Domain-invariant tests

- Search rendered messages and generated outputs for prohibited recommendation/readiness/return/position-sizing language.
- Verify `RiskRadarAssessment` has no price, return, safety, suitability, readiness, or recommendation field.
- Verify `DecisionColorAssessment` cannot produce rank, diagnosis, permanent type, or security action.
- Verify Wait and Pass are accepted anywhere Act is recordable.
- Verify one `DecisionReview` never writes skill/luck/good/poor judgment verdicts.
- Verify locked Snapshot update/delete APIs reject mutation while explicit whole-history deletion remains possible.
- Verify user-facing text comes from central English messages and product name from configuration.

## Migration tests

Use every fixture listed in `docs/MIGRATION_PLAN.md` plus:

- Exact checksum and raw-value preservation for root and each entry.
- Every `dailyCompleted`, Passport, Receipt, challenge, outcome, reflection, confidence, and review-date value is preserved or warned—never omitted silently.
- Passport mapping creates CompanyStudy fields but no fabricated Claim/Evidence/Radar result.
- Receipt mapping creates undecided DecisionRecord and immutable Snapshot without automatic CompanyStudy link.
- Legacy outcome text remains provenance only and never enters canonical review verdict/calibration.
- Invalid confidence is null plus warning; valid `0/50/100` becomes Confidence Level `1/3/5` and retains the original raw value in `LegacyRecord`.
- Successful migration leaves v1 unchanged; cleanup is separately confirmed.
- Rerun with same checksum is idempotent; changed checksum requires a new preview.
- Failure/abort/restart never activates partial v2 data.
- Migrated export reimports into empty storage with equal record counts, IDs, Snapshot hashes, raw legacy envelopes, and warnings.

## Storage, export, import, and deletion tests

- Save/reload every canonical object and nullable/unknown state.
- Simulate quota, unavailable IndexedDB, aborted transaction, corrupted index, and future schema.
- Failed save preserves visible draft and announces failure.
- Export contains correct schema, records, timestamps, checksum, and no secrets.
- Import validates fully before mutation and previews counts/warnings/conflicts.
- Merge deduplicates identical IDs/checksums and requires resolution for conflicts.
- Replace creates a pre-replace backup and is atomic.
- Invalid/future export changes nothing.
- Delete-one follows history rules; delete-all removes records, derived data, drafts, consent receipts, and user-data caches, then verifies emptiness.
- Exported files remain outside app deletion scope and copy states that limitation.

## Privacy and network tests

- Run the complete core workflow with all network blocked after installation/cached assets.
- Intercept all requests and assert that no user record, derived profile, company label, source URL, confidence, zone, state, or record ID leaves the browser by default.
- Verify no analytics, telemetry, session replay, remote font/image/script, URL auto-fetch, or error reporter request.
- Optional capability cannot send before payload preview and explicit consent.
- Consent is destination/field/capability scoped; denying or dismissing sends nothing.
- Revocation blocks future calls; failure does not fall back to another provider.
- Payload contains only previewed fields and excludes unrelated/history metadata.
- Offline/timeout/provider error preserves local records and local fallback.
- Logs, URLs, titles, query strings, referrers, and console output contain no user records.
- CSP and deployment request allowlist match the documented request ledger.

## Accessibility tests

Follow `docs/ACCESSIBILITY_REQUIREMENTS.md`:

- Automated WCAG checks for every route, mode, empty/loading/error/offline state, consent, migration, and destructive dialog.
- Keyboard-only completion of both canonical loops, export/import, and deletion.
- Programmatic state for Decision Color blend, Risk Radar statuses/zones, Receipt selection, decision state, and outcome reveal.
- Focus movement/restoration on route changes, dialogs, generated challenge, validation, and outcome reveal.
- Screen-reader manual matrix across Windows/macOS/iOS/Android.
- 200% zoom, 320 CSS-pixel reflow, text-spacing overrides, high contrast/forced colors, reduced motion, portrait/landscape, safe areas, and on-screen keyboard.
- Visualization text/table equivalence and keyboard/touch tooltips.
- No color-only status or red/green buy/sell meaning.

## Offline and PWA tests

- Installability criteria, manifest identity/icons, start URL, display mode, and accessible install explanation.
- First online visit caches only versioned public assets/content.
- Subsequent cold start and full core workflow work offline.
- Direct canonical routes load offline.
- Update installs safely without mixing incompatible runtime/schema assets.
- Unsaved drafts and database transactions survive/recover across update/reload as specified.
- Service worker does not cache user-record request bodies/responses or transmit in background.
- Clear application cache does not falsely report user records deleted; delete-all does not require clearing safe static assets.

## Copy and localization-readiness tests

- All visible/accessibility/error/notification messages resolve from English catalog.
- Product name is changed in one configuration fixture and updates all intended surfaces without changing stable storage/export identifiers.
- Required landing copy, disclaimer, Decision Color qualifier, Risk Radar qualifications, state note, Snapshot lock warning, and review warning appear exactly where required.
- No missing message keys, raw codes, sentence-fragment concatenation, or hardcoded feature-component English.
- Longer pseudo-localized strings do not clip or obscure controls.

## Security tests

- Stored/rendered HTML-like user text remains inert and round-trips exactly.
- Content Security Policy blocks unexpected script/style/connect origins without blocking offline core.
- Export/import does not execute content, permit prototype pollution, traverse files, or accept checksum mismatch.
- Optional-network secrets never enter client bundle, local database, export, logs, or error UI.
- Snapshot hash detects content mutation.
- Malformed persisted records fail validation without destroying recoverable raw data.

## Current automated commands

The repository currently provides:

```bash
pnpm run typecheck
pnpm run build
pnpm run test
pnpm run install:e2e
pnpm run test:e2e
pnpm run check
node --check legacy-storage.js
node --check script.js
```

The package scripts validate/compile `src/`, run data/storage and static UI tests, and run the focused Playwright onboarding suite. The two `node --check` commands check static runtime syntax. The browser suite does not replace automated screen-reader, full offline/PWA, complete-product E2E, or deployment validation. When host sandbox policy blocks Chromium process launch, the suite reports explicit skips and the same paths require browser-plugin/manual evidence.

## Evidence and failure policy

- CI results and required manual-test records are release artifacts.
- Flaky tests are failures until fixed or quarantined with owner, reason, scope, and expiry; privacy/migration/immutability/accessibility-critical tests cannot be quarantined for release.
- Never update a Snapshot/hash/fixture merely to make an unexplained failure pass.
- Report commands that could not run and do not call untested behavior complete.
