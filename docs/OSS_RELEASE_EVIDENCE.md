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

The exact release commit and CI run URL are appended after publication. A skipped browser test is not a pass.

## Hosted-app boundary

This evidence approves a public **source** release after the checks above pass. A public hosted deployment additionally requires HTTPS and host-level Referrer-Policy, Permissions-Policy, X-Content-Type-Options, frame protection, cache-control, and rollback verification because those headers cannot all be enforced by static HTML.
