# Maintaining ThinkBack: Evidence Before Outcomes

## Project in one sentence

[ThinkBack](https://github.com/aprilhan723/thinkback) is an MIT-licensed, local-first decision-learning journal that helps people preserve and review their reasoning without providing investment recommendations.

Public demo: [thinkback-eight.vercel.app](https://thinkback-eight.vercel.app)

## Why the project exists

Outcome bias makes it easy to rewrite the story of a decision after its result is known. A profitable result can make weak reasoning look sound, while an unfavorable result can make a careful process look foolish. ThinkBack separates the process evidence from the later outcome.

The project is not a stock picker, portfolio tracker, or prediction tool. It does not produce buy, sell, or hold recommendations, price targets, expected returns, or position sizes.

## The integrity model

### Immutable Decision Snapshots

A user can lock what they believed, what must happen, what could change their mind, and when they plan to review. The original snapshot is immutable within retained history. Later changes are append-only amendments, so the current view can show what changed without silently rewriting the original.

### Blind Review

The two-phase review flow saves a process review before outcome information is revealed. Only after that review is preserved does the user explicitly move to a neutral outcome category and reusable lesson. The software does not label one result as proof of skill or luck.

### Local-first privacy

Core authored records stay in the browser. The app requires no account and adds no analytics, telemetry, external AI, market-data request, or authored-record upload. Static hosting still receives ordinary asset-request metadata. The [privacy boundary](PRIVACY_BOUNDARY.md) and [request ledger](REQUEST_LEDGER.md) document that distinction.

## Architecture and threat model

ThinkBack deliberately uses a small static runtime, versioned TypeScript domain modules, IndexedDB repositories, a legacy-storage adapter, and a versioned service worker. The core works offline after the public shell is available.

- [Architecture and domain model](DOMAIN_MODEL.md)
- [Threat model](THREAT_MODEL.md)
- [Product specification](PRODUCT_SPEC.md)
- [Accessibility requirements](ACCESSIBILITY_REQUIREMENTS.md)
- [Test plan](TEST_PLAN.md)
- [Hosted deployment and rollback runbook](DEPLOYMENT.md)

## Verifiable maintenance evidence

As of 15 August 2026, ThinkBack is a new public repository with 0 GitHub stars and 0 forks. This case study makes no adoption, download, performance, or security-certification claim.

The repository does provide inspectable maintenance evidence:

- 136 Node tests: 133 domain, integration, and UI-contract tests plus 3 maintainer-document evidence checks;
- 3 focused PWA and hosted-header tests;
- 14 browser E2E tests covering keyboard/mobile flows, offline restart, local export/restore, fictional Practice, conflict recovery, and immutable snapshots;
- a required [GitHub Actions release gate](https://github.com/aprilhan723/thinkback/actions/workflows/ci.yml);
- a Git-connected production deployment with a tested rollback and restoration path;
- a public, privacy-safe [feedback form](https://github.com/aprilhan723/thinkback/issues/new?template=public_beta_feedback.yml) and [beta tracking issue](https://github.com/aprilhan723/thinkback/issues/3); and
- a chronological [OSS release evidence record](OSS_RELEASE_EVIDENCE.md).

## How Codex supports maintenance

Codex has supported bounded maintainer work through reviewable artifacts: repository and architecture audits, issue planning, scoped implementation, regression tests, privacy and accessibility checks, deployment verification, rollback rehearsal, documentation, and GitHub/Linear coordination. Commits, pull requests, CI results, and deployment records remain the source of truth.

This is not evidence that every generated change is correct. The workflow requires narrow diffs, repository instructions, automated checks, browser verification where relevant, and explicit maintainer authorization before merge or external submission.

## What API credits would support

API credits would be used for public-code and maintainer-metadata workflows:

1. structured pull-request review against privacy, immutability, accessibility, and offline invariants;
2. triage of voluntary beta reports into redacted, reproducible issues;
3. changelog, release-note, and release-gate consistency checks;
4. accessibility regression analysis over public UI changes and test output; and
5. privacy-safe threat-model and request-ledger review.

Private decision records, ThinkBack exports, analytics, hidden telemetry, credentials, and unrelated personal data would not be sent. A maintainer would review every proposed issue, fix, and release.

## Current limits and next evidence

The project is early and makes no adoption, retention, download, or testimonial claim. In the first beta round, five real testers voluntarily reported to the maintainer that they completed the fictional walkthrough across three mobile and two desktop setups. These maintainer-relayed reports were not independently observed and were not inferred from analytics. They produced a scoped [maintenance issue](https://github.com/aprilhan723/thinkback/issues/6), regression tests, and the deployed [0.2.1 Practice-flow maintenance release](RELEASE_NOTES_0.2.1.md) described in the [public testing guide](BETA_TESTING.md).
