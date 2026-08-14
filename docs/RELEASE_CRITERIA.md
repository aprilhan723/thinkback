# Release Criteria

Status: blocking gates for the canonical next product
Related: `docs/PRODUCT_SPEC.md`, `docs/TEST_PLAN.md`, `docs/PRIVACY_BOUNDARY.md`

No public or migration-enabled release is ready until every applicable gate below has evidence. “Not tested,” “not configured,” and “planned” do not pass a gate.

## 1. Product and language gate

- Canonical product statement, supporting statement, landing copy, and complete disclaimer match `docs/UX_COPY.md`.
- Working name comes from one `productConfig.name` value; changing it updates intended copy without changing database/export identifiers.
- Starter and Deep modes share canonical records and use the terminology in `docs/DOMAIN_MODEL.md`.
- Decision Color always includes the current-pattern qualifier and never ranks, diagnoses, or predicts.
- Risk Radar clearly evaluates process only and shows status with text plus a non-color cue.
- Wait and Pass are first-class and carry no penalty, shame, or reduced completion state.
- “I do not know” and unresolved claims are accepted.
- No stock pick, recommendation, price target, expected return, position size, readiness-to-buy, safety-from-checklist, trade urgency, leaderboard, streak, or trade celebration appears.
- No single result is labeled skill, luck, good judgment, or poor judgment.

Evidence: approved copy inventory, prohibited-language scan, product/legal review record, and screenshots/accessibility snapshots of required qualification surfaces.

## 2. Domain and immutability gate

- Persisted records validate against schema version 2 with stable codes.
- Starter/Deep switching preserves IDs, values, and history.
- DecisionSnapshots become immutable at lock and carry a verified content hash.
- All post-lock changes are append-only DecisionAmendments; original and chain remain readable.
- Blind Review stores reasoning phase before outcome reveal.
- DecisionProfile, Risk Radar, Calibration, and Learning Path identify source records and derivation version.
- Calibration enforces minimum sample and shows sample size/non-prediction qualification.
- Whole-history deletion remains possible under explicit deletion semantics without enabling silent Snapshot mutation.

Evidence: schema tests, mutation-rejection tests, history reconstruction tests, hash verification, and mode compatibility tests.

## 3. Migration and data-integrity gate

- Every legacy root, Passport, and Receipt fixture maps or is retained as raw LegacyImport with warnings.
- `dailyCompleted`, all Passport fields, all Receipt fields, challenge, outcome, reflection, confidence, review date, unknown keys, and malformed values have explicit tested treatment.
- Migration creates a recoverable raw backup before activation and never calls it successful if download fails.
- Source v1 remains unchanged through staging/activation and is not removed automatically.
- Mapping creates no fabricated PracticeAttempt, Claim, EvidenceItem, Risk Radar status, company link, action state, or skill/luck verdict.
- Activation is transactional, verified, idempotent for the same checksum, and recoverable after abort/restart.
- User can inspect migrated records before separately choosing legacy cleanup.
- Version-2 export/import round trip preserves IDs, timestamps, Snapshot hashes, raw legacy envelopes, and warnings.
- Quota/unavailable-storage/future-schema failures preserve source and visible drafts.

Evidence: migration test matrix, before/after checksums and counts, forced-failure results, rollback rehearsal, and signed migration review checklist.

## 4. Backup, import, and deletion gate

- Complete and subset exports are local, validated, checksummed, and warn that files contain plaintext private reasoning.
- A production export can be restored through the production import UI.
- Import validates and previews before mutation; Merge/Replace behavior is explicit and transactional.
- Invalid, conflicting, future-version, and interrupted imports leave existing data unchanged.
- Delete-one respects history semantics.
- Delete-all offers export, confirms exact scope, removes every targeted canonical/derived/draft/consent/user-cache record, verifies stores, and reports partial failure.
- Copy explains that downloaded files and previously consented remote copies are outside local deletion.

Evidence: round-trip and destructive-flow end-to-end tests plus manual recovery rehearsal.

## 5. Privacy and network gate

- Current request ledger lists every origin, trigger, method, field class, consent path, and offline behavior.
- Full core workflow completes with network blocked after app assets are available.
- No user or derived record leaves the browser by default.
- No analytics, telemetry, session replay, remote font/script, auto-fetch, or external AI is enabled by default.
- Every optional request has explicit field/destination/capability consent and payload preview; refusal leaves core functional.
- Optional AI, if included, cannot output prohibited advice and has documented provider retention/training/subprocessor terms.
- Production logs, URLs, referrers, crash reports, and console contain no user records.
- Privacy page accurately distinguishes hosted static requests, local storage, optional transmissions, exports, and deletion limitations.
- Hosting has reviewed CSP, frame protection, Referrer Policy, Permissions Policy, HTTPS, MIME, and cache/update headers.

Evidence: intercepted-request tests, offline E2E, consent screenshots/accessibility output, header scan, provider/privacy review, and request-ledger approval.

## 6. Accessibility gate

- WCAG 2.2 AA automated checks pass with no critical/serious issues across all routes and major states.
- Both canonical loops, migration, backup/restore, consent, and deletion complete by keyboard only.
- Manual screen-reader matrix in `docs/ACCESSIBILITY_REQUIREMENTS.md` has no blocker.
- Focus, live announcements, validation, programmatic selection, locked/read-only state, and blind reveal behave as specified.
- Decision Color, Risk Radar, charts, calibration, errors, and selection never rely on color/geometry alone.
- 200% zoom, 320 CSS-pixel reflow, text spacing, forced colors, reduced motion, touch targets, mobile safe areas, and virtual keyboard pass.
- Known minor exceptions have owner, user impact, workaround, approved deadline, and release approval; privacy/data-loss/destructive-action blockers cannot be waived.

Evidence: automated reports, manual matrix, keyboard scripts, contrast measurements, responsive captures, and exception register.

## 7. Offline/PWA gate

- Valid manifest, icons, start URL, display mode, theme metadata, and installation explanation pass supported-browser checks.
- Public shell and complete core workflow load on a cold offline restart after installation/cache preparation.
- Canonical deep routes work online and offline.
- Versioned cache/update process cannot mix incompatible runtime/schema versions.
- Update failure preserves records/drafts and offers recovery.
- Service worker performs no background user-record transmission and stores no optional user payload unless separately specified.
- Installability/offline claims are absent until these checks pass.

Evidence: PWA audit, offline E2E, update/rollback matrix, and service-worker request/cache inspection.

## 8. Security gate

- Threat model covers local storage, same-origin script compromise, exported files, import parser, optional AI/network, service worker, and shared browser profiles.
- Persisted/imported user strings render inertly; no unsafe HTML/eval path.
- CSP allowlist and dependency inventory are reviewed; no secrets exist in client bundle, storage, exports, logs, or source maps.
- Import defends against malformed data, prototype pollution, checksum mismatch, and resource exhaustion.
- Dependency/security scanning commands defined by the eventual repository pass, with findings triaged.
- Destructive actions and migration cannot be triggered through hidden/automatic behavior.

Evidence: security test results, dependency inventory, threat-model approval, header results, and high-severity finding disposition.

## 9. Test and CI gate

- Repository defines actual, documented commands for formatting/linting, type checking, unit/integration tests, build, E2E, accessibility, and offline/PWA validation as applicable.
- `AGENTS.md` lists only commands that exist.
- CI runs required commands on the supported runtime and blocks merge/release on failure.
- Test coverage includes Starter, Deep, invariants, migration, storage failures, import/export/deletion, privacy/network, accessibility, offline/PWA, and copy/configuration.
- No privacy, migration, Snapshot immutability, restore, deletion, or accessibility-critical test is skipped/quarantined.
- Exact release commit/build/artifact and validation results are recorded.

Current source-release status (0.2.0): **automated gate met**. On 2026-08-14, `pnpm run check` passed TypeScript checking, 132 unit/integration tests, 2 PWA contract tests, and 14 Chromium end-to-end tests with zero failures or skips. The checked-in GitHub Actions workflow runs the same gate on Node.js 22. `node --check script.js` is the current JavaScript syntax check; the project has no separate formatter or linter. Dedicated automated WCAG tooling, the manual screen-reader matrix, production deployment/header validation, and rollback rehearsal remain required before a hosted production release. `docs/REPO_AUDIT.md`, sections 9 and 19, is historical evidence of the pre-data-layer repository.

Current maintenance-release status (0.2.1): **automated and hosted gates met**. On 2026-08-15, `pnpm run check` passed TypeScript checking and build, 136 Node tests, 3 focused PWA/hosted-header tests, and 14 Chromium E2E tests with zero failures or skips; GitHub CI run 17 passed the same gate. Production deployment and a fresh mobile-width/offline browser pass are recorded in [the 0.2.1 release notes](RELEASE_NOTES_0.2.1.md). The exact iOS virtual-keyboard viewport remains a documented manual-device retest rather than an automated claim.

## 10. Deployment and operations gate

- Production/staging deployment configuration is version-controlled and reproducible.
- Static asset versions, service-worker version, app build, schema version, and content versions are traceable.
- Rollback plan is rehearsed and cannot downgrade/mutate user records destructively.
- Monitoring, if any, respects the opt-in privacy boundary and does not collect user records.
- Support documentation covers storage failure, corrupted legacy data, failed migration/import, offline update, export protection, and deletion limitations.
- Release notes identify schema/content/privacy/network changes and user action required.
- No placeholder control or undocumented unfinished feature is presented as working.

Evidence: staging sign-off, deployment/rollback rehearsal, artifact checksums, support runbook, and release notes.

## Release decision record

Each release decision records:

- version/build/commit and schema/content versions;
- gate owner and evidence link for sections 1–10;
- exact commands run and exit results;
- commands/checks that could not run and why;
- unresolved exceptions and approvals;
- request-ledger changes;
- migration compatibility range and rollback status; and
- final Go/No-Go with accountable approvers.

A deadline, demo, stakeholder request, or successful happy-path test does not override a failed data-integrity, privacy, immutability, restore, deletion, or accessibility gate.

## Historical documentation-only task completion

The following criteria applied to the earlier canonical-documentation task only and are retained as historical context; they are not the completion criteria for later runtime work:

- Required documentation files exist and agree on canonical terminology.
- Current behavior is clearly separated from future requirements.
- No runtime or output artifact changed.
- Existing JavaScript syntax validation still passes.
- Pre-existing repository file hashes remain unchanged.
