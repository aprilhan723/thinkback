import { SCHEMA_VERSION } from "./config.js";
import {
  DECISION_COLORS,
  type DecisionColor,
  type DecisionColorAssessment,
  type DecisionColorAssessmentStatus,
  type DecisionColorBlendStrength,
} from "./domain.js";

export const DECISION_COLOR_ASSESSMENT_VERSION = "decision-color-v1";
export const DECISION_COLOR_SCORING_VERSION = "decision-color-scoring-v1";

export interface DecisionColorOptionDefinition {
  readonly id: string;
  readonly color: DecisionColor;
}

export interface DecisionColorQuestionDefinition {
  readonly id: string;
  readonly options: readonly DecisionColorOptionDefinition[];
}

export const DECISION_COLOR_QUESTIONS = [
  { id: "q1", options: [{ id: "q1-a1", color: "coral" }, { id: "q1-a2", color: "indigo" }, { id: "q1-a3", color: "amber" }, { id: "q1-a4", color: "sage" }] },
  { id: "q2", options: [{ id: "q2-a1", color: "indigo" }, { id: "q2-a2", color: "sage" }, { id: "q2-a3", color: "coral" }, { id: "q2-a4", color: "amber" }] },
  { id: "q3", options: [{ id: "q3-a1", color: "amber" }, { id: "q3-a2", color: "coral" }, { id: "q3-a3", color: "sage" }, { id: "q3-a4", color: "indigo" }] },
  { id: "q4", options: [{ id: "q4-a1", color: "sage" }, { id: "q4-a2", color: "amber" }, { id: "q4-a3", color: "indigo" }, { id: "q4-a4", color: "coral" }] },
  { id: "q5", options: [{ id: "q5-a1", color: "coral" }, { id: "q5-a2", color: "amber" }, { id: "q5-a3", color: "sage" }, { id: "q5-a4", color: "indigo" }] },
  { id: "q6", options: [{ id: "q6-a1", color: "indigo" }, { id: "q6-a2", color: "coral" }, { id: "q6-a3", color: "sage" }, { id: "q6-a4", color: "amber" }] },
  { id: "q7", options: [{ id: "q7-a1", color: "sage" }, { id: "q7-a2", color: "coral" }, { id: "q7-a3", color: "amber" }, { id: "q7-a4", color: "indigo" }] },
  { id: "q8", options: [{ id: "q8-a1", color: "amber" }, { id: "q8-a2", color: "sage" }, { id: "q8-a3", color: "coral" }, { id: "q8-a4", color: "indigo" }] },
  { id: "q9", options: [{ id: "q9-a1", color: "coral" }, { id: "q9-a2", color: "indigo" }, { id: "q9-a3", color: "sage" }, { id: "q9-a4", color: "amber" }] },
  { id: "q10", options: [{ id: "q10-a1", color: "amber" }, { id: "q10-a2", color: "coral" }, { id: "q10-a3", color: "indigo" }, { id: "q10-a4", color: "sage" }] },
  { id: "q11", options: [{ id: "q11-a1", color: "sage" }, { id: "q11-a2", color: "amber" }, { id: "q11-a3", color: "coral" }, { id: "q11-a4", color: "indigo" }] },
  { id: "q12", options: [{ id: "q12-a1", color: "coral" }, { id: "q12-a2", color: "indigo" }, { id: "q12-a3", color: "amber" }, { id: "q12-a4", color: "sage" }] },
] as const satisfies readonly DecisionColorQuestionDefinition[];

export const DECISION_COLOR_QUESTION_COUNT = DECISION_COLOR_QUESTIONS.length;

export interface DecisionColorScore {
  readonly assessmentVersion: typeof DECISION_COLOR_ASSESSMENT_VERSION;
  readonly scoringVersion: typeof DECISION_COLOR_SCORING_VERSION;
  readonly answeredCount: number;
  readonly isComplete: boolean;
  readonly rawColorCounts: Readonly<Record<DecisionColor, number>>;
  readonly normalizedColorScores: Readonly<Record<DecisionColor, number>>;
  readonly rankedColors: readonly DecisionColor[];
  readonly leadingColors: readonly DecisionColor[];
  readonly primaryColor: DecisionColor | null;
  readonly secondaryColor: DecisionColor | null;
  readonly isBlended: boolean;
  readonly blendStrength: DecisionColorBlendStrength;
  readonly resultKind: "empty" | "single" | "blended" | "strongly_blended" | "primary";
}

export interface DecisionColorResultSummary {
  readonly score: DecisionColorScore;
  readonly assessmentDate: string;
  readonly assessmentVersion: string;
}

function optionFor(question: DecisionColorQuestionDefinition, optionId: string): DecisionColorOptionDefinition | undefined {
  return question.options.find((option) => option.id === optionId);
}

export function scoreDecisionColor(answers: Readonly<Record<string, string>>): DecisionColorScore {
  const knownQuestionIds = new Set<string>(DECISION_COLOR_QUESTIONS.map((question) => question.id));
  for (const questionId of Object.keys(answers)) {
    if (!knownQuestionIds.has(questionId)) throw new Error(`UNKNOWN_DECISION_COLOR_QUESTION:${questionId}`);
  }

  const rawColorCounts: Record<DecisionColor, number> = { coral: 0, indigo: 0, amber: 0, sage: 0 };
  let answeredCount = 0;
  for (const question of DECISION_COLOR_QUESTIONS) {
    const answerId = answers[question.id];
    if (answerId === undefined) continue;
    const option = optionFor(question, answerId);
    if (!option) throw new Error(`INVALID_DECISION_COLOR_ANSWER:${question.id}:${answerId}`);
    rawColorCounts[option.color] += 1;
    answeredCount += 1;
  }

  const normalizedColorScores = Object.fromEntries(
    DECISION_COLORS.map((color) => [color, rawColorCounts[color] / DECISION_COLOR_QUESTION_COUNT]),
  ) as Record<DecisionColor, number>;
  const rankedColors = [...DECISION_COLORS].sort((left, right) => {
    const countDifference = rawColorCounts[right] - rawColorCounts[left];
    return countDifference || DECISION_COLORS.indexOf(left) - DECISION_COLORS.indexOf(right);
  });
  const primaryColor = answeredCount === 0 ? null : rankedColors[0] ?? null;
  const secondaryColor = answeredCount === 0 ? null : rankedColors[1] ?? null;
  const topCount = primaryColor ? rawColorCounts[primaryColor] : 0;
  const secondCount = secondaryColor ? rawColorCounts[secondaryColor] : 0;
  const leadingColors = answeredCount === 0
    ? []
    : rankedColors.filter((color) => rawColorCounts[color] === topCount);
  const isBlended = answeredCount > 0 && topCount === secondCount;
  const blendStrength: DecisionColorBlendStrength = isBlended
    ? "blended"
    : answeredCount > 0 && topCount - secondCount === 1
      ? "strongly_blended"
      : "not_blended";
  const resultKind = primaryColor === null
    ? "empty"
    : secondaryColor === null || secondCount === 0
      ? "single"
      : blendStrength === "blended"
        ? "blended"
        : blendStrength === "strongly_blended"
          ? "strongly_blended"
          : "primary";

  return {
    assessmentVersion: DECISION_COLOR_ASSESSMENT_VERSION,
    scoringVersion: DECISION_COLOR_SCORING_VERSION,
    answeredCount,
    isComplete: answeredCount === DECISION_COLOR_QUESTION_COUNT,
    rawColorCounts,
    normalizedColorScores,
    rankedColors,
    leadingColors,
    primaryColor,
    secondaryColor,
    isBlended,
    blendStrength,
    resultKind,
  };
}

export function summarizeDecisionColorResult(record: DecisionColorAssessment | null): DecisionColorResultSummary {
  if (record === null) throw new Error("DECISION_COLOR_RESULT_MISSING");
  const score = scoreDecisionColor(record.answers);
  if (record.status !== "completed" || record.completedAt === null || !score.isComplete) {
    throw new Error("DECISION_COLOR_RESULT_INCOMPLETE");
  }
  return {
    score,
    assessmentDate: record.completedAt,
    assessmentVersion: record.version,
  };
}

export interface BuildDecisionColorAssessmentInput {
  readonly id: string;
  readonly answers: Readonly<Record<string, string>>;
  readonly currentQuestionIndex: number;
  readonly status: DecisionColorAssessmentStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly completedAt: string | null;
}

export function buildDecisionColorAssessment(input: BuildDecisionColorAssessmentInput): DecisionColorAssessment {
  if (!Number.isInteger(input.currentQuestionIndex) || input.currentQuestionIndex < 0 || input.currentQuestionIndex >= DECISION_COLOR_QUESTION_COUNT) {
    throw new Error(`INVALID_DECISION_COLOR_QUESTION_INDEX:${input.currentQuestionIndex}`);
  }
  const score = scoreDecisionColor(input.answers);
  if (input.status === "completed" && (!score.isComplete || input.completedAt === null)) {
    throw new Error("INCOMPLETE_DECISION_COLOR_ASSESSMENT");
  }
  if (input.status !== "completed" && input.completedAt !== null) {
    throw new Error("NON_COMPLETED_DECISION_COLOR_ASSESSMENT_HAS_COMPLETION_TIME");
  }

  return {
    id: input.id,
    schemaVersion: SCHEMA_VERSION,
    version: DECISION_COLOR_ASSESSMENT_VERSION,
    scoringVersion: DECISION_COLOR_SCORING_VERSION,
    status: input.status,
    answers: { ...input.answers },
    rawColorCounts: score.rawColorCounts,
    normalizedColorScores: score.normalizedColorScores,
    primaryColor: score.primaryColor,
    secondaryColor: score.secondaryColor,
    isBlended: score.isBlended,
    blendStrength: score.blendStrength,
    currentQuestionIndex: input.currentQuestionIndex,
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
    completedAt: input.completedAt,
  };
}

function recordTimestamp(record: DecisionColorAssessment): string {
  return record.updatedAt ?? record.completedAt ?? record.createdAt ?? "";
}

export function selectDecisionColorAssessment(records: readonly DecisionColorAssessment[]): DecisionColorAssessment | null {
  const currentVersion = records.filter((record) => record.version === DECISION_COLOR_ASSESSMENT_VERSION);
  const newest = (left: DecisionColorAssessment, right: DecisionColorAssessment): number => recordTimestamp(right).localeCompare(recordTimestamp(left));
  const inProgress = currentVersion
    .filter((record) => record.status === "in_progress" || (record.status === undefined && record.completedAt === null))
    .sort(newest)[0];
  if (inProgress) return inProgress;
  return currentVersion
    .filter((record) => record.status === "completed" || record.completedAt !== null)
    .sort(newest)[0] ?? null;
}
