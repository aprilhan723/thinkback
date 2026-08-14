import { DATABASE_NAME, DATABASE_VERSION } from "../config.js";
import { STORE_NAMES, type DecisionAmendment, type DecisionReview, type EntityByStore, type JsonValue, type MigrationRun, type StoreName } from "../domain.js";
import { stableStringify } from "../runtime.js";
import { assertDataGraph, assertEntity, validateEntity, ValidationError } from "../validation.js";

export interface InvalidStoredRecord {
  readonly raw: unknown;
  readonly errors: readonly string[];
}

export interface RecoverableStoreRead<T> {
  readonly records: T[];
  readonly invalidRecords: InvalidStoredRecord[];
}

export type WriteOperation =
  | { type: "add"; store: StoreName; value: unknown }
  | { type: "put"; store: StoreName; value: unknown }
  | { type: "delete"; store: StoreName; id: string }
  | { type: "clear"; store: StoreName };

const INDEXES: Partial<Record<StoreName, ReadonlyArray<{ name: string; keyPath: string }>>> = {
  companies: [{ name: "name", keyPath: "name" }],
  companyModels: [{ name: "companyId", keyPath: "companyId" }],
  evidence: [{ name: "companyIdOptional", keyPath: "companyIdOptional" }],
  decisionDrafts: [{ name: "companyIdOptional", keyPath: "companyIdOptional" }],
  decisionSnapshots: [{ name: "sourceDraftId", keyPath: "sourceDraftId" }, { name: "companyIdOptional", keyPath: "companyIdOptional" }],
  decisionAmendments: [{ name: "snapshotId", keyPath: "snapshotId" }],
  riskAssessments: [{ name: "draftIdOptional", keyPath: "draftIdOptional" }, { name: "snapshotIdOptional", keyPath: "snapshotIdOptional" }],
  practiceProgress: [{ name: "practiceCaseId", keyPath: "practiceCaseId" }],
  decisionReviews: [{ name: "snapshotId", keyPath: "snapshotId" }],
  learningProgress: [{ name: "lessonId", keyPath: "lessonId" }],
  legacyRecords: [{ name: "sourceChecksum", keyPath: "sourceChecksum" }],
  migrationRuns: [{ name: "sourceChecksum", keyPath: "sourceChecksum" }, { name: "status", keyPath: "status" }],
};

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed"));
  });
}

export class IndexedDbDatabase {
  private constructor(private readonly raw: IDBDatabase) {}

  static open(
    factory: IDBFactory = globalThis.indexedDB,
    name = DATABASE_NAME,
    version = DATABASE_VERSION,
  ): Promise<IndexedDbDatabase> {
    if (!factory) return Promise.reject(new Error("IndexedDB is unavailable"));
    return new Promise((resolve, reject) => {
      const request = factory.open(name, version);
      request.onupgradeneeded = () => {
        const database = request.result;
        for (const storeName of STORE_NAMES) {
          const store = database.objectStoreNames.contains(storeName)
            ? request.transaction?.objectStore(storeName)
            : database.createObjectStore(storeName, { keyPath: "id" });
          if (!store) continue;
          for (const index of INDEXES[storeName] ?? []) {
            if (!store.indexNames.contains(index.name)) store.createIndex(index.name, index.keyPath, { unique: false });
          }
        }
      };
      request.onsuccess = () => resolve(new IndexedDbDatabase(request.result));
      request.onerror = () => reject(request.error ?? new Error("Unable to open IndexedDB"));
      request.onblocked = () => reject(new Error("IndexedDB upgrade is blocked by another open tab"));
    });
  }

  close(): void {
    this.raw.close();
  }

  async get<K extends StoreName>(store: K, id: string): Promise<EntityByStore[K] | null> {
    const transaction = this.raw.transaction(store, "readonly");
    const value = await requestResult(transaction.objectStore(store).get(id));
    await transactionComplete(transaction);
    return value === undefined ? null : assertEntity(store, value);
  }

  async getAll<K extends StoreName>(store: K): Promise<EntityByStore[K][]> {
    const transaction = this.raw.transaction(store, "readonly");
    const values = await requestResult(transaction.objectStore(store).getAll());
    await transactionComplete(transaction);
    return values.map((value) => assertEntity(store, value));
  }

  async getAllRecoverably<K extends StoreName>(store: K): Promise<RecoverableStoreRead<EntityByStore[K]>> {
    const transaction = this.raw.transaction(store, "readonly");
    const values = await requestResult(transaction.objectStore(store).getAll());
    await transactionComplete(transaction);
    const records: EntityByStore[K][] = [];
    const invalidRecords: InvalidStoredRecord[] = [];
    for (const raw of values) {
      const result = validateEntity(store, raw);
      if (result.ok) records.push(result.value);
      else invalidRecords.push({ raw, errors: result.errors });
    }
    return { records, invalidRecords };
  }

  async getAllByIndex<K extends StoreName>(store: K, indexName: string, value: IDBValidKey): Promise<EntityByStore[K][]> {
    const transaction = this.raw.transaction(store, "readonly");
    const objectStore = transaction.objectStore(store);
    if (!objectStore.indexNames.contains(indexName)) throw new Error(`Index ${indexName} does not exist on ${store}`);
    const values = await requestResult(objectStore.index(indexName).getAll(value));
    await transactionComplete(transaction);
    return values.map((entry) => assertEntity(store, entry));
  }

  async getAllStoresSnapshot(): Promise<Record<StoreName, unknown[]>> {
    const transaction = this.raw.transaction(STORE_NAMES, "readonly");
    const completion = transactionComplete(transaction);
    const records = await this.readAllStores(transaction);
    await completion;
    assertDataGraph(records);
    return records;
  }

  async add<K extends StoreName>(store: K, value: EntityByStore[K]): Promise<void> {
    assertEntity(store, value);
    await this.apply([{ type: "add", store, value }]);
  }

  async addIndependent<K extends StoreName>(store: K, value: EntityByStore[K]): Promise<void> {
    assertEntity(store, value);
    const transaction = this.raw.transaction(store, "readwrite");
    const completion = transactionComplete(transaction);
    transaction.objectStore(store).add(value);
    await completion;
  }

  async put<K extends StoreName>(store: K, value: EntityByStore[K]): Promise<void> {
    assertEntity(store, value);
    await this.apply([{ type: "put", store, value }]);
  }

  async putIfUnchanged<K extends StoreName>(store: K, value: EntityByStore[K], expected: EntityByStore[K]): Promise<boolean> {
    assertEntity(store, value);
    const transaction = this.raw.transaction(store, "readwrite");
    const completion = transactionComplete(transaction);
    try {
      const objectStore = transaction.objectStore(store);
      const current = await requestResult(objectStore.get(value.id));
      if (current === undefined || stableStringify(current as JsonValue) !== stableStringify(expected as unknown as JsonValue)) {
        await completion;
        return false;
      }
      objectStore.put(value);
    } catch (error) {
      try { transaction.abort(); } catch { /* The transaction may already have completed after a request failure. */ }
      await completion.catch(() => undefined);
      throw error;
    }
    await completion;
    return true;
  }

  async getOrAddDecisionReview(value: DecisionReview): Promise<DecisionReview> {
    assertEntity("decisionReviews", value);
    const transaction = this.raw.transaction(STORE_NAMES, "readwrite");
    const completion = transactionComplete(transaction);
    try {
      const records = await this.readAllStores(transaction);
      const existing = records.decisionReviews
        .map((record) => record as DecisionReview)
        .filter((record) => record.snapshotId === value.snapshotId)
        .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0];
      if (existing) {
        await completion;
        return existing;
      }
      const operation = { type: "add" as const, store: "decisionReviews" as const, value };
      this.simulateOperations(records, [operation]);
      assertDataGraph(records);
      this.queueOperations(transaction, [operation]);
    } catch (error) {
      try { transaction.abort(); } catch { /* The transaction may already have completed. */ }
      await completion.catch(() => undefined);
      throw error;
    }
    await completion;
    return value;
  }

  async putDecisionDraftIfUnchanged(
    value: EntityByStore["decisionDrafts"],
    expected: EntityByStore["decisionDrafts"],
  ): Promise<boolean> {
    assertEntity("decisionDrafts", value);
    assertEntity("decisionDrafts", expected);
    const transaction = this.raw.transaction(STORE_NAMES, "readwrite");
    const completion = transactionComplete(transaction);
    try {
      const records = await this.readAllStores(transaction);
      const current = records.decisionDrafts.find((record) => (record as { id?: unknown }).id === value.id);
      if (current === undefined || stableStringify(current as JsonValue) !== stableStringify(expected as unknown as JsonValue)) {
        await completion;
        return false;
      }
      const operation = { type: "put" as const, store: "decisionDrafts" as const, value };
      this.simulateOperations(records, [operation]);
      assertDataGraph(records);
      this.queueOperations(transaction, [operation]);
    } catch (error) {
      try { transaction.abort(); } catch { /* The transaction may already have completed. */ }
      await completion.catch(() => undefined);
      throw error;
    }
    await completion;
    return true;
  }

  async replacePracticeCaseIfUnchanged(
    caseId: string,
    expected: readonly EntityByStore["practiceProgress"][],
    replacement: EntityByStore["practiceProgress"],
  ): Promise<boolean> {
    assertEntity("practiceProgress", replacement);
    if (replacement.practiceCaseId !== caseId || expected.some((record) => record.practiceCaseId !== caseId)) {
      throw new ValidationError("Invalid Practice case replacement scope", ["practiceProgress.practiceCaseId: every record must belong to the replacement case"]);
    }

    const transaction = this.raw.transaction("practiceProgress", "readwrite");
    const completion = transactionComplete(transaction);
    try {
      const objectStore = transaction.objectStore("practiceProgress");
      const currentRaw = await requestResult(objectStore.index("practiceCaseId").getAll(caseId));
      const current = currentRaw.map((record) => assertEntity("practiceProgress", record));
      const sortById = (records: readonly EntityByStore["practiceProgress"][]) => [...records].sort((left, right) => left.id.localeCompare(right.id));
      const currentFingerprint = stableStringify(sortById(current) as unknown as JsonValue);
      const expectedFingerprint = stableStringify(sortById(expected) as unknown as JsonValue);
      if (currentFingerprint !== expectedFingerprint) {
        await completion;
        return false;
      }
      current.forEach((record) => objectStore.delete(record.id));
      objectStore.add(replacement);
    } catch (error) {
      try { transaction.abort(); } catch { /* The transaction may already have completed after a request failure. */ }
      await completion.catch(() => undefined);
      throw error;
    }
    await completion;
    return true;
  }

  async putCompanyMissionIfUnchanged(
    company: EntityByStore["companies"],
    expectedCompany: EntityByStore["companies"],
    model: EntityByStore["companyModels"],
    expectedModel: EntityByStore["companyModels"],
  ): Promise<boolean> {
    assertEntity("companies", company);
    assertEntity("companyModels", model);
    if (company.id !== expectedCompany.id || model.id !== expectedModel.id || model.companyId !== company.id) {
      throw new ValidationError("Invalid Company Mission update scope", ["companyMission: company and model IDs must remain stable"]);
    }
    const transaction = this.raw.transaction(STORE_NAMES, "readwrite");
    const completion = transactionComplete(transaction);
    try {
      const records = await this.readAllStores(transaction);
      const companyStore = transaction.objectStore("companies");
      const modelStore = transaction.objectStore("companyModels");
      const currentCompany = records.companies.find((entry) => (entry as { id?: unknown }).id === company.id);
      const currentModel = records.companyModels.find((entry) => (entry as { id?: unknown }).id === model.id);
      if (currentCompany === undefined || currentModel === undefined
        || stableStringify(currentCompany as JsonValue) !== stableStringify(expectedCompany as unknown as JsonValue)
        || stableStringify(currentModel as JsonValue) !== stableStringify(expectedModel as unknown as JsonValue)) {
        await completion;
        return false;
      }
      const operations: readonly WriteOperation[] = [
        { type: "put", store: "companies", value: company },
        { type: "put", store: "companyModels", value: model },
      ];
      this.simulateOperations(records, operations);
      assertDataGraph(records);
      companyStore.put(company);
      modelStore.put(model);
    } catch (error) {
      try { transaction.abort(); } catch { /* The transaction may already have completed after a request failure. */ }
      await completion.catch(() => undefined);
      throw error;
    }
    await completion;
    return true;
  }

  async addCompanyEvidenceIfModelUnchanged(
    evidence: EntityByStore["evidence"],
    model: EntityByStore["companyModels"],
    expectedModel: EntityByStore["companyModels"],
  ): Promise<boolean> {
    assertEntity("evidence", evidence);
    assertEntity("companyModels", model);
    if (model.id !== expectedModel.id || evidence.companyIdOptional !== model.companyId || !model.evidenceIds.includes(evidence.id)) {
      throw new ValidationError("Invalid Company Mission source link", ["companyMission.evidence: source must be linked to its current company model"]);
    }
    const transaction = this.raw.transaction(STORE_NAMES, "readwrite");
    const completion = transactionComplete(transaction);
    try {
      const records = await this.readAllStores(transaction);
      const currentModel = records.companyModels.find((entry) => (entry as { id?: unknown }).id === model.id);
      if (currentModel === undefined || stableStringify(currentModel as JsonValue) !== stableStringify(expectedModel as unknown as JsonValue)) {
        await completion;
        return false;
      }
      const operations: readonly WriteOperation[] = [
        { type: "add", store: "evidence", value: evidence },
        { type: "put", store: "companyModels", value: model },
      ];
      this.simulateOperations(records, operations);
      assertDataGraph(records);
      this.queueOperations(transaction, operations);
    } catch (error) {
      try { transaction.abort(); } catch { /* The transaction may already have completed after a request failure. */ }
      await completion.catch(() => undefined);
      throw error;
    }
    await completion;
    return true;
  }

  async addDecisionEvidenceIfDraftUnchanged(
    evidence: EntityByStore["evidence"],
    draft: EntityByStore["decisionDrafts"],
    expectedDraft: EntityByStore["decisionDrafts"],
  ): Promise<boolean> {
    assertEntity("evidence", evidence);
    assertEntity("decisionDrafts", draft);
    const companyScopeMatches = draft.companyIdOptional !== null
      && evidence.companyIdOptional === draft.companyIdOptional;
    const practiceScopeMatches = draft.practiceCaseIdOptional !== null
      && evidence.companyIdOptional === null
      && evidence.practiceCaseIdOptional === draft.practiceCaseIdOptional;
    if (draft.id !== expectedDraft.id || !draft.evidenceIds.includes(evidence.id) || (!companyScopeMatches && !practiceScopeMatches)) {
      throw new ValidationError("Invalid Decision evidence link", ["decisionDraft.evidence: source must be linked to the current draft"]);
    }
    const transaction = this.raw.transaction(STORE_NAMES, "readwrite");
    const completion = transactionComplete(transaction);
    try {
      const records = await this.readAllStores(transaction);
      const currentDraft = records.decisionDrafts.find((entry) => (entry as { id?: unknown }).id === draft.id);
      if (currentDraft === undefined || stableStringify(currentDraft as JsonValue) !== stableStringify(expectedDraft as unknown as JsonValue)) {
        await completion;
        return false;
      }
      const operations: readonly WriteOperation[] = [
        { type: "add", store: "evidence", value: evidence },
        { type: "put", store: "decisionDrafts", value: draft },
      ];
      this.simulateOperations(records, operations);
      assertDataGraph(records);
      this.queueOperations(transaction, operations);
    } catch (error) {
      try { transaction.abort(); } catch { /* The transaction may already have completed. */ }
      await completion.catch(() => undefined);
      throw error;
    }
    await completion;
    return true;
  }

  async lockDecisionDraftIfUnchanged(
    expectedDraft: EntityByStore["decisionDrafts"],
    archivedDraft: EntityByStore["decisionDrafts"],
    snapshot: EntityByStore["decisionSnapshots"],
    riskAssessment: EntityByStore["riskAssessments"],
  ): Promise<boolean> {
    assertEntity("decisionDrafts", expectedDraft);
    assertEntity("decisionDrafts", archivedDraft);
    assertEntity("decisionSnapshots", snapshot);
    assertEntity("riskAssessments", riskAssessment);
    if (
      expectedDraft.id !== archivedDraft.id
      || snapshot.sourceDraftId !== expectedDraft.id
      || archivedDraft.currentStep !== `locked:${snapshot.id}`
      || riskAssessment.snapshotIdOptional !== snapshot.id
      || riskAssessment.draftIdOptional !== null
    ) {
      throw new ValidationError("Invalid Decision Snapshot lock", ["decisionSnapshot: draft, Snapshot, and Risk Radar references must agree"]);
    }
    const transaction = this.raw.transaction(STORE_NAMES, "readwrite");
    const completion = transactionComplete(transaction);
    try {
      const records = await this.readAllStores(transaction);
      const currentDraft = records.decisionDrafts.find((entry) => (entry as { id?: unknown }).id === expectedDraft.id);
      if (currentDraft === undefined || stableStringify(currentDraft as JsonValue) !== stableStringify(expectedDraft as unknown as JsonValue)) {
        await completion;
        return false;
      }
      const operations: readonly WriteOperation[] = [
        { type: "put", store: "decisionDrafts", value: archivedDraft },
        { type: "add", store: "decisionSnapshots", value: snapshot },
        { type: "add", store: "riskAssessments", value: riskAssessment },
      ];
      this.simulateOperations(records, operations);
      assertDataGraph(records);
      this.queueOperations(transaction, operations);
    } catch (error) {
      try { transaction.abort(); } catch { /* The transaction may already have completed. */ }
      await completion.catch(() => undefined);
      throw error;
    }
    await completion;
    return true;
  }

  async delete(store: StoreName, id: string): Promise<void> {
    await this.apply([{ type: "delete", store, id }]);
  }

  async apply(operations: readonly WriteOperation[]): Promise<void> {
    await this.applyInternal(operations);
  }

  async applyIfUnchanged(operations: readonly WriteOperation[], expectedRecordsFingerprint: string): Promise<void> {
    await this.applyInternal(operations, expectedRecordsFingerprint);
  }

  private async applyInternal(operations: readonly WriteOperation[], expectedRecordsFingerprint?: string): Promise<void> {
    if (operations.length === 0) return;
    const transaction = this.raw.transaction(STORE_NAMES, "readwrite");
    const completion = transactionComplete(transaction);
    try {
      const records = await this.readAllStores(transaction);
      if (expectedRecordsFingerprint !== undefined && stableStringify(records as unknown as JsonValue) !== expectedRecordsFingerprint) {
        throw new ValidationError("Local data changed after import preview", ["import.currentRecordsFingerprint: prepare the import again before committing"]);
      }
      this.simulateOperations(records, operations);
      assertDataGraph(records);
      this.queueOperations(transaction, operations);
    } catch (error) {
      try { transaction.abort(); } catch { /* The transaction may already have completed after a read failure. */ }
      await completion.catch(() => undefined);
      throw error;
    }
    await completion;
  }

  async clearAll(): Promise<void> {
    const transaction = this.raw.transaction(STORE_NAMES, "readwrite");
    const completion = transactionComplete(transaction);
    for (const store of STORE_NAMES) transaction.objectStore(store).clear();
    await completion;

    const verification = this.raw.transaction(STORE_NAMES, "readonly");
    const verified = transactionComplete(verification);
    const counts = await Promise.all(STORE_NAMES.map((store) => requestResult(verification.objectStore(store).count())));
    await verified;
    const remaining = STORE_NAMES.filter((_, index) => (counts[index] ?? 0) !== 0);
    if (remaining.length > 0) throw new ValidationError("Local data deletion could not be verified", remaining.map((store) => `${store}: records remain after deletion`));
  }

  async commitMigration(operations: readonly WriteOperation[], completedRun: MigrationRun): Promise<boolean> {
    const transaction = this.raw.transaction(STORE_NAMES, "readwrite");
    const completion = transactionComplete(transaction);
    try {
      const records = await this.readAllStores(transaction);
      const existing = records.migrationRuns.find((entry) => (entry as { id?: unknown }).id === completedRun.id) as MigrationRun | undefined;
      if (existing?.status === "completed") {
        await completion;
        return false;
      }
      const combined = [...operations, { type: "put" as const, store: "migrationRuns" as const, value: completedRun }];
      this.simulateOperations(records, combined);
      assertDataGraph(records);
      this.queueOperations(transaction, combined);
      await completion;
      return true;
    } catch (error) {
      try { transaction.abort(); } catch { /* The transaction may already have completed after a read failure. */ }
      await completion.catch(() => undefined);
      throw error;
    }
  }

  async appendAmendment(value: DecisionAmendment): Promise<void> {
    assertEntity("decisionAmendments", value);
    const transaction = this.raw.transaction(STORE_NAMES, "readwrite");
    const completion = transactionComplete(transaction);
    try {
      const records = await this.readAllStores(transaction);
      if (!records.decisionSnapshots.some((entry) => (entry as { id?: unknown }).id === value.snapshotId)) {
        throw new ValidationError("Cannot append an Amendment", [`decisionAmendments.${value.id}.snapshotId: references a missing Snapshot`]);
      }
      const existing = records.decisionAmendments
        .filter((entry) => (entry as DecisionAmendment).snapshotId === value.snapshotId)
        .map((entry) => entry as DecisionAmendment);
      const referenced = new Set(existing.map((entry) => entry.previousAmendmentIdOptional).filter((id): id is string => id !== null));
      const tips = existing.filter((entry) => !referenced.has(entry.id));
      if (existing.length > 0 && tips.length !== 1) throw new ValidationError("Cannot append an Amendment", [`decisionAmendments.${value.snapshotId}: existing chain has ${tips.length} tips`]);
      const expectedPrevious = tips[0]?.id ?? null;
      if (value.previousAmendmentIdOptional !== expectedPrevious) {
        throw new ValidationError(`Amendment must append to ${expectedPrevious ?? "the Snapshot root"}`, [`decisionAmendments.${value.id}.previousAmendmentIdOptional: does not name the current chain tip`]);
      }
      const operation = { type: "add" as const, store: "decisionAmendments" as const, value };
      this.simulateOperations(records, [operation]);
      assertDataGraph(records);
      this.queueOperations(transaction, [operation]);
      await completion;
    } catch (error) {
      try { transaction.abort(); } catch { /* The transaction may already have completed after a read failure. */ }
      await completion.catch(() => undefined);
      throw error;
    }
  }

  private async readAllStores(transaction: IDBTransaction): Promise<Record<StoreName, unknown[]>> {
    const requests = STORE_NAMES.map((store) => requestResult(transaction.objectStore(store).getAll()));
    const values = await Promise.all(requests);
    const records = {} as Record<StoreName, unknown[]>;
    STORE_NAMES.forEach((store, index) => {
      records[store] = (values[index] ?? []).map((value) => assertEntity(store, value));
    });
    return records;
  }

  private simulateOperations(records: Record<StoreName, unknown[]>, operations: readonly WriteOperation[]): void {
    for (const operation of operations) {
      if (operation.type === "clear") {
        records[operation.store] = [];
        continue;
      }
      const entries = records[operation.store];
      if (operation.type === "delete") {
        records[operation.store] = entries.filter((entry) => (entry as { id?: unknown }).id !== operation.id);
        continue;
      }
      const value = assertEntity(operation.store, operation.value);
      const existingIndex = entries.findIndex((entry) => (entry as { id?: unknown }).id === value.id);
      if (operation.type === "add" && existingIndex !== -1) throw new ValidationError("Duplicate record ID", [`${operation.store}.${value.id}: already exists`]);
      if (existingIndex === -1) entries.push(value);
      else entries[existingIndex] = value;
    }
  }

  private queueOperations(transaction: IDBTransaction, operations: readonly WriteOperation[]): void {
    for (const operation of operations) {
      const objectStore = transaction.objectStore(operation.store);
      if (operation.type === "add" || operation.type === "put") objectStore[operation.type](assertEntity(operation.store, operation.value));
      else if (operation.type === "delete") objectStore.delete(operation.id);
      else objectStore.clear();
    }
  }
}
