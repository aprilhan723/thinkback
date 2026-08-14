import type {
  DecisionAmendment,
  DecisionDraft,
  DecisionReview,
  RiskAssessment,
  DecisionSnapshot,
  EntityByStore,
  StoreName,
} from "../domain.js";
import { cloneJson, deepFreeze, type Hasher } from "../runtime.js";
import { ValidationError } from "../validation.js";
import { IndexedDbDatabase, type RecoverableStoreRead } from "./indexed-db.js";

export interface EntityRepository<K extends StoreName> {
  get(id: string): Promise<EntityByStore[K] | null>;
  list(): Promise<EntityByStore[K][]>;
  create(value: EntityByStore[K]): Promise<void>;
  update(value: EntityByStore[K]): Promise<void>;
  delete(id: string): Promise<void>;
  findByIndex(indexName: string, value: IDBValidKey): Promise<EntityByStore[K][]>;
}

export class ReadOnlyEntityRepository<K extends StoreName> {
  readonly #database: IndexedDbDatabase;
  readonly #store: K;

  constructor(database: IndexedDbDatabase, store: K) {
    this.#database = database;
    this.#store = store;
  }

  get(id: string): Promise<EntityByStore[K] | null> { return this.#database.get(this.#store, id); }
  list(): Promise<EntityByStore[K][]> { return this.#database.getAll(this.#store); }
  findByIndex(indexName: string, value: IDBValidKey): Promise<EntityByStore[K][]> { return this.#database.getAllByIndex(this.#store, indexName, value); }
}

export class MutableEntityRepository<K extends StoreName> implements EntityRepository<K> {
  readonly #database: IndexedDbDatabase;
  readonly #store: K;

  constructor(database: IndexedDbDatabase, store: K) {
    this.#database = database;
    this.#store = store;
  }

  get(id: string): Promise<EntityByStore[K] | null> { return this.#database.get(this.#store, id); }
  list(): Promise<EntityByStore[K][]> { return this.#database.getAll(this.#store); }
  create(value: EntityByStore[K]): Promise<void> { return this.#database.add(this.#store, cloneJson(value)); }
  update(value: EntityByStore[K]): Promise<void> { return this.#database.put(this.#store, cloneJson(value)); }
  delete(id: string): Promise<void> { return this.#database.delete(this.#store, id); }
  findByIndex(indexName: string, value: IDBValidKey): Promise<EntityByStore[K][]> { return this.#database.getAllByIndex(this.#store, indexName, value); }
}

export class DecisionColorAssessmentRepository extends MutableEntityRepository<"decisionColorAssessments"> {
  readonly #database: IndexedDbDatabase;

  constructor(database: IndexedDbDatabase) {
    super(database, "decisionColorAssessments");
    this.#database = database;
  }

  listRecoverably(): Promise<RecoverableStoreRead<EntityByStore["decisionColorAssessments"]>> {
    return this.#database.getAllRecoverably("decisionColorAssessments");
  }

  override create(value: EntityByStore["decisionColorAssessments"]): Promise<void> {
    return this.#database.addIndependent("decisionColorAssessments", cloneJson(value));
  }

  updateIfUnchanged(
    value: EntityByStore["decisionColorAssessments"],
    expected: EntityByStore["decisionColorAssessments"],
  ): Promise<boolean> {
    return this.#database.putIfUnchanged("decisionColorAssessments", cloneJson(value), cloneJson(expected));
  }
}

export class CompanyRepository extends MutableEntityRepository<"companies"> {
  readonly #database: IndexedDbDatabase;

  constructor(database: IndexedDbDatabase) {
    super(database, "companies");
    this.#database = database;
  }

  listRecoverably(): Promise<RecoverableStoreRead<EntityByStore["companies"]>> {
    return this.#database.getAllRecoverably("companies");
  }

  updateIfUnchanged(value: EntityByStore["companies"], expected: EntityByStore["companies"]): Promise<boolean> {
    return this.#database.putIfUnchanged("companies", cloneJson(value), cloneJson(expected));
  }

  createMission(company: EntityByStore["companies"], model: EntityByStore["companyModels"]): Promise<void> {
    if (model.companyId !== company.id) return Promise.reject(new Error("COMPANY_MISSION_SCOPE_INVALID"));
    return this.#database.apply([
      { type: "add", store: "companies", value: cloneJson(company) },
      { type: "add", store: "companyModels", value: cloneJson(model) },
    ]);
  }

  updateMissionIfUnchanged(
    company: EntityByStore["companies"],
    expectedCompany: EntityByStore["companies"],
    model: EntityByStore["companyModels"],
    expectedModel: EntityByStore["companyModels"],
  ): Promise<boolean> {
    return this.#database.putCompanyMissionIfUnchanged(cloneJson(company), cloneJson(expectedCompany), cloneJson(model), cloneJson(expectedModel));
  }
}

export class CompanyModelRepository extends MutableEntityRepository<"companyModels"> {
  readonly #database: IndexedDbDatabase;

  constructor(database: IndexedDbDatabase) {
    super(database, "companyModels");
    this.#database = database;
  }

  listRecoverably(): Promise<RecoverableStoreRead<EntityByStore["companyModels"]>> {
    return this.#database.getAllRecoverably("companyModels");
  }

  addEvidenceIfUnchanged(
    evidence: EntityByStore["evidence"],
    model: EntityByStore["companyModels"],
    expectedModel: EntityByStore["companyModels"],
  ): Promise<boolean> {
    return this.#database.addCompanyEvidenceIfModelUnchanged(cloneJson(evidence), cloneJson(model), cloneJson(expectedModel));
  }
}

export class EvidenceRepository extends MutableEntityRepository<"evidence"> {
  readonly #database: IndexedDbDatabase;

  constructor(database: IndexedDbDatabase) {
    super(database, "evidence");
    this.#database = database;
  }

  listRecoverably(): Promise<RecoverableStoreRead<EntityByStore["evidence"]>> {
    return this.#database.getAllRecoverably("evidence");
  }
}

export class DecisionDraftRepository extends MutableEntityRepository<"decisionDrafts"> {
  readonly #database: IndexedDbDatabase;
  readonly #hasher: Hasher;

  constructor(database: IndexedDbDatabase, hasher: Hasher) {
    super(database, "decisionDrafts");
    this.#database = database;
    this.#hasher = hasher;
  }

  updateIfUnchanged(value: DecisionDraft, expected: DecisionDraft): Promise<boolean> {
    if (value.id !== expected.id || value.companyIdOptional !== expected.companyIdOptional || value.practiceCaseIdOptional !== expected.practiceCaseIdOptional) {
      return Promise.reject(new ValidationError("Decision draft subject cannot change during an update", ["decisionDraft.subject: create a new draft for a different subject"]));
    }
    return this.#database.putDecisionDraftIfUnchanged(cloneJson(value), cloneJson(expected));
  }

  addEvidenceIfUnchanged(
    evidence: EntityByStore["evidence"],
    draft: DecisionDraft,
    expectedDraft: DecisionDraft,
  ): Promise<boolean> {
    return this.#database.addDecisionEvidenceIfDraftUnchanged(cloneJson(evidence), cloneJson(draft), cloneJson(expectedDraft));
  }

  async lockIfUnchanged(
    expectedDraft: DecisionDraft,
    archivedDraft: DecisionDraft,
    snapshot: DecisionSnapshot,
    riskAssessment: RiskAssessment,
  ): Promise<boolean> {
    const actualHash = await this.#hasher.hash(snapshot.immutablePayload);
    if (actualHash !== snapshot.contentHash) {
      throw new ValidationError("Invalid DecisionSnapshot content hash", ["decisionSnapshots.contentHash: does not match immutablePayload"]);
    }
    return this.#database.lockDecisionDraftIfUnchanged(
      cloneJson(expectedDraft),
      cloneJson(archivedDraft),
      cloneJson(snapshot),
      cloneJson(riskAssessment),
    );
  }
}

export class PracticeProgressRepository extends MutableEntityRepository<"practiceProgress"> {
  readonly #database: IndexedDbDatabase;

  constructor(database: IndexedDbDatabase) {
    super(database, "practiceProgress");
    this.#database = database;
  }

  listRecoverably(): Promise<RecoverableStoreRead<EntityByStore["practiceProgress"]>> {
    return this.#database.getAllRecoverably("practiceProgress");
  }

  override create(value: EntityByStore["practiceProgress"]): Promise<void> {
    return this.#database.addIndependent("practiceProgress", cloneJson(value));
  }

  updateIfUnchanged(
    value: EntityByStore["practiceProgress"],
    expected: EntityByStore["practiceProgress"],
  ): Promise<boolean> {
    return this.#database.putIfUnchanged("practiceProgress", cloneJson(value), cloneJson(expected));
  }

  replaceCaseProgress(
    existing: readonly EntityByStore["practiceProgress"][],
    replacement: EntityByStore["practiceProgress"],
  ): Promise<boolean> {
    if (existing.some((record) => record.practiceCaseId !== replacement.practiceCaseId)) {
      return Promise.reject(new Error("PRACTICE_CASE_REPLACEMENT_SCOPE_INVALID"));
    }
    return this.#database.replacePracticeCaseIfUnchanged(
      replacement.practiceCaseId,
      existing.map((record) => cloneJson(record)),
      cloneJson(replacement),
    );
  }
}

export class DecisionSnapshotRepository {
  readonly #database: IndexedDbDatabase;
  readonly #hasher: Hasher;

  constructor(database: IndexedDbDatabase, hasher: Hasher) {
    this.#database = database;
    this.#hasher = hasher;
  }

  async get(id: string): Promise<Readonly<DecisionSnapshot> | null> {
    const value = await this.#database.get("decisionSnapshots", id);
    if (!value) return null;
    await this.assertHash(value);
    return deepFreeze(cloneJson(value));
  }

  async list(): Promise<Readonly<DecisionSnapshot>[]> {
    const values = await this.#database.getAll("decisionSnapshots");
    await Promise.all(values.map((value) => this.assertHash(value)));
    return values.map((value) => deepFreeze(cloneJson(value)));
  }

  async create(value: DecisionSnapshot): Promise<void> {
    const actualHash = await this.#hasher.hash(value.immutablePayload);
    if (actualHash !== value.contentHash) {
      throw new ValidationError("Invalid DecisionSnapshot content hash", ["decisionSnapshots.contentHash: does not match immutablePayload"]);
    }
    await this.#database.add("decisionSnapshots", cloneJson(value));
  }

  async findBySourceDraft(sourceDraftId: string): Promise<Readonly<DecisionSnapshot>[]> {
    const values = await this.#database.getAllByIndex("decisionSnapshots", "sourceDraftId", sourceDraftId);
    await Promise.all(values.map((value) => this.assertHash(value)));
    return values.map((value) => deepFreeze(cloneJson(value)));
  }

  private async assertHash(value: DecisionSnapshot): Promise<void> {
    const actualHash = await this.#hasher.hash(value.immutablePayload);
    if (actualHash !== value.contentHash) throw new ValidationError("Corrupted DecisionSnapshot", [`decisionSnapshots.${value.id}.contentHash: does not match immutablePayload`]);
  }
}

export class DecisionAmendmentRepository {
  readonly #database: IndexedDbDatabase;

  constructor(database: IndexedDbDatabase) { this.#database = database; }

  get(id: string): Promise<DecisionAmendment | null> { return this.#database.get("decisionAmendments", id); }
  list(): Promise<DecisionAmendment[]> { return this.#database.getAll("decisionAmendments"); }
  forSnapshot(snapshotId: string): Promise<DecisionAmendment[]> { return this.#database.getAllByIndex("decisionAmendments", "snapshotId", snapshotId); }

  async append(value: DecisionAmendment): Promise<void> {
    await this.#database.appendAmendment(cloneJson(value));
  }
}

export class DecisionReviewRepository extends MutableEntityRepository<"decisionReviews"> {
  readonly #database: IndexedDbDatabase;

  constructor(database: IndexedDbDatabase) {
    super(database, "decisionReviews");
    this.#database = database;
  }

  updateIfUnchanged(value: DecisionReview, expected: DecisionReview): Promise<boolean> {
    if (value.id !== expected.id || value.snapshotId !== expected.snapshotId) {
      return Promise.reject(new ValidationError("Decision review scope cannot change during an update", ["decisionReview.snapshotId: must remain unchanged"]));
    }
    return this.#database.putIfUnchanged("decisionReviews", cloneJson(value), cloneJson(expected));
  }

  getOrCreate(value: DecisionReview): Promise<DecisionReview> {
    return this.#database.getOrAddDecisionReview(cloneJson(value));
  }
}

export class DataRepositories {
  readonly appSettings: MutableEntityRepository<"appSettings">;
  readonly decisionColorAssessments: DecisionColorAssessmentRepository;
  readonly companies: CompanyRepository;
  readonly companyModels: CompanyModelRepository;
  readonly evidence: EvidenceRepository;
  readonly decisionDrafts: DecisionDraftRepository;
  readonly decisionSnapshots: DecisionSnapshotRepository;
  readonly decisionAmendments: DecisionAmendmentRepository;
  readonly riskAssessments: MutableEntityRepository<"riskAssessments">;
  readonly practiceProgress: PracticeProgressRepository;
  readonly decisionReviews: DecisionReviewRepository;
  readonly learningProgress: MutableEntityRepository<"learningProgress">;
  readonly legacyRecords: ReadOnlyEntityRepository<"legacyRecords">;
  readonly migrationRuns: ReadOnlyEntityRepository<"migrationRuns">;

  constructor(database: IndexedDbDatabase, hasher: Hasher) {
    this.appSettings = new MutableEntityRepository(database, "appSettings");
    this.decisionColorAssessments = new DecisionColorAssessmentRepository(database);
    this.companies = new CompanyRepository(database);
    this.companyModels = new CompanyModelRepository(database);
    this.evidence = new EvidenceRepository(database);
    this.decisionDrafts = new DecisionDraftRepository(database, hasher);
    this.decisionSnapshots = new DecisionSnapshotRepository(database, hasher);
    this.decisionAmendments = new DecisionAmendmentRepository(database);
    this.riskAssessments = new MutableEntityRepository(database, "riskAssessments");
    this.practiceProgress = new PracticeProgressRepository(database);
    this.decisionReviews = new DecisionReviewRepository(database);
    this.learningProgress = new MutableEntityRepository(database, "learningProgress");
    this.legacyRecords = new ReadOnlyEntityRepository(database, "legacyRecords");
    this.migrationRuns = new ReadOnlyEntityRepository(database, "migrationRuns");
  }
}
