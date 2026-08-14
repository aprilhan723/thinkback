# OSS Release Evidence — 0.2.0

Prepared 2026-08-14 for the initial public source release.

## Product boundary

- Educational decision reflection only; no picks, recommendations, price targets, expected returns, position sizing, live feed, broker, ranking, streak, or trade celebration.
- Wait, Pass, and unresolved states remain first-class.
- Deep Mode and reminders remain unavailable and are labeled as future work.

## Differentiation delivered

- Direct fictional walkthrough using isolated Practice records.
- Immutable hashed Decision Snapshots and append-only amendments.
- Deterministic, text-explained Risk Radar.
- Two-phase Blind Review with a code-enforced before-outcome phase boundary.
- Cold-start offline shell with a static-only service-worker cache.
- Validated, previewed, transactional export/restore interface.

## Privacy/security evidence

- Request inventory: `docs/REQUEST_LEDGER.md`.
- Threat model: `docs/THREAT_MODEL.md`.
- CSP: same-origin scripts/assets, no object embedding, no external connections.
- Prohibited primitive scan: no analytics, telemetry, external AI, user-record request API, unsafe HTML, or eval path in the application runtime.
- Service-worker test asserts that cached asset declarations exist and the worker contains no user-record-store access.
- Secret and personal-path scans completed immediately before publication with no matches in tracked source candidates.
- `pnpm audit --prod` and full `pnpm audit` reported no known vulnerabilities on 2026-08-14.

## Verification record

Required commands:

```text
node --check script.js
pnpm run typecheck
pnpm run test
pnpm run test:pwa
pnpm run test:e2e
pnpm run check
```

Local release-candidate result on 2026-08-14:

- `node --check script.js`: passed.
- `pnpm run check`: passed.
- TypeScript: passed with zero errors.
- Unit/integration: 132 passed, 0 failed, 0 skipped.
- PWA contracts: 2 passed, 0 failed, 0 skipped.
- Chromium end-to-end: 14 passed, 0 failed, 0 skipped.
- Known release-test exceptions: none.

The exact release commit and CI run URL are recorded below. A skipped browser test is not a pass.

## Publication record

- Public repository: <https://github.com/aprilhan723/thinkback>
- Tagged public-beta release: <https://github.com/aprilhan723/thinkback/releases/tag/v0.2.0>
- Tagged release commit: `6fc878c725f07260e0373a07a87021a2ebacd37a`
- CI-green publication follow-up commit: `5d560c2406c30c489fb955a3f6a3fbbc443b41a4`
- Passing GitHub Actions release gate: <https://github.com/aprilhan723/thinkback/actions/runs/31812197154>
- Published: 2026-08-15 KST

## Hosted-app boundary

The public beta is available at <https://thinkback-eight.vercel.app>. Deployment `dpl_BbYYPa95fZBq1LKjaM3Qh1q2MGPv`, built from runtime source commit `6a8f117`, was verified on 2026-08-15 KST before maintainer approval.

- HTTPS and HSTS: passed.
- Host-level CSP with `frame-ancestors 'none'`: passed.
- Referrer Policy, Permissions Policy, MIME protection, frame protection, same-origin policies, and cache revalidation: passed.
- Chromium landing page and fictional Mellow Cup walkthrough: passed.
- Service-worker activation and cold offline reload: passed.
- Console errors, page errors, and unexpected request origins: zero.
- Vercel runtime errors after deployment: zero.

The deployment and rollback procedure is recorded in `docs/DEPLOYMENT.md`.
