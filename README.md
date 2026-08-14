# ThinkBack

ThinkBack is a private, local-first decision-learning journal for self-directed investors. It helps people preserve what they believed before an outcome, examine gaps in their process, and review the reason separately from the result.

It does **not** provide stock picks, buy/sell/hold recommendations, price targets, expected-return forecasts, position sizing, or market predictions.

[![CI](https://github.com/aprilhan723/thinkback/actions/workflows/ci.yml/badge.svg)](https://github.com/aprilhan723/thinkback/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-0f766e.svg)](LICENSE)

## Try the hosted beta

[Open ThinkBack](https://thinkback-eight.vercel.app) and start with the 5-minute fictional walkthrough. Anything you choose to enter is stored in that browser, so avoid shared devices and export before clearing browser data. The host receives ordinary static-request metadata, but ThinkBack adds no analytics, telemetry, account, or authored-record upload.

## Why this is different

Most investment journals begin with positions and returns. ThinkBack begins with the quality and provenance of the reasoning:

- **Decision Snapshot** — lock the original wording and a local SHA-256 integrity hash before reviewing the outcome.
- **Append-only updates** — preserve the original and record later changes as visible amendments.
- **Two-phase Blind Review** — save a before-outcome process review, explicitly reveal the outcome phase, then record a neutral result category and reusable lesson.
- **Risk Radar** — surface deterministic, explainable process pressure points without scoring an investment or recommending an action.
- **Wait and Pass** — treat non-action as a valid decision, not a failed conversion.
- **Fictional Practice** — learn with three bundled cases before entering any real company or financial reasoning.
- **Local-first boundary** — no account, analytics, telemetry, external AI, remote fonts, or upload of authored records.

## Try it locally

Requirements: Node.js 22+ and the pinned pnpm version declared in `package.json`.

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm run build
python3 -m http.server 4173
```

Open `http://localhost:4173`. The 5-minute fictional walkthrough is available from the landing page.

After one successful online load, the versioned service worker can cold-start the static shell offline. It caches only public application assets; user records remain in IndexedDB/localStorage and are never placed in the asset cache.

The hosted build and rollback procedure are documented in [Hosted Deployment Runbook](docs/DEPLOYMENT.md). The public beta's headers, request inventory, fictional walkthrough, and cold offline restart have been verified.

## Verify the project

```bash
pnpm run typecheck
pnpm run test
pnpm run test:pwa
pnpm run install:e2e
pnpm run test:e2e
pnpm run check
```

`pnpm run check` is the release gate. The E2E suite covers keyboard/mobile onboarding, fictional Practice, immutable snapshots, local export/restore, privacy request boundaries, and a cold offline restart.

## Privacy and data safety

| Concern | Current behavior |
|---|---|
| Accounts | None |
| Authored records | Stored in this browser |
| Analytics/telemetry | None |
| External AI | None |
| Market/broker requests | None |
| Offline cache | Static public assets only |
| Export | Explicit plaintext JSON download with checksum |
| Restore | Local validation, preview, Merge/Replace choice, transactional commit |
| Locked decisions | Immutable snapshots plus append-only amendments |
| Delete all | Clears and verifies local versioned stores; downloaded files remain outside the app |

Static hosting still receives ordinary asset-request metadata such as IP address and user agent. See [Privacy Boundary](docs/PRIVACY_BOUNDARY.md) and [Request Ledger](docs/REQUEST_LEDGER.md) for the exact boundary.

## Architecture

ThinkBack deliberately uses a small static runtime rather than a framework:

- `index.html`, `styles.css`, `script.js` — accessible static UI and hash router.
- `src/` — TypeScript domain model, validators, deterministic rules, migrations, local repositories, and import/export engine.
- IndexedDB v2 — canonical versioned records and graph-validated transactions.
- `legacy-storage.js` — isolated adapter for preserved v1 localStorage data.
- `service-worker.js` — allowlisted public-shell cache with no user-record access.
- `tests/` — Node integration/contract tests plus Playwright browser tests.

Start with [Product Spec](docs/PRODUCT_SPEC.md), [Domain Model](docs/DOMAIN_MODEL.md), and [Threat Model](docs/THREAT_MODEL.md) before changing behavior or persistence.

## Current scope

Version 0.2.1 is a public-beta maintenance update focused on the complete Starter Mode loop and a clearer mobile/keyboard Practice flow. Deep Mode, background reminders, live market data, broker connections, and external AI are intentionally unavailable. General financial outcomes are not used to grade skill or luck. See the [changelog](CHANGELOG.md) for release details.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) and the repository `AGENTS.md`. Product, privacy, immutability, and accessibility invariants are release requirements, not optional style preferences.

Trying the public beta? Use the [privacy-safe beta feedback form](https://github.com/aprilhan723/thinkback/issues/new?template=public_beta_feedback.yml) and test with fictional or fully redacted data only.

Maintainers and prospective contributors can read the [public beta testing guide](docs/BETA_TESTING.md) and the evidence-linked [maintainer case study](docs/MAINTAINER_CASE_STUDY.md).

Security reports involving private decision data should follow [SECURITY.md](SECURITY.md), not a public issue.

## License

MIT © 2026 Shiyeon Han. See [LICENSE](LICENSE).
