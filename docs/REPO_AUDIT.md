# ThinkBack Repository Audit

Audit date: 2026-08-09

Audit scope: the complete repository root at the time of the original audit
Audit method: read-only source/configuration inspection, file hashing, static JavaScript syntax checking, and inspection of the configured local preview. No runtime source, configuration, artifact, dependency, or branch was changed.

## Executive risk summary

The active product is a dependency-free static prototype with a coherent local-first interaction model, but it is not yet a versioned application platform. The highest risks are:

1. **Unversioned, unvalidated durable data.** `loadData()` shallow-merges arbitrary parsed JSON and silently falls back to empty defaults on parse failure; the next successful save can overwrite the only local copy (`script.js:1-14`). There is no migration or recovery path.
2. **Backup without restore.** The UI exports all state as JSON, but there is no import feature, parser, validator, or restore operation (`index.html:105-111`; `script.js:134-138`). A user cannot recover through the product from the advertised backup.
3. **Product claims exceed behavior.** “Daily” is a single fixed lesson completed forever by one Boolean, and the claim that the app measures confidence calibration is not supported because the answer and confidence are not retained (`index.html:42-59`; `script.js:40-51,141`).
4. **No engineering safety net.** There is no Git repository, package manifest, lockfile, TypeScript, test suite, CI, deployment configuration, or repository-provided lint/build/test command (complete file inventory; validation results in section 19).
5. **No PWA implementation.** A theme color exists, but there is no manifest, service worker, icon set, offline cache, or installation flow (`index.html:3-10`; complete file inventory).

## 1. Repository and stack summary

- The active application is three root files: `index.html`, `styles.css`, and `script.js`. It uses plain HTML5, one minified CSS file, and plain browser JavaScript; there is no framework, compiler, bundler, or dependency loader (`index.html:1-10`).
- There is no `package.json`, package-manager lockfile, `tsconfig.json`, framework configuration, or source directory. Consequently, there is no package manager or framework to report and no TypeScript types.
- The directory is not a Git working tree. `git status --short --branch` returns `fatal: not a git repository (or any of the parent directories): .git`; therefore there is no current branch or commit history to audit.
- The active root files are byte-identical to `outputs/thinkback-webapp/index.html`, `outputs/thinkback-webapp/styles.css`, and `outputs/thinkback-webapp/script.js`; all three `cmp -s` comparisons return `0`.
- `outputs/thinkback/`, `outputs/thinkback 2/`, and `outputs/thinkback-capital/` contain older, divergent HTML/CSS/JavaScript prototypes. `outputs/*.zip` are packaged deliverables containing three static files each. They are historical/generated artifacts, not referenced by the active `index.html` (`index.html:9-10`).
- `.DS_Store` files are present at the root and in `outputs/`; they are Finder metadata, not application assets.

### Source structure

```text
./index.html                      Active markup and all four views
./styles.css                      Active design system and responsive layout
./script.js                       Active routing, domain logic, persistence, export, deletion
./outputs/thinkback-webapp/       Byte-identical copy of active root app
./outputs/thinkback*/             Historical prototypes
./outputs/*.zip                   Generated distribution archives
./docs/REPO_AUDIT.md              This audit only
```

## 2. Route and user-flow map

There are no server routes. `showView()` implements four allow-listed hash states by toggling each section's `hidden` property, updating `aria-current`, and calling `history.replaceState()` (`script.js:17-27,143`).

| Hash state | User-facing view | Entry and exit flow | Implementation status |
|---|---|---|---|
| `#today` | Today | Default state; answer one fixed misconception, reveal explanation, continue to Passport or Decision Check | Implemented, but not actually daily/rotating (`index.html:30-66`; `script.js:35-51,141`) |
| `#passport` | Company Passport | Enter a company plus four explanations; save locally; company name is copied into Decision Check | Save flow implemented (`index.html:68-80`; `script.js:53-72`); saved Passports have no list/detail/edit/delete UI |
| `#decision` | Decision Check | Enter four thesis fields, confidence, optional review date; generate a local challenge; save a Receipt | Implemented (`index.html:82-103`; `script.js:74-103`) |
| `#review` | Review | List Receipts, inspect original reasoning, classify outcome, add reflection, export or delete all data | Implemented for Receipts (`index.html:105-112`; `script.js:106-139`) |

Primary flow: `Today → Company Passport → Decision Check → Review`. Passport submission programmatically transfers only the company name to Decision Check (`script.js:65-70`); none of the Passport analysis is linked to the Receipt.

Routing limitations:

- Initial hashes are allow-listed, so arbitrary hash content does not select a view (`script.js:143`).
- `replaceState()` avoids adding view changes to browser history, and there is no `popstate` or `hashchange` listener. Browser Back/Forward is therefore not a reliable in-app navigation mechanism (`script.js:17-27`).
- All views share one document title and URL path; there is no route-specific metadata (`index.html:6-10`).

## 3. Component and feature map

The app has no component framework. Reusable “components” are semantic HTML/CSS patterns plus procedural functions.

| Surface | Concrete implementation | Preserve/adapt assessment |
|---|---|---|
| App shell | Sticky desktop sidebar, mobile header, four navigation buttons (`index.html:13-29`; `.app-shell`, `.sidebar`, `.nav-item`, `.mobile-header` in `styles.css:1`) | Preserve visual hierarchy and mobile navigation pattern |
| Today dashboard | Greeting, three activity counters, fixed lesson, confidence range, explanation (`index.html:30-66`; `updateStats()` and daily handlers in `script.js:29-51`) | Preserve interaction; replace fixed content/state model |
| Company Passport | Company name and four structured prompts with client-side length checks (`index.html:68-80`; `updatePassportProgress()` and submit handler in `script.js:53-72`) | Preserve prompt structure; add retrieval and linkage |
| Decision Check | Four reasoning prompts, confidence, review date, challenge panel (`index.html:82-103`) | Strong match for product direction |
| ThinkBack Challenge | Keyword/regular-expression branching in `generateChallenge()` (`script.js:78-89`) | Implemented local rules, not AI; preserve as transparent offline fallback |
| Decision Receipt | Immutable original thesis fields plus mutable outcome/reflection (`script.js:91-100,122-131`) | Preserve data concept and separation of judgment from result |
| Review | Dynamically generated Receipt list/detail and four outcome buttons (`script.js:105-132`) | Preserve; improve programmatic state and scheduling later |
| Export | Blob URL download of the entire in-memory `data` object (`script.js:134-135`) | Preserve after adding a validated import counterpart |
| Delete all | Native confirmation then removal of one localStorage key (`script.js:136-139`) | Preserve intent; make complete UI reset and recovery language explicit |
| Notifications | Shared live-region toast and `notify()` (`index.html:115`; `script.js:15`) | Preserve |

### Implemented behavior versus placeholder/incomplete UI

- **Implemented:** local Passport save, Receipt save/list/detail, rule-based challenges, outcome/reflection save, JSON export, and full persistent-key deletion.
- **Incomplete:** only one Daily Wrong item exists; Passport records cannot be reopened; review dates are stored but never rendered, sorted, or used; exported JSON cannot be imported; there is no per-record edit/delete; and the coach is a local keyword matcher, not AI (`script.js:35-51,65,78-89,97,106-139`).
- **Historical only:** the Attempt–Challenge–Teach Back and early ThinkBack Capital layouts in other `outputs/` subdirectories are not reachable from or imported by the active root application.

## 4. Existing domain model map

No explicit interfaces, schemas, classes, TypeScript declarations, or runtime validators exist. The following shapes are inferred from literals and render functions in `script.js`.

```ts
// Inferred only; these types do not exist in the repository.
type ThinkBackData = {
  dailyCompleted: boolean;
  passports: CompanyPassport[];
  receipts: DecisionReceipt[];
};

type CompanyPassport = {
  id: string;
  company: string;
  createdAt: string; // ISO timestamp
  customers: string;
  economics: string;
  advantage: string;
  fragility: string;
};

type Challenge = {
  title: string;
  text: string;
};

type Outcome =
  | "Good judgment · good result"
  | "Good judgment · bad result"
  | "Poor judgment · lucky result"
  | "Poor judgment · bad result"
  | "";

type DecisionReceipt = {
  id: string;
  company: string;
  createdAt: string; // ISO timestamp
  reviewDate: string; // empty or YYYY-MM-DD
  confidence: number;
  thesis: string;
  expectations: string;
  risk: string;
  evidence: string;
  challenge: Challenge;
  outcome: Outcome;
  reflection: string;
};
```

Evidence: root defaults (`script.js:1-4`), Passport construction (`script.js:65`), challenge construction (`script.js:78-87`), Receipt construction (`script.js:91-100`), and Review rendering/outcome mutation (`script.js:122-131`). IDs use `crypto.randomUUID()` (`script.js:65,97`).

Model gaps:

- No `schemaVersion` is stored in the JSON object.
- Daily answer, confidence, completion date, question ID, and explanation version are not modeled; only one Boolean is retained (`script.js:2,49-50`).
- Passports and Receipts are not linked by ID; only a company string is copied between forms (`script.js:68`).
- `reviewDate` is saved but is not included in `renderReview()` (`script.js:97,122-131`).
- Outcomes are display strings rather than stable codes, coupling storage to English copy (`script.js:129`).

## 5. Storage and migration analysis

### Persistence implementation

- The only durable store is same-origin `localStorage` under `thinkback-data-v1` (`script.js:1,10-14`).
- `loadData()` parses the stored string and shallow-merges it into `defaultData`; a parse exception returns defaults without notifying the user (`script.js:10-13`).
- `saveData()` serializes the entire in-memory root object on every completed lesson, Passport save, Receipt save, outcome change, and review save (`script.js:14,49-50,65-66,98,129,131`).
- No IndexedDB, cookies, Cache Storage, filesystem access, or server persistence appears in active source.

### Schema and migrations

- The key suffix `v1` is the only version marker. The value has no version, migration history, compatibility check, validation, or transactional upgrade (`script.js:1-14`).
- A valid JSON value with an invalid shape is accepted. For example, non-array `passports` or missing nested `challenge.text` can later cause runtime failures in `updateStats()`, `renderReceipts()`, or `renderReview()` (`script.js:29-32,106-131`).
- A syntactically invalid stored value is silently presented as an empty app. Any later `saveData()` overwrites the malformed original with the new default-based state (`script.js:10-14`).

### Export, import, and deletion

- Export serializes the complete in-memory object with two-space indentation and downloads it as `thinkback-backup-YYYY-MM-DD.json` using a Blob URL (`script.js:134-135`). It includes Passports and Receipts, including reflections.
- **No import exists.** There is no file input, drag/drop target, JSON parser for imported files, schema validator, conflict policy, or restore UI anywhere in `index.html:1-117` or `script.js:1-143`.
- “Delete all local data” requires a native `confirm()`, removes only `thinkback-data-v1`, replaces the in-memory object with defaults, and rerenders stats/Receipts (`script.js:136-139`). It does not clear unsaved text still present in hidden forms or reset the already revealed Daily UI.

## 6. Network and privacy analysis

### Requests that can leave the browser

For a hosted deployment, the browser must make these same-origin resource requests:

1. The navigation/document request for `index.html` to the chosen origin.
2. A stylesheet request for `styles.css` (`index.html:9`).
3. A script request for `script.js` (`index.html:10`).

Those static requests can disclose normal connection metadata (for example IP address, request headers, and timing) to the static host. The URL fragment used for view routing is not part of the HTTP request.

After the three static resources load, active application code contains no `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, dynamic script insertion, form action, or navigation to a third-party origin (`index.html:1-117`; `script.js:1-143`). There are no external fonts, images, analytics, telemetry SDKs, advertisements, embeds, or third-party scripts. CSS uses system font stacks and no remote `url()` resource (`styles.css:1`). JSON export creates and downloads a local `blob:` URL; it does not upload data (`script.js:134-135`).

### Privacy-copy accuracy

- “No account. No uploads.” and “stores ... only in this browser” accurately describe user-authored content in the inspected implementation (`index.html:23-24,111`; `script.js:10-14`).
- “Nothing is transmitted” is directionally accurate for authored investment content but is absolute: a deployed site necessarily makes the three static HTTP requests listed above. Safer future copy should say that entries are not sent to ThinkBack or third parties unless an explicitly enabled network feature is used.
- Data is not encrypted at rest by the application. Any script executing on the same origin, browser extension with appropriate permission, or person using the same browser profile may be able to access localStorage. The current app loads no third-party script, which materially reduces that exposure.

## 7. PWA and offline analysis

- `meta[name="theme-color"]` is present (`index.html:7`), but this alone does not make the product a PWA.
- There is no web app manifest link, manifest file, application icon, `apple-touch-icon`, service-worker registration, service-worker file, cache policy, offline fallback, install prompt, update flow, or background capability in the complete repository inventory.
- The app may appear after an ordinary browser cache hit, but offline behavior is neither implemented nor controlled. It is not reliably installable.
- Hash-based state means all views live in the single document, so it does not require route fallbacks; it still requires `index.html`, `styles.css`, and `script.js` to be available (`index.html:9-10`; `script.js:17-27`).

## 8. Accessibility analysis

### Strengths supported by source

- A keyboard-visible skip link targets a programmatically focusable main region (`index.html:13,27`; `.skip-link` in `styles.css:1`).
- Semantic landmarks include `aside`, `nav`, `main`, `header`, `section`, forms, fieldsets, and legends (`index.html:15-112`).
- Navigation buttons expose `aria-current="page"`, and inactive views use the native `hidden` attribute, removing them from normal interaction and the accessibility tree (`index.html:18-21,68,82,105`; `script.js:17-23`).
- View changes focus `main`, and the revealed lesson moves focus to a `tabindex="-1"` result panel (`script.js:17-23,42-48`; `index.html:27,54`).
- Inputs use explicit or wrapping labels, and range values use visible `<output>` elements (`index.html:49-52,71-76,85-98`).
- Notifications use an assertive-by-default `role="status"`/`aria-live="polite"` region; the challenge area is also polite-live (`index.html:97,115`; `script.js:15`).
- CSS includes visible focus styling and respects `prefers-reduced-motion` (`styles.css:1`). User-authored text is rendered through `textContent` in `make()`, not injected as HTML (`script.js:105-131`).

### Risks and unverified areas

- Outcome buttons communicate selection only through the `.selected` class. They do not expose `aria-pressed`, a radio-group role, or checked state (`script.js:128-130`; `.outcome-grid button.selected` in `styles.css:1`).
- The selected Receipt list item likewise exposes selection visually but has no `aria-current` or `aria-selected` (`script.js:114-119`).
- A view change focuses the generic `main` rather than the new view heading, so screen-reader context may be less specific (`script.js:17-23`).
- Progress text in Company Passport is not a live region or progressbar (`index.html:69`; `script.js:53-58`).
- Validation relies on a transient toast plus focus; there is no field-level error association (`script.js:59-64,78-80,91-96`).
- The four activity statistics are visually grouped but have no list semantics (`index.html:36-40`).
- Mobile navigation is fixed to the bottom and reserves body space, but there is no `env(safe-area-inset-bottom)` handling (`styles.css:1`).
- Color contrast, zoom/reflow at 200–400%, tap-target sizes, virtual-keyboard overlap, landscape layout, and actual screen-reader announcements were not runtime-verified. The local preview at `http://localhost:8000/` was unavailable (“This site can’t be reached”) during the audit.

## 9. Test and CI analysis

- There are no unit, integration, component, accessibility, snapshot, or end-to-end test files in the complete inventory.
- There is no test runner or package manifest, so there is no configured test command.
- There is no `.github/workflows`, other CI YAML, pre-commit hook, coverage configuration, dependency automation, or status-check configuration.
- Static JavaScript syntax is the only successful automated validation currently available; the command and result are recorded in section 19.
- No runtime browser audit could be completed because the configured local URL was not serving the app.

## 10. Deployment analysis

- No `.openai/hosting.json`, `vercel.json`, `netlify.toml`, Cloudflare/Wrangler configuration, Dockerfile, server configuration, build output declaration, or deployment workflow exists in the repository inventory.
- The project can be served as three static files, but no canonical host, base path, cache headers, MIME configuration, content-security headers, TLS policy, preview command, or release process is specified (`index.html:9-10`).
- The ZIP files under `outputs/` are manual distribution artifacts. There is no reproducible packaging command or checksum manifest in the repository.
- `http://localhost:8000/` was not reachable during runtime inspection, so deployed/served behavior remains unverified.

## 11. Existing data-loss risks

| Risk | Evidence and effect |
|---|---|
| Browser/origin loss | All durable data is bound to one browser profile and exact origin in localStorage (`script.js:1,10-14`). Clearing site data, private browsing expiration, profile/device loss, or changing host/port loses access. |
| Silent parse fallback | Invalid stored JSON returns empty defaults without warning (`script.js:10-13`); a later save can overwrite the only recoverable raw value. |
| No schema validation | Valid but incompatible JSON may crash rendering or be partially overwritten (`script.js:10-14,29-32,106-131`). |
| No import | Exported JSON cannot be restored through the app (`script.js:134-135`; no file input in `index.html:1-117`). |
| Save failures are uncaught | `localStorage.setItem()` is not wrapped (`script.js:14`). Quota, disabled storage, or browser policy can abort the handler without a user-facing recovery path. |
| Unsaved drafts | Passport/Decision inputs are saved only on form submission (`script.js:59-72,91-103`). Reloading, closing, or resetting the form loses drafts. “Start over” has no confirmation (`index.html:78,101`). |
| Destructive global deletion | One confirmation irreversibly removes every saved record (`script.js:136-139`). There is no undo or automatic pre-delete export. |
| Incomplete UI reset | Global deletion does not clear unsaved form fields or reset the revealed Daily panel in the current DOM (`script.js:136-141`). |
| Daily evidence loss | Only `dailyCompleted` is saved; answer, confidence, date, and question identity are discarded (`script.js:42-50`). |
| Passport discoverability | Saved Passports contribute to a counter/export but cannot be viewed, edited, deleted, or linked to Receipts (`script.js:29-32,59-70,134-135`). |
| Unused review dates | Review dates are stored but never shown or acted on, so intended follow-up can be missed (`script.js:97,122-131`). |
| Unlimited growth | Arrays grow without retention, deduplication, or quota monitoring (`script.js:65,98`), increasing localStorage exhaustion risk. |

## 12. Existing security risks

- **LocalStorage confidentiality:** data is plaintext and accessible to any JavaScript running on the same origin. There is no encryption, authentication, record isolation, or device-user separation (`script.js:10-14`).
- **No security policy configuration:** no Content Security Policy, Permissions Policy, Referrer Policy, frame-ancestor restriction, or other HTTP-header configuration exists. Some can only be set effectively by a deployment layer, which is absent.
- **Untrusted persisted shape:** localStorage JSON is treated as trusted structured data after parsing (`script.js:10-14`), creating denial-of-service/runtime-failure risk through malformed values. It is not sent to a server or evaluated as code.
- **Positive controls:** stored user content is inserted with `textContent` via `make()`, not `innerHTML` (`script.js:105-131`); route fragments are allow-listed (`script.js:143`); IDs use `crypto.randomUUID()` (`script.js:65,97`); and no third-party code is loaded (`index.html:9-10`). These choices substantially limit current XSS and supply-chain exposure.
- **Export exposure:** the JSON backup contains all private investment reasoning and reflections in plaintext (`script.js:134-135`). The product does not warn that downloaded backups should be protected.
- **Financial-safety scope:** the app has an education/not-advice disclaimer (`index.html:24`), but public release, AI addition, brokerage integration, or personalized recommendations would require jurisdiction-specific legal/security review not present in this prototype.

## 13. Existing product-language risks

| Claim or label | Risk | Evidence |
|---|---|---|
| “Daily Wrong” / “Today” | Only one hard-coded lesson exists and completion never resets by date. | `index.html:42-59`; `script.js:35-51,141` |
| “We measure how well your confidence matches what you know” | The app does not store answer, confidence, correctness, or calibration history. | `index.html:46`; `script.js:42-50` |
| “Companies studied” | Counter equals saved Passport objects, including duplicates; records cannot be reviewed. | `index.html:36-39`; `script.js:29-32,65` |
| “Prototype coach” / “ThinkBack challenge” | Correctly avoids an AI claim, but the keyword rules can appear more analytical than they are. | `index.html:83,97-98`; `script.js:78-89` |
| “When will you review this?” | Date is stored but no due queue, reminder, sorting, or review-date display exists. | `index.html:96`; `script.js:97,122-131` |
| “Export my data” / downloaded “backup” | Export is implemented, but no restore makes “backup” operationally incomplete. | `index.html:106`; `script.js:134-135` |
| “Nothing is transmitted” | User entries are not transmitted, but a deployed page still makes document/CSS/JS requests to its host. | `index.html:111,9-10` |
| “Good/Poor judgment” | Users self-assign the label without criteria; it can overstate objective assessment. | `script.js:127-130` |
| “Not investment advice” | Appropriate for the current reflective prototype but not sufficient by itself for future personalized AI or brokerage features. | `index.html:24` |

## 14. Features that already match the new product direction

The following should be preserved through any migration:

- **Decision quality over stock tips:** “Know why before you buy” and four pre-decision prompts focus on reasoning, expectations, falsification, and evidence (`index.html:82-101`).
- **Pre-commitment record:** Receipts retain the original thesis separately from later outcome/reflection (`script.js:97-100,122-131`).
- **Judgment-versus-luck framing:** the four outcome categories make process quality explicit (`index.html:105-109`; `script.js:127-130`).
- **Confidence capture:** both lesson and Decision Check use a simple, understandable confidence range (`index.html:50-51,95`).
- **Local-first default:** no account or application data request is needed; authored records stay in localStorage (`index.html:23-24,111`; `script.js:10-14`).
- **Offline-capable fallback logic:** `generateChallenge()` works without a server and can remain as an honest local fallback even if consent-gated AI is later added (`script.js:78-89`).
- **Plain-language research prompts:** Company Passport asks who pays, how profit emerges, what is defensible, and what is fragile (`index.html:68-76`).
- **Safety language and calm design:** the disclaimer, muted palette, system fonts, reduced-motion rule, and uncluttered app shell support reflective rather than impulsive behavior (`index.html:23-24`; `styles.css:1`).

## 15. Features that should be renamed, adapted, or removed

These are recommendations only; this audit changes none of them.

- **Adapt “Daily Wrong”:** either implement dated/versioned rotating lessons with stored attempts and calibration, or rename it to “First Lesson”/“Thinking Exercise” until that exists.
- **Adapt “Company Passport”:** make saved records viewable and link them by stable ID to Receipts. Consider “Company Understanding Passport” if the goal is clearly learning rather than approval to invest.
- **Rename “ThinkBack Challenge” when necessary:** label the current implementation “Local challenge” or “Offline challenge.” Reserve “AI Coach” for a genuinely networked, disclosed, consent-gated feature.
- **Adapt “Export my data”:** call it “Download JSON export” until a validated Restore/Import flow exists; use “backup” only when restoration is supported and tested.
- **Adapt review scheduling:** surface due dates and overdue state or remove the date question until it affects the Review workflow.
- **Adapt metrics:** count unique accessible records and real dated lesson attempts, not a one-time Boolean or invisible duplicates.
- **Remove/qualify unsupported copy:** do not claim calibration measurement, daily delivery, reminders, objective judgment scoring, or zero transmission until the implementation supports the precise claim.
- **Preserve rather than remove:** Decision Check, Decision Receipt, judgment-versus-luck reflection, local-first fallback, and explicit not-advice framing.

## 16. The smallest safe migration path

1. **Establish a canonical, version-controlled source without changing behavior.** Import or initialize the correct Git repository, designate root source versus generated `outputs/`, add a documented static preview command, and capture baseline behavior/tests.
2. **Define and validate the existing data contract before changing UI or framework.** Add a stable root `schemaVersion`, stable outcome codes, explicit DailyAttempt/Passport/Receipt schemas, validators, and fixtures matching current `thinkback-data-v1` records.
3. **Protect existing local data.** Read the old key without mutating it, validate/migrate into a new version atomically, preserve an export of invalid/legacy data, and switch keys only after verification. Never silently replace malformed data with defaults.
4. **Complete backup semantics.** Add validated import/preview, duplicate/conflict handling, explicit replace-versus-merge choice, and round-trip tests before calling JSON a backup.
5. **Complete existing workflows.** Add Passport retrieval/linkage, dated Daily attempts, surfaced review dates, and per-record lifecycle controls before introducing new architecture.
6. **Then choose architecture/PWA changes.** Framework adoption is not required for the current scale; if chosen, migrate behavior behind tests rather than combining it with schema changes.
7. **Add networked AI last.** Keep the local challenge as fallback; introduce explicit consent, payload preview/minimization, provider disclosure, retention policy, failure handling, and revised privacy copy before sending any authored content.

This order minimizes the chance that a framework rewrite, PWA cache, or AI integration strands or overwrites existing `thinkback-data-v1` records.

## 17. Recommended implementation order

1. Repository ownership, canonical source/artifact boundaries, preview command, formatter/linter/test harness, and baseline tests.
2. Versioned domain schema, runtime validation, storage error handling, and legacy-data fixtures.
3. Safe export/import round trip, explicit deletion/undo policy, quota handling, and draft-loss protection.
4. Complete Passport, Daily/calibration, review-date, and Receipt management flows; correct unsupported language at the same time.
5. Accessibility remediation and automated/manual accessibility coverage, including Review selection state and mobile safe-area behavior.
6. PWA manifest, icons, offline cache/update strategy, and installability tests if offline installation remains a product goal.
7. Deployment configuration and privacy/security headers with preview and production checks.
8. Optional AI/network functionality behind explicit consent and a separately reviewed privacy/security boundary.

## 18. Recommended branch and pull-request boundaries

No branch can be created or changed in the current directory because it is not a Git repository. After the canonical repository is established, keep future changes reviewable as follows:

1. **PR 1 — Repository foundation:** canonicalize source versus generated artifacts; add package scripts/tooling, baseline static behavior tests, CI, and preview documentation. No product behavior or storage changes.
2. **PR 2 — Data safety:** add schemas, validation, versioned migration, storage errors, export/import round-trip, and migration fixtures. Preserve UI behavior.
3. **PR 3 — Existing-flow completion:** Passport management/linkage, real Daily attempts/calibration, review-date queue, per-record controls, and aligned product copy.
4. **PR 4 — Accessibility and PWA:** remediate semantic state/focus/mobile issues; add manifest, service worker, offline/update UX, and accessibility/PWA tests.
5. **PR 5 — Deployment and privacy controls:** production hosting, security headers, release validation, and precise privacy/disclaimer language.
6. **PR 6 — Optional AI coach:** consent-gated API boundary, transparent payload, local fallback, provider/retention disclosure, threat model, and dedicated integration tests.

Do not combine PR 2's data migration with a framework rewrite or AI integration; that would make data-loss regressions difficult to isolate or roll back.

## 19. Exact validation commands currently available

### Repository-provided commands

There are **no repository-provided commands** for linting, type checking, unit testing, building, or end-to-end testing. No `package.json`, equivalent task manifest, lockfile, test runner, or build configuration exists.

| Category | Repository command |
|---|---|
| Lint | None |
| Type check | None; repository contains no TypeScript |
| Unit/integration test | None |
| Build | None; active source is served directly as static files |
| End-to-end test | None |

### Read-only commands run during this audit

```bash
git status --short --branch
```

Result: failed exactly with `fatal: not a git repository (or any of the parent directories): .git`.

```bash
node --check script.js
```

Result: passed with no output. The ordinary `node` command was not present on `PATH`; the bundled absolute executable was used.

```bash
xmllint --html --noout index.html
```

Result: exit status `0`, but it emitted parser errors for valid HTML5 elements including `aside`, `nav`, `main`, `header`, `section`, and `output`. The installed parser does not understand those modern elements, so this result is **inconclusive and not counted as an HTML lint pass**.

```bash
cmp -s index.html outputs/thinkback-webapp/index.html
cmp -s styles.css outputs/thinkback-webapp/styles.css
cmp -s script.js outputs/thinkback-webapp/script.js
```

Result: all three returned exit status `0`, proving the root app and `outputs/thinkback-webapp/` copy are byte-identical at audit time.

```bash
find . -type f ! -path './docs/REPO_AUDIT.md' -print0 \
  | sort -z \
  | xargs -0 shasum -a 256 \
  | shasum -a 256
```

Pre-audit aggregate hash of every pre-existing file: `4a925db979f4b9e9eec075296486369b41cb368c69f4b6c4ae316e03d5e549ba`. The same command is used after document creation to prove that no pre-existing file changed.

### Runtime validation status

The configured browser tab at `http://localhost:8000/` displayed “This site can’t be reached.” No server was serving the application, and the repository provides no preview command. Consequently, browser interaction, responsive viewport checks, service-worker checks, automated accessibility inspection, and end-to-end behavior were not claimed as validated.

## Integrity statement

The only new file created by this audit is `docs/REPO_AUDIT.md`. Because Git metadata is absent, integrity is established by comparing the aggregate SHA-256 hash of every pre-existing file before and after creation; the expected matching value is `4a925db979f4b9e9eec075296486369b41cb368c69f4b6c4ae316e03d5e549ba`.
