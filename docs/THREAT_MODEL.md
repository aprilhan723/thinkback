# Threat Model

Scope: ThinkBack 0.2.0 static web application and public source release.

## Assets to protect

- authored company and decision reasoning;
- immutable Decision Snapshots and their integrity hashes;
- append-only Amendment and Blind Review order;
- exports and import preparations;
- local consent/settings state;
- availability of drafts during failures and concurrent-tab writes.

## Trust boundaries

1. Static host and same-origin public assets.
2. Browser execution context and service worker.
3. Browser-profile storage (IndexedDB, localStorage, Cache Storage).
4. User-selected plaintext export files.
5. User-entered source URLs, which remain inert text.

No remote application server, account provider, analytics service, external AI provider, market feed, or broker is in the current runtime boundary.

## Threats and mitigations

| Threat | Current mitigation | Residual risk |
|---|---|---|
| Same-origin script compromise | CSP restricts runtime assets to self; no third-party runtime scripts; CI/static scans; minimal dependencies | A compromised static host can serve changed same-origin code. Hosting controls and HTTPS remain essential. |
| Stored/imported script injection | User strings are rendered with `textContent`/DOM nodes; no `innerHTML`, `eval`, or dynamic function construction; imports validate known schemas | Future render paths must preserve inert rendering. |
| Silent Snapshot mutation | Snapshot repository exposes no update API; payloads are frozen; content hash is verified on read/export/import | SHA-256 detects change but is not a signature or legal proof. |
| Rewriting history after an outcome | Amendments are append-only; Blind Review helpers close phase one before explicit reveal; completed reviews cannot be rewritten through the UI | A person with browser developer tools and profile access can alter raw local storage. |
| Import corruption/prototype or graph attack | 10 MB UI limit; JSON/schema/key allowlists; checksum and Snapshot hash checks; full graph validation; transactional Merge/Replace; stale-data fingerprint | Very large but sub-limit files can still consume browser resources. |
| Replace import destroys current data | Preview, safety export, explicit checkbox, stale-data check, atomic commit, post-write verification | The browser cannot prove the user retained the downloaded safety file. |
| Concurrent tabs overwrite drafts | Optimistic `updateIfUnchanged`, recovery journals, and stale preparation rejection | Users may need to reload and reconcile wording manually. |
| Export disclosure | Plaintext warning and explicit user download only | Files can be copied, synced, or read outside the app; ThinkBack cannot delete them. |
| Shared browser profile | UI explains local plaintext storage and offers delete all | Anyone with profile/device access may read records. No application-level encryption exists. |
| Service worker leaks records | Static allowlist; no IndexedDB/localStorage names or record access in worker; same-origin GET only | Public assets can reveal app use through ordinary host logs during online updates. |
| User-entered URL tracking | URLs are stored as inert references and never auto-fetched | Clicking a copied/opened URL outside ThinkBack follows the destination's own privacy policy. |
| Advice or harmful automation | No live feed, broker, external AI, ranking, trade actions, price targets, or return forecasts; deterministic process-only rules | Users can still apply their own notes to real financial decisions. |

## Out of scope / not claimed

- protection from an attacker controlling the device, browser profile, or static hosting account;
- application-level encryption or multi-user isolation;
- recovery of cleared browser storage without a user-held export;
- deletion of downloaded files or copies outside the browser;
- investment suitability, safety, or outcome prediction.

## Verification

Run `pnpm run check`. Security-sensitive changes must also update `docs/REQUEST_LEDGER.md`, applicable tests, and this model.
