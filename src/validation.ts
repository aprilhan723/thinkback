import {
  CONFIDENCE_LEVELS,
  COMPANY_MISSION_FIELD_IDS,
  COVERAGE_STATUSES,
  DECISION_COLOR_ASSESSMENT_STATUSES,
  DECISION_COLOR_BLEND_STRENGTHS,
  DECISION_COLORS,
  DECISION_INTENTS,
  EVIDENCE_TYPES,
  EXPERIENCE_LEVELS,
  LEARNING_STATUSES,
  ONBOARDING_STEPS,
  PERSONAL_FIT_ANSWERS,
  PRODUCT_MODES,
  REDUCED_MOTION_PREFERENCES,
  REVIEW_OUTCOME_CATEGORIES,
  RISK_AREAS,
  RISK_ZONE_IDS,
  STORE_NAMES,
  WHY_NOW_TRIGGERS,
  type AppSettings,
  type DecisionAmendment,
  type DecisionColorAssessment,
  type DecisionDraft,
  type DecisionReview,
  type DecisionSnapshot,
  type DecisionSnapshotPayload,
  type EntityByStore,
  type ExportEnvelope,
  type JsonObject,
  type JsonValue,
  type LegacyRecord,
  type MigrationRun,
  type StoreName,
  type VersionedEntity,
} from "./domain.js";
import { SCHEMA_VERSION } from "./config.js";
import {
  DECISION_COLOR_ASSESSMENT_VERSION,
  DECISION_COLOR_SCORING_VERSION,
  scoreDecisionColor,
} from "./decision-color.js";
import { PRACTICE_CASES } from "./practice-content.js";
import { RISK_RADAR_ENGINE_VERSION, riskRadarAreaStatusesForScoresAndZones } from "./risk-radar.js";

export class ValidationError extends Error {
  readonly issues: string[];

  constructor(message: string, issues: string[]) {
    super(message);
    this.name = "ValidationError";
    this.issues = issues;
  }
}

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: string[] };

type UnknownRecord = Record<string, unknown>;

const DECISION_AMENDMENT_FIELDS = [
  "intent",
  "whyNowExplanation",
  "coreBelief",
  "mustHappen",
  "biggestConcern",
  "changeMindCondition",
  "confidenceLevel",
  "evidenceIds",
] as const;
const DECISION_AMENDMENT_TEXT_FIELDS = new Set([
  "whyNowExplanation",
  "coreBelief",
  "mustHappen",
  "biggestConcern",
  "changeMindCondition",
]);

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function issue(errors: string[], path: string, message: string): void {
  errors.push(`${path}: ${message}`);
}

function stringValue(record: UnknownRecord, key: string, errors: string[], path: string, allowEmpty = true): void {
  if (typeof record[key] !== "string") issue(errors, `${path}.${key}`, "must be a string");
  else if (!allowEmpty && (record[key] as string).trim() === "") issue(errors, `${path}.${key}`, "must not be empty");
}

function nullableString(record: UnknownRecord, key: string, errors: string[], path: string): void {
  if (record[key] !== null && typeof record[key] !== "string") issue(errors, `${path}.${key}`, "must be a string or null");
}

function optionalString(record: UnknownRecord, key: string, errors: string[], path: string): void {
  if (record[key] !== undefined && typeof record[key] !== "string") issue(errors, `${path}.${key}`, "must be a string when present");
}

function booleanValue(record: UnknownRecord, key: string, errors: string[], path: string): void {
  if (typeof record[key] !== "boolean") issue(errors, `${path}.${key}`, "must be a boolean");
}

function nullableBoolean(record: UnknownRecord, key: string, errors: string[], path: string): void {
  if (record[key] !== null && typeof record[key] !== "boolean") issue(errors, `${path}.${key}`, "must be a boolean or null");
}

function finiteNumber(record: UnknownRecord, key: string, errors: string[], path: string, min?: number, max?: number): void {
  const value = record[key];
  if (typeof value !== "number" || !Number.isFinite(value)) issue(errors, `${path}.${key}`, "must be a finite number");
  else {
    if (min !== undefined && value < min) issue(errors, `${path}.${key}`, `must be at least ${min}`);
    if (max !== undefined && value > max) issue(errors, `${path}.${key}`, `must be at most ${max}`);
  }
}

function nullableFiniteNumber(record: UnknownRecord, key: string, errors: string[], path: string, allowed: readonly number[]): void {
  if (record[key] === null) return;
  if (typeof record[key] !== "number" || !allowed.includes(record[key] as number)) {
    issue(errors, `${path}.${key}`, `must be null or one of ${allowed.join(", ")}`);
  }
}

function enumValue(record: UnknownRecord, key: string, allowed: readonly (string | number)[], errors: string[], path: string): void {
  if (!allowed.includes(record[key] as string | number)) issue(errors, `${path}.${key}`, `must be one of ${allowed.join(", ")}`);
}

function nullableEnum(record: UnknownRecord, key: string, allowed: readonly (string | number)[], errors: string[], path: string): void {
  if (record[key] !== null) enumValue(record, key, allowed, errors, path);
}

function stringArray(record: UnknownRecord, key: string, errors: string[], path: string): void {
  const value = record[key];
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) issue(errors, `${path}.${key}`, "must be an array of strings");
}

function utcTimestamp(record: UnknownRecord, key: string, errors: string[], path: string, nullable = false): void {
  const value = record[key];
  if (nullable && value === null) return;
  if (typeof value !== "string" || !isUtcTimestamp(value)) issue(errors, `${path}.${key}`, "must be a canonical ISO 8601 UTC timestamp");
}

function dateOnly(record: UnknownRecord, key: string, errors: string[], path: string, nullable = false): void {
  const value = record[key];
  if (nullable && value === null) return;
  if (typeof value !== "string" || !isDateOnly(value)) {
    issue(errors, `${path}.${key}`, "must be a valid YYYY-MM-DD date");
  }
}

function objectValue(record: UnknownRecord, key: string, errors: string[], path: string): UnknownRecord | null {
  const value = record[key];
  if (!isRecord(value)) {
    issue(errors, `${path}.${key}`, "must be an object");
    return null;
  }
  return value;
}

function jsonObjectValue(record: UnknownRecord, key: string, errors: string[], path: string): void {
  const value = record[key];
  if (!isRecord(value) || !isJsonValue(value)) issue(errors, `${path}.${key}`, "must be a JSON object");
}

function onlyKeys(record: UnknownRecord, keys: readonly string[], errors: string[], path: string): void {
  const allowed = new Set(keys);
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) issue(errors, `${path}.${key}`, "is not a supported field");
  }
}

function validateBase(value: unknown, errors: string[], path: string): UnknownRecord | null {
  if (!isRecord(value)) {
    issue(errors, path, "must be an object");
    return null;
  }
  stringValue(value, "id", errors, path, false);
  if (value.schemaVersion !== SCHEMA_VERSION) issue(errors, `${path}.schemaVersion`, `must equal ${SCHEMA_VERSION}`);
  return value;
}

function validateStringRecord(value: unknown, errors: string[], path: string): void {
  if (!isRecord(value)) {
    issue(errors, path, "must be an object");
    return;
  }
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== "string") issue(errors, `${path}.${key}`, "must be a string");
  }
}

function validateNumberRecord(value: unknown, requiredKeys: readonly string[], errors: string[], path: string, max?: number): void {
  if (!isRecord(value)) {
    issue(errors, path, "must be an object");
    return;
  }
  for (const key of requiredKeys) {
    const entry = value[key];
    if (typeof entry !== "number" || !Number.isFinite(entry) || entry < 0 || (max !== undefined && entry > max)) {
      issue(errors, `${path}.${key}`, max === undefined ? "must be a non-negative finite number" : `must be between 0 and ${max}`);
    }
  }
  onlyKeys(value, requiredKeys, errors, path);
}

function validateCurrentDecisionColorAssessment(record: UnknownRecord, errors: string[], path: string): void {
  if (record.version !== DECISION_COLOR_ASSESSMENT_VERSION) return;
  if (record.scoringVersion !== DECISION_COLOR_SCORING_VERSION) issue(errors, `${path}.scoringVersion`, `must equal ${DECISION_COLOR_SCORING_VERSION}`);
  if (!DECISION_COLOR_ASSESSMENT_STATUSES.some((status) => status === record.status)) issue(errors, `${path}.status`, "must be present for the current assessment version");
  if (record.blendStrength === undefined) issue(errors, `${path}.blendStrength`, "must be present for the current assessment version");
  if (record.currentQuestionIndex === undefined) issue(errors, `${path}.currentQuestionIndex`, "must be present for the current assessment version");
  if (record.createdAt === undefined) issue(errors, `${path}.createdAt`, "must be present for the current assessment version");
  if (record.updatedAt === undefined) issue(errors, `${path}.updatedAt`, "must be present for the current assessment version");
  if (!isRecord(record.answers) || Object.values(record.answers).some((answer) => typeof answer !== "string")) return;

  try {
    const score = scoreDecisionColor(record.answers as Record<string, string>);
    const rawCounts = isRecord(record.rawColorCounts) ? record.rawColorCounts : null;
    const normalizedScores = isRecord(record.normalizedColorScores) ? record.normalizedColorScores : null;
    for (const color of DECISION_COLORS) {
      if (rawCounts && rawCounts[color] !== score.rawColorCounts[color]) issue(errors, `${path}.rawColorCounts.${color}`, "must match the versioned scoring result");
      if (normalizedScores && normalizedScores[color] !== score.normalizedColorScores[color]) issue(errors, `${path}.normalizedColorScores.${color}`, "must match the versioned scoring result");
    }
    if (record.primaryColor !== score.primaryColor) issue(errors, `${path}.primaryColor`, "must match the versioned scoring result");
    if (record.secondaryColor !== score.secondaryColor) issue(errors, `${path}.secondaryColor`, "must match the versioned scoring result");
    if (record.isBlended !== score.isBlended) issue(errors, `${path}.isBlended`, "must match the versioned scoring result");
    if (record.blendStrength !== score.blendStrength) issue(errors, `${path}.blendStrength`, "must match the versioned scoring result");
    if (record.status === "completed" && !score.isComplete) issue(errors, `${path}.answers`, "must contain all twelve answers when status is completed");
  } catch (error) {
    issue(errors, `${path}.answers`, error instanceof Error ? error.message : "must match the current question bank");
  }
}

function validateCurrentPracticeProgress(record: UnknownRecord, errors: string[], path: string): void {
  const practiceCase = PRACTICE_CASES.find((candidate) => candidate.id === record.practiceCaseId);
  if (!practiceCase || !isRecord(record.answers) || !Array.isArray(record.completedSteps)) return;

  const questionIds = new Set(practiceCase.questions.map((question) => question.id));
  const completedSteps = record.completedSteps.filter((step): step is string => typeof step === "string");
  const uniqueCompletedSteps = new Set(completedSteps);

  if (uniqueCompletedSteps.size !== completedSteps.length) {
    issue(errors, `${path}.completedSteps`, "must not contain duplicate question IDs");
  }

  for (const [questionId, answer] of Object.entries(record.answers)) {
    if (!questionIds.has(questionId as never)) issue(errors, `${path}.answers.${questionId}`, "does not belong to this practice case version");
    else if (typeof answer !== "string") issue(errors, `${path}.answers.${questionId}`, "must be a string");
  }

  for (const questionId of completedSteps) {
    if (!questionIds.has(questionId as never)) {
      issue(errors, `${path}.completedSteps`, `contains unknown question ID ${questionId}`);
      continue;
    }
    const answer = record.answers[questionId];
    if (typeof answer !== "string" || answer.trim() === "") {
      issue(errors, `${path}.completedSteps`, `marks ${questionId} complete without a non-empty answer`);
    }
  }

  const complete = practiceCase.questions.every((question) => uniqueCompletedSteps.has(question.id));
  if (complete && record.completedAtOptional === null) {
    issue(errors, `${path}.completedAtOptional`, "must be present when every current practice question is complete");
  }
  if (!complete && record.completedAtOptional !== null) {
    issue(errors, `${path}.completedAtOptional`, "must be null until every current practice question is complete");
  }
}

function validateEnumRecord(value: unknown, requiredKeys: readonly string[], allowed: readonly string[], errors: string[], path: string): void {
  if (!isRecord(value)) {
    issue(errors, path, "must be an object");
    return;
  }
  for (const key of requiredKeys) {
    if (!allowed.includes(value[key] as string)) issue(errors, `${path}.${key}`, `must be one of ${allowed.join(", ")}`);
  }
  onlyKeys(value, requiredKeys, errors, path);
}

export function isUtcTimestamp(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString() === value;
}

export function isDateOnly(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

export function isJsonValue(value: unknown, seen = new Set<object>()): value is JsonValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "object") return false;
  if (seen.has(value)) return false;
  seen.add(value);
  const valid = Array.isArray(value)
    ? value.every((entry) => isJsonValue(entry, seen))
    : Object.values(value as UnknownRecord).every((entry) => isJsonValue(entry, seen));
  seen.delete(value);
  return valid;
}

function validateSnapshotPayload(value: unknown, errors: string[], path: string): void {
  if (!isRecord(value)) {
    issue(errors, path, "must be an object");
    return;
  }
  const keys = [
    "companyIdOptional", "practiceCaseIdOptional", "intent", "discoveredAtOptional", "whyNowTrigger",
    "whyNowExplanation", "urgencyLevel", "coreBelief", "mustHappen", "biggestConcern",
    "changeMindCondition", "reviewDateOptional", "confidenceLevel", "evidenceIds",
    "moneyNeededBeforeReview", "majorLossAffectsEssentials",
    "moneyNeededBeforeReviewAnswer", "majorLossAffectsEssentialsAnswer", "openQuestionAcknowledged",
  ];
  onlyKeys(value, keys, errors, path);
  nullableString(value, "companyIdOptional", errors, path);
  nullableString(value, "practiceCaseIdOptional", errors, path);
  nullableEnum(value, "intent", DECISION_INTENTS, errors, path);
  utcTimestamp(value, "discoveredAtOptional", errors, path, true);
  nullableEnum(value, "whyNowTrigger", WHY_NOW_TRIGGERS, errors, path);
  for (const key of ["whyNowExplanation", "coreBelief", "mustHappen", "biggestConcern", "changeMindCondition"]) stringValue(value, key, errors, path);
  nullableFiniteNumber(value, "urgencyLevel", errors, path, CONFIDENCE_LEVELS);
  dateOnly(value, "reviewDateOptional", errors, path, true);
  nullableFiniteNumber(value, "confidenceLevel", errors, path, CONFIDENCE_LEVELS);
  stringArray(value, "evidenceIds", errors, path);
  nullableBoolean(value, "moneyNeededBeforeReview", errors, path);
  nullableBoolean(value, "majorLossAffectsEssentials", errors, path);
  if (value.moneyNeededBeforeReviewAnswer !== undefined) nullableEnum(value, "moneyNeededBeforeReviewAnswer", PERSONAL_FIT_ANSWERS, errors, path);
  if (value.majorLossAffectsEssentialsAnswer !== undefined) nullableEnum(value, "majorLossAffectsEssentialsAnswer", PERSONAL_FIT_ANSWERS, errors, path);
  if (value.openQuestionAcknowledged !== undefined) booleanValue(value, "openQuestionAcknowledged", errors, path);
}

const BASE_KEYS = ["id", "schemaVersion"] as const;

export function validateEntity<K extends StoreName>(store: K, value: unknown): ValidationResult<EntityByStore[K]> {
  const errors: string[] = [];
  const path = store;
  const record = validateBase(value, errors, path);
  if (!record) return { ok: false, errors };

  switch (store) {
    case "appSettings":
      onlyKeys(record, [...BASE_KEYS, "appVersion", "workingProductName", "onboardingCompleted", "experienceLevel", "onboardingStep", "onboardingSkipped", "onboardingExperienceSelected", "currentMode", "starterModeEnabled", "deepModeEnabled", "reducedMotionPreference", "createdAt", "updatedAt"], errors, path);
      stringValue(record, "appVersion", errors, path, false);
      stringValue(record, "workingProductName", errors, path, false);
      booleanValue(record, "onboardingCompleted", errors, path);
      enumValue(record, "experienceLevel", EXPERIENCE_LEVELS, errors, path);
      if (record.onboardingStep !== undefined) enumValue(record, "onboardingStep", ONBOARDING_STEPS, errors, path);
      if (record.onboardingSkipped !== undefined) booleanValue(record, "onboardingSkipped", errors, path);
      if (record.onboardingExperienceSelected !== undefined) booleanValue(record, "onboardingExperienceSelected", errors, path);
      if (record.currentMode !== undefined) enumValue(record, "currentMode", PRODUCT_MODES, errors, path);
      booleanValue(record, "starterModeEnabled", errors, path);
      booleanValue(record, "deepModeEnabled", errors, path);
      enumValue(record, "reducedMotionPreference", REDUCED_MOTION_PREFERENCES, errors, path);
      utcTimestamp(record, "createdAt", errors, path); utcTimestamp(record, "updatedAt", errors, path);
      if (record.onboardingCompleted === true && record.onboardingSkipped === true) issue(errors, `${path}.onboardingSkipped`, "cannot be true after onboarding is completed");
      if (record.onboardingCompleted === true && record.onboardingExperienceSelected === false) issue(errors, `${path}.onboardingExperienceSelected`, "must be true when onboarding is completed");
      if (record.onboardingStep === "activity" && record.onboardingExperienceSelected !== true) issue(errors, `${path}.onboardingExperienceSelected`, "must be true at the activity step");
      if (record.currentMode === "deep" && record.deepModeEnabled !== true) issue(errors, `${path}.currentMode`, "cannot be deep while Deep Mode is disabled");
      break;
    case "decisionColorAssessments":
      onlyKeys(record, [...BASE_KEYS, "version", "scoringVersion", "status", "answers", "rawColorCounts", "normalizedColorScores", "primaryColor", "secondaryColor", "isBlended", "blendStrength", "currentQuestionIndex", "createdAt", "updatedAt", "completedAt"], errors, path);
      stringValue(record, "version", errors, path, false);
      if (record.scoringVersion !== undefined) stringValue(record, "scoringVersion", errors, path, false);
      if (record.status !== undefined) enumValue(record, "status", DECISION_COLOR_ASSESSMENT_STATUSES, errors, path);
      validateStringRecord(record.answers, errors, `${path}.answers`);
      validateNumberRecord(record.rawColorCounts, DECISION_COLORS, errors, `${path}.rawColorCounts`);
      validateNumberRecord(record.normalizedColorScores, DECISION_COLORS, errors, `${path}.normalizedColorScores`, 1);
      nullableEnum(record, "primaryColor", DECISION_COLORS, errors, path);
      nullableEnum(record, "secondaryColor", DECISION_COLORS, errors, path);
      booleanValue(record, "isBlended", errors, path);
      if (record.blendStrength !== undefined) enumValue(record, "blendStrength", DECISION_COLOR_BLEND_STRENGTHS, errors, path);
      if (record.currentQuestionIndex !== undefined) {
        finiteNumber(record, "currentQuestionIndex", errors, path, 0, 11);
        if (!Number.isInteger(record.currentQuestionIndex)) issue(errors, `${path}.currentQuestionIndex`, "must be an integer");
      }
      if (record.createdAt !== undefined) utcTimestamp(record, "createdAt", errors, path);
      if (record.updatedAt !== undefined) utcTimestamp(record, "updatedAt", errors, path);
      utcTimestamp(record, "completedAt", errors, path, true);
      if (record.status === "completed" && record.completedAt === null) issue(errors, `${path}.completedAt`, "must be present when status is completed");
      if (record.status !== undefined && record.status !== "completed" && record.completedAt !== null) issue(errors, `${path}.completedAt`, "must be null unless status is completed");
      validateCurrentDecisionColorAssessment(record, errors, path);
      break;
    case "companies":
      onlyKeys(record, [...BASE_KEYS, "name", "tickerOptional", "notesOptional", "createdAt", "updatedAt", "archivedAtOptional"], errors, path);
      stringValue(record, "name", errors, path, false); nullableString(record, "tickerOptional", errors, path); nullableString(record, "notesOptional", errors, path);
      utcTimestamp(record, "createdAt", errors, path); utcTimestamp(record, "updatedAt", errors, path); utcTimestamp(record, "archivedAtOptional", errors, path, true);
      break;
    case "companyModels":
      onlyKeys(record, [...BASE_KEYS, "companyId", "version", "whatItSells", "whoPays", "howItMakesMoney", "whyCustomersStay", "mainAlternatives", "structuralWeaknesses", "biggestUnknowns", "unknownFieldIds", "sourceDraftOptional", "evidenceIds", "createdAt", "supersededAtOptional"], errors, path);
      stringValue(record, "companyId", errors, path, false); finiteNumber(record, "version", errors, path, 1);
      if (!Number.isInteger(record.version)) issue(errors, `${path}.version`, "must be an integer");
      for (const key of ["whatItSells", "whoPays", "howItMakesMoney", "whyCustomersStay", "mainAlternatives", "structuralWeaknesses", "biggestUnknowns"]) stringValue(record, key, errors, path);
      if (record.unknownFieldIds !== undefined) {
        stringArray(record, "unknownFieldIds", errors, path);
        if (Array.isArray(record.unknownFieldIds)) record.unknownFieldIds.forEach((field, index) => {
          if (!COMPANY_MISSION_FIELD_IDS.includes(field as never)) issue(errors, `${path}.unknownFieldIds[${index}]`, "must be a supported Company Mission field code");
        });
      }
      if (record.sourceDraftOptional !== undefined && record.sourceDraftOptional !== null) {
        if (!isRecord(record.sourceDraftOptional)) issue(errors, `${path}.sourceDraftOptional`, "must be an object or null");
        else {
          const draft = record.sourceDraftOptional;
          onlyKeys(draft, ["title", "sourceType", "sourceUrl", "note", "date", "locator"], errors, `${path}.sourceDraftOptional`);
          for (const key of ["title", "sourceUrl", "note", "date", "locator"]) stringValue(draft, key, errors, `${path}.sourceDraftOptional`);
          enumValue(draft, "sourceType", EVIDENCE_TYPES, errors, `${path}.sourceDraftOptional`);
        }
      }
      stringArray(record, "evidenceIds", errors, path); utcTimestamp(record, "createdAt", errors, path); utcTimestamp(record, "supersededAtOptional", errors, path, true);
      break;
    case "evidence":
      onlyKeys(record, [...BASE_KEYS, "companyIdOptional", "practiceCaseIdOptional", "title", "sourceType", "sourceUrlOptional", "publishedAtOptional", "locatorOptional", "note", "createdAt"], errors, path);
      nullableString(record, "companyIdOptional", errors, path); stringValue(record, "title", errors, path, false);
      if (record.practiceCaseIdOptional !== undefined) nullableString(record, "practiceCaseIdOptional", errors, path);
      if (record.companyIdOptional !== null && record.practiceCaseIdOptional != null) issue(errors, `${path}.practiceCaseIdOptional`, "cannot be set when Evidence belongs to a Company");
      enumValue(record, "sourceType", EVIDENCE_TYPES, errors, path); nullableString(record, "sourceUrlOptional", errors, path);
      utcTimestamp(record, "publishedAtOptional", errors, path, true); nullableString(record, "locatorOptional", errors, path);
      stringValue(record, "note", errors, path); utcTimestamp(record, "createdAt", errors, path);
      break;
    case "decisionDrafts":
      onlyKeys(record, [...BASE_KEYS, "companyIdOptional", "practiceCaseIdOptional", "intent", "discoveredAtOptional", "whyNowTrigger", "whyNowExplanation", "urgencyLevel", "coreBelief", "mustHappen", "biggestConcern", "changeMindCondition", "reviewDateOptional", "confidenceLevel", "evidenceIds", "moneyNeededBeforeReview", "majorLossAffectsEssentials", "moneyNeededBeforeReviewAnswer", "majorLossAffectsEssentialsAnswer", "openQuestionAcknowledged", "currentStep", "createdAt", "updatedAt"], errors, path);
      nullableString(record, "companyIdOptional", errors, path); nullableString(record, "practiceCaseIdOptional", errors, path);
      nullableEnum(record, "intent", DECISION_INTENTS, errors, path); utcTimestamp(record, "discoveredAtOptional", errors, path, true);
      nullableEnum(record, "whyNowTrigger", WHY_NOW_TRIGGERS, errors, path);
      for (const key of ["whyNowExplanation", "coreBelief", "mustHappen", "biggestConcern", "changeMindCondition", "currentStep"]) stringValue(record, key, errors, path);
      nullableFiniteNumber(record, "urgencyLevel", errors, path, CONFIDENCE_LEVELS); dateOnly(record, "reviewDateOptional", errors, path, true);
      nullableFiniteNumber(record, "confidenceLevel", errors, path, CONFIDENCE_LEVELS); stringArray(record, "evidenceIds", errors, path);
      nullableBoolean(record, "moneyNeededBeforeReview", errors, path); nullableBoolean(record, "majorLossAffectsEssentials", errors, path);
      if (record.moneyNeededBeforeReviewAnswer !== undefined) nullableEnum(record, "moneyNeededBeforeReviewAnswer", PERSONAL_FIT_ANSWERS, errors, path);
      if (record.majorLossAffectsEssentialsAnswer !== undefined) nullableEnum(record, "majorLossAffectsEssentialsAnswer", PERSONAL_FIT_ANSWERS, errors, path);
      if (record.openQuestionAcknowledged !== undefined) booleanValue(record, "openQuestionAcknowledged", errors, path);
      utcTimestamp(record, "createdAt", errors, path); utcTimestamp(record, "updatedAt", errors, path);
      break;
    case "decisionSnapshots":
      onlyKeys(record, [...BASE_KEYS, "sourceDraftId", "companyIdOptional", "practiceCaseIdOptional", "immutablePayload", "contentHash", "lockedAt", "originalLocale"], errors, path);
      stringValue(record, "sourceDraftId", errors, path, false); nullableString(record, "companyIdOptional", errors, path); nullableString(record, "practiceCaseIdOptional", errors, path);
      validateSnapshotPayload(record.immutablePayload, errors, `${path}.immutablePayload`); stringValue(record, "contentHash", errors, path, false);
      utcTimestamp(record, "lockedAt", errors, path); stringValue(record, "originalLocale", errors, path, false);
      break;
    case "decisionAmendments":
      onlyKeys(record, [...BASE_KEYS, "snapshotId", "previousAmendmentIdOptional", "reasonForChange", "changedFields", "amendmentPayload", "createdAt"], errors, path);
      stringValue(record, "snapshotId", errors, path, false); nullableString(record, "previousAmendmentIdOptional", errors, path);
      stringValue(record, "reasonForChange", errors, path, false); stringArray(record, "changedFields", errors, path);
      jsonObjectValue(record, "amendmentPayload", errors, path); utcTimestamp(record, "createdAt", errors, path);
      if (Array.isArray(record.changedFields)) {
        const changedFields = record.changedFields.filter((field): field is string => typeof field === "string");
        if (new Set(changedFields).size !== changedFields.length) issue(errors, `${path}.changedFields`, "must not contain duplicates");
        for (const field of changedFields) {
          if (!DECISION_AMENDMENT_FIELDS.includes(field as never)) {
            issue(errors, `${path}.changedFields`, `contains unsupported field ${field}`);
            continue;
          }
          if (!isRecord(record.amendmentPayload) || !Object.hasOwn(record.amendmentPayload, field)) {
            issue(errors, `${path}.amendmentPayload.${field}`, "must be present for every changed field");
            continue;
          }
          const value = record.amendmentPayload[field];
          if (DECISION_AMENDMENT_TEXT_FIELDS.has(field) && (typeof value !== "string" || !value.trim())) issue(errors, `${path}.amendmentPayload.${field}`, "must be non-empty wording");
          if (field === "intent" && !DECISION_INTENTS.includes(value as never)) issue(errors, `${path}.amendmentPayload.${field}`, "must be a supported intention");
          if (field === "confidenceLevel" && !CONFIDENCE_LEVELS.includes(value as never)) issue(errors, `${path}.amendmentPayload.${field}`, "must be a supported confidence level");
          if (field === "evidenceIds") {
            if (!Array.isArray(value) || value.some((id) => typeof id !== "string") || new Set(value).size !== value.length) issue(errors, `${path}.amendmentPayload.${field}`, "must contain unique evidence IDs");
          }
        }
        if (isRecord(record.amendmentPayload)) {
          for (const field of Object.keys(record.amendmentPayload)) if (!changedFields.includes(field)) issue(errors, `${path}.amendmentPayload.${field}`, "must be named in changedFields");
        }
      }
      break;
    case "riskAssessments":
      onlyKeys(record, [...BASE_KEYS, "draftIdOptional", "snapshotIdOptional", "areaScores", "areaStatuses", "triggeredZones", "topPriorityZoneOptional", "engineVersion", "createdAt"], errors, path);
      nullableString(record, "draftIdOptional", errors, path); nullableString(record, "snapshotIdOptional", errors, path);
      validateNumberRecord(record.areaScores, RISK_AREAS, errors, `${path}.areaScores`, 3);
      validateEnumRecord(record.areaStatuses, RISK_AREAS, COVERAGE_STATUSES, errors, `${path}.areaStatuses`);
      if (!Array.isArray(record.triggeredZones) || record.triggeredZones.some((entry) => !RISK_ZONE_IDS.includes(entry as never))) issue(errors, `${path}.triggeredZones`, "must contain valid risk-zone IDs");
      nullableEnum(record, "topPriorityZoneOptional", RISK_ZONE_IDS, errors, path); stringValue(record, "engineVersion", errors, path, false); utcTimestamp(record, "createdAt", errors, path);
      if (record.engineVersion === RISK_RADAR_ENGINE_VERSION) {
        const currentAreaScores = record.areaScores;
        if (isRecord(currentAreaScores) && RISK_AREAS.some((area) => !Number.isInteger(currentAreaScores[area]))) {
          issue(errors, `${path}.areaScores`, "must contain integer scores for the current Risk Radar engine");
        }
        if (Array.isArray(record.triggeredZones)) {
          if (new Set(record.triggeredZones).size !== record.triggeredZones.length) issue(errors, `${path}.triggeredZones`, "must not contain duplicates");
          const expectedTop = record.triggeredZones[0] ?? null;
          if (record.topPriorityZoneOptional !== expectedTop) issue(errors, `${path}.topPriorityZoneOptional`, "must match the first triggered zone for the current Risk Radar engine");
          const scores = isRecord(record.areaScores) ? record.areaScores : null;
          const statuses = isRecord(record.areaStatuses) ? record.areaStatuses : null;
          const validScores = scores !== null
            && RISK_AREAS.every((area) => Number.isInteger(scores[area]) && Number(scores[area]) >= 0 && Number(scores[area]) <= 3);
          const validStatuses = statuses !== null
            && RISK_AREAS.every((area) => COVERAGE_STATUSES.includes(statuses[area] as never));
          const validZones = record.triggeredZones.every((zoneId) => RISK_ZONE_IDS.includes(zoneId as never));
          if (scores && statuses && validScores && validStatuses && validZones) {
            const expectedStatuses = riskRadarAreaStatusesForScoresAndZones(
              scores as unknown as Record<(typeof RISK_AREAS)[number], number>,
              record.triggeredZones as (typeof RISK_ZONE_IDS)[number][],
            );
            for (const area of RISK_AREAS) {
              if (statuses[area] !== expectedStatuses[area]) {
                issue(errors, `${path}.areaStatuses.${area}`, `must be ${expectedStatuses[area]} for the current scores and triggered zones`);
              }
            }
          }
        }
      }
      break;
    case "practiceProgress":
      onlyKeys(record, [...BASE_KEYS, "practiceCaseId", "answers", "completedSteps", "completedAtOptional", "createdAt", "updatedAt"], errors, path);
      stringValue(record, "practiceCaseId", errors, path, false); jsonObjectValue(record, "answers", errors, path); stringArray(record, "completedSteps", errors, path);
      utcTimestamp(record, "completedAtOptional", errors, path, true); utcTimestamp(record, "createdAt", errors, path); utcTimestamp(record, "updatedAt", errors, path);
      validateCurrentPracticeProgress(record, errors, path);
      break;
    case "decisionReviews":
      onlyKeys(record, [...BASE_KEYS, "snapshotId", "expectationResolutions", "evidenceChanges", "processReflection", "outcomeRevealedAtOptional", "outcomeCategoryOptional", "outcomeNoteOptional", "lessonOptional", "completedAtOptional", "createdAt", "updatedAt"], errors, path);
      stringValue(record, "snapshotId", errors, path, false);
      if (!Array.isArray(record.expectationResolutions)) issue(errors, `${path}.expectationResolutions`, "must be an array");
      else record.expectationResolutions.forEach((entry, index) => {
        if (!isRecord(entry)) issue(errors, `${path}.expectationResolutions[${index}]`, "must be an object");
        else {
          onlyKeys(entry, ["expectationId", "status", "note"], errors, `${path}.expectationResolutions[${index}]`);
          stringValue(entry, "expectationId", errors, `${path}.expectationResolutions[${index}]`, false);
          enumValue(entry, "status", ["met", "missed", "mixed", "unresolved"], errors, `${path}.expectationResolutions[${index}]`);
          stringValue(entry, "note", errors, `${path}.expectationResolutions[${index}]`);
        }
      });
      stringValue(record, "evidenceChanges", errors, path); stringValue(record, "processReflection", errors, path);
      utcTimestamp(record, "outcomeRevealedAtOptional", errors, path, true); nullableEnum(record, "outcomeCategoryOptional", REVIEW_OUTCOME_CATEGORIES, errors, path);
      nullableString(record, "outcomeNoteOptional", errors, path); nullableString(record, "lessonOptional", errors, path);
      utcTimestamp(record, "completedAtOptional", errors, path, true); utcTimestamp(record, "createdAt", errors, path); utcTimestamp(record, "updatedAt", errors, path);
      break;
    case "learningProgress":
      onlyKeys(record, [...BASE_KEYS, "lessonId", "status", "sourceRiskZoneOptional", "startedAtOptional", "completedAtOptional", "reflectionOptional", "createdAt", "updatedAt"], errors, path);
      stringValue(record, "lessonId", errors, path, false); enumValue(record, "status", LEARNING_STATUSES, errors, path);
      nullableEnum(record, "sourceRiskZoneOptional", RISK_ZONE_IDS, errors, path); utcTimestamp(record, "startedAtOptional", errors, path, true);
      utcTimestamp(record, "completedAtOptional", errors, path, true); nullableString(record, "reflectionOptional", errors, path);
      utcTimestamp(record, "createdAt", errors, path); utcTimestamp(record, "updatedAt", errors, path);
      break;
    case "legacyRecords":
      onlyKeys(record, [...BASE_KEYS, "sourceKey", "sourceChecksum", "sourceRecordType", "sourceRecordIndex", "rawValue", "unknownFields", "mappedRecordIds", "warnings", "createdAt"], errors, path);
      stringValue(record, "sourceKey", errors, path, false); stringValue(record, "sourceChecksum", errors, path, false);
      enumValue(record, "sourceRecordType", ["root", "passport", "receipt"], errors, path);
      if (record.sourceRecordIndex !== null && (!Number.isInteger(record.sourceRecordIndex) || (record.sourceRecordIndex as number) < 0)) issue(errors, `${path}.sourceRecordIndex`, "must be null or a non-negative integer");
      if (!isJsonValue(record.rawValue)) issue(errors, `${path}.rawValue`, "must be valid JSON data");
      jsonObjectValue(record, "unknownFields", errors, path); stringArray(record, "mappedRecordIds", errors, path); stringArray(record, "warnings", errors, path); utcTimestamp(record, "createdAt", errors, path);
      break;
    case "migrationRuns":
      onlyKeys(record, [...BASE_KEYS, "migrationVersion", "sourceKey", "sourceChecksum", "status", "startedAt", "completedAt", "errorCode", "recordCounts"], errors, path);
      optionalString(record, "migrationVersion", errors, path); stringValue(record, "sourceKey", errors, path, false); stringValue(record, "sourceChecksum", errors, path, false);
      enumValue(record, "status", ["started", "completed", "failed"], errors, path); utcTimestamp(record, "startedAt", errors, path); utcTimestamp(record, "completedAt", errors, path, true);
      nullableString(record, "errorCode", errors, path);
      if (!isRecord(record.recordCounts) || Object.values(record.recordCounts).some((entry) => typeof entry !== "number" || !Number.isInteger(entry) || entry < 0)) issue(errors, `${path}.recordCounts`, "must be an object of non-negative integers");
      break;
  }

  return errors.length ? { ok: false, errors } : { ok: true, value: value as EntityByStore[K] };
}

export function assertEntity<K extends StoreName>(store: K, value: unknown): EntityByStore[K] {
  const result = validateEntity(store, value);
  if (!result.ok) throw new ValidationError(`Invalid ${store} record`, result.errors);
  return result.value;
}

export function validateExportEnvelope(value: unknown): ValidationResult<ExportEnvelope> {
  const errors: string[] = [];
  if (!isRecord(value)) return { ok: false, errors: ["export: must be an object"] };
  onlyKeys(value, ["format", "schemaVersion", "appVersion", "exportedAt", "records", "checksum"], errors, "export");
  if (value.format !== "decision-learning-export") issue(errors, "export.format", "is unsupported");
  if (typeof value.schemaVersion !== "number" || !Number.isInteger(value.schemaVersion)) issue(errors, "export.schemaVersion", "must be an integer");
  else if (value.schemaVersion !== SCHEMA_VERSION) issue(errors, "export.schemaVersion", value.schemaVersion > SCHEMA_VERSION ? "is from an unsupported future version" : "is not supported by this importer");
  stringValue(value, "appVersion", errors, "export", false); utcTimestamp(value, "exportedAt", errors, "export"); stringValue(value, "checksum", errors, "export", false);
  const records = objectValue(value, "records", errors, "export");
  if (records) {
    onlyKeys(records, STORE_NAMES, errors, "export.records");
    for (const store of STORE_NAMES) {
      const entries = records[store];
      if (!Array.isArray(entries)) issue(errors, `export.records.${store}`, "must be an array");
      else entries.forEach((entry, index) => {
        const result = validateEntity(store, entry);
        if (!result.ok) result.errors.forEach((entryIssue) => issue(errors, `export.records.${store}[${index}]`, entryIssue));
      });
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, value: value as unknown as ExportEnvelope };
}

export function assertExportEnvelope(value: unknown): ExportEnvelope {
  const result = validateExportEnvelope(value);
  if (!result.ok) throw new ValidationError("Invalid export file", result.errors);
  return result.value;
}

export function validateAppSettings(value: unknown): ValidationResult<AppSettings> { return validateEntity("appSettings", value); }
export function validateDecisionColorAssessment(value: unknown): ValidationResult<DecisionColorAssessment> { return validateEntity("decisionColorAssessments", value); }
export function validateDecisionDraft(value: unknown): ValidationResult<DecisionDraft> { return validateEntity("decisionDrafts", value); }
export function validateDecisionSnapshot(value: unknown): ValidationResult<DecisionSnapshot> { return validateEntity("decisionSnapshots", value); }
export function validateDecisionAmendment(value: unknown): ValidationResult<DecisionAmendment> { return validateEntity("decisionAmendments", value); }
export function validateDecisionReview(value: unknown): ValidationResult<DecisionReview> { return validateEntity("decisionReviews", value); }
export function validateLegacyRecord(value: unknown): ValidationResult<LegacyRecord> { return validateEntity("legacyRecords", value); }
export function validateMigrationRun(value: unknown): ValidationResult<MigrationRun> { return validateEntity("migrationRuns", value); }
export function validateImmutablePayload(value: unknown): ValidationResult<DecisionSnapshotPayload> {
  const errors: string[] = [];
  validateSnapshotPayload(value, errors, "immutablePayload");
  return errors.length ? { ok: false, errors } : { ok: true, value: value as DecisionSnapshotPayload };
}

export function assertVersionedEntity(value: VersionedEntity): void {
  if (value.schemaVersion !== SCHEMA_VERSION) throw new ValidationError("Unsupported entity schema", [`schemaVersion: must equal ${SCHEMA_VERSION}`]);
}

export function toJsonObject(value: unknown): JsonObject {
  if (!isRecord(value) || !isJsonValue(value)) throw new ValidationError("Value is not a JSON object", ["value: must be explicit JSON data"]);
  return value as JsonObject;
}

export function validateDataGraph(records: Record<StoreName, unknown[]>): ValidationResult<Record<StoreName, unknown[]>> {
  const errors: string[] = [];
  const byStore = {} as Record<StoreName, Map<string, UnknownRecord>>;

  for (const store of STORE_NAMES) {
    const entries = records[store];
    const map = new Map<string, UnknownRecord>();
    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index];
      const validated = validateEntity(store, entry);
      if (!validated.ok) {
        validated.errors.forEach((entryIssue) => issue(errors, `graph.${store}[${index}]`, entryIssue));
        continue;
      }
      const record = entry as UnknownRecord;
      const id = record.id as string;
      if (map.has(id)) issue(errors, `graph.${store}.${id}`, "duplicates an ID in the same store");
      else map.set(id, record);
    }
    byStore[store] = map;
  }
  if (byStore.appSettings.size !== 1) issue(errors, "graph.appSettings", `must contain exactly one settings record; found ${byStore.appSettings.size}`);

  const requireReference = (source: string, store: StoreName, id: unknown): void => {
    if (typeof id === "string" && id && !byStore[store].has(id)) issue(errors, source, `references missing ${store}.${id}`);
  };
  const requireOptionalReference = (source: string, store: StoreName, id: unknown): void => {
    if (id !== null) requireReference(source, store, id);
  };
  const requireStringReferences = (source: string, store: StoreName, ids: unknown): void => {
    if (Array.isArray(ids)) ids.forEach((id, index) => requireReference(`${source}[${index}]`, store, id));
  };

  for (const record of byStore.companyModels.values()) {
    requireReference(`graph.companyModels.${record.id}.companyId`, "companies", record.companyId);
    requireStringReferences(`graph.companyModels.${record.id}.evidenceIds`, "evidence", record.evidenceIds);
    if (Array.isArray(record.evidenceIds)) record.evidenceIds.forEach((evidenceId, index) => {
      const evidence = typeof evidenceId === "string" ? byStore.evidence.get(evidenceId) : undefined;
      if (evidence && evidence.companyIdOptional !== record.companyId) {
        issue(errors, `graph.companyModels.${record.id}.evidenceIds[${index}]`, "must reference Evidence owned by the same Company");
      }
    });
  }
  for (const record of byStore.evidence.values()) requireOptionalReference(`graph.evidence.${record.id}.companyIdOptional`, "companies", record.companyIdOptional);
  for (const record of byStore.decisionDrafts.values()) {
    requireOptionalReference(`graph.decisionDrafts.${record.id}.companyIdOptional`, "companies", record.companyIdOptional);
    requireStringReferences(`graph.decisionDrafts.${record.id}.evidenceIds`, "evidence", record.evidenceIds);
    if (Array.isArray(record.evidenceIds)) record.evidenceIds.forEach((evidenceId, index) => {
      const evidence = typeof evidenceId === "string" ? byStore.evidence.get(evidenceId) : undefined;
      if (!evidence) return;
      if (record.companyIdOptional !== null && evidence.companyIdOptional !== record.companyIdOptional) issue(errors, `graph.decisionDrafts.${record.id}.evidenceIds[${index}]`, "must reference Evidence owned by the same Company");
      if (record.practiceCaseIdOptional !== null && (evidence.companyIdOptional !== null || (evidence.practiceCaseIdOptional != null && evidence.practiceCaseIdOptional !== record.practiceCaseIdOptional))) issue(errors, `graph.decisionDrafts.${record.id}.evidenceIds[${index}]`, "must reference Evidence scoped to the same Practice case");
    });
  }
  for (const record of byStore.decisionSnapshots.values()) {
    requireReference(`graph.decisionSnapshots.${record.id}.sourceDraftId`, "decisionDrafts", record.sourceDraftId);
    requireOptionalReference(`graph.decisionSnapshots.${record.id}.companyIdOptional`, "companies", record.companyIdOptional);
    const payload = record.immutablePayload as UnknownRecord;
    requireStringReferences(`graph.decisionSnapshots.${record.id}.immutablePayload.evidenceIds`, "evidence", payload.evidenceIds);
    if (record.companyIdOptional !== payload.companyIdOptional) issue(errors, `graph.decisionSnapshots.${record.id}.companyIdOptional`, "must match immutablePayload.companyIdOptional");
    if (record.practiceCaseIdOptional !== payload.practiceCaseIdOptional) issue(errors, `graph.decisionSnapshots.${record.id}.practiceCaseIdOptional`, "must match immutablePayload.practiceCaseIdOptional");
  }

  const amendmentChildren = new Map<string, string>();
  const amendmentsBySnapshot = new Map<string, UnknownRecord[]>();
  for (const record of byStore.decisionAmendments.values()) {
    requireReference(`graph.decisionAmendments.${record.id}.snapshotId`, "decisionSnapshots", record.snapshotId);
    const snapshotId = String(record.snapshotId);
    const snapshotAmendments = amendmentsBySnapshot.get(snapshotId) ?? [];
    snapshotAmendments.push(record);
    amendmentsBySnapshot.set(snapshotId, snapshotAmendments);
    const previousId = record.previousAmendmentIdOptional;
    if (previousId !== null) {
      requireReference(`graph.decisionAmendments.${record.id}.previousAmendmentIdOptional`, "decisionAmendments", previousId);
      const previous = byStore.decisionAmendments.get(previousId as string);
      if (previous && previous.snapshotId !== record.snapshotId) issue(errors, `graph.decisionAmendments.${record.id}.previousAmendmentIdOptional`, "must reference an Amendment for the same Snapshot");
    }
    const chainKey = `${String(record.snapshotId)}:${String(previousId)}`;
    if (amendmentChildren.has(chainKey)) issue(errors, `graph.decisionAmendments.${record.id}`, `forks the chain already continued by ${amendmentChildren.get(chainKey)}`);
    else amendmentChildren.set(chainKey, record.id as string);
    const payload = record.amendmentPayload as UnknownRecord;
    if (Array.isArray(payload.evidenceIds)) {
      requireStringReferences(`graph.decisionAmendments.${record.id}.amendmentPayload.evidenceIds`, "evidence", payload.evidenceIds);
      const snapshot = byStore.decisionSnapshots.get(snapshotId);
      const originalEvidenceIds = new Set(Array.isArray((snapshot?.immutablePayload as UnknownRecord | undefined)?.evidenceIds) ? (snapshot!.immutablePayload as UnknownRecord).evidenceIds as unknown[] : []);
      payload.evidenceIds.forEach((evidenceId, index) => {
        const evidence = typeof evidenceId === "string" ? byStore.evidence.get(evidenceId) : undefined;
        if (!evidence || !snapshot) return;
        if (snapshot.companyIdOptional !== null && evidence.companyIdOptional !== snapshot.companyIdOptional) issue(errors, `graph.decisionAmendments.${record.id}.amendmentPayload.evidenceIds[${index}]`, "must reference Evidence owned by the Snapshot Company");
        if (snapshot.practiceCaseIdOptional !== null) {
          const legacyOriginal = evidence.practiceCaseIdOptional == null && originalEvidenceIds.has(evidenceId);
          if (evidence.companyIdOptional !== null || (!legacyOriginal && evidence.practiceCaseIdOptional !== snapshot.practiceCaseIdOptional)) issue(errors, `graph.decisionAmendments.${record.id}.amendmentPayload.evidenceIds[${index}]`, "must reference Evidence scoped to the Snapshot Practice case");
        }
      });
    }
  }
  for (const [snapshotId, amendments] of amendmentsBySnapshot) {
    const roots = amendments.filter((record) => record.previousAmendmentIdOptional === null);
    if (roots.length !== 1) {
      issue(errors, `graph.decisionAmendments.${snapshotId}`, `must form one chain rooted at the Snapshot; found ${roots.length} roots`);
      continue;
    }
    const visited = new Set<string>();
    let current: string | undefined = roots[0]?.id as string | undefined;
    while (current !== undefined && !visited.has(current)) {
      visited.add(current);
      current = amendmentChildren.get(`${snapshotId}:${current}`);
    }
    if (visited.size !== amendments.length) issue(errors, `graph.decisionAmendments.${snapshotId}`, "must form one connected, acyclic chain");
  }

  for (const record of byStore.riskAssessments.values()) {
    requireOptionalReference(`graph.riskAssessments.${record.id}.draftIdOptional`, "decisionDrafts", record.draftIdOptional);
    requireOptionalReference(`graph.riskAssessments.${record.id}.snapshotIdOptional`, "decisionSnapshots", record.snapshotIdOptional);
    if (record.draftIdOptional === null && record.snapshotIdOptional === null) issue(errors, `graph.riskAssessments.${record.id}`, "must reference a Draft or Snapshot");
  }
  for (const record of byStore.decisionReviews.values()) requireReference(`graph.decisionReviews.${record.id}.snapshotId`, "decisionSnapshots", record.snapshotId);

  const allIds = new Set<string>();
  for (const store of STORE_NAMES) for (const id of byStore[store].keys()) allIds.add(id);
  for (const record of byStore.legacyRecords.values()) {
    if (Array.isArray(record.mappedRecordIds)) record.mappedRecordIds.forEach((id, index) => {
      if (typeof id === "string" && !allIds.has(id)) issue(errors, `graph.legacyRecords.${record.id}.mappedRecordIds[${index}]`, `references missing mapped record ${id}`);
    });
  }

  return errors.length ? { ok: false, errors } : { ok: true, value: records };
}

export function assertDataGraph(records: Record<StoreName, unknown[]>): void {
  const result = validateDataGraph(records);
  if (!result.ok) throw new ValidationError("Invalid data graph", result.errors);
}
