import { LEGACY_MIGRATION_VERSION, LEGACY_SCHEMA_VERSION, LEGACY_STORAGE_KEY, SCHEMA_VERSION } from "./config.js";
import type {
  Company,
  CompanyModel,
  DecisionDraft,
  DecisionReview,
  DecisionSnapshot,
  DecisionSnapshotPayload,
  JsonObject,
  JsonValue,
  LegacyRecord,
  MigrationRun,
} from "./domain.js";
import type { Clock, Hasher, IdGenerator } from "./runtime.js";
import { cloneJson } from "./runtime.js";
import { IndexedDbDatabase, type WriteOperation } from "./storage/indexed-db.js";
import { DataRepositories } from "./storage/repositories.js";
import { isDateOnly, isJsonValue, isUtcTimestamp } from "./validation.js";

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export async function legacySourceMatchesBackup(
  currentRaw: string | null,
  approvedChecksum: string | null,
  hasher: Hasher,
): Promise<boolean> {
  if (currentRaw === null || approvedChecksum === null) return false;
  return (await hasher.hash(currentRaw)) === approvedChecksum;
}

export type MigrationResult =
  | { status: "no_data" }
  | { status: "already_migrated"; migrationRunId: string; sourceChecksum: string }
  | { status: "migrated"; migrationRunId: string; sourceChecksum: string; counts: Record<string, number>; warnings: string[] }
  | { status: "invalid_legacy_data"; sourceChecksum: string; rawValue: string; errors: string[] }
  | { status: "unsupported_legacy_version"; sourceChecksum: string; rawValue: string; version: JsonValue }
  | { status: "failed"; sourceChecksum: string; migrationRunId: string; errorCode: string; error: unknown };

export interface MigrationHooks {
  beforeCommit?(): void | Promise<void>;
}

interface MigrationDependencies {
  storage: KeyValueStorage;
  database: IndexedDbDatabase;
  repositories: DataRepositories;
  idGenerator: IdGenerator;
  clock: Clock;
  hasher: Hasher;
  hooks?: MigrationHooks;
}

class LegacySourceChangedError extends Error {
  constructor() {
    super("Legacy source changed before migration commit");
    this.name = "LEGACY_SOURCE_CHANGED";
  }
}

const ROOT_KEYS = ["schemaVersion", "dailyCompleted", "passports", "receipts"] as const;
const PASSPORT_KEYS = ["id", "company", "createdAt", "customers", "economics", "advantage", "fragility"] as const;
const RECEIPT_KEYS = ["id", "company", "createdAt", "reviewDate", "confidence", "thesis", "expectations", "risk", "evidence", "challenge", "outcome", "reflection"] as const;

function isObject(value: unknown): value is Record<string, JsonValue> {
  return typeof value === "object" && value !== null && !Array.isArray(value) && isJsonValue(value);
}

function unknownFields(record: Record<string, JsonValue>, known: readonly string[]): JsonObject {
  const knownSet = new Set(known);
  return Object.fromEntries(Object.entries(record).filter(([key]) => !knownSet.has(key)));
}

function stringOrEmpty(value: JsonValue | undefined): string {
  return typeof value === "string" ? value : "";
}

function hasMeaningfulReceipt(record: Record<string, JsonValue>): boolean {
  return [record.thesis, record.expectations, record.risk, record.evidence]
    .some((value) => typeof value === "string" && value.trim().length > 0);
}

function validName(value: JsonValue | undefined): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function normalizedTimestamp(value: JsonValue | undefined, fallback: string, warnings: string[], field: string): string {
  if (typeof value === "string") {
    const date = new Date(value);
    if (!Number.isNaN(date.valueOf())) {
      const normalized = date.toISOString();
      if (isUtcTimestamp(normalized)) return normalized;
    }
  }
  warnings.push(`${field} was missing or invalid; migration time was used without claiming it as the original time.`);
  return fallback;
}

function normalizedDate(value: JsonValue | undefined, warnings: string[]): string | null {
  if (value === "" || value === null || value === undefined) return null;
  if (typeof value === "string" && isDateOnly(value)) return value;
  warnings.push("reviewDate was invalid and remains preserved only in the legacy record.");
  return null;
}

function normalizedConfidence(value: JsonValue | undefined, warnings: string[]): 1 | 2 | 3 | 4 | 5 | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) {
    if (value !== undefined && value !== null && value !== "") warnings.push("confidence was outside 0..100 and remains preserved only in the legacy record.");
    return null;
  }
  if (value <= 20) return 1;
  if (value <= 40) return 2;
  if (value <= 60) return 3;
  if (value <= 80) return 4;
  return 5;
}

function legacyRecord(
  dependencies: MigrationDependencies,
  checksum: string,
  type: LegacyRecord["sourceRecordType"],
  index: number | null,
  rawValue: JsonValue,
  unknown: JsonObject,
  mappedRecordIds: string[],
  warnings: string[],
  createdAt: string,
): LegacyRecord {
  return {
    id: dependencies.idGenerator.next(),
    schemaVersion: SCHEMA_VERSION,
    sourceKey: LEGACY_STORAGE_KEY,
    sourceChecksum: checksum,
    sourceRecordType: type,
    sourceRecordIndex: index,
    rawValue: cloneJson(rawValue),
    unknownFields: cloneJson(unknown),
    mappedRecordIds: [...mappedRecordIds],
    warnings: [...warnings],
    createdAt,
  };
}

export class LegacyMigrationService {
  readonly #dependencies: MigrationDependencies;

  constructor(dependencies: MigrationDependencies) { this.#dependencies = dependencies; }

  async migrate(): Promise<MigrationResult> {
    const raw = this.#dependencies.storage.getItem(LEGACY_STORAGE_KEY);
    if (raw === null) return { status: "no_data" };
    const sourceChecksum = await this.#dependencies.hasher.hash(raw);

    const previousRuns = await this.#dependencies.repositories.migrationRuns.findByIndex("sourceChecksum", sourceChecksum);
    const completed = previousRuns.find((run) => run.status === "completed");
    if (completed) return { status: "already_migrated", migrationRunId: completed.id, sourceChecksum };

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      return { status: "invalid_legacy_data", sourceChecksum, rawValue: raw, errors: ["Legacy storage is not valid JSON. No target records were written."] };
    }
    if (!isObject(parsed)) {
      return { status: "invalid_legacy_data", sourceChecksum, rawValue: raw, errors: ["Legacy storage root must be a JSON object. No target records were written."] };
    }
    if (parsed.schemaVersion !== undefined && parsed.schemaVersion !== LEGACY_SCHEMA_VERSION) {
      return { status: "unsupported_legacy_version", sourceChecksum, rawValue: raw, version: parsed.schemaVersion };
    }

    const now = this.#dependencies.clock.now();
    const migrationRunId = await this.#dependencies.hasher.hash(`${LEGACY_MIGRATION_VERSION}:${sourceChecksum}`);
    const run: MigrationRun = {
      id: migrationRunId,
      schemaVersion: SCHEMA_VERSION,
      migrationVersion: LEGACY_MIGRATION_VERSION,
      sourceKey: LEGACY_STORAGE_KEY,
      sourceChecksum,
      status: "completed",
      startedAt: now,
      completedAt: now,
      errorCode: null,
      recordCounts: {},
    };

    try {
      const operations: WriteOperation[] = [];
      const warnings: string[] = [];
      const counts: Record<string, number> = { legacyRecords: 0, companies: 0, companyModels: 0, decisionDrafts: 0, decisionSnapshots: 0, decisionReviews: 0 };
      const rootMappedIds: string[] = [];

      if (typeof parsed.dailyCompleted !== "boolean" && parsed.dailyCompleted !== undefined) warnings.push("dailyCompleted was not Boolean and remains preserved only in the root legacy record.");
      if (!Array.isArray(parsed.passports) && parsed.passports !== undefined) warnings.push("passports was not an array and remains preserved only in the root legacy record.");
      if (!Array.isArray(parsed.receipts) && parsed.receipts !== undefined) warnings.push("receipts was not an array and remains preserved only in the root legacy record.");

      const passports = Array.isArray(parsed.passports) ? parsed.passports : [];
      for (let index = 0; index < passports.length; index += 1) {
        const rawPassport = passports[index];
        const entryWarnings: string[] = [];
        const mappedIds: string[] = [];
        if (isObject(rawPassport)) {
          const name = validName(rawPassport.company);
          if (name) {
            const createdAt = normalizedTimestamp(rawPassport.createdAt, now, entryWarnings, "passport.createdAt");
            const companyId = this.#dependencies.idGenerator.next();
            const modelId = this.#dependencies.idGenerator.next();
            const company: Company = {
              id: companyId, schemaVersion: SCHEMA_VERSION, name, tickerOptional: null, notesOptional: null,
              createdAt, updatedAt: createdAt, archivedAtOptional: null,
            };
            const model: CompanyModel = {
              id: modelId, schemaVersion: SCHEMA_VERSION, companyId, version: 1,
              whatItSells: "", whoPays: stringOrEmpty(rawPassport.customers), howItMakesMoney: stringOrEmpty(rawPassport.economics),
              whyCustomersStay: stringOrEmpty(rawPassport.advantage), mainAlternatives: "",
              structuralWeaknesses: stringOrEmpty(rawPassport.fragility), biggestUnknowns: "", evidenceIds: [],
              createdAt, supersededAtOptional: null,
            };
            operations.push({ type: "add", store: "companies", value: company }, { type: "add", store: "companyModels", value: model });
            mappedIds.push(companyId, modelId); rootMappedIds.push(companyId, modelId);
            counts.companies = (counts.companies ?? 0) + 1; counts.companyModels = (counts.companyModels ?? 0) + 1;
          } else entryWarnings.push("Passport company name was missing; no Company or CompanyModel was fabricated.");
        } else entryWarnings.push("Passport entry was not an object and remains preserved only as a legacy record.");

        const jsonRaw = isJsonValue(rawPassport) ? rawPassport : null;
        const legacy = legacyRecord(this.#dependencies, sourceChecksum, "passport", index, jsonRaw, isObject(rawPassport) ? unknownFields(rawPassport, PASSPORT_KEYS) : {}, mappedIds, entryWarnings, now);
        operations.push({ type: "add", store: "legacyRecords", value: legacy }); counts.legacyRecords = (counts.legacyRecords ?? 0) + 1;
        warnings.push(...entryWarnings.map((warning) => `Passport ${index}: ${warning}`));
      }

      const receipts = Array.isArray(parsed.receipts) ? parsed.receipts : [];
      for (let index = 0; index < receipts.length; index += 1) {
        const rawReceipt = receipts[index];
        const entryWarnings: string[] = [];
        const mappedIds: string[] = [];
        if (isObject(rawReceipt) && hasMeaningfulReceipt(rawReceipt)) {
          const createdAt = normalizedTimestamp(rawReceipt.createdAt, now, entryWarnings, "receipt.createdAt");
          const name = validName(rawReceipt.company);
          let companyId: string | null = null;
          if (name) {
            companyId = this.#dependencies.idGenerator.next();
            const company: Company = { id: companyId, schemaVersion: SCHEMA_VERSION, name, tickerOptional: null, notesOptional: null, createdAt, updatedAt: createdAt, archivedAtOptional: null };
            operations.push({ type: "add", store: "companies", value: company }); mappedIds.push(companyId); rootMappedIds.push(companyId); counts.companies = (counts.companies ?? 0) + 1;
          } else entryWarnings.push("Receipt company name was missing; no Company link was fabricated.");

          const draftId = this.#dependencies.idGenerator.next();
          const snapshotId = this.#dependencies.idGenerator.next();
          const reviewDateOptional = normalizedDate(rawReceipt.reviewDate, entryWarnings);
          const confidenceLevel = normalizedConfidence(rawReceipt.confidence, entryWarnings);
          const draft: DecisionDraft = {
            id: draftId, schemaVersion: SCHEMA_VERSION, companyIdOptional: companyId, practiceCaseIdOptional: null,
            intent: null, discoveredAtOptional: null, whyNowTrigger: null, whyNowExplanation: "",
            urgencyLevel: null, coreBelief: stringOrEmpty(rawReceipt.thesis), mustHappen: stringOrEmpty(rawReceipt.expectations),
            biggestConcern: stringOrEmpty(rawReceipt.risk), changeMindCondition: stringOrEmpty(rawReceipt.evidence),
            reviewDateOptional, confidenceLevel, evidenceIds: [], moneyNeededBeforeReview: null,
            majorLossAffectsEssentials: null, currentStep: "legacy_import", createdAt, updatedAt: createdAt,
          };
          const immutablePayload: DecisionSnapshotPayload = {
            companyIdOptional: companyId, practiceCaseIdOptional: null, intent: draft.intent,
            discoveredAtOptional: null, whyNowTrigger: draft.whyNowTrigger, whyNowExplanation: "",
            urgencyLevel: null, coreBelief: draft.coreBelief, mustHappen: draft.mustHappen,
            biggestConcern: draft.biggestConcern, changeMindCondition: draft.changeMindCondition,
            reviewDateOptional, confidenceLevel, evidenceIds: [], moneyNeededBeforeReview: null,
            majorLossAffectsEssentials: null,
          };
          const snapshot: DecisionSnapshot = {
            id: snapshotId, schemaVersion: SCHEMA_VERSION, sourceDraftId: draftId,
            companyIdOptional: companyId, practiceCaseIdOptional: null, immutablePayload,
            contentHash: await this.#dependencies.hasher.hash(immutablePayload), lockedAt: createdAt, originalLocale: "en",
          };
          operations.push({ type: "add", store: "decisionDrafts", value: draft }, { type: "add", store: "decisionSnapshots", value: snapshot });
          mappedIds.push(draftId, snapshotId); rootMappedIds.push(draftId, snapshotId);
          counts.decisionDrafts = (counts.decisionDrafts ?? 0) + 1; counts.decisionSnapshots = (counts.decisionSnapshots ?? 0) + 1;
          entryWarnings.push("Legacy receipt did not record intent, discovery time, or a why-now trigger; those fields remain unknown.");

          const reflection = stringOrEmpty(rawReceipt.reflection);
          if (reflection || (typeof rawReceipt.outcome === "string" && rawReceipt.outcome)) {
            const reviewId = this.#dependencies.idGenerator.next();
            const review: DecisionReview = {
              id: reviewId, schemaVersion: SCHEMA_VERSION, snapshotId, expectationResolutions: [], evidenceChanges: "",
              processReflection: reflection, outcomeRevealedAtOptional: null, outcomeCategoryOptional: null,
              outcomeNoteOptional: null, lessonOptional: null, completedAtOptional: null, createdAt, updatedAt: createdAt,
            };
            operations.push({ type: "add", store: "decisionReviews", value: review }); mappedIds.push(reviewId); rootMappedIds.push(reviewId); counts.decisionReviews = (counts.decisionReviews ?? 0) + 1;
          }
          if (typeof rawReceipt.outcome === "string" && rawReceipt.outcome) entryWarnings.push("Legacy outcome label was preserved only in the legacy record; no skill/luck verdict was created.");
          if (rawReceipt.challenge !== undefined) entryWarnings.push("Legacy challenge content was preserved only in the legacy record; it was not treated as evidence or AI output.");
        } else if (isObject(rawReceipt)) entryWarnings.push("Receipt had no meaningful reasoning fields; no DecisionDraft or DecisionSnapshot was fabricated.");
        else entryWarnings.push("Receipt entry was not an object and remains preserved only as a legacy record.");

        const jsonRaw = isJsonValue(rawReceipt) ? rawReceipt : null;
        const legacy = legacyRecord(this.#dependencies, sourceChecksum, "receipt", index, jsonRaw, isObject(rawReceipt) ? unknownFields(rawReceipt, RECEIPT_KEYS) : {}, mappedIds, entryWarnings, now);
        operations.push({ type: "add", store: "legacyRecords", value: legacy }); counts.legacyRecords = (counts.legacyRecords ?? 0) + 1;
        warnings.push(...entryWarnings.map((warning) => `Receipt ${index}: ${warning}`));
      }

      const rootLegacy = legacyRecord(this.#dependencies, sourceChecksum, "root", null, parsed, unknownFields(parsed, ROOT_KEYS), rootMappedIds, warnings, now);
      operations.push({ type: "add", store: "legacyRecords", value: rootLegacy }); counts.legacyRecords = (counts.legacyRecords ?? 0) + 1;

      const completedRun: MigrationRun = { ...run, completedAt: this.#dependencies.clock.now(), recordCounts: counts };
      await this.#dependencies.hooks?.beforeCommit?.();
      const currentRaw = this.#dependencies.storage.getItem(LEGACY_STORAGE_KEY);
      if (currentRaw === null || await this.#dependencies.hasher.hash(currentRaw) !== sourceChecksum) throw new LegacySourceChangedError();
      const committed = await this.#dependencies.database.commitMigration(operations, completedRun);
      if (!committed) return { status: "already_migrated", migrationRunId: run.id, sourceChecksum };
      return { status: "migrated", migrationRunId: run.id, sourceChecksum, counts, warnings };
    } catch (error) {
      const errorCode = error instanceof Error ? error.name || "MIGRATION_FAILED" : "MIGRATION_FAILED";
      return { status: "failed", sourceChecksum, migrationRunId: run.id, errorCode, error };
    }
  }
}
