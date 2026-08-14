# Request Ledger

Reviewed for ThinkBack 0.2.0 on 2026-08-14.

## Runtime requests

| Origin | Trigger | Method | Content | User-record fields | Consent | Offline behavior |
|---|---|---|---|---|---|---|
| Same origin only | Initial page load | GET | Public HTML, CSS, JavaScript, manifest, and icon | None | Not applicable; ordinary static hosting request | Served from the versioned asset cache after one successful load |
| Same origin only | Service-worker install/update | GET | Allowlisted public application assets | None | Not applicable | Existing verified cache remains usable if an update request fails |

There are no runtime analytics, telemetry, session replay, remote fonts, third-party scripts, external AI, market-data, broker, crash-reporting, advertising, or user-entered URL requests.

## Local-only operations

These operations do not make a network request:

- IndexedDB/localStorage reads and writes;
- Decision Color scoring;
- Risk Radar derivation;
- fictional Practice content and interpretations;
- Snapshot hashing and integrity checks;
- append-only amendments and two-phase reviews;
- export Blob creation/download;
- import file reading, checksum/graph validation, preview, and transactional restore;
- local delete-all verification;
- service-worker Cache Storage access to public assets.

## Change rule

Any new request is a release blocker until this ledger records its origin, trigger, method, exact field inventory, consent copy, provider retention expectations, refusal/offline behavior, retry/cancellation behavior, and automated tests.

## Hosted deployment

The public beta is served from `https://thinkback-eight.vercel.app` by Vercel. The version-controlled configuration builds an allowlisted static `site/` artifact and adds restrictive response headers. Vercel can observe ordinary static-request metadata such as IP address, user agent, requested public path, and request time. The application sends no authored record, derived profile, record count, local identifier, or error payload to the host.

Production verification on 2026-08-15 observed 56 application requests, all to the same public-beta origin. Chromium reported zero unexpected origins, console errors, and page errors; the service worker activated and served the fictional walkthrough after a cold offline reload. No analytics, telemetry, session replay, crash reporter, external AI, market-data request, broker request, or user-entered URL fetch is present.
