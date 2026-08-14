import { SCHEMA_VERSION } from "./config.js";
import {
  DECISION_INTENTS,
  PERSONAL_FIT_ANSWERS,
  WHY_NOW_TRIGGERS,
  type ConfidenceLevel,
  type DecisionAmendment,
  type DecisionDraft,
  type DecisionSnapshot,
  type EntityId,
  type Evidence,
  type JsonObject,
  type JsonValue,
  type PersonalFitAnswer,
  type RiskAssessment,
  type UrgencyLevel,
  type UtcTimestamp,
} from "./domain.js";
import type { Clock, IdGenerator } from "./runtime.js";
import { cloneJson, deepFreeze, stableStringify } from "./runtime.js";
import { isDateOnly, ValidationError } from "./validation.js";

export const DECISION_AMENDABLE_FIELDS = [
  "intent",
  "whyNowExplanation",
  "coreBelief",
  "mustHappen",
  "biggestConcern",
  "changeMindCondition",
  "confidenceLevel",
  "evidenceIds",
] as const;
export type DecisionAmendableField = (typeof DECISION_AMENDABLE_FIELDS)[number];

const DECISION_TEXT_AMENDABLE_FIELDS = new Set<DecisionAmendableField>([
  "whyNowExplanation",
  "coreBelief",
  "mustHappen",
  "biggestConcern",
  "changeMindCondition",
]);

const DECISION_DRAFT_RECOVERY_FIELDS = [
  "intent",
  "whyNowTrigger",
  "whyNowExplanation",
  "urgencyLevel",
  "coreBelief",
  "mustHappen",
  "biggestConcern",
  "changeMindCondition",
  "reviewDateOptional",
  "confidenceLevel",
  "evidenceIds",
  "moneyNeededBeforeReview",
  "majorLossAffectsEssentials",
  "moneyNeededBeforeReviewAnswer",
  "majorLossAffectsEssentialsAnswer",
  "openQuestionAcknowledged",
] as const satisfies ReadonlyArray<keyof DecisionDraft>;

export interface DecisionDraftSubject {
  companyIdOptional: EntityId | null;
  practiceCaseIdOptional: EntityId | null;
}

export interface DecisionLockIssue {
  field: string;
  code: string;
}

export function personalFitBoolean(answer: PersonalFitAnswer | null): boolean | null {
  if (answer === "yes") return true;
  if (answer === "no") return false;
  return null;
}

export function createDecisionDraft(
  id: EntityId,
  subject: DecisionDraftSubject,
  timestamp: UtcTimestamp,
): DecisionDraft {
  if (!id.trim()) throw new ValidationError("A Decision draft ID is required", ["decisionDraft.id: must not be empty"]);
  if ((subject.companyIdOptional === null) === (subject.practiceCaseIdOptional === null)) {
    throw new ValidationError("Choose one Decision subject", ["decisionDraft.subject: choose one company or one practice case"]);
  }
  return {
    id,
    schemaVersion: SCHEMA_VERSION,
    companyIdOptional: subject.companyIdOptional,
    practiceCaseIdOptional: subject.practiceCaseIdOptional,
    intent: null,
    discoveredAtOptional: timestamp,
    whyNowTrigger: null,
    whyNowExplanation: "",
    urgencyLevel: null,
    coreBelief: "",
    mustHappen: "",
    biggestConcern: "",
    changeMindCondition: "",
    reviewDateOptional: null,
    confidenceLevel: null,
    evidenceIds: [],
    moneyNeededBeforeReview: null,
    majorLossAffectsEssentials: null,
    moneyNeededBeforeReviewAnswer: null,
    majorLossAffectsEssentialsAnswer: null,
    openQuestionAcknowledged: false,
    currentStep: "draft",
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function decisionDraftLockIssues(draft: DecisionDraft): readonly DecisionLockIssue[] {
  const issues: DecisionLockIssue[] = [];
  if ((draft.companyIdOptional === null) === (draft.practiceCaseIdOptional === null)) issues.push({ field: "subject", code: "subject_required" });
  if (!draft.intent || !DECISION_INTENTS.includes(draft.intent)) issues.push({ field: "intent", code: "intent_required" });
  if (!draft.whyNowTrigger || !WHY_NOW_TRIGGERS.includes(draft.whyNowTrigger)) issues.push({ field: "whyNowTrigger", code: "why_now_trigger_required" });
  for (const field of ["whyNowExplanation", "coreBelief", "mustHappen", "biggestConcern", "changeMindCondition"] as const) {
    if (!draft[field].trim()) issues.push({ field, code: "wording_required" });
  }
  if (!draft.reviewDateOptional || !isDateOnly(draft.reviewDateOptional)) issues.push({ field: "reviewDateOptional", code: "review_date_required" });
  if (![1, 2, 3, 4, 5].includes(draft.confidenceLevel ?? 0)) issues.push({ field: "confidenceLevel", code: "confidence_required" });
  if (![1, 2, 3, 4, 5].includes(draft.urgencyLevel ?? 0)) issues.push({ field: "urgencyLevel", code: "urgency_required" });
  if (!draft.moneyNeededBeforeReviewAnswer || !PERSONAL_FIT_ANSWERS.includes(draft.moneyNeededBeforeReviewAnswer)) issues.push({ field: "moneyNeededBeforeReviewAnswer", code: "personal_fit_required" });
  if (!draft.majorLossAffectsEssentialsAnswer || !PERSONAL_FIT_ANSWERS.includes(draft.majorLossAffectsEssentialsAnswer)) issues.push({ field: "majorLossAffectsEssentialsAnswer", code: "personal_fit_required" });
  if (draft.evidenceIds.length === 0) issues.push({ field: "evidenceIds", code: "evidence_required" });
  return issues;
}

export function archiveDraftForSnapshot(draft: DecisionDraft, snapshotId: EntityId, timestamp: UtcTimestamp): DecisionDraft {
  return { ...cloneJson(draft), currentStep: `locked:${snapshotId}`, updatedAt: timestamp };
}

export function createDecisionAmendment(
  snapshot: DecisionSnapshot,
  existing: readonly DecisionAmendment[],
  input: {
    reasonForChange: string;
    changes: Readonly<Partial<Record<DecisionAmendableField, JsonValue>>>;
  },
  dependencies: { idGenerator: IdGenerator; clock: Clock },
): DecisionAmendment {
  const reasonForChange = input.reasonForChange.trim();
  const changedFields = DECISION_AMENDABLE_FIELDS.filter((field) => Object.hasOwn(input.changes, field));
  if (!reasonForChange) throw new ValidationError("Explain why this update is needed", ["decisionAmendment.reasonForChange: must not be empty"]);
  if (changedFields.length === 0) throw new ValidationError("Choose a field to update", ["decisionAmendment.changedFields: select at least one field"]);
  const payload: JsonObject = {};
  for (const field of changedFields) {
    const value = input.changes[field];
    if (DECISION_TEXT_AMENDABLE_FIELDS.has(field)) {
      if (typeof value !== "string" || !value.trim()) throw new ValidationError("Add the new wording", [`decisionAmendment.${field}: must not be empty`]);
      payload[field] = value;
      continue;
    }
    if (field === "intent") {
      if (typeof value !== "string" || !DECISION_INTENTS.includes(value as never)) throw new ValidationError("Choose the updated intention", [`decisionAmendment.${field}: must be a supported intention`]);
      payload[field] = value;
      continue;
    }
    if (field === "confidenceLevel") {
      if (typeof value !== "number" || ![1, 2, 3, 4, 5].includes(value)) throw new ValidationError("Choose the updated confidence", [`decisionAmendment.${field}: must be from 1 through 5`]);
      payload[field] = value;
      continue;
    }
    if (!Array.isArray(value) || value.some((id) => typeof id !== "string" || !id.trim()) || new Set(value).size !== value.length) {
      throw new ValidationError("Choose the updated evidence", [`decisionAmendment.${field}: must contain unique evidence IDs`]);
    }
    payload[field] = [...value];
  }
  const referenced = new Set(existing.map((item) => item.previousAmendmentIdOptional).filter((id): id is string => id !== null));
  const tips = existing.filter((item) => !referenced.has(item.id));
  if (existing.length > 0 && tips.length !== 1) throw new ValidationError("The update history is not a single chain", ["decisionAmendment.previousAmendmentIdOptional: current chain tip is ambiguous"]);
  return {
    id: dependencies.idGenerator.next(),
    schemaVersion: SCHEMA_VERSION,
    snapshotId: snapshot.id,
    previousAmendmentIdOptional: tips[0]?.id ?? null,
    reasonForChange,
    changedFields,
    amendmentPayload: payload,
    createdAt: dependencies.clock.now(),
  };
}

export interface DecisionAmendmentComparison {
  amendmentId: EntityId;
  reasonForChange: string;
  createdAt: UtcTimestamp;
  changes: ReadonlyArray<{ field: DecisionAmendableField; before: JsonValue; after: JsonValue }>;
}

export function decisionAmendmentEffectiveValues(
  snapshot: DecisionSnapshot,
  amendments: readonly DecisionAmendment[],
): Readonly<Record<DecisionAmendableField, JsonValue>> {
  const current = Object.fromEntries(DECISION_AMENDABLE_FIELDS.map((field) => [field, cloneJson(snapshot.immutablePayload[field] as JsonValue)])) as Record<DecisionAmendableField, JsonValue>;
  const byPrevious = new Map(amendments.map((amendment) => [amendment.previousAmendmentIdOptional, amendment]));
  let previous: string | null = null;
  const visited = new Set<string>();
  while (byPrevious.has(previous)) {
    const amendment: DecisionAmendment = byPrevious.get(previous)!;
    if (visited.has(amendment.id)) break;
    visited.add(amendment.id);
    for (const field of amendment.changedFields) {
      if (!DECISION_AMENDABLE_FIELDS.includes(field as DecisionAmendableField)) continue;
      const typed = field as DecisionAmendableField;
      const next = amendment.amendmentPayload[typed];
      if (next !== undefined) current[typed] = cloneJson(next);
    }
    previous = amendment.id;
  }
  return deepFreeze(cloneJson(current));
}

export function decisionAmendmentComparisons(
  snapshot: DecisionSnapshot,
  amendments: readonly DecisionAmendment[],
): readonly DecisionAmendmentComparison[] {
  const current = Object.fromEntries(DECISION_AMENDABLE_FIELDS.map((field) => [field, cloneJson(snapshot.immutablePayload[field] as JsonValue)])) as Record<DecisionAmendableField, JsonValue>;
  const byPrevious = new Map(amendments.map((amendment) => [amendment.previousAmendmentIdOptional, amendment]));
  const result: DecisionAmendmentComparison[] = [];
  let previous: string | null = null;
  const visited = new Set<string>();
  while (byPrevious.has(previous)) {
    const amendment: DecisionAmendment = byPrevious.get(previous)!;
    if (visited.has(amendment.id)) break;
    visited.add(amendment.id);
    const changes = amendment.changedFields.flatMap((field) => {
      if (!DECISION_AMENDABLE_FIELDS.includes(field as DecisionAmendableField)) return [];
      const typed = field as DecisionAmendableField;
      const next = amendment.amendmentPayload[typed];
      if (next === undefined) return [];
      const comparison = { field: typed, before: cloneJson(current[typed]), after: cloneJson(next) };
      current[typed] = cloneJson(next);
      return [comparison];
    });
    result.push({ amendmentId: amendment.id, reasonForChange: amendment.reasonForChange, createdAt: amendment.createdAt, changes });
    previous = amendment.id;
  }
  return result;
}

export interface SingleDecisionSnapshotExport {
  format: "decision-snapshot-export";
  exportedAt: UtcTimestamp;
  snapshot: DecisionSnapshot;
  riskAssessment: RiskAssessment;
  amendments: DecisionAmendment[];
  evidence: Evidence[];
}

export function createSingleDecisionSnapshotExport(
  snapshot: DecisionSnapshot,
  riskAssessment: RiskAssessment,
  amendments: readonly DecisionAmendment[],
  evidence: readonly Evidence[],
  exportedAt: UtcTimestamp,
): Readonly<SingleDecisionSnapshotExport> {
  if (riskAssessment.snapshotIdOptional !== snapshot.id) throw new ValidationError("Risk Radar does not belong to this Snapshot", ["riskAssessment.snapshotIdOptional: must match the exported Snapshot"]);
  const linkedIds = new Set(snapshot.immutablePayload.evidenceIds);
  if (evidence.some((item) => !linkedIds.has(item.id))) throw new ValidationError("Evidence does not belong to this Snapshot", ["evidence: every exported item must be linked by the immutable payload"]);
  if (amendments.some((item) => item.snapshotId !== snapshot.id)) throw new ValidationError("Update does not belong to this Snapshot", ["amendments: every exported update must reference the Snapshot"]);
  return deepFreeze(cloneJson({
    format: "decision-snapshot-export",
    exportedAt,
    snapshot,
    riskAssessment,
    amendments: [...amendments],
    evidence: [...evidence],
  }));
}

export function isLockedDecisionDraft(draft: DecisionDraft): boolean {
  return draft.currentStep.startsWith("locked:");
}

export function decisionEvidenceMatchesDraft(evidence: Evidence, draft: DecisionDraft): boolean {
  if (draft.companyIdOptional !== null) return evidence.companyIdOptional === draft.companyIdOptional;
  if (draft.practiceCaseIdOptional === null || evidence.companyIdOptional !== null) return false;
  return evidence.practiceCaseIdOptional === draft.practiceCaseIdOptional
    || (evidence.practiceCaseIdOptional == null && draft.evidenceIds.includes(evidence.id));
}

export function decisionDraftHasUnpersistedChanges(draft: DecisionDraft | null, persisted: DecisionDraft | null): boolean {
  if (!draft || !persisted || draft.id !== persisted.id) return draft !== null;
  return DECISION_DRAFT_RECOVERY_FIELDS.some((field) => stableStringify(draft[field] as JsonValue) !== stableStringify(persisted[field] as JsonValue));
}

export function recoverDecisionDraft(
  localDraft: DecisionDraft,
  expectedPersisted: DecisionDraft,
  storedDraft: DecisionDraft,
  timestamp: UtcTimestamp,
): DecisionDraft {
  if (localDraft.id !== expectedPersisted.id || storedDraft.id !== expectedPersisted.id) {
    throw new ValidationError("Decision draft recovery does not match the stored draft", ["decisionDraft.recovery.id: all IDs must match"]);
  }
  if (isLockedDecisionDraft(storedDraft)) throw new ValidationError("A locked Decision draft cannot be recovered as editable", ["decisionDraft.recovery.currentStep: stored draft is locked"]);
  const recovered = cloneJson(storedDraft);
  for (const field of DECISION_DRAFT_RECOVERY_FIELDS) {
    if (stableStringify(localDraft[field] as JsonValue) !== stableStringify(expectedPersisted[field] as JsonValue)) {
      (recovered as unknown as Record<string, unknown>)[field] = cloneJson(localDraft[field] as JsonValue);
    }
  }
  recovered.updatedAt = timestamp;
  return recovered;
}

export function confidenceLevel(value: number): ConfidenceLevel | null {
  return [1, 2, 3, 4, 5].includes(value) ? value as ConfidenceLevel : null;
}

export function urgencyLevel(value: number): UrgencyLevel | null {
  return [1, 2, 3, 4, 5].includes(value) ? value as UrgencyLevel : null;
}
