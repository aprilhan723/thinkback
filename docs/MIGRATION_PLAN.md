# Legacy-to-Version-2 Migration Plan

Status: persistence migration core implemented; Company Mission exposes a limited local count/backup/confirmation activation flow, while general migration management and restore remain unreleased

Legacy source: `localStorage["thinkback-data-v1"]`
Canonical target: `docs/DOMAIN_MODEL.md`

## Objectives

- Preserve every readable legacy value without silent inference or deletion.
- Move from one unvalidated localStorage blob to validated, transactional, product-name-independent IndexedDB stores.
- Keep the legacy source and a downloadable raw backup until the user verifies the target.
- Convert current fields only when semantics are known; retain ambiguous values as legacy metadata.
- Make migration restartable, idempotent, observable, and reversible before activation.

## Non-goals

- No framework migration, UI redesign, external service, AI call, company lookup, ticker resolution, or market-data enrichment.
- No automatic merge of Company Passports and Decision Receipts based only on company text.
- No conversion of one outcome label into skill, luck, or calibration.
- No fabricated Practice attempt from `dailyCompleted`.
- No deletion of `thinkback-data-v1` as part of migration.

## Target storage contract

Use IndexedDB database `decision-learning-db`. The identifier is stable and independent of the configurable product name.

Initial database version: `2`.

Implemented object stores (`src/domain.ts`, `src/storage/indexed-db.ts`):

- `appSettings`
- `decisionColorAssessments`
- `companies`
- `companyModels`
- `evidence`
- `decisionDrafts`
- `decisionSnapshots`
- `decisionAmendments`
- `riskAssessments`
- `practiceProgress`
- `decisionReviews`
- `learningProgress`
- `legacyRecords`
- `migrationRuns`

Each record contains `schemaVersion: 2` and is validated at runtime before write and after read. `migrationRuns` records source checksums, status, timestamps, and counts; `legacyRecords` preserves the exact parsed source values, unknown fields, mapped IDs, and warnings. Do not use database-version changes as a substitute for record-schema validation.

The migration service in `src/migration.ts` is invoked by the static UI only from the Company Mission migration panel after a local raw backup download and explicit confirmation. It maps Passports to separate `Company` and `CompanyModel` records, and Receipts to separate `Company`, `DecisionDraft`, immutable `DecisionSnapshot`, and optional `DecisionReview` records. Equal company text is deliberately not auto-linked. Conceptual names such as `CompanyStudy`, `DecisionRecord`, and `LegacyImport` below describe the broader product contract; their implemented persistence projections are `Company` + `CompanyModel`, `DecisionDraft` + `DecisionSnapshot`, and `LegacyRecord` respectively.

The service is idempotent by source checksum, rechecks that the raw source checksum is unchanged immediately before commit, commits mapped records and the completed marker atomically, and leaves `thinkback-data-v1` untouched. The Company Mission panel supplies a downloadable exact-raw backup, source counts, and explicit confirmation; it does not delete the source or run on application startup. A full warning preview, general migration-management screen, legacy cleanup, and JSON restore UI remain future work.

## Legacy source shape

The prototype currently infers:

```ts
interface LegacyRoot {
  dailyCompleted?: unknown;
  passports?: unknown;
  receipts?: unknown;
  [unknownKey: string]: unknown;
}

interface LegacyPassport {
  id?: unknown;
  company?: unknown;
  createdAt?: unknown;
  customers?: unknown;
  economics?: unknown;
  advantage?: unknown;
  fragility?: unknown;
  [unknownKey: string]: unknown;
}

interface LegacyReceipt {
  id?: unknown;
  company?: unknown;
  createdAt?: unknown;
  reviewDate?: unknown;
  confidence?: unknown;
  thesis?: unknown;
  expectations?: unknown;
  risk?: unknown;
  evidence?: unknown;
  challenge?: unknown;
  outcome?: unknown;
  reflection?: unknown;
  [unknownKey: string]: unknown;
}
```

Runtime construction evidence is `script.js:1-16,68-75,84-95,116-125,147-160`; the legacy parsing boundary is `legacy-storage.js:4-31`. The migration must parse defensively rather than trust this shape.

## Migration phases

### 1. Discover without writing

1. Check whether the legacy key exists. Absence means “no migration needed,” not an error.
2. Read the exact raw string once and compute a checksum.
3. Do not use the current `load()`/`loadSafely()` result as the migration source, because a successful load merges defaults. Read and preserve the exact raw string instead (`legacy-storage.js:13-31,39-42`).
4. Parse in an isolated validation path. If parsing fails, offer download of the exact raw value, report a recoverable error, and make no target or source change.
5. Record unknown top-level keys as warnings and preserve them in the raw root `LegacyImport`.

### 2. Create a user-controlled backup

Before target activation, offer/download a file containing:

- format identifier `decision-learning-legacy-backup`;
- source key;
- export timestamp;
- raw legacy string without normalization;
- checksum;
- parser/validator version; and
- warnings that do not expose data externally.

The user may defer migration and continue using legacy data. Do not claim a safe backup if file download fails.

### 3. Build a staging mapping

- Create a `LegacyImport` for the root and each array entry, with exact `rawValue`, original index, warnings, and mapped IDs.
- Generate new canonical UUIDs. Preserve valid legacy IDs in provenance only; do not use unvalidated IDs as primary keys.
- Normalize valid timestamps to ISO; if missing/invalid, use the migration timestamp for required metadata and preserve the raw value plus a warning. Never imply that the fallback is the original creation time.
- Store all candidate records in one inactive staging transaction or staging database namespace.
- Validate each candidate and all references before commit.

### 4. Verify before activation

Verification must check:

- raw root and every Passport/Receipt entry has one `LegacyImport`;
- each mapped record ID exists and is unique;
- locked Snapshot hashes verify;
- record counts and warnings match the preview;
- normalized probabilities remain within `0..1` and original confidence is preserved;
- no automatic CompanyStudy/DecisionRecord link was created;
- no skill/luck verdict or fabricated Daily attempt exists; and
- export of staged v2 data validates and reimports into an empty test database.

Present a local preview with source counts, target counts, warnings, unresolved mappings, and the fact that the old key will remain.

### 5. Activate atomically

After explicit user confirmation:

1. Commit all staged records and migration metadata in a single IndexedDB transaction where possible.
2. Mark schema version 2 active only after record writes and verification succeed.
3. Persist the source checksum and completed migration ID.
4. Read back counts/checksums and show success only when they match.
5. Keep `thinkback-data-v1` unchanged and mark it as retained legacy source. Do not rewrite it with the current runtime.

### 6. Post-activation verification and cleanup

- Let the user open migrated Company Studies, Decision Records, Snapshots, and Reviews before offering legacy cleanup.
- Legacy cleanup is a separate, explicit destructive action with a fresh export option and confirmation.
- If the user never removes the legacy key, future startups recognize the completed checksum and do not duplicate records.
- A different legacy checksum after a completed migration is treated as a new/conflicting source and requires a new preview; never merge silently.

## Field-level mapping

### Root fields

| Legacy field | Version-2 treatment |
|---|---|
| Entire raw root | One `LegacyImport` with `sourceRecordType: "root"` and exact `rawValue` |
| `dailyCompleted` | Preserve raw value in root `LegacyImport`. If strictly Boolean, add migration metadata `legacyDailyCompletionObserved`; do **not** create `PracticeAttempt`, confidence, date, answer, or calibration data. |
| `passports` | If an array, map every element independently. If non-array, preserve raw field and warning; do not drop it. |
| `receipts` | If an array, map every element independently. If non-array, preserve raw field and warning; do not drop it. |
| Unknown top-level keys | Preserve in raw root plus warning; do not copy into unrelated canonical fields. |

### Passport fields → CompanyStudy

Every entry creates a `LegacyImport` even if it cannot create a valid `CompanyStudy`.

| Legacy field | Canonical destination | Rule |
|---|---|---|
| Entire Passport | `LegacyImport.rawValue` | Exact preservation |
| `id` | Legacy provenance only | Generate a new UUID; retain original value in raw record/warning |
| `company` | `CompanyStudy.displayName` | Use trimmed nonempty string; otherwise use neutral local placeholder “Unnamed imported company” via message key and warning—not inferred company data |
| `createdAt` | `createdAt`, `updatedAt` | Normalize valid date; otherwise migration timestamp plus warning/provenance |
| `customers` | `mission.customers.text` | Preserve string; state `stated` when nonempty, otherwise `unknown` |
| `economics` | `model.profitMechanism.text` | Preserve string; do not split into revenue/cost claims automatically |
| `advantage` | `model.advantage.text` | Preserve string; do not assert it is supported |
| `fragility` | `model.fragility.text` | Preserve string; do not convert into a Risk Radar zone automatically |
| Fields absent in v1 | Other mission/model fields | Set `unknown`; never infer |
| Unknown keys | `LegacyImport.rawValue` | Preserve plus warning |

The migrated `CompanyStudy.legacyImportId` references its Passport `LegacyImport`. Do not create `Claim` or `EvidenceItem` automatically from free text because the legacy UI did not distinguish statement, source, and evidence relationship.

### Receipt fields → DecisionRecord, DecisionSnapshot, DecisionReview

Every entry creates a `LegacyImport`. If minimum required text cannot validate, retain it as unresolved legacy data and do not drop it.

| Legacy field | Canonical destination | Rule |
|---|---|---|
| Entire Receipt | `LegacyImport.rawValue` | Exact preservation |
| `id` | Legacy provenance only | Generate new canonical IDs |
| `company` | `DecisionRecord.subjectLabel` | Preserve trimmed string or neutral imported placeholder plus warning |
| `createdAt` | Record and Snapshot timestamps | Normalize valid date; fallback migration timestamp is explicitly marked |
| `reviewDate` | `DecisionRecord.reviewDate` | Preserve valid `YYYY-MM-DD`; invalid/raw value stays in LegacyImport with warning |
| `confidence` | `DecisionSnapshot.immutablePayload.confidenceLevel` | For finite `0..100`, map `0..20`→1, `21..40`→2, `41..60`→3, `61..80`→4, and `81..100`→5. Preserve the original raw number in `LegacyRecord`. Out-of-range/invalid becomes `null` plus warning; never clamp silently. |
| `thesis` | `DecisionSnapshot.understanding` | Preserve exact meaningful string |
| `expectations` | `DecisionSnapshot.expectations` | Preserve string; unresolved if empty |
| `risk` | `DecisionSnapshot.countercase` | Preserve string; do not trigger a Risk Radar zone automatically |
| `evidence` | `DecisionSnapshot.evidenceSummary` | Preserve string; do not create `EvidenceItem` because no source structure exists |
| `challenge.title` | Legacy Snapshot migration note | Preserve inside LegacyImport and a local legacy note; not a canonical claim |
| `challenge.text` | Legacy Snapshot migration note | Preserve inside LegacyImport and a local legacy note; do not represent it as external AI |
| `outcome` | Legacy review metadata only | Preserve exact label. Do not map “good/poor judgment” or “lucky” into canonical verdicts, calibration, or profile patterns. |
| `reflection` | `DecisionReview.outcomePhase.reflection` | Preserve when nonempty; mark blind phase unavailable because v1 did not separate phases |
| Unknown keys | `LegacyImport.rawValue` | Preserve plus warning |

Additional rules:

- Create a `DecisionRecord` with `state: "undecided"`; v1 did not record Wait, Pass, or Act.
- In the implemented `DecisionDraft`/`DecisionSnapshot` projection, keep `intent`, `discoveredAtOptional`, and `whyNowTrigger` null because v1 did not record those facts. Do not substitute `consider`, the receipt creation time, or `other`.
- Create one immutable `DecisionSnapshot` containing mapped pre-outcome reasoning and a content hash.
- Create a `DecisionReview` only when `outcome` or `reflection` contains meaningful data. Set blind-phase notes to a localized “not captured in legacy version” state, not fabricated content.
- Do not link to a migrated CompanyStudy by equal `company` text. Offer candidate links later for explicit user confirmation.
- Store legacy challenge content without treating it as evidence, a claim, or AI analysis.

## Immutability and amendments during migration

- Migrated Snapshots become locked at their normalized `createdAt` when available; otherwise use migration time with a warning that lock time is unknown.
- Migration code is the only writer allowed to construct the initial Snapshot. After activation, normal code cannot update it.
- Corrections to mapped content create `DecisionAmendment` records and preserve the migration source/snapshot.
- Rerunning the same migration checksum must return the existing mapped IDs rather than duplicate or mutate them.

## Failure and rollback behavior

| Failure | Required behavior |
|---|---|
| Missing source key | Finish as no-op; create no false records |
| Invalid JSON | Preserve/download exact raw string; write nothing |
| Valid JSON, invalid root shape | Preserve raw root; show warnings; do not activate partial mapping without explicit supported recovery path |
| Individual malformed entry | Preserve as `LegacyImport`; map only validated fields; preview warning |
| IndexedDB unavailable/quota exceeded | Keep legacy runtime/source untouched; retain draft/staging in memory only long enough to export; report failure |
| Transaction abort | Activate nothing; remove incomplete staging; keep source |
| Verification mismatch | Activate nothing; expose local diagnostic counts/checksums |
| App closes mid-migration | On restart, detect incomplete migration run, discard inactive staging safely, restart from source checksum |
| Future schema version encountered | Refuse mutation; offer raw export; do not downgrade |

Rollback before legacy cleanup means switching the active read pointer back to v1-compatible behavior without modifying the v2 database or source. After cleanup, rollback requires a validated user export; therefore cleanup must remain separate and optional.

## Import interaction after migration

Version-2 import must:

1. Read and validate locally.
2. Show format, schema, record counts, date range, warnings, and conflicts.
3. Reject future/unknown schema without changing data.
4. Offer explicit **Merge** or **Replace all local records**.
5. For Merge, deduplicate by stable ID and checksum; conflicting same-ID content requires user resolution, never last-write-wins.
6. For Replace, create an automatic pre-replace local export and commit transactionally after confirmation.
7. Revalidate and report counts after commit.

The implemented `DataTransferService` exposes this as `prepareImport()` followed by `commitPreparedImport()`. Replace preparation contains a checksummed pre-replace export; commit requires explicit replacement and saved-backup confirmation. The final stale-data comparison and write occur in the same IndexedDB transaction, so a racing local write aborts replacement rather than being cleared.

Legacy-v1 backup import uses the same migration preview and never writes back to `thinkback-data-v1` silently.

## Migration test fixtures

At minimum:

- Empty/missing key.
- Exact current default root.
- Multiple complete Passports and Receipts.
- Empty strings, missing fields, unknown fields, duplicate legacy IDs/names.
- Invalid JSON and valid non-object JSON.
- Non-array `passports`/`receipts`.
- Invalid timestamps/review dates.
- Confidence `0`, `50`, `100`, negative, above 100, string, `NaN`-equivalent, null.
- Challenge absent, partial, or unexpected shape.
- All current outcome labels and free-form unknown labels.
- Unicode, long text, and strings that resemble HTML/script.
- Quota failure, transaction abort, close/restart, rerun same checksum, changed checksum.
- Successful v2 export/import round trip with Snapshot hash equality.

See `docs/TEST_PLAN.md` and `docs/RELEASE_CRITERIA.md` for blocking gates.
