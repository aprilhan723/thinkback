import { SCHEMA_VERSION } from "./config.js";
import type { PracticeProgress, RiskArea, UtcTimestamp } from "./domain.js";
import {
  evaluateRiskRadar,
  riskRadarInputFromPractice,
  type RiskRadarZoneResult,
} from "./risk-radar.js";
import {
  PRACTICE_CASES,
  PRACTICE_QUESTION_IDS,
  practiceCaseById,
  type FictionalPracticeCase,
  type PracticeQuestionId,
} from "./practice-content.js";

export type PracticeRadarStatus = "not_checked" | "foggy" | "clear" | "exposed" | "not_applicable";

export interface PracticeRadarAreaResult {
  readonly area: RiskArea;
  readonly status: PracticeRadarStatus;
  readonly completedPrompts: number;
  readonly totalPrompts: number;
}

export interface PracticeRadarView {
  readonly areas: readonly PracticeRadarAreaResult[];
  readonly topZone: RiskRadarZoneResult | null;
  readonly otherZones: readonly RiskRadarZoneResult[];
}

export interface RecoverablePracticeRecord {
  readonly raw: unknown;
}

function requireCase(caseId: string): FictionalPracticeCase {
  const practiceCase = practiceCaseById(caseId);
  if (!practiceCase) throw new Error(`UNKNOWN_PRACTICE_CASE:${caseId}`);
  return practiceCase;
}

function requireQuestion(caseId: string, questionId: string): PracticeQuestionId {
  const practiceCase = requireCase(caseId);
  if (!practiceCase.questions.some((question) => question.id === questionId)) {
    throw new Error(`UNKNOWN_PRACTICE_QUESTION:${caseId}:${questionId}`);
  }
  return questionId as PracticeQuestionId;
}

export function createPracticeProgress(id: string, caseId: string, timestamp: UtcTimestamp): PracticeProgress {
  requireCase(caseId);
  if (!id.trim()) throw new Error("PRACTICE_PROGRESS_ID_REQUIRED");
  return {
    id,
    schemaVersion: SCHEMA_VERSION,
    practiceCaseId: caseId,
    answers: {},
    completedSteps: [],
    completedAtOptional: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function practiceAnswer(progress: PracticeProgress, questionId: PracticeQuestionId): string {
  const value = progress.answers[questionId];
  return typeof value === "string" ? value : "";
}

export function updatePracticeAnswer(
  progress: PracticeProgress,
  questionId: string,
  answer: string,
  timestamp: UtcTimestamp,
): PracticeProgress {
  const validQuestionId = requireQuestion(progress.practiceCaseId, questionId);
  const completedSteps = progress.completedSteps.filter((step) => step !== validQuestionId);
  return {
    ...progress,
    answers: { ...progress.answers, [validQuestionId]: answer },
    completedSteps,
    completedAtOptional: null,
    updatedAt: timestamp,
  };
}

export function submitPracticeStep(
  progress: PracticeProgress,
  questionId: string,
  timestamp: UtcTimestamp,
): PracticeProgress {
  const validQuestionId = requireQuestion(progress.practiceCaseId, questionId);
  if (!practiceAnswer(progress, validQuestionId).trim()) throw new Error("PRACTICE_ANSWER_REQUIRED");
  const completedSteps = [...new Set([...progress.completedSteps, validQuestionId])];
  const complete = PRACTICE_QUESTION_IDS.every((id) => completedSteps.includes(id));
  return {
    ...progress,
    completedSteps,
    completedAtOptional: complete ? progress.completedAtOptional ?? timestamp : null,
    updatedAt: timestamp,
  };
}

export function completedPracticeStepCount(progress: PracticeProgress): number {
  const completed = new Set(progress.completedSteps);
  return PRACTICE_QUESTION_IDS.filter((id) => completed.has(id)).length;
}

export function isPracticeCaseComplete(progress: PracticeProgress): boolean {
  return completedPracticeStepCount(progress) === PRACTICE_QUESTION_IDS.length;
}

export function nextPracticeQuestionIndex(progress: PracticeProgress): number {
  const completed = new Set(progress.completedSteps);
  const nextIndex = PRACTICE_QUESTION_IDS.findIndex((id) => !completed.has(id));
  return nextIndex === -1 ? PRACTICE_QUESTION_IDS.length - 1 : nextIndex;
}

export function practiceRiskRadarView(progress: PracticeProgress): PracticeRadarView {
  requireCase(progress.practiceCaseId);
  const completed = new Set(progress.completedSteps);
  const assessment = evaluateRiskRadar(riskRadarInputFromPractice(progress, progress.updatedAt));
  const promptMap: Readonly<Record<Exclude<RiskArea, "personal_fit" | "decision_state">, readonly PracticeQuestionId[]>> = {
    understanding: ["understanding", "customer"],
    evidence: ["evidence", "review"],
    expectations: ["expectation"],
    countercase: ["countercase"],
  };
  const activeAreas = (Object.entries(promptMap) as [Exclude<RiskArea, "personal_fit" | "decision_state">, readonly PracticeQuestionId[]][])
    .map(([area, questionIds]) => {
      const completedPrompts = questionIds.filter((id) => completed.has(id)).length;
      return { area, status: assessment.areaStatuses[area], completedPrompts, totalPrompts: questionIds.length };
    });
  const areas: readonly PracticeRadarAreaResult[] = [
    ...activeAreas,
    { area: "personal_fit", status: "not_applicable", completedPrompts: 0, totalPrompts: 0 },
    { area: "decision_state", status: "not_applicable", completedPrompts: 0, totalPrompts: 0 },
  ];
  return {
    areas,
    topZone: assessment.zoneResults[0] ?? null,
    otherZones: assessment.zoneResults.slice(1),
  };
}

export function practiceRiskRadar(progress: PracticeProgress): readonly PracticeRadarAreaResult[] {
  return practiceRiskRadarView(progress).areas;
}

export function latestUnfinishedPracticeProgress(records: readonly PracticeProgress[]): PracticeProgress | null {
  const supportedCaseIds = new Set(PRACTICE_CASES.map((practiceCase) => practiceCase.id));
  return records
    .filter((record) => supportedCaseIds.has(record.practiceCaseId) && !isPracticeCaseComplete(record))
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0] ?? null;
}

export function practiceRecoveryCaseIds(records: readonly RecoverablePracticeRecord[]): readonly string[] {
  const supportedCaseIds = new Set(PRACTICE_CASES.map((practiceCase) => practiceCase.id));
  const affected = new Set<string>();
  for (const record of records) {
    if (typeof record.raw !== "object" || record.raw === null || Array.isArray(record.raw)) continue;
    const raw = record.raw as { id?: unknown; practiceCaseId?: unknown };
    if (typeof raw.practiceCaseId === "string" && supportedCaseIds.has(raw.practiceCaseId)) affected.add(raw.practiceCaseId);
    if (typeof raw.id === "string" && raw.id.startsWith("practice-progress:")) {
      const caseId = raw.id.slice("practice-progress:".length);
      if (supportedCaseIds.has(caseId)) affected.add(caseId);
    }
  }
  return [...affected];
}
