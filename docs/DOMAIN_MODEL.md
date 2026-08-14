# Canonical Domain Model

Status: version-2 persistence substrate implemented; broader product-semantic model remains a target

Current UI storage: legacy `localStorage["thinkback-data-v1"]` for prototype records plus version-2 IndexedDB `AppSettings` for onboarding and `DecisionColorAssessment` records
Implemented structured storage: versioned IndexedDB in `src/`, specified in `docs/MIGRATION_PLAN.md`

This document defines canonical product-object names. Starter and Deep modes are views over these objects; UI labels do not create separate record types.

## Implemented persistence contract

The authoritative runtime types are in `src/domain.ts`, runtime validators in `src/validation.ts`, and repository boundaries in `src/storage/repositories.ts`. This phase implements the following twelve persistent product entities:

| Store | Entity | Product-semantic relationship |
|---|---|---|
| `appSettings` | `AppSettings` | Local mode, onboarding, experience, product-name, and motion settings |
| `decisionColorAssessments` | `DecisionColorAssessment` | Versioned Decision Color answers and scores |
| `companies` | `Company` | Stable company identity and user notes |
| `companyModels` | `CompanyModel` | Versioned structured company understanding |
| `evidence` | `Evidence` | User-recorded source/note material |
| `decisionDrafts` | `DecisionDraft` | Editable pre-lock decision reasoning |
| `decisionSnapshots` | `DecisionSnapshot` | Immutable locked reasoning payload |
| `decisionAmendments` | `DecisionAmendment` | Append-only post-lock changes |
| `riskAssessments` | `RiskAssessment` | Versioned Risk Radar engine output |
| `practiceProgress` | `PracticeProgress` | Versioned user answers and completed practice steps |
| `decisionReviews` | `DecisionReview` | Expectation resolution and process reflection |
| `learningProgress` | `LearningProgress` | Lesson status associated with an optional risk zone |

Two internal audit stores, `legacyRecords` and `migrationRuns`, preserve source data and migration state. They are exported so a local round trip does not discard provenance.

Persisted version-2 enums use the exact stable codes in `src/domain.ts`: Decision Colors `coral`, `indigo`, `amber`, and `sage`; Risk Zone `information_pileup`; the six Decision Intents; and the remaining experience, trigger, evidence, risk-area, and coverage codes. Longer names below are presentation/product-semantic terminology, not alternate persisted codes.

The current static UI uses version-2 repositories for resumable onboarding, Decision Color, Practice progress, Company Mission/Evidence, autosaved Decision drafts, immutable hashed Decision Snapshots, at-lock Risk Assessments, append-only Decision Amendments, and in-progress Decision Reviews. Locking is one IndexedDB transaction: it archives the source draft and adds the Snapshot and its Risk Assessment together after hash validation. Earlier v1 Decisions remain retained on the legacy adapter until the user confirms the backup-before-migration flow. The preserved legacy Practice Boolean is not treated as a `PracticeProgress` record. The richer objects below—such as `DecisionProfile`, `Claim`, and `CalibrationSummary`—remain future product contracts and must not be claimed as implemented.

Current Decision Color records write question-bank version `decision-color-v1`, scoring version `decision-color-scoring-v1`, neutral question/answer IDs, raw counts for every color, normalized counts divided by twelve, deterministic primary/secondary compatibility fields, blend strength, status (`in_progress`, `completed`, or `abandoned`), current question index, timestamps, and nullable completion time (`src/decision-color.ts`; `src/domain.ts`; `src/validation.ts`). Result presentation also derives every color sharing the highest raw count so a three- or four-way tie is not reduced to the deterministic compatibility pair; this derived list is not an additional persisted field. Optional physical fields preserve compatibility with records written before this assessment flow. Retaking creates a new record; abandoning a started retake preserves the prior record with `abandoned` status.

`AppSettings` accepts optional onboarding fields (`onboardingStep`, `onboardingSkipped`, `onboardingExperienceSelected`, and `currentMode`) so previously written version-2 settings remain readable. New default records write all four fields. Exactly one `AppSettings` record is valid. Completion and skip cannot both be true; the activity step and completed onboarding require a selected experience; Deep current mode requires Deep to be enabled. Experience uses the stable codes `new`, `exploring`, `active_unstructured`, and `advanced`; onboarding steps use `welcome`, `experience`, and `activity`; modes use `starter` and `deep` (`src/domain.ts`; `src/factories.ts`; `src/validation.ts`; `src/onboarding.ts`). Deep remains a reserved domain code while its product UI is unavailable.

## Future product-semantic conventions

The broader product-semantic records described below are a future contract and use:

```ts
type RecordId = string;       // UUID, opaque and stable
type IsoDateTime = string;    // UTC ISO-8601 timestamp
type IsoDate = string;        // YYYY-MM-DD local calendar date
type Probability = number;    // inclusive 0..1, never percent text

interface RecordMetadata {
  id: RecordId;
  schemaVersion: 2;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  provenance: "user" | "practice" | "legacy_import" | "derived";
}
```

Rules:

- IDs are not derived from company names or product branding.
- Timestamps are preserved through export/import and migration.
- Display percentages are derived from `Probability`; original legacy values are retained in migration provenance.
- Missing knowledge is represented explicitly, not as invented content.
- Derived records name their inputs and derivation version.
- Storage/database identifiers must not contain the configurable working product name.

These metadata fields do not retroactively describe every implemented physical store listed above. The implemented store types and their exact required fields remain authoritative in `src/domain.ts` until a separately versioned schema migration adopts the richer metadata contract.

## Canonical object vocabulary

| Canonical object | Starter presentation | Deep presentation | Purpose |
|---|---|---|---|
| `DecisionProfile` | My decision pattern | Decision profile | Aggregate patterns across sufficient records |
| `DecisionColorAssessment` | Decision Color | Decision Color | Current blended decision tendencies |
| `PracticeCase` | Practice case | Practice case | Versioned, non-live learning scenario |
| `PracticeAttempt` | My practice response | Practice attempt | User response before explanation/outcome |
| `CompanyStudy` | Company Mission | Company Model | Structured understanding of one company |
| `Claim` | What I think is true | Atomic Claim | Testable or explicitly unresolved statement |
| `EvidenceItem` | What supports this | Evidence | Source or observation related to claims |
| `RiskRadarAssessment` | Risk Radar | Risk Radar | Decision-process completeness/pressure points |
| `DecisionRecord` | Decision | Decision | Container for state, snapshots, amendments, reviews |
| `DecisionSnapshot` | Decision Snapshot | Thesis Lock | Immutable pre-outcome reasoning |
| `DecisionAmendment` | What changed | Amendment | Append-only post-lock reasoning change |
| `DecisionReview` | Review Mirror | Blind Review | Review of reasoning before outcome judgment |
| `CalibrationSummary` | Confidence pattern | Calibration | Multi-record confidence/resolution summary |
| `LearningPath` | What to learn next | Learning path | Explainable next investigations/concepts |

Do not introduce `CompanyMissionRecord`, `CompanyModelRecord`, `ThesisLockRecord`, or `ReviewMirrorRecord`; those would duplicate canonical objects.

## Stable enums

```ts
type ProductMode = "starter" | "deep";

type DecisionColorCode =
  | "coral_explorer"
  | "indigo_investigator"
  | "amber_builder"
  | "sage_guardian";

type DecisionState = "undecided" | "wait" | "pass" | "act";

type ClaimStatus = "unresolved" | "stated" | "supported" | "challenged" | "resolved";

type EvidenceRelationship = "supports" | "challenges" | "context";

type RadarArea =
  | "understanding"
  | "evidence"
  | "expectations"
  | "countercase"
  | "personal_fit"
  | "decision_state";

type RadarStatus = "not_checked" | "foggy" | "clear" | "exposed";

type RiskZone =
  | "evidence_fog"
  | "fomo_heat"
  | "borrowed_conviction"
  | "horizon_clash"
  | "recovery_chase"
  | "unknown_business_model"
  | "missing_countercase"
  | "overconfidence_gap"
  | "information_pile_up"
  | "thesis_drift";
```

`act` records a user's reported action. It is never a recommendation, readiness state, or validation. Wait and Pass must be available anywhere Act can be recorded.

## DecisionProfile

```ts
interface DecisionProfile extends RecordMetadata {
  provenance: "derived";
  sourceAssessmentIds: RecordId[];
  sourceDecisionIds: RecordId[];
  palette: Partial<Record<DecisionColorCode, Probability>>;
  observedPatterns: ObservedPattern[];
  sampleSize: number;
  derivationVersion: string;
}

interface ObservedPattern {
  code: string;
  messageKey: string;
  evidenceRecordIds: RecordId[];
  strength: "emerging" | "repeated";
}
```

- Palette weights are descriptive and may be blended; they need not sum to one unless the assessment method requires it and says so.
- `sampleSize` and supporting records are always visible.
- A profile cannot diagnose, rank, recommend securities, or claim skill/profitability.

## DecisionColorAssessment

```ts
interface DecisionColorAssessment extends RecordMetadata {
  responseSetVersion: string;
  responses: Array<{ promptId: string; optionId: string }>;
  palette: Partial<Record<DecisionColorCode, Probability>>;
  rationaleMessageKeys: string[];
  mandatoryQualifierMessageKey: "decisionColor.currentPatternQualifier";
}
```

The assessment is time-specific. Retaking it creates a new record; it does not overwrite history.

## PracticeCase and PracticeAttempt

```ts
interface PracticeCase extends RecordMetadata {
  provenance: "practice";
  caseVersion: string;
  titleMessageKey: string;
  scenarioMessageKey: string;
  promptIds: string[];
  learningConceptIds: string[];
  revealPolicy: "after_attempt";
}

interface PracticeAttempt extends RecordMetadata {
  practiceCaseId: RecordId;
  caseVersion: string;
  response: string;
  confidence: Probability | null;
  unresolvedQuestions: string[];
  submittedAt: IsoDateTime;
  revealedAt: IsoDateTime | null;
  reflection: string | null;
}
```

Practice cases do not direct real-money action. Changing a case creates a new `caseVersion`; an attempt continues to reference the version seen.

## CompanyStudy

```ts
interface CompanyStudy extends RecordMetadata {
  displayName: string;
  publicIdentifier: string | null; // optional ticker/registry identifier, never the primary key
  mission: {
    customers: KnowledgeField;
    customerNeed: KnowledgeField;
    valueExchange: KnowledgeField;
  };
  model: {
    revenue: KnowledgeField;
    costs: KnowledgeField;
    profitMechanism: KnowledgeField;
    advantage: KnowledgeField;
    fragility: KnowledgeField;
  };
  claimIds: RecordId[];
  openQuestions: string[];
  legacyImportId: RecordId | null;
}

interface KnowledgeField {
  state: "unknown" | "unresolved" | "stated";
  text: string | null;
}
```

- Starter reveals `mission` first; Deep reveals the complete `model` and claims.
- Company names are not unique and never create automatic links.
- Updates to an unlocked Company Study may revise fields, but claims/evidence preserve their own history.

## Claim and EvidenceItem

```ts
interface Claim extends RecordMetadata {
  companyStudyId: RecordId | null;
  decisionRecordId: RecordId | null;
  text: string;
  status: ClaimStatus;
  confidence: Probability | null;
  resolutionCriteria: string | null;
  expectedResolutionDate: IsoDate | null;
  evidenceIds: RecordId[];
  supersedesClaimId: RecordId | null;
}

interface EvidenceItem extends RecordMetadata {
  sourceType: "user_observation" | "document" | "link" | "other";
  sourceLabel: string;
  sourceUrl: string | null;
  observedAt: IsoDateTime | null;
  excerptOrNote: string;
  claimLinks: Array<{
    claimId: RecordId;
    relationship: EvidenceRelationship;
  }>;
}
```

- A source URL is reference data only; the default product does not fetch it automatically.
- Editing a resolved or snapshot-bound claim creates a superseding Claim or Amendment rather than rewriting history.
- “Unresolved” is valid and must not reduce a user score or block Wait/Pass.

## RiskRadarAssessment

```ts
interface RiskRadarAssessment extends RecordMetadata {
  provenance: "derived";
  subject: { type: "company_study" | "decision_record"; id: RecordId };
  assessedAt: IsoDateTime;
  inputRecordIds: RecordId[];
  areas: Array<{
    area: RadarArea;
    status: RadarStatus;
    reasonMessageKey: string;
    evidenceRecordIds: RecordId[];
  }>;
  zones: Array<{
    zone: RiskZone;
    reasonMessageKey: string;
    evidenceRecordIds: RecordId[];
    nextInvestigationMessageKey: string;
  }>;
  derivationVersion: string;
}
```

Risk Radar assesses process completeness only. It contains no return, price, safety, suitability, readiness, or trade recommendation fields.

The current implementation is the pure `risk-radar-v1` derivation in `src/risk-radar.ts`. It accepts Starter, Deep, or Practice signals, calculates six internal integer area scores from 0 through 3, maps them to `not_checked`/`foggy`/`clear`, and changes only areas related to a triggered zone to `exposed`. Explicit “I do not know” variants remain unknown rather than earning coverage. The in-memory result includes ordered zones, structured trigger reasons, one top reflection-question key, and the engine version. The persisted version-2 `RiskAssessment` in `src/domain.ts` stores the area scores/statuses, ordered zone IDs, top zone, references to a draft and/or snapshot, and `engineVersion`; current-engine validation enforces the specified 0-through-3 integers and the status derived from those scores and zones (`src/validation.ts`). UI surfaces do not expose the internal numbers or an overall score.

## DecisionRecord

```ts
interface DecisionRecord extends RecordMetadata {
  companyStudyId: RecordId | null;
  subjectLabel: string;
  state: DecisionState;
  stateRecordedAt: IsoDateTime;
  horizon: string | null;
  personalFitNotes: string | null;
  reviewDate: IsoDate | null;
  snapshotIds: RecordId[];
  amendmentIds: RecordId[];
  reviewIds: RecordId[];
  legacyImportId: RecordId | null;
}
```

- `state` describes the user's choice and never comes from Risk Radar or the product.
- State changes are recorded as amendments/events; the previous state remains reconstructable.
- A Decision Record may exist without a Company Study and can be linked later only through explicit user confirmation.

## DecisionSnapshot

```ts
interface DecisionSnapshot extends RecordMetadata {
  decisionRecordId: RecordId;
  lockedAt: IsoDateTime;
  stateAtLock: DecisionState;
  claimIds: RecordId[];
  understanding: string;
  expectations: string;
  countercase: string;
  evidenceSummary: string;
  confidence: Probability | null;
  resolutionCriteria: string | null;
  unresolvedQuestions: string[];
  contentHash: string;
}
```

After `lockedAt` is set, the entire record is immutable. Corrections, new evidence, and changed confidence are separate `DecisionAmendment` records. A snapshot may be superseded by a later snapshot only by an explicit new lock; the original remains readable.

## DecisionAmendment

```ts
interface DecisionAmendment extends RecordMetadata {
  decisionRecordId: RecordId;
  baseSnapshotId: RecordId;
  previousAmendmentId: RecordId | null;
  reason: "new_evidence" | "changed_assumption" | "state_change" | "correction" | "other";
  note: string;
  addedClaimIds: RecordId[];
  supersededClaimIds: RecordId[];
  changedConfidence: Probability | null;
  changedState: DecisionState | null;
}
```

Amendments are append-only. Deletion is represented by a tombstone event if legally/product-required; history is not rewritten silently.

## DecisionReview

```ts
interface DecisionReview extends RecordMetadata {
  decisionRecordId: RecordId;
  snapshotId: RecordId;
  reviewDate: IsoDateTime;
  blindPhase: {
    completedAt: IsoDateTime;
    reasoningNotes: string;
    processAreaNotes: Partial<Record<RadarArea, string>>;
  };
  outcomePhase: {
    revealedAt: IsoDateTime | null;
    factualOutcome: string | null;
    claimResolutionIds: RecordId[];
    reflection: string | null;
  };
}
```

- The blind phase is stored before outcome information is revealed.
- The review does not contain `good_judgment`, `poor_judgment`, `skill`, or `luck` verdict fields.
- Reviews can describe what was supported, contradicted, unresolved, or changed without treating one result as proof.

## CalibrationSummary

```ts
interface CalibrationSummary extends RecordMetadata {
  provenance: "derived";
  sourceClaimIds: RecordId[];
  sampleSize: number;
  minimumSampleMet: boolean;
  buckets: Array<{
    rangeStart: Probability;
    rangeEnd: Probability;
    resolvedCount: number;
    observedFrequency: Probability | null;
  }>;
  derivationVersion: string;
}
```

Calibration appears only when the configured minimum sample is met. It describes a historical relationship between stated confidence and resolved claims; it does not predict investment returns or label the user skilled/unskilled.

## LearningPath

```ts
interface LearningPath extends RecordMetadata {
  provenance: "derived";
  sourceRecordIds: RecordId[];
  items: Array<{
    conceptId: string;
    reasonMessageKey: string;
    sourceArea: RadarArea | "practice" | "profile";
    state: "suggested" | "started" | "completed" | "dismissed";
  }>;
  derivationVersion: string;
}
```

Learning Path recommends concepts or investigations, not securities or actions. Completion does not imply readiness to buy.

## Local settings and consent

```ts
interface LocalSettings extends RecordMetadata {
  mode: ProductMode;
  locale: "en";
  reducedMotionOverride: "system" | "reduce" | "no_preference";
  networkConsents: NetworkConsent[];
}

interface NetworkConsent {
  capabilityId: string;
  destinationId: string;
  grantedFields: string[];
  grantedAt: IsoDateTime;
  revokedAt: IsoDateTime | null;
}
```

Consent is capability-, destination-, and field-specific. Absence means no permission. Revocation blocks future transmission and does not falsely claim deletion by a recipient.

## Export envelope

The implemented physical export is `ExportEnvelope` in `src/domain.ts`: it includes `format`, `schemaVersion`, `appVersion`, `exportedAt`, every physical store, and a checksum over the envelope body. The interface below is the future product-semantic projection after the richer objects exist; it is not the current store list.

```ts
interface ThinkBackExportV2 {
  format: "decision-learning-export";
  schemaVersion: 2;
  exportedAt: IsoDateTime;
  appBuild: string;
  records: {
    decisionProfiles: DecisionProfile[];
    decisionColorAssessments: DecisionColorAssessment[];
    practiceCases: PracticeCase[];
    practiceAttempts: PracticeAttempt[];
    companyStudies: CompanyStudy[];
    claims: Claim[];
    evidenceItems: EvidenceItem[];
    riskRadarAssessments: RiskRadarAssessment[];
    decisionRecords: DecisionRecord[];
    decisionSnapshots: DecisionSnapshot[];
    decisionAmendments: DecisionAmendment[];
    decisionReviews: DecisionReview[];
    calibrationSummaries: CalibrationSummary[];
    learningPaths: LearningPath[];
    settings: LocalSettings[];
    legacyImports: LegacyImport[];
  };
  checksum: string;
}
```

Imports validate the envelope and every record before previewing merge/replace choices. Product name is intentionally absent from the stable format identifier.

## LegacyImport

```ts
interface LegacyImport extends RecordMetadata {
  provenance: "legacy_import";
  source: "thinkback-data-v1";
  sourceRecordType: "root" | "passport" | "receipt";
  sourceRecordIndex: number | null;
  rawValue: unknown;
  mappedRecordIds: RecordId[];
  warnings: string[];
}
```

Every legacy value is preserved before mapping. A warning never authorizes omission. See `docs/MIGRATION_PLAN.md` for field-level mapping and activation rules.
