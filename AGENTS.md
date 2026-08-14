# ThinkBack Repository Instructions

## Product purpose

This repository contains a local-first decision-learning prototype for self-directed investors. The product helps people examine how they decide; it does not tell them what to buy. Read `docs/PRODUCT_SPEC.md` before changing product behavior and `docs/REPO_AUDIT.md` before changing architecture or persistence.

## Product invariants

- Never provide stock picks; buy, sell, or hold recommendations; price targets; expected-return forecasts; or position-sizing recommendations.
- Do not add broker integration, a live market feed, social trading, performance leaderboards, trading streaks, or trade-celebration effects to the initial product.
- Treat Wait and Pass as first-class user decisions. Accept “I do not know” and unresolved claims.
- Never imply that a completed checklist makes an investment safe or that the user is ready to buy.
- Never label a single outcome as proof of skill or luck.
- Keep the local-first core fully usable offline and without an account.

## Repository layout

- `index.html`, `styles.css`, `script.js`, `legacy-storage.js`: current static UI runtime, hash router, and encapsulated legacy-storage adapter.
- `src/config/product.js`, `src/content/en.js`, `src/ui-routing.js`: central product metadata, English UI catalog, and pure hash-route definitions used by the static UI.
- The remaining `src/` modules are the version-2 TypeScript domain, validators, repositories, migration, onboarding, Decision Color, Company Mission, Decision Snapshot, versioned fictional Practice content/logic, and local import/export services. The static UI activates the versioned repositories for settings, assessments, Practice, Companies/Evidence, Decision drafts, immutable Snapshots, at-lock Risk Radar, append-only Amendments, and Review drafts. Earlier v1 records remain on the legacy adapter until the user-initiated backup-before-migration flow runs.
- `tests/`: isolated Node integration tests for IndexedDB, migration, repositories, immutability, import/export, Practice behavior, and static UI contracts, plus focused Playwright browser tests.
- `package.json`, `pnpm-lock.yaml`, `tsconfig.json`: pnpm-managed TypeScript/test tooling. Generated `dist/` and `node_modules/` are ignored.
- `manifest.webmanifest`, `service-worker.js`, `icons/`: installable static shell and versioned public-asset cache. The worker must never read or cache user records.
- `.github/`: public issue/PR templates and the required CI workflow.
- `docs/`: audit and canonical next-version requirements.
- `outputs/`: historical/generated prototype copies and ZIP artifacts. Do not edit these as source.
- There is no UI framework, bundler, lint command, or production hosting configuration. Playwright is the focused end-to-end runner and GitHub Actions runs the release checks.

## Actual build and test commands

Use the pinned pnpm package manager declared by `packageManager` in `package.json`. Available commands are:

```bash
pnpm run typecheck
pnpm run build
pnpm run test
pnpm run test:pwa
pnpm run install:e2e
pnpm run test:e2e
pnpm run check
node --check legacy-storage.js
node --check script.js
```

`pnpm run build` compiles/copies the `src/` modules to ignored `dist/`; it does not bundle or replace the root static UI. Run `pnpm run install:e2e` once to install the pinned local Chromium runtime. There is no repository-provided lint or automated screen-reader command; `test:pwa` covers manifest/cache contracts and E2E covers cold offline restart. Report every applicable command that could not be run and why.

## Architecture rules

- Read the closest applicable `AGENTS.md` before editing.
- Inspect existing code before adding a parallel implementation; reuse compatible components and behavior.
- Keep the working product name in one product configuration value. Never scatter the name through feature code.
- Keep user-facing English in the central message/content system described by `docs/UX_COPY.md`; never hardcode user-facing English inside feature components.
- Do not introduce a framework, broad refactor, or new storage system as part of unrelated feature work.
- Never add a placeholder control that appears to work. Disable it and label it unavailable, or omit it.

## Data-integrity rules

- Follow `docs/DOMAIN_MODEL.md` and `docs/MIGRATION_PLAN.md`.
- Never perform a destructive migration or silently discard a legacy record.
- Never mutate a locked `DecisionSnapshot`; later changes must be append-only `DecisionAmendment` records.
- Validate before activating migrated data. Preserve the original legacy value and a recoverable export until verification succeeds.
- Do not infer missing facts, convert legacy outcomes into skill/luck judgments, or fabricate links between records.

## Privacy and network rules

- Follow `docs/PRIVACY_BOUNDARY.md`.
- No user record may leave the browser without explicit, granular, informed consent.
- Never introduce an external request without documenting its destination, fields, trigger, retention expectations, failure behavior, and consent path.
- External AI, analytics, telemetry, remote fonts, and third-party scripts are off by default.
- Keep local-only and offline fallbacks functional when optional network features are unavailable.

## Accessibility rules

- Meet `docs/ACCESSIBILITY_REQUIREMENTS.md` and target WCAG 2.2 AA.
- Support keyboard-only use, clear focus, screen-reader state, 200–400% zoom/reflow, reduced motion, touch targets, and mobile safe areas.
- Never communicate Decision Color, Risk Radar status, errors, or selection through color alone.
- Test destructive actions, dynamic announcements, view changes, and immutable-record review accessibly.

## UX and copy rules

- Follow the canonical terminology and exact mandatory copy in `docs/UX_COPY.md`.
- User-facing production copy is English and must remain localization-ready.
- Decision Colors describe current tendencies, not rankings, diagnoses, or permanent personalities.
- Risk Radar evaluates decision-process completeness and pressure points, never company safety, expected return, suitability, or a trade recommendation.
- Use calm, editorial, reflective language. Avoid urgency, hype, gamified trading pressure, and brokerage-like visual signals.

## Testing requirements

- Follow `docs/TEST_PLAN.md`; add or update tests in proportion to the behavior changed.
- Migration work requires fixtures for valid, malformed, partial, and future-version records plus round-trip export/import coverage.
- Privacy work requires a request inventory and tests proving that the offline core sends no user records.
- UI work requires keyboard, screen-reader-state, responsive, and reduced-motion coverage.

## Definition of done

- Acceptance criteria and `docs/RELEASE_CRITERIA.md` are satisfied for the affected scope.
- Applicable validation commands have run successfully; unavailable commands are reported.
- Product invariants, privacy boundaries, immutable snapshots, and legacy records are preserved.
- Documentation and the English message catalog match behavior; no control or claim is presented as working when it is not.
- Unrelated user changes remain untouched.

## Code-review rules

- Preserve unrelated user work; never discard, reset, stash, or overwrite it.
- Prefer narrow changes and avoid broad refactors during feature work.
- Review migrations for rollback/recovery, privacy changes for request scope, and copy changes for prohibited advice/readiness implications.
- Reject mutation of locked snapshots, silent data loss, undocumented network calls, scattered product copy, inaccessible state, and untested destructive behavior.
- Never mark a task complete without running applicable validation and reporting exact results.
