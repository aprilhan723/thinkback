import {
  REVIEW_OUTCOME_CATEGORIES,
  type DecisionReview,
  type ReviewOutcomeCategory,
} from "./domain.js";

export type DecisionReviewPhase = "blind" | "outcome" | "complete";

function requiredWording(value: string, errorCode: string): string {
  const wording = value.trim();
  if (!wording) throw new Error(errorCode);
  return wording;
}

function requireTimestamp(timestamp: string): void {
  if (Number.isNaN(Date.parse(timestamp))) throw new Error("DECISION_REVIEW_TIMESTAMP_INVALID");
}

export function decisionReviewPhase(review: DecisionReview): DecisionReviewPhase {
  if (review.completedAtOptional !== null) return "complete";
  if (review.outcomeRevealedAtOptional !== null) return "outcome";
  return "blind";
}

export function blindReviewReady(review: DecisionReview): boolean {
  return review.evidenceChanges.trim().length > 0 && review.processReflection.trim().length > 0;
}

export function saveBlindDecisionReview(
  review: DecisionReview,
  input: Readonly<{ evidenceChanges: string; processReflection: string }>,
  timestamp: string,
): DecisionReview {
  requireTimestamp(timestamp);
  if (decisionReviewPhase(review) !== "blind") throw new Error("DECISION_REVIEW_BLIND_PHASE_CLOSED");
  return {
    ...review,
    evidenceChanges: requiredWording(input.evidenceChanges, "DECISION_REVIEW_EVIDENCE_REQUIRED"),
    processReflection: requiredWording(input.processReflection, "DECISION_REVIEW_PROCESS_REQUIRED"),
    updatedAt: timestamp,
  };
}

export function revealDecisionReviewOutcome(review: DecisionReview, timestamp: string): DecisionReview {
  requireTimestamp(timestamp);
  if (decisionReviewPhase(review) !== "blind") throw new Error("DECISION_REVIEW_OUTCOME_ALREADY_REVEALED");
  if (!blindReviewReady(review)) throw new Error("DECISION_REVIEW_BLIND_PHASE_INCOMPLETE");
  return { ...review, outcomeRevealedAtOptional: timestamp, updatedAt: timestamp };
}

export function completeDecisionReview(
  review: DecisionReview,
  input: Readonly<{ outcomeCategory: string; outcomeNote: string; lesson: string }>,
  timestamp: string,
): DecisionReview {
  requireTimestamp(timestamp);
  if (decisionReviewPhase(review) !== "outcome") throw new Error("DECISION_REVIEW_OUTCOME_PHASE_UNAVAILABLE");
  if (!REVIEW_OUTCOME_CATEGORIES.includes(input.outcomeCategory as ReviewOutcomeCategory)) {
    throw new Error("DECISION_REVIEW_OUTCOME_CATEGORY_INVALID");
  }
  return {
    ...review,
    outcomeCategoryOptional: input.outcomeCategory as ReviewOutcomeCategory,
    outcomeNoteOptional: requiredWording(input.outcomeNote, "DECISION_REVIEW_OUTCOME_NOTE_REQUIRED"),
    lessonOptional: requiredWording(input.lesson, "DECISION_REVIEW_LESSON_REQUIRED"),
    completedAtOptional: timestamp,
    updatedAt: timestamp,
  };
}
