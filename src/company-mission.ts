import { SCHEMA_VERSION } from "./config.js";
import { COMPANY_MISSION_FIELD_IDS, type Company, type CompanyMissionFieldId, type CompanyModel, type CoverageStatus, type Evidence, type EvidenceType, type RiskArea, type UtcTimestamp } from "./domain.js";
import { evaluateRiskRadar, riskRadarInputFromCompany } from "./risk-radar.js";

export { COMPANY_MISSION_FIELD_IDS } from "./domain.js";
export type { CompanyMissionFieldId } from "./domain.js";
export type CompanyCoverageStatus = "answered" | "open_question" | "not_checked";

export interface CompanyCoverageItem {
  readonly fieldId: CompanyMissionFieldId | "source";
  readonly status: CompanyCoverageStatus;
}

export interface CompanyRiskRadarItem {
  readonly area: RiskArea;
  readonly status: CoverageStatus;
}

export function mergeRecoveredCompanyMission(
  persistedCompany: Company,
  persistedModel: CompanyModel,
  draftCompany: Company,
  draftModel: CompanyModel,
  expectedCompany: Company,
  expectedModel: CompanyModel,
  timestamp: UtcTimestamp,
): { company: Company; model: CompanyModel } {
  if (persistedCompany.id !== draftCompany.id || persistedCompany.id !== expectedCompany.id
    || persistedModel.id !== draftModel.id || persistedModel.id !== expectedModel.id
    || persistedModel.companyId !== persistedCompany.id || draftModel.companyId !== draftCompany.id) {
    throw new Error("COMPANY_MISSION_RECOVERY_SCOPE_INVALID");
  }
  const choose = <T>(draftValue: T, expectedValue: T, currentValue: T): T => (
    JSON.stringify(draftValue) === JSON.stringify(expectedValue) ? currentValue : draftValue
  );
  const company: Company = {
    ...persistedCompany,
    name: choose(draftCompany.name, expectedCompany.name, persistedCompany.name),
    tickerOptional: choose(draftCompany.tickerOptional, expectedCompany.tickerOptional, persistedCompany.tickerOptional),
    notesOptional: choose(draftCompany.notesOptional, expectedCompany.notesOptional, persistedCompany.notesOptional),
    updatedAt: timestamp,
  };
  const model: CompanyModel = {
    ...persistedModel,
    ...Object.fromEntries(COMPANY_MISSION_FIELD_IDS.map((fieldId) => [fieldId, choose(draftModel[fieldId], expectedModel[fieldId], persistedModel[fieldId])])),
    unknownFieldIds: [...choose(draftModel.unknownFieldIds ?? [], expectedModel.unknownFieldIds ?? [], persistedModel.unknownFieldIds ?? [])],
    sourceDraftOptional: choose(draftModel.sourceDraftOptional ?? null, expectedModel.sourceDraftOptional ?? null, persistedModel.sourceDraftOptional ?? null),
  };
  return { company, model };
}

export function companyFieldCoverage(fieldId: CompanyMissionFieldId, value: string, explicitlyUnknown = false): CompanyCoverageStatus {
  if (!value.trim()) return "not_checked";
  if (fieldId === "biggestUnknowns" || explicitlyUnknown) return "open_question";
  return "answered";
}

export function companyMissionCoverage(model: CompanyModel, evidence: readonly Evidence[]): readonly CompanyCoverageItem[] {
  const explicitUnknowns = new Set(model.unknownFieldIds ?? []);
  const fields = COMPANY_MISSION_FIELD_IDS.map((fieldId) => ({ fieldId, status: companyFieldCoverage(fieldId, model[fieldId], explicitUnknowns.has(fieldId)) }));
  const hasCompleteSource = evidence.some((item) => item.title.trim() !== "" && item.note.trim() !== "");
  const hasSourceDraft = model.sourceDraftOptional !== undefined && model.sourceDraftOptional !== null;
  const sourceStatus: CompanyCoverageStatus = hasCompleteSource ? "answered" : evidence.length > 0 || hasSourceDraft ? "open_question" : "not_checked";
  return [...fields, { fieldId: "source", status: sourceStatus }];
}

export function companyMissionRiskRadar(model: CompanyModel, evidence: readonly Evidence[]): readonly CompanyRiskRadarItem[] {
  const result = evaluateRiskRadar(riskRadarInputFromCompany(model, evidence, model.createdAt));
  return Object.entries(result.areaStatuses).map(([area, status]) => ({ area: area as RiskArea, status }));
}

export function duplicateCompanyIds(companies: readonly Company[], name: string, currentCompanyId: string | null): readonly string[] {
  const normalizedName = name.trim().toLowerCase();
  if (!normalizedName) return [];
  return companies
    .filter((company) => company.id !== currentCompanyId && company.name.trim().toLowerCase() === normalizedName)
    .map((company) => company.id);
}

export function createCompanyMissionRecords(
  companyId: string,
  modelId: string,
  name: string,
  tickerOptional: string | null,
  notesOptional: string | null,
  timestamp: UtcTimestamp,
): { company: Company; model: CompanyModel } {
  const company: Company = {
    id: companyId,
    schemaVersion: SCHEMA_VERSION,
    name: name.trim(),
    tickerOptional: tickerOptional?.trim() || null,
    notesOptional: notesOptional?.trim() || null,
    createdAt: timestamp,
    updatedAt: timestamp,
    archivedAtOptional: null,
  };
  const model: CompanyModel = {
    id: modelId,
    schemaVersion: SCHEMA_VERSION,
    companyId,
    version: 1,
    whatItSells: "",
    whoPays: "",
    howItMakesMoney: "",
    whyCustomersStay: "",
    mainAlternatives: "",
    structuralWeaknesses: "",
    biggestUnknowns: "",
    unknownFieldIds: [],
    sourceDraftOptional: null,
    evidenceIds: [],
    createdAt: timestamp,
    supersededAtOptional: null,
  };
  return { company, model };
}

export function updateCompanyMissionField(
  model: CompanyModel,
  fieldId: CompanyMissionFieldId,
  value: string,
  explicitlyUnknown: boolean,
): CompanyModel {
  const unknowns = new Set(model.unknownFieldIds ?? []);
  if (explicitlyUnknown) unknowns.add(fieldId);
  else unknowns.delete(fieldId);
  return { ...model, [fieldId]: value, unknownFieldIds: [...unknowns] };
}

export function createCompanyEvidence(
  id: string,
  companyId: string,
  title: string,
  sourceType: EvidenceType,
  sourceUrlOptional: string | null,
  publishedAtOptional: UtcTimestamp | null,
  locatorOptional: string | null,
  note: string,
  timestamp: UtcTimestamp,
): Evidence {
  return {
    id,
    schemaVersion: SCHEMA_VERSION,
    companyIdOptional: companyId,
    title: title.trim(),
    sourceType,
    sourceUrlOptional: sourceUrlOptional?.trim() || null,
    publishedAtOptional,
    locatorOptional: locatorOptional?.trim() || null,
    note: note.trim(),
    createdAt: timestamp,
  };
}

export function dateOnlyToUtc(value: string): UtcTimestamp | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error("INVALID_SOURCE_DATE");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) throw new Error("INVALID_SOURCE_DATE");
  return date.toISOString();
}

export function utcToDateOnly(value: UtcTimestamp | null): string {
  return value?.slice(0, 10) ?? "";
}

export function optionalSourceUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try { parsed = new URL(trimmed); }
  catch { throw new Error("INVALID_SOURCE_URL"); }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("INVALID_SOURCE_URL");
  return parsed.toString();
}
