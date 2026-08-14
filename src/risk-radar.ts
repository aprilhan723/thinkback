import { SCHEMA_VERSION } from "./config.js";
import {
  RISK_AREAS,
  type CompanyMissionFieldId,
  type CompanyModel,
  type ConfidenceLevel,
  type CoverageStatus,
  type DateOnly,
  type DecisionAmendment,
  type DecisionDraft,
  type DecisionSnapshot,
  type EntityId,
  type Evidence,
  type EvidenceType,
  type PracticeProgress,
  type PersonalFitAnswer,
  type RiskArea,
  type RiskAreaScores,
  type RiskAreaStatuses,
  type RiskAssessment,
  type RiskZoneId,
  type UrgencyLevel,
  type UtcTimestamp,
  type WhyNowTrigger,
} from "./domain.js";

export const RISK_RADAR_ENGINE_VERSION = "risk-radar-v1" as const;

export type RiskRadarSourceKind = "starter" | "deep" | "practice";
export type RiskRadarPhase = "pre_snapshot" | "review";

export interface RiskRadarCompanySignals {
  readonly whatItSells?: string | null;
  readonly whoPays?: string | null;
  readonly howItMakesMoney?: string | null;
  readonly unknownFieldIds?: readonly CompanyMissionFieldId[];
}

export interface RiskRadarEvidenceSignal {
  readonly sourceType: EvidenceType;
}

export interface RiskRadarDecisionSignals {
  readonly discoveredAtOptional?: UtcTimestamp | null;
  readonly whyNowTrigger?: WhyNowTrigger | null;
  readonly whyNowExplanation?: string | null;
  readonly urgencyLevel?: UrgencyLevel | null;
  readonly mustHappen?: string | null;
  readonly reviewDateOptional?: DateOnly | null;
  readonly expectationCheck?: string | null;
  readonly biggestConcern?: string | null;
  readonly changeMindCondition?: string | null;
  readonly waitPassAlternativeReason?: string | null;
  readonly confidenceLevel?: ConfidenceLevel | null;
  readonly moneyNeededBeforeReview?: boolean | null;
  readonly majorLossAffectsEssentials?: boolean | null;
  readonly moneyNeededBeforeReviewAnswer?: PersonalFitAnswer | null;
  readonly majorLossAffectsEssentialsAnswer?: PersonalFitAnswer | null;
  readonly timeHorizonAcknowledged?: boolean | null;
}

export interface RiskRadarInput {
  readonly sourceKind: RiskRadarSourceKind;
  readonly assessedAt: UtcTimestamp;
  readonly phase?: RiskRadarPhase;
  readonly company?: RiskRadarCompanySignals;
  readonly evidence?: readonly RiskRadarEvidenceSignal[];
  readonly decision?: RiskRadarDecisionSignals;
  readonly snapshot?: Pick<DecisionSnapshot, "id" | "lockedAt" | "immutablePayload"> | null;
  readonly amendments?: readonly DecisionAmendment[];
}

export interface RiskRadarReason {
  readonly code: string;
  readonly messageKey: string;
}

export interface RiskRadarZoneResult {
  readonly zone: RiskZoneId;
  readonly relatedAreas: readonly RiskArea[];
  readonly reasons: readonly RiskRadarReason[];
  readonly reflectionQuestionKey: string;
}

export interface RiskRadarResult {
  readonly areaScores: Readonly<RiskAreaScores>;
  readonly areaStatuses: Readonly<RiskAreaStatuses>;
  readonly triggeredZones: readonly RiskZoneId[];
  readonly zoneResults: readonly RiskRadarZoneResult[];
  readonly topPriorityZoneOptional: RiskZoneId | null;
  readonly recommendedReflectionQuestionKeyOptional: string | null;
  readonly engineVersion: typeof RISK_RADAR_ENGINE_VERSION;
}

const QUALIFIED_EVIDENCE_TYPES = new Set<EvidenceType>([
  "filing",
  "earnings",
  "company_material",
  "industry_data",
  "reputable_secondary",
]);
const PRIMARY_OR_SPECIALIST_EVIDENCE_TYPES = new Set<EvidenceType>([
  "filing",
  "earnings",
  "company_material",
  "industry_data",
]);
const NON_SOCIAL_OR_PERSONAL_EVIDENCE_TYPES = new Set<EvidenceType>([
  "filing",
  "earnings",
  "company_material",
  "industry_data",
  "reputable_secondary",
]);
const CORE_AMENDMENT_FIELDS = new Set(["coreBelief", "mustHappen", "intent", "whyNowExplanation"]);
const EXPLICIT_UNKNOWN_RESPONSES = new Set([
  "i do not know",
  "i don't know",
  "i do not know yet",
  "i don't know yet",
]);
const FIXED_ZONE_AREAS: Readonly<Partial<Record<RiskZoneId, readonly RiskArea[]>>> = {
  evidence_fog: ["evidence"],
  fomo_heat: ["decision_state"],
  borrowed_conviction: ["understanding", "evidence"],
  horizon_clash: ["personal_fit"],
  recovery_chase: ["decision_state", "personal_fit"],
  unknown_business_model: ["understanding"],
  missing_countercase: ["countercase"],
  information_pileup: ["evidence", "expectations"],
  thesis_drift: ["expectations", "decision_state"],
};

const PRE_SNAPSHOT_PRIORITY: readonly RiskZoneId[] = [
  "horizon_clash",
  "recovery_chase",
  "overconfidence_gap",
  "fomo_heat",
  "borrowed_conviction",
  "evidence_fog",
  "unknown_business_model",
  "missing_countercase",
  "information_pileup",
];
const REVIEW_PRIORITY: readonly RiskZoneId[] = [
  "thesis_drift",
  "horizon_clash",
  "overconfidence_gap",
  "recovery_chase",
  "fomo_heat",
  "borrowed_conviction",
  "evidence_fog",
  "unknown_business_model",
  "missing_countercase",
  "information_pileup",
];

function hasText(value: string | null | undefined): boolean {
  const normalized = (value?.trim().toLocaleLowerCase("en-US") ?? "")
    .replaceAll("’", "'")
    .replace(/[.!?]+$/u, "");
  return normalized !== "" && !EXPLICIT_UNKNOWN_RESPONSES.has(normalized);
}

function companyFieldIsKnown(input: RiskRadarInput, field: "whatItSells" | "whoPays" | "howItMakesMoney"): boolean {
  if (input.company?.unknownFieldIds?.includes(field)) return false;
  return hasText(input.company?.[field]);
}

function count(values: readonly boolean[]): number {
  return values.filter(Boolean).length;
}

function baseStatus(score: number): CoverageStatus {
  if (score === 0) return "not_checked";
  if (score === 1) return "foggy";
  return "clear";
}

export function riskRadarAreaStatusesForScoresAndZones(
  areaScores: Readonly<RiskAreaScores>,
  triggeredZones: readonly RiskZoneId[],
): RiskAreaStatuses {
  const exposedAreas = new Set<RiskArea>();
  for (const zoneId of triggeredZones) {
    if (zoneId === "overconfidence_gap") {
      RISK_AREAS.filter((area) => areaScores[area] <= 1).forEach((area) => exposedAreas.add(area));
      continue;
    }
    FIXED_ZONE_AREAS[zoneId]?.forEach((area) => exposedAreas.add(area));
  }
  return Object.fromEntries(RISK_AREAS.map((area) => [
    area,
    exposedAreas.has(area) ? "exposed" : baseStatus(areaScores[area]),
  ])) as RiskAreaStatuses;
}

function isHighConfidence(value: ConfidenceLevel | null | undefined): boolean {
  return value === 4 || value === 5;
}

function discoveredWithinPreviousDay(discoveredAt: UtcTimestamp | null | undefined, assessedAt: UtcTimestamp): boolean {
  if (!discoveredAt) return false;
  const elapsed = Date.parse(assessedAt) - Date.parse(discoveredAt);
  return Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= 24 * 60 * 60 * 1000;
}

function zone(
  id: RiskZoneId,
  relatedAreas: readonly RiskArea[],
  reasonCodes: readonly string[],
): RiskRadarZoneResult {
  return {
    zone: id,
    relatedAreas,
    reasons: reasonCodes.map((code) => ({ code, messageKey: `riskRadar.reason.${code}` })),
    reflectionQuestionKey: `riskRadar.zone.${id}.question`,
  };
}

export function evaluateRiskRadar(input: RiskRadarInput): RiskRadarResult {
  const evidence = input.evidence ?? [];
  const decision = input.decision ?? {};
  const sells = companyFieldIsKnown(input, "whatItSells");
  const pays = companyFieldIsKnown(input, "whoPays");
  const earns = companyFieldIsKnown(input, "howItMakesMoney");
  const hasEvidence = evidence.length > 0;
  const hasNonSocialOrPersonalEvidence = evidence.some((item) => NON_SOCIAL_OR_PERSONAL_EVIDENCE_TYPES.has(item.sourceType));
  const hasPrimaryOrSpecialistEvidence = evidence.some((item) => PRIMARY_OR_SPECIALIST_EVIDENCE_TYPES.has(item.sourceType));
  const hasQualifiedEvidence = evidence.some((item) => QUALIFIED_EVIDENCE_TYPES.has(item.sourceType));

  const areaScores: RiskAreaScores = {
    understanding: count([sells, pays, earns]),
    evidence: count([hasEvidence, hasNonSocialOrPersonalEvidence, hasPrimaryOrSpecialistEvidence]),
    expectations: count([
      hasText(decision.mustHappen),
      hasText(decision.reviewDateOptional),
      hasText(decision.expectationCheck),
    ]),
    countercase: count([
      hasText(decision.biggestConcern),
      hasText(decision.changeMindCondition),
      hasText(decision.waitPassAlternativeReason),
    ]),
    personal_fit: count([
      decision.moneyNeededBeforeReviewAnswer != null || typeof decision.moneyNeededBeforeReview === "boolean",
      decision.majorLossAffectsEssentialsAnswer != null || typeof decision.majorLossAffectsEssentials === "boolean",
      decision.timeHorizonAcknowledged === true,
    ]),
    decision_state: count([
      decision.whyNowTrigger !== undefined && decision.whyNowTrigger !== null,
      decision.urgencyLevel !== undefined && decision.urgencyLevel !== null,
      hasText(decision.whyNowExplanation),
    ]),
  };
  const lowCoverageAreas = RISK_AREAS.filter((area) => areaScores[area] <= 1);
  const triggered: RiskRadarZoneResult[] = [];
  const confidence = decision.confidenceLevel;

  if (isHighConfidence(confidence) && !hasQualifiedEvidence) {
    triggered.push(zone("evidence_fog", ["evidence"], ["confidence_high", "no_qualified_source"]));
  }
  if (
    (decision.whyNowTrigger === "price_move" || decision.whyNowTrigger === "social_buzz")
    && discoveredWithinPreviousDay(decision.discoveredAtOptional, input.assessedAt)
    && (decision.urgencyLevel === 4 || decision.urgencyLevel === 5)
  ) {
    triggered.push(zone("fomo_heat", ["decision_state"], ["movement_or_buzz_trigger", "discovered_within_day", "urgency_high"]));
  }
  if (
    (decision.whyNowTrigger === "recommendation" || decision.whyNowTrigger === "social_buzz")
    && (!sells || !earns)
  ) {
    triggered.push(zone("borrowed_conviction", ["understanding", "evidence"], ["borrowed_trigger", "own_explanation_missing"]));
  }
  if (decision.moneyNeededBeforeReview === true || decision.majorLossAffectsEssentials === true) {
    const reasons: string[] = [];
    if (decision.moneyNeededBeforeReview === true) reasons.push("money_needed_before_review");
    if (decision.majorLossAffectsEssentials === true) reasons.push("essentials_could_be_affected");
    triggered.push(zone("horizon_clash", ["personal_fit"], reasons));
  }
  if (decision.whyNowTrigger === "recover_loss") {
    triggered.push(zone("recovery_chase", ["decision_state", "personal_fit"], ["recover_loss_trigger"]));
  }
  if (!earns || !pays) {
    const reasons: string[] = [];
    if (!pays) reasons.push("customer_explanation_missing");
    if (!earns) reasons.push("revenue_explanation_missing");
    triggered.push(zone("unknown_business_model", ["understanding"], reasons));
  }
  if (
    (confidence === 3 || confidence === 4 || confidence === 5)
    && !hasText(decision.biggestConcern)
    && !hasText(decision.changeMindCondition)
  ) {
    triggered.push(zone("missing_countercase", ["countercase"], ["confidence_at_least_moderate", "countercase_missing"]));
  }
  if (isHighConfidence(confidence) && lowCoverageAreas.length >= 2) {
    triggered.push(zone("overconfidence_gap", lowCoverageAreas, ["confidence_high", "multiple_low_coverage_areas"]));
  }
  if (evidence.length >= 5 && (!hasText(decision.mustHappen) || !hasText(decision.reviewDateOptional))) {
    triggered.push(zone("information_pileup", ["evidence", "expectations"], ["many_sources_recorded", "decision_criterion_missing"]));
  }

  const laterCoreAmendments = input.snapshot
    ? (input.amendments ?? []).filter((amendment) => (
      amendment.snapshotId === input.snapshot!.id
      && amendment.createdAt > input.snapshot!.lockedAt
      && hasText(amendment.reasonForChange)
      && amendment.changedFields.some((field) => CORE_AMENDMENT_FIELDS.has(field))
    ))
    : [];
  if (laterCoreAmendments.length > 0) {
    triggered.push(zone("thesis_drift", ["expectations", "decision_state"], ["core_reason_changed", "amendment_reason_recorded"]));
  }

  const priority = input.phase === "review" || input.snapshot ? REVIEW_PRIORITY : PRE_SNAPSHOT_PRIORITY;
  const priorityIndex = new Map(priority.map((id, index) => [id, index]));
  const zoneResults = triggered.sort((left, right) => (
    (priorityIndex.get(left.zone) ?? Number.MAX_SAFE_INTEGER) - (priorityIndex.get(right.zone) ?? Number.MAX_SAFE_INTEGER)
  ));
  const areaStatuses = riskRadarAreaStatusesForScoresAndZones(
    areaScores,
    zoneResults.map((result) => result.zone),
  );
  const top = zoneResults[0] ?? null;

  return {
    areaScores,
    areaStatuses,
    triggeredZones: zoneResults.map((result) => result.zone),
    zoneResults,
    topPriorityZoneOptional: top?.zone ?? null,
    recommendedReflectionQuestionKeyOptional: top?.reflectionQuestionKey ?? null,
    engineVersion: RISK_RADAR_ENGINE_VERSION,
  };
}

export function riskRadarInputFromCompany(
  model: CompanyModel,
  evidence: readonly Evidence[],
  assessedAt: UtcTimestamp,
  sourceKind: Exclude<RiskRadarSourceKind, "practice"> = "starter",
): RiskRadarInput {
  const explicitUnknowns = new Set(model.unknownFieldIds ?? []);
  return {
    sourceKind,
    assessedAt,
    company: {
      whatItSells: model.whatItSells,
      whoPays: model.whoPays,
      howItMakesMoney: model.howItMakesMoney,
      unknownFieldIds: model.unknownFieldIds ?? [],
    },
    evidence: evidence.map((item) => ({ sourceType: item.sourceType })),
    decision: {
      biggestConcern: explicitUnknowns.has("structuralWeaknesses") ? null : model.structuralWeaknesses,
    },
  };
}

export function riskRadarInputFromDecision(
  draft: DecisionDraft,
  model: CompanyModel | null,
  evidence: readonly Evidence[],
  assessedAt: UtcTimestamp,
  sourceKind: RiskRadarSourceKind,
  supplements: Pick<RiskRadarDecisionSignals, "expectationCheck" | "waitPassAlternativeReason" | "timeHorizonAcknowledged"> = {},
): RiskRadarInput {
  const legacyPlaceholderMetadata = draft.currentStep === "legacy_import"
    && draft.whyNowTrigger === "other"
    && !hasText(draft.whyNowExplanation);
  const input: RiskRadarInput = {
    sourceKind,
    assessedAt,
    evidence: evidence.map((item) => ({ sourceType: item.sourceType })),
    decision: {
      discoveredAtOptional: legacyPlaceholderMetadata ? null : draft.discoveredAtOptional,
      whyNowTrigger: legacyPlaceholderMetadata ? null : draft.whyNowTrigger,
      whyNowExplanation: draft.whyNowExplanation,
      urgencyLevel: draft.urgencyLevel,
      mustHappen: draft.mustHappen,
      reviewDateOptional: draft.reviewDateOptional,
      biggestConcern: draft.biggestConcern,
      changeMindCondition: draft.changeMindCondition,
      confidenceLevel: draft.confidenceLevel,
      moneyNeededBeforeReview: draft.moneyNeededBeforeReview,
      majorLossAffectsEssentials: draft.majorLossAffectsEssentials,
      ...(draft.moneyNeededBeforeReviewAnswer !== undefined ? { moneyNeededBeforeReviewAnswer: draft.moneyNeededBeforeReviewAnswer } : {}),
      ...(draft.majorLossAffectsEssentialsAnswer !== undefined ? { majorLossAffectsEssentialsAnswer: draft.majorLossAffectsEssentialsAnswer } : {}),
      ...supplements,
    },
  };
  if (!model) return input;
  return {
    ...input,
    company: {
      whatItSells: model.whatItSells,
      whoPays: model.whoPays,
      howItMakesMoney: model.howItMakesMoney,
      unknownFieldIds: model.unknownFieldIds ?? [],
    },
  };
}

export function riskRadarInputFromPractice(progress: PracticeProgress, assessedAt: UtcTimestamp): RiskRadarInput {
  const completed = new Set(progress.completedSteps);
  const answer = (id: string): string | null => {
    if (!completed.has(id)) return null;
    const value = progress.answers[id];
    return typeof value === "string" ? value : null;
  };
  const evidenceAnswer = answer("evidence");
  return {
    sourceKind: "practice",
    assessedAt,
    company: {
      whoPays: answer("customer"),
      howItMakesMoney: answer("understanding"),
    },
    evidence: hasText(evidenceAnswer) ? [{ sourceType: "personal_note" }] : [],
    decision: {
      mustHappen: answer("expectation"),
      expectationCheck: answer("review"),
      biggestConcern: answer("countercase"),
    },
  };
}

export interface RiskAssessmentReferences {
  readonly draftIdOptional: EntityId | null;
  readonly snapshotIdOptional: EntityId | null;
  readonly createdAt: UtcTimestamp;
}

export function riskAssessmentFromResult(
  id: EntityId,
  result: RiskRadarResult,
  references: RiskAssessmentReferences,
): RiskAssessment {
  if (!id.trim()) throw new Error("RISK_ASSESSMENT_ID_REQUIRED");
  if (!references.draftIdOptional && !references.snapshotIdOptional) throw new Error("RISK_ASSESSMENT_REFERENCE_REQUIRED");
  return {
    id,
    schemaVersion: SCHEMA_VERSION,
    draftIdOptional: references.draftIdOptional,
    snapshotIdOptional: references.snapshotIdOptional,
    areaScores: { ...result.areaScores },
    areaStatuses: { ...result.areaStatuses },
    triggeredZones: [...result.triggeredZones],
    topPriorityZoneOptional: result.topPriorityZoneOptional,
    engineVersion: result.engineVersion,
    createdAt: references.createdAt,
  };
}
