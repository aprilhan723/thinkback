# Hosted Deployment Runbook

ThinkBack is a static, local-first application. The hosted build delivers public application assets; authored records stay in the browser's IndexedDB/localStorage and are not sent to the host by the application.

The hosting provider still receives ordinary request metadata needed to deliver those assets, such as IP address, user agent, requested path, and request time. ThinkBack does not add analytics, telemetry, session replay, external AI, or error-reporting scripts.

## Current public beta

- URL: <https://thinkback-eight.vercel.app>
- Provider: Vercel static hosting
- Deployment: `dpl_BbYYPa95fZBq1LKjaM3Qh1q2MGPv`
- Runtime source commit: `6a8f117`
- Published: 2026-08-15 KST

Vercel automatically assigned the new project's first deployment to the production target. Before public approval, the deployed artifact was verified as `READY`; required response headers returned over HTTPS; the landing page and fictional Mellow Cup walkthrough rendered in Chromium; the service worker activated; a cold offline reload succeeded; and the browser recorded zero console errors, page errors, or unexpected request origins. The maintainer approved keeping the verified deployment as the public beta on 2026-08-15 KST.

## Reproducible build

Requirements: Node.js 22+ and the pinned pnpm version in `package.json`.

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm run check
pnpm run build:site
```

`build:site` recreates the ignored `site/` directory from an explicit runtime-asset allowlist. Vercel builds the same command and serves only that directory.

## Preview gate

Before a production promotion:

1. Deploy the exact reviewed commit to an isolated preview URL.
2. Confirm the deployment is `READY` and record its immutable URL and commit SHA.
3. Open the landing page and complete the fictional walkthrough without entering real financial information.
4. Reload the app, then confirm a cold offline restart after the service worker has installed.
5. Verify the hosted response includes the headers declared in `vercel.json`, including CSP with `frame-ancestors 'none'`, Referrer Policy, Permissions Policy, MIME protection, frame protection, and revalidation cache policy.
6. Confirm the browser request inventory contains only same-origin public assets.
7. Promote the already verified preview; do not rebuild a different artifact for production.

For the first deployment only, Vercel may assign the production target automatically when no prior production deployment exists. Treat that address as unapproved until the same verification gate passes and the maintainer explicitly approves public use.

## Production and rollback

Production promotion requires explicit maintainer approval. Record the production URL, deployment ID, commit SHA, checks, and any exceptions in the release evidence.

If the hosted build is incorrect, roll the production alias back to the last verified deployment in Vercel. Rollback changes the served static assets only. It must not clear or rewrite browser storage, downgrade the IndexedDB schema, or mutate immutable Snapshots. When a runtime asset changes, bump the service-worker cache version so clients cannot mix incompatible shells.

After rollback, verify the landing page, existing local records, fictional Practice, export/restore, and an offline restart. If a schema migration is ever introduced, it needs a separate forward- and backward-compatibility plan before deployment.

## Monitoring boundary

There is no application-level monitoring in the public beta. Host request and build logs must never include authored records because records are not placed in URLs or request bodies. Do not add an analytics or error-reporting integration without updating the privacy boundary, request ledger, consent design, and automated request tests first.
