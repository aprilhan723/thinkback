import { APP_VERSION, SCHEMA_VERSION } from "./config.js";
import { STORE_NAMES, type DecisionSnapshot, type ExportEnvelope, type JsonValue, type StoreName } from "./domain.js";
import type { Clock, Hasher } from "./runtime.js";
import { cloneJson, deepFreeze, stableStringify } from "./runtime.js";
import { IndexedDbDatabase, type WriteOperation } from "./storage/indexed-db.js";
import { assertDataGraph, assertExportEnvelope, ValidationError } from "./validation.js";

export type ImportMode = "merge" | "replace";

export interface ImportPreview {
  incomingCounts: Record<string, number>;
  identicalCounts: Record<string, number>;
  conflicts: string[];
}

export interface PreparedImport {
  mode: ImportMode;
  serialized: string;
  sourceChecksum: string;
  currentRecordsChecksum: string;
  currentRecordsFingerprint: string;
  preReplaceExport: string | null;
  preview: ImportPreview;
}

export interface ReplaceConfirmation {
  replaceConfirmed: boolean;
  backupSaved: boolean;
}

export interface ImportSummary {
  mode: ImportMode;
  added: Record<string, number>;
  skippedIdentical: Record<string, number>;
  verifiedRecordCounts: Record<string, number>;
}

type ExportBody = Omit<ExportEnvelope, "checksum">;

export class DataTransferService {
  readonly #database: IndexedDbDatabase;
  readonly #clock: Clock;
  readonly #hasher: Hasher;

  constructor(
    database: IndexedDbDatabase,
    clock: Clock,
    hasher: Hasher,
  ) {
    this.#database = database;
    this.#clock = clock;
    this.#hasher = hasher;
  }

  async createEnvelope(): Promise<ExportEnvelope> {
    const records = await this.#database.getAllStoresSnapshot();
    const body: ExportBody = {
      format: "decision-learning-export",
      schemaVersion: SCHEMA_VERSION,
      appVersion: APP_VERSION,
      exportedAt: this.#clock.now(),
      records,
    };
    const checksum = await this.#hasher.hash(body as unknown as JsonValue);
    return { ...body, checksum };
  }

  async serialize(): Promise<string> {
    return JSON.stringify(await this.createEnvelope(), null, 2);
  }

  async parse(serialized: string): Promise<ExportEnvelope> {
    let parsed: unknown;
    try { parsed = JSON.parse(serialized) as unknown; }
    catch { throw new ValidationError("Invalid JSON export", ["export: file is not valid JSON"]); }
    const envelope = assertExportEnvelope(parsed);
    const { checksum, ...body } = envelope;
    const actualChecksum = await this.#hasher.hash(body as unknown as JsonValue);
    if (actualChecksum !== checksum) throw new ValidationError("Invalid export checksum", ["export.checksum: does not match the exported content"]);
    assertDataGraph(envelope.records);
    await this.assertSnapshotHashes(envelope);
    return envelope;
  }

  async prepareImport(serialized: string, mode: ImportMode): Promise<Readonly<PreparedImport>> {
    if (mode !== "merge" && mode !== "replace") throw new ValidationError("Invalid import mode", ["import.mode: must be merge or replace"]);
    const envelope = await this.parse(serialized);
    const currentEnvelope = await this.createEnvelope();
    const currentRecordsChecksum = await this.recordsChecksum(currentEnvelope.records);
    const preview = this.buildPreview(envelope, currentEnvelope.records, mode);
    const preparation: PreparedImport = {
      mode,
      serialized,
      sourceChecksum: envelope.checksum,
      currentRecordsChecksum,
      currentRecordsFingerprint: stableStringify(currentEnvelope.records as unknown as JsonValue),
      preReplaceExport: mode === "replace" ? JSON.stringify(currentEnvelope, null, 2) : null,
      preview,
    };
    return deepFreeze(cloneJson(preparation));
  }

  async commitPreparedImport(
    preparation: Readonly<PreparedImport>,
    confirmation?: ReplaceConfirmation,
  ): Promise<ImportSummary> {
    if (
      typeof preparation !== "object" || preparation === null
      || (preparation.mode !== "merge" && preparation.mode !== "replace")
      || typeof preparation.serialized !== "string"
      || typeof preparation.sourceChecksum !== "string"
      || typeof preparation.currentRecordsChecksum !== "string"
      || typeof preparation.currentRecordsFingerprint !== "string"
    ) {
      throw new ValidationError("Invalid import preparation", ["import.preparation: use the unchanged value returned by prepareImport"]);
    }
    if (preparation.mode === "replace" && (confirmation?.replaceConfirmed !== true || confirmation.backupSaved !== true)) {
      throw new ValidationError("Replace import is not confirmed", ["import.replace: confirm replacement and save the pre-replace export before committing"]);
    }
    const envelope = await this.parse(preparation.serialized);
    if (envelope.checksum !== preparation.sourceChecksum) throw new ValidationError("Import preparation changed", ["import.sourceChecksum: prepare the import again"]);

    const currentRecords = await this.#database.getAllStoresSnapshot();
    if (await this.recordsChecksum(currentRecords) !== preparation.currentRecordsChecksum) {
      throw new ValidationError("Local data changed after import preview", ["import.currentRecordsChecksum: prepare the import again before committing"]);
    }
    const preview = this.buildPreview(envelope, currentRecords, preparation.mode);
    if (preview.conflicts.length > 0) throw new ValidationError("Import conflict", preview.conflicts);

    const operations: WriteOperation[] = [];
    const added: Record<string, number> = {};
    const skippedIdentical: Record<string, number> = {};
    if (preparation.mode === "replace") for (const store of STORE_NAMES) operations.push({ type: "clear", store });

    for (const store of STORE_NAMES) {
      added[store] = 0;
      skippedIdentical[store] = 0;
      const currentById = new Map(currentRecords[store].map((record) => [(record as { id: string }).id, record]));
      for (const record of envelope.records[store]) {
        const typed = record as { id: string };
        const existing = preparation.mode === "merge" ? currentById.get(typed.id) : undefined;
        if (existing) {
          if (stableStringify(existing as JsonValue) === stableStringify(record as JsonValue)) {
            skippedIdentical[store] = (skippedIdentical[store] ?? 0) + 1;
            continue;
          }
          throw new ValidationError("Import conflict", [`${store}.${typed.id}: existing record differs; no data was changed`]);
        }
        operations.push({ type: "add", store: store as StoreName, value: record });
        added[store] = (added[store] ?? 0) + 1;
      }
    }

    await this.#database.applyIfUnchanged(operations, preparation.currentRecordsFingerprint);
    const verified = await this.#database.getAllStoresSnapshot();
    const verifiedRecordCounts: Record<string, number> = {};
    for (const store of STORE_NAMES) {
      verifiedRecordCounts[store] = verified[store].length;
      for (const incoming of envelope.records[store]) {
        const id = (incoming as { id: string }).id;
        if (!verified[store].some((record) => (record as { id: string }).id === id)) {
          throw new ValidationError("Import verification failed", [`${store}.${id}: record was not readable after commit`]);
        }
      }
    }
    return { mode: preparation.mode, added, skippedIdentical, verifiedRecordCounts };
  }

  private buildPreview(envelope: ExportEnvelope, currentRecords: Record<StoreName, unknown[]>, mode: ImportMode): ImportPreview {
    const incomingCounts: Record<string, number> = {};
    const identicalCounts: Record<string, number> = {};
    const conflicts: string[] = [];
    for (const store of STORE_NAMES) {
      incomingCounts[store] = envelope.records[store].length;
      identicalCounts[store] = 0;
      if (mode === "replace") continue;
      const currentById = new Map(currentRecords[store].map((record) => [(record as { id: string }).id, record]));
      for (const record of envelope.records[store]) {
        const id = (record as { id: string }).id;
        const existing = currentById.get(id);
        if (!existing) continue;
        if (stableStringify(existing as JsonValue) === stableStringify(record as JsonValue)) identicalCounts[store] = (identicalCounts[store] ?? 0) + 1;
        else conflicts.push(`${store}.${id}: existing record differs`);
      }
    }
    return { incomingCounts, identicalCounts, conflicts };
  }

  private async recordsChecksum(records: Record<StoreName, unknown[]>): Promise<string> {
    return this.#hasher.hash(records as unknown as JsonValue);
  }

  private async assertSnapshotHashes(envelope: ExportEnvelope): Promise<void> {
    for (const snapshot of envelope.records.decisionSnapshots) {
      const typed = snapshot as DecisionSnapshot;
      const actualHash = await this.#hasher.hash(typed.immutablePayload);
      if (actualHash !== typed.contentHash) {
        throw new ValidationError("Invalid DecisionSnapshot content hash", [`decisionSnapshots.${typed.id}: contentHash does not match immutablePayload`]);
      }
    }
  }
}
