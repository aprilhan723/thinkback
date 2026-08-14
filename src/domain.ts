import { SCHEMA_VERSION } from "./config.js";

export type SchemaVersion = typeof SCHEMA_VERSION;
export type EntityId = string;
export type UtcTimestamp = string;
export type DateOnly = string;
export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];
export interface JsonObject { [key: string]: JsonValue }

export const EXPERIENCE_LEVELS = ["new", "exploring", "active_unstructured", "advanced"] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export const ONBOARDING_STEPS = ["welcome", "experience", "activity"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export const PRODUCT_MODES = ["starter", "deep"] as const;
export type ProductMode = (typeof PRODUCT_MODES)[number];

export const DECISION_COLORS = ["coral", "indigo", "amber", "sage"] as const;
export type DecisionColor = (typeof DECISION_COLORS)[number];

export const DECISION_COLOR_ASSESSMENT_STATUSES = ["in_progress", "completed", "abandoned"] as const;
export type DecisionColorAssessmentStatus = (typeof DECISION_COLOR_ASSESSMENT_STATUSES)[number];

export const DECISION_COLOR_BLEND_STRENGTHS = ["not_blended", "strongly_blended", "blended"] as const;
export type DecisionColorBlendStrength = (typeof DECISION_COLOR_BLEND_STRENGTHS)[number];

export const DECISION_INTENTS = ["watch", "learn_more", "wait", "consider", "review_existing", "pass"] as const;
export type DecisionIntent = (typeof DECISION_INTENTS)[number];

export const WHY_NOW_TRIGGERS = [
  "company_update",
  "price_move",
  "social_buzz",
  "recommendation",
  "planned_review",
  "recover_loss",
  "other",
] as const;
export type WhyNowTrigger = (typeof WHY_NOW_TRIGGERS)[number];

export const CONFIDENCE_LEVELS = [1, 2, 3, 4, 5] as const;
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];

export const EVIDENCE_TYPES = [
  "filing",
  "earnings",
  "company_material",
  "industry_data",
  "reputable_secondary",
  "social",
  "personal_note",
] as const;
export type EvidenceType = (typeof EVIDENCE_TYPES)[number];

export const COMPANY_MISSION_FIELD_IDS = [
  "whatItSells",
  "whoPays",
  "howItMakesMoney",
  "whyCustomersStay",
  "structuralWeaknesses",
  "biggestUnknowns",
] as const;
export type CompanyMissionFieldId = (typeof COMPANY_MISSION_FIELD_IDS)[number];

export const RISK_AREAS = [
  "understanding",
  "evidence",
  "expectations",
  "countercase",
  "personal_fit",
  "decision_state",
] as const;
export type RiskArea = (typeof RISK_AREAS)[number];

export const COVERAGE_STATUSES = ["not_checked", "foggy", "clear", "exposed"] as const;
export type CoverageStatus = (typeof COVERAGE_STATUSES)[number];

export const RISK_ZONE_IDS = [
  "evidence_fog",
  "fomo_heat",
  "borrowed_conviction",
  "horizon_clash",
  "recovery_chase",
  "unknown_business_model",
  "missing_countercase",
  "overconfidence_gap",
  "information_pileup",
  "thesis_drift",
] as const;
export type RiskZoneId = (typeof RISK_ZONE_IDS)[number];

export const REDUCED_MOTION_PREFERENCES = ["system", "reduce", "no_preference"] as const;
export type ReducedMotionPreference = (typeof REDUCED_MOTION_PREFERENCES)[number];

export const LEARNING_STATUSES = ["not_started", "in_progress", "completed", "dismissed"] as const;
export type LearningStatus = (typeof LEARNING_STATUSES)[number];

export const REVIEW_OUTCOME_CATEGORIES = ["expectation_met", "expectation_missed", "mixed", "unresolved", "other"] as const;
export type ReviewOutcomeCategory = (typeof REVIEW_OUTCOME_CATEGORIES)[number];

export type UrgencyLevel = 1 | 2 | 3 | 4 | 5;

export const PERSONAL_FIT_ANSWERS = ["yes", "no", "not_sure", "not_applicable"] as const;
export type PersonalFitAnswer = (typeof PERSONAL_FIT_ANSWERS)[number];

export interface VersionedEntity {
  id: EntityId;
  schemaVersion: SchemaVersion;
}

export interface AppSettings extends VersionedEntity {
  appVersion: string;
  workingProductName: string;
  onboardingCompleted: boolean;
  experienceLevel: ExperienceLevel;
  onboardingStep?: OnboardingStep;
  onboardingSkipped?: boolean;
  onboardingExperienceSelected?: boolean;
  currentMode?: ProductMode;
  starterModeEnabled: boolean;
  deepModeEnabled: boolean;
  reducedMotionPreference: ReducedMotionPreference;
  createdAt: UtcTimestamp;
  updatedAt: UtcTimestamp;
}

export interface DecisionColorAssessment extends VersionedEntity {
  version: string;
  scoringVersion?: string;
  status?: DecisionColorAssessmentStatus;
  answers: Readonly<Record<string, string>>;
  rawColorCounts: Readonly<Record<DecisionColor, number>>;
  normalizedColorScores: Readonly<Record<DecisionColor, number>>;
  primaryColor: DecisionColor | null;
  secondaryColor: DecisionColor | null;
  isBlended: boolean;
  blendStrength?: DecisionColorBlendStrength;
  currentQuestionIndex?: number;
  createdAt?: UtcTimestamp;
  updatedAt?: UtcTimestamp;
  completedAt: UtcTimestamp | null;
}

export interface Company extends VersionedEntity {
  name: string;
  tickerOptional: string | null;
  notesOptional: string | null;
  createdAt: UtcTimestamp;
  updatedAt: UtcTimestamp;
  archivedAtOptional: UtcTimestamp | null;
}

export interface CompanySourceDraft {
  title: string;
  sourceType: EvidenceType;
  sourceUrl: string;
  note: string;
  date: string;
  locator: string;
}

export interface CompanyModel extends VersionedEntity {
  companyId: EntityId;
  version: number;
  whatItSells: string;
  whoPays: string;
  howItMakesMoney: string;
  whyCustomersStay: string;
  mainAlternatives: string;
  structuralWeaknesses: string;
  biggestUnknowns: string;
  unknownFieldIds?: CompanyMissionFieldId[];
  sourceDraftOptional?: CompanySourceDraft | null;
  evidenceIds: EntityId[];
  createdAt: UtcTimestamp;
  supersededAtOptional: UtcTimestamp | null;
}

export interface Evidence extends VersionedEntity {
  companyIdOptional: EntityId | null;
  practiceCaseIdOptional?: EntityId | null;
  title: string;
  sourceType: EvidenceType;
  sourceUrlOptional: string | null;
  publishedAtOptional: UtcTimestamp | null;
  locatorOptional: string | null;
  note: string;
  createdAt: UtcTimestamp;
}

export interface DecisionDraft extends VersionedEntity {
  companyIdOptional: EntityId | null;
  practiceCaseIdOptional: EntityId | null;
  intent: DecisionIntent | null;
  discoveredAtOptional: UtcTimestamp | null;
  whyNowTrigger: WhyNowTrigger | null;
  whyNowExplanation: string;
  urgencyLevel: UrgencyLevel | null;
  coreBelief: string;
  mustHappen: string;
  biggestConcern: string;
  changeMindCondition: string;
  reviewDateOptional: DateOnly | null;
  confidenceLevel: ConfidenceLevel | null;
  evidenceIds: EntityId[];
  moneyNeededBeforeReview: boolean | null;
  majorLossAffectsEssentials: boolean | null;
  moneyNeededBeforeReviewAnswer?: PersonalFitAnswer | null;
  majorLossAffectsEssentialsAnswer?: PersonalFitAnswer | null;
  openQuestionAcknowledged?: boolean;
  currentStep: string;
  createdAt: UtcTimestamp;
  updatedAt: UtcTimestamp;
}

export interface DecisionSnapshotPayload extends JsonObject {
  companyIdOptional: EntityId | null;
  practiceCaseIdOptional: EntityId | null;
  intent: DecisionIntent | null;
  discoveredAtOptional: UtcTimestamp | null;
  whyNowTrigger: WhyNowTrigger | null;
  whyNowExplanation: string;
  urgencyLevel: UrgencyLevel | null;
  coreBelief: string;
  mustHappen: string;
  biggestConcern: string;
  changeMindCondition: string;
  reviewDateOptional: DateOnly | null;
  confidenceLevel: ConfidenceLevel | null;
  evidenceIds: EntityId[];
  moneyNeededBeforeReview: boolean | null;
  majorLossAffectsEssentials: boolean | null;
  moneyNeededBeforeReviewAnswer?: PersonalFitAnswer | null;
  majorLossAffectsEssentialsAnswer?: PersonalFitAnswer | null;
  openQuestionAcknowledged?: boolean;
}

export interface DecisionSnapshot extends VersionedEntity {
  sourceDraftId: EntityId;
  companyIdOptional: EntityId | null;
  practiceCaseIdOptional: EntityId | null;
  immutablePayload: Readonly<DecisionSnapshotPayload>;
  contentHash: string;
  lockedAt: UtcTimestamp;
  originalLocale: string;
}

export interface DecisionAmendment extends VersionedEntity {
  snapshotId: EntityId;
  previousAmendmentIdOptional: EntityId | null;
  reasonForChange: string;
  changedFields: string[];
  amendmentPayload: Readonly<JsonObject>;
  createdAt: UtcTimestamp;
}

export type RiskAreaScores = Record<RiskArea, number>;
export type RiskAreaStatuses = Record<RiskArea, CoverageStatus>;

export interface RiskAssessment extends VersionedEntity {
  draftIdOptional: EntityId | null;
  snapshotIdOptional: EntityId | null;
  areaScores: RiskAreaScores;
  areaStatuses: RiskAreaStatuses;
  triggeredZones: RiskZoneId[];
  topPriorityZoneOptional: RiskZoneId | null;
  engineVersion: string;
  createdAt: UtcTimestamp;
}

export interface PracticeProgress extends VersionedEntity {
  practiceCaseId: EntityId;
  answers: Readonly<Record<string, JsonValue>>;
  completedSteps: string[];
  completedAtOptional: UtcTimestamp | null;
  createdAt: UtcTimestamp;
  updatedAt: UtcTimestamp;
}

export interface ExpectationResolution extends JsonObject {
  expectationId: string;
  status: "met" | "missed" | "mixed" | "unresolved";
  note: string;
}

export interface DecisionReview extends VersionedEntity {
  snapshotId: EntityId;
  expectationResolutions: ExpectationResolution[];
  evidenceChanges: string;
  processReflection: string;
  outcomeRevealedAtOptional: UtcTimestamp | null;
  outcomeCategoryOptional: ReviewOutcomeCategory | null;
  outcomeNoteOptional: string | null;
  lessonOptional: string | null;
  completedAtOptional: UtcTimestamp | null;
  createdAt: UtcTimestamp;
  updatedAt: UtcTimestamp;
}

export interface LearningProgress extends VersionedEntity {
  lessonId: EntityId;
  status: LearningStatus;
  sourceRiskZoneOptional: RiskZoneId | null;
  startedAtOptional: UtcTimestamp | null;
  completedAtOptional: UtcTimestamp | null;
  reflectionOptional: string | null;
  createdAt: UtcTimestamp;
  updatedAt: UtcTimestamp;
}

export interface LegacyRecord extends VersionedEntity {
  sourceKey: string;
  sourceChecksum: string;
  sourceRecordType: "root" | "passport" | "receipt";
  sourceRecordIndex: number | null;
  rawValue: JsonValue;
  unknownFields: Readonly<Record<string, JsonValue>>;
  mappedRecordIds: EntityId[];
  warnings: string[];
  createdAt: UtcTimestamp;
}

export interface MigrationRun extends VersionedEntity {
  migrationVersion?: string;
  sourceKey: string;
  sourceChecksum: string;
  status: "started" | "completed" | "failed";
  startedAt: UtcTimestamp;
  completedAt: UtcTimestamp | null;
  errorCode: string | null;
  recordCounts: Readonly<Record<string, number>>;
}

export interface ExportEnvelope {
  format: "decision-learning-export";
  schemaVersion: SchemaVersion;
  appVersion: string;
  exportedAt: UtcTimestamp;
  records: Record<StoreName, unknown[]>;
  checksum: string;
}

export const STORE_NAMES = [
  "appSettings",
  "decisionColorAssessments",
  "companies",
  "companyModels",
  "evidence",
  "decisionDrafts",
  "decisionSnapshots",
  "decisionAmendments",
  "riskAssessments",
  "practiceProgress",
  "decisionReviews",
  "learningProgress",
  "legacyRecords",
  "migrationRuns",
] as const;
export type StoreName = (typeof STORE_NAMES)[number];

export interface EntityByStore {
  appSettings: AppSettings;
  decisionColorAssessments: DecisionColorAssessment;
  companies: Company;
  companyModels: CompanyModel;
  evidence: Evidence;
  decisionDrafts: DecisionDraft;
  decisionSnapshots: DecisionSnapshot;
  decisionAmendments: DecisionAmendment;
  riskAssessments: RiskAssessment;
  practiceProgress: PracticeProgress;
  decisionReviews: DecisionReview;
  learningProgress: LearningProgress;
  legacyRecords: LegacyRecord;
  migrationRuns: MigrationRun;
}
