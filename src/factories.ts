import { APP_VERSION, SCHEMA_VERSION, productConfig } from "./config.js";
import type { AppSettings, DecisionDraft, DecisionSnapshot, DecisionSnapshotPayload } from "./domain.js";
import type { Clock, Hasher, IdGenerator } from "./runtime.js";
import { cloneJson, deepFreeze } from "./runtime.js";

export function createDefaultAppSettings(idGenerator: IdGenerator, clock: Clock): AppSettings {
  const timestamp = clock.now();
  return {
    id: idGenerator.next(),
    schemaVersion: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    workingProductName: productConfig.name,
    onboardingCompleted: false,
    experienceLevel: "new",
    onboardingStep: "welcome",
    onboardingSkipped: false,
    onboardingExperienceSelected: false,
    currentMode: "starter",
    starterModeEnabled: true,
    deepModeEnabled: false,
    reducedMotionPreference: "system",
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function snapshotPayloadFromDraft(draft: DecisionDraft): DecisionSnapshotPayload {
  return deepFreeze(cloneJson({
    companyIdOptional: draft.companyIdOptional,
    practiceCaseIdOptional: draft.practiceCaseIdOptional,
    intent: draft.intent,
    discoveredAtOptional: draft.discoveredAtOptional,
    whyNowTrigger: draft.whyNowTrigger,
    whyNowExplanation: draft.whyNowExplanation,
    urgencyLevel: draft.urgencyLevel,
    coreBelief: draft.coreBelief,
    mustHappen: draft.mustHappen,
    biggestConcern: draft.biggestConcern,
    changeMindCondition: draft.changeMindCondition,
    reviewDateOptional: draft.reviewDateOptional,
    confidenceLevel: draft.confidenceLevel,
    evidenceIds: [...draft.evidenceIds],
    moneyNeededBeforeReview: draft.moneyNeededBeforeReview,
    majorLossAffectsEssentials: draft.majorLossAffectsEssentials,
    ...(draft.moneyNeededBeforeReviewAnswer !== undefined ? { moneyNeededBeforeReviewAnswer: draft.moneyNeededBeforeReviewAnswer } : {}),
    ...(draft.majorLossAffectsEssentialsAnswer !== undefined ? { majorLossAffectsEssentialsAnswer: draft.majorLossAffectsEssentialsAnswer } : {}),
    ...(draft.openQuestionAcknowledged !== undefined ? { openQuestionAcknowledged: draft.openQuestionAcknowledged } : {}),
  })) as DecisionSnapshotPayload;
}

export async function createDecisionSnapshot(
  draft: DecisionDraft,
  originalLocale: string,
  dependencies: { idGenerator: IdGenerator; clock: Clock; hasher: Hasher },
): Promise<DecisionSnapshot> {
  const immutablePayload = snapshotPayloadFromDraft(draft);
  const contentHash = await dependencies.hasher.hash(immutablePayload);
  return deepFreeze({
    id: dependencies.idGenerator.next(),
    schemaVersion: SCHEMA_VERSION,
    sourceDraftId: draft.id,
    companyIdOptional: draft.companyIdOptional,
    practiceCaseIdOptional: draft.practiceCaseIdOptional,
    immutablePayload,
    contentHash,
    lockedAt: dependencies.clock.now(),
    originalLocale,
  }) as DecisionSnapshot;
}
