import assert from 'node:assert/strict';
import test from 'node:test';
import { indexedDB } from 'fake-indexeddb';
import * as publicApi from '../dist/index.js';

import {
  SCHEMA_VERSION,
  Sha256Hasher,
  ValidationError,
  createDecisionSnapshot,
  initializeDataLayer,
  legacySourceMatchesBackup,
  validateEntity,
} from '../dist/index.js';

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.get(key) ?? null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
}

class SequentialIds {
  #next = 0;
  next() { this.#next += 1; return `test-id-${this.#next}`; }
}

class FixedClock {
  constructor(value = '2026-08-09T00:00:00.000Z') { this.value = value; }
  now() { return this.value; }
}

class ArmableHasher {
  #delegate = new Sha256Hasher();
  #remaining = null;
  #callback = null;

  arm(afterHashes, callback) {
    this.#remaining = afterHashes;
    this.#callback = callback;
  }

  async hash(value) {
    const result = await this.#delegate.hash(value);
    if (this.#remaining !== null) {
      this.#remaining -= 1;
      if (this.#remaining === 0) {
        const callback = this.#callback;
        this.#remaining = null;
        this.#callback = null;
        await callback();
      }
    }
    return result;
  }
}

let databaseCounter = 0;
function databaseName(label) { databaseCounter += 1; return `thinkback-test-${label}-${databaseCounter}`; }

function deleteDatabase(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error(`Database ${name} deletion was blocked`));
  });
}

function rawPut(databaseName, storeName, value) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction(storeName, 'readwrite');
      transaction.objectStore(storeName).put(value);
      transaction.oncomplete = () => { database.close(); resolve(); };
      transaction.onerror = () => { database.close(); reject(transaction.error); };
      transaction.onabort = () => { database.close(); reject(transaction.error); };
    };
  });
}

async function withRecomputedExportChecksum(value) {
  const { checksum: _checksum, ...body } = value;
  return { ...body, checksum: await new Sha256Hasher().hash(body) };
}

async function createLayer(label, storage = new MemoryStorage(), extra = {}) {
  const name = databaseName(label);
  const layer = await initializeDataLayer({
    indexedDB,
    databaseName: name,
    legacyStorage: storage,
    idGenerator: extra.idGenerator ?? new SequentialIds(),
    clock: extra.clock ?? new FixedClock(),
    hasher: extra.hasher ?? new Sha256Hasher(),
    ...(extra.migrationHooks ? { migrationHooks: extra.migrationHooks } : {}),
  });
  return { layer, name, storage };
}

async function closeAndDelete(layer, name) {
  layer.close();
  await deleteDatabase(name);
}

function company(id = 'company-1', name = 'Example Company') {
  return {
    id,
    schemaVersion: SCHEMA_VERSION,
    name,
    tickerOptional: null,
    notesOptional: null,
    createdAt: '2026-08-09T00:00:00.000Z',
    updatedAt: '2026-08-09T00:00:00.000Z',
    archivedAtOptional: null,
  };
}

function draft(id = 'draft-1', companyId = 'company-1') {
  return {
    id,
    schemaVersion: SCHEMA_VERSION,
    companyIdOptional: companyId,
    practiceCaseIdOptional: null,
    intent: 'consider',
    discoveredAtOptional: '2026-08-09T00:00:00.000Z',
    whyNowTrigger: 'planned_review',
    whyNowExplanation: 'A planned review',
    urgencyLevel: 2,
    coreBelief: 'Customers value the service.',
    mustHappen: 'Retention must remain durable.',
    biggestConcern: 'Competition could reduce retention.',
    changeMindCondition: 'Two reporting periods of lower retention.',
    reviewDateOptional: '2026-10-01',
    confidenceLevel: 3,
    evidenceIds: [],
    moneyNeededBeforeReview: false,
    majorLossAffectsEssentials: false,
    currentStep: 'countercase',
    createdAt: '2026-08-09T00:00:00.000Z',
    updatedAt: '2026-08-09T00:00:00.000Z',
  };
}

async function seedCompleteDomain(layer) {
  const timestamp = '2026-08-09T00:00:00.000Z';
  const existingSettings = (await layer.repositories.appSettings.list())[0];
  await layer.repositories.appSettings.update({ ...existingSettings, onboardingCompleted: true, onboardingExperienceSelected: true, updatedAt: timestamp });
  await layer.repositories.decisionColorAssessments.create({
    id: 'color-1', schemaVersion: SCHEMA_VERSION, version: 'questions-1', answers: { q1: 'reflect' },
    rawColorCounts: { coral: 1, indigo: 0, amber: 0, sage: 0 },
    normalizedColorScores: { coral: 1, indigo: 0, amber: 0, sage: 0 },
    primaryColor: 'coral', secondaryColor: null, isBlended: false, completedAt: timestamp,
  });
  await layer.repositories.companies.create(company());
  await layer.repositories.evidence.create({
    id: 'evidence-1', schemaVersion: SCHEMA_VERSION, companyIdOptional: 'company-1', title: 'Annual filing',
    sourceType: 'filing', sourceUrlOptional: null, publishedAtOptional: timestamp, locatorOptional: 'p. 10',
    note: 'Retention discussion', createdAt: timestamp,
  });
  await layer.repositories.companyModels.create({
    id: 'model-1', schemaVersion: SCHEMA_VERSION, companyId: 'company-1', version: 1,
    whatItSells: 'A service', whoPays: 'Customers', howItMakesMoney: 'Subscriptions', whyCustomersStay: 'Workflow',
    mainAlternatives: 'Manual work', structuralWeaknesses: 'Competition', biggestUnknowns: 'Future retention',
    evidenceIds: ['evidence-1'], createdAt: timestamp, supersededAtOptional: null,
  });
  const sourceDraft = { ...draft(), evidenceIds: ['evidence-1'] };
  await layer.repositories.decisionDrafts.create(sourceDraft);
  const snapshot = await createDecisionSnapshot(sourceDraft, 'en', {
    idGenerator: { next: () => 'snapshot-1' }, clock: new FixedClock(timestamp), hasher: new Sha256Hasher(),
  });
  await layer.repositories.decisionSnapshots.create(snapshot);
  await layer.repositories.decisionAmendments.append({
    id: 'amendment-1', schemaVersion: SCHEMA_VERSION, snapshotId: snapshot.id,
    previousAmendmentIdOptional: null, reasonForChange: 'New evidence', changedFields: ['coreBelief'],
    amendmentPayload: { coreBelief: 'Updated in an append-only record' }, createdAt: timestamp,
  });
  await layer.repositories.riskAssessments.create({
    id: 'risk-1', schemaVersion: SCHEMA_VERSION, draftIdOptional: sourceDraft.id, snapshotIdOptional: null,
    areaScores: { understanding: 0.8, evidence: 0.7, expectations: 0.6, countercase: 0.5, personal_fit: 0.9, decision_state: 0.4 },
    areaStatuses: { understanding: 'clear', evidence: 'clear', expectations: 'foggy', countercase: 'foggy', personal_fit: 'clear', decision_state: 'exposed' },
    triggeredZones: ['missing_countercase'], topPriorityZoneOptional: 'missing_countercase', engineVersion: 'risk-1', createdAt: timestamp,
  });
  await layer.repositories.practiceProgress.create({
    id: 'practice-1', schemaVersion: SCHEMA_VERSION, practiceCaseId: 'case-1', answers: { attempt: 'My reasoning' },
    completedSteps: ['attempt'], completedAtOptional: null, createdAt: timestamp, updatedAt: timestamp,
  });
  await layer.repositories.decisionReviews.create({
    id: 'review-1', schemaVersion: SCHEMA_VERSION, snapshotId: snapshot.id,
    expectationResolutions: [{ expectationId: 'retention', status: 'unresolved', note: 'Waiting for evidence' }],
    evidenceChanges: '', processReflection: 'I separated evidence from confidence.', outcomeRevealedAtOptional: null,
    outcomeCategoryOptional: 'unresolved', outcomeNoteOptional: null, lessonOptional: null, completedAtOptional: null,
    createdAt: timestamp, updatedAt: timestamp,
  });
  await layer.repositories.learningProgress.create({
    id: 'learning-1', schemaVersion: SCHEMA_VERSION, lessonId: 'lesson-1', status: 'in_progress',
    sourceRiskZoneOptional: 'evidence_fog', startedAtOptional: timestamp, completedAtOptional: null,
    reflectionOptional: null, createdAt: timestamp, updatedAt: timestamp,
  });
  return { settingsId: existingSettings.id, snapshotId: snapshot.id };
}

test('empty database initialization creates one versioned AppSettings record', async () => {
  const { layer, name } = await createLayer('empty');
  const settings = await layer.repositories.appSettings.list();
  assert.equal(settings.length, 1);
  assert.equal(settings[0].schemaVersion, 2);
  assert.equal(settings[0].workingProductName, 'ThinkBack');
  assert.equal(settings[0].onboardingStep, 'welcome');
  assert.equal(settings[0].onboardingSkipped, false);
  assert.equal(settings[0].onboardingExperienceSelected, false);
  assert.equal(settings[0].currentMode, 'starter');
  await closeAndDelete(layer, name);
});

test('repeated initialization is idempotent', async () => {
  const storage = new MemoryStorage();
  const name = databaseName('repeated-init');
  const options = { indexedDB, databaseName: name, legacyStorage: storage, idGenerator: new SequentialIds(), clock: new FixedClock(), hasher: new Sha256Hasher() };
  const first = await initializeDataLayer(options);
  const originalSettingsId = (await first.repositories.appSettings.list())[0].id;
  first.close();
  const second = await initializeDataLayer(options);
  const settings = await second.repositories.appSettings.list();
  assert.equal(settings.length, 1);
  assert.equal(settings[0].id, originalSettingsId);
  await closeAndDelete(second, name);
});

test('AppSettings remains a singleton', async () => {
  const { layer, name } = await createLayer('settings-singleton');
  const original = (await layer.repositories.appSettings.list())[0];
  await assert.rejects(
    layer.repositories.appSettings.create({ ...original, id: 'settings-duplicate' }),
    (error) => error instanceof ValidationError && error.issues.some((issue) => issue.includes('exactly one settings record')),
  );
  assert.deepEqual((await layer.repositories.appSettings.list()).map((entry) => entry.id), [original.id]);
  await closeAndDelete(layer, name);
});

test('valid legacy data migrates without deleting source and preserves unknown fields', async () => {
  const storage = new MemoryStorage();
  const legacy = {
    dailyCompleted: true,
    unknownRoot: { retained: true },
    passports: [{ id: 'old-passport', company: 'Legacy Co', createdAt: '2025-01-01T00:00:00Z', customers: 'Subscribers', economics: 'Subscriptions', advantage: 'Workflow', fragility: 'Competition', unknownPassport: 42 }],
    receipts: [{ id: 'old-receipt', company: 'Legacy Co', createdAt: '2025-02-01T00:00:00Z', reviewDate: '2025-06-01', confidence: 80, thesis: 'Core belief', expectations: 'Must happen', risk: 'Main concern', evidence: 'Change condition', challenge: { title: 'Legacy', text: 'Question' }, outcome: 'Poor judgment · lucky result', reflection: 'I changed my process.', unknownReceipt: 'keep me' }],
  };
  const raw = JSON.stringify(legacy);
  storage.setItem('thinkback-data-v1', raw);
  const { layer, name } = await createLayer('valid-migration', storage);
  const result = await layer.migration.migrate();
  assert.equal(result.status, 'migrated');
  assert.equal(storage.getItem('thinkback-data-v1'), raw);
  assert.equal((await layer.repositories.companies.list()).length, 2, 'Passport and receipt company names are not auto-linked');
  assert.equal((await layer.repositories.companyModels.list()).length, 1);
  assert.equal((await layer.repositories.decisionSnapshots.list()).length, 1);
  assert.equal((await layer.repositories.decisionReviews.list()).length, 1);
  const migratedDraft = (await layer.repositories.decisionDrafts.list())[0];
  const migratedSnapshot = (await layer.repositories.decisionSnapshots.list())[0];
  assert.equal(migratedDraft.intent, null, 'Migration must not invent an intent absent from the legacy receipt');
  assert.equal(migratedDraft.discoveredAtOptional, null, 'Creation time must not be relabeled as discovery time');
  assert.equal(migratedDraft.whyNowTrigger, null, 'Migration must not invent a why-now trigger');
  assert.equal(migratedSnapshot.immutablePayload.intent, null);
  assert.equal(migratedSnapshot.immutablePayload.discoveredAtOptional, null);
  assert.equal(migratedSnapshot.immutablePayload.whyNowTrigger, null);
  const legacyRecords = await layer.repositories.legacyRecords.list();
  assert.equal(legacyRecords.length, 3);
  assert.equal(legacyRecords.find((entry) => entry.sourceRecordType === 'root').unknownFields.unknownRoot.retained, true);
  assert.equal(legacyRecords.find((entry) => entry.sourceRecordType === 'passport').unknownFields.unknownPassport, 42);
  const receiptLegacy = legacyRecords.find((entry) => entry.sourceRecordType === 'receipt');
  assert.equal(receiptLegacy.unknownFields.unknownReceipt, 'keep me');
  assert.equal(receiptLegacy.rawValue.outcome, 'Poor judgment · lucky result');
  assert.match(receiptLegacy.warnings.join(' '), /fields remain unknown/);
  const review = (await layer.repositories.decisionReviews.list())[0];
  assert.equal(review.outcomeCategoryOptional, null, 'Legacy skill/luck category is not promoted into canonical data');
  await closeAndDelete(layer, name);
});

test('malformed legacy JSON is reported and target stores remain unchanged', async () => {
  const storage = new MemoryStorage();
  storage.setItem('thinkback-data-v1', '{not-json');
  const { layer, name } = await createLayer('malformed', storage);
  const result = await layer.migration.migrate();
  assert.equal(result.status, 'invalid_legacy_data');
  assert.equal((await layer.repositories.legacyRecords.list()).length, 0);
  assert.equal((await layer.repositories.companies.list()).length, 0);
  assert.equal(storage.getItem('thinkback-data-v1'), '{not-json');
  await closeAndDelete(layer, name);
});

test('partially missing legacy fields are retained without fabricated entity data', async () => {
  const storage = new MemoryStorage();
  storage.setItem('thinkback-data-v1', JSON.stringify({ passports: [{ customers: 'Unknown company customers', extra: 'preserve' }], receipts: [{}] }));
  const { layer, name } = await createLayer('partial', storage);
  const result = await layer.migration.migrate();
  assert.equal(result.status, 'migrated');
  assert.equal((await layer.repositories.companyModels.list()).length, 0);
  assert.equal((await layer.repositories.companies.list()).length, 0);
  assert.equal((await layer.repositories.decisionSnapshots.list()).length, 0, 'An empty Receipt must not fabricate locked reasoning');
  const legacyRecords = await layer.repositories.legacyRecords.list();
  assert.equal(legacyRecords.find((entry) => entry.sourceRecordType === 'passport').unknownFields.extra, 'preserve');
  await closeAndDelete(layer, name);
});

test('legacy migration rejects impossible calendar dates without normalizing them', async () => {
  const storage = new MemoryStorage();
  storage.setItem('thinkback-data-v1', JSON.stringify({ passports: [], receipts: [{ thesis: 'Meaningful reasoning', reviewDate: '2026-02-30' }] }));
  const { layer, name } = await createLayer('impossible-legacy-date', storage);
  const result = await layer.migration.migrate();
  assert.equal(result.status, 'migrated');
  assert.equal((await layer.repositories.decisionDrafts.list())[0].reviewDateOptional, null);
  assert.match((await layer.repositories.legacyRecords.list()).find((entry) => entry.sourceRecordType === 'receipt').warnings.join(' '), /reviewDate was invalid/);
  await closeAndDelete(layer, name);
});

test('unsupported future legacy schemas are rejected without target writes', async () => {
  const storage = new MemoryStorage();
  const raw = JSON.stringify({ schemaVersion: 99, passports: [{ company: 'Future Co' }], receipts: [] });
  storage.setItem('thinkback-data-v1', raw);
  const { layer, name } = await createLayer('future-legacy', storage);
  const result = await layer.migration.migrate();
  assert.equal(result.status, 'unsupported_legacy_version');
  assert.equal((await layer.repositories.companies.list()).length, 0);
  assert.equal((await layer.repositories.migrationRuns.list()).length, 0);
  assert.equal(storage.getItem('thinkback-data-v1'), raw);
  await closeAndDelete(layer, name);
});

test('repeated migration of the same source checksum is idempotent', async () => {
  const storage = new MemoryStorage();
  storage.setItem('thinkback-data-v1', JSON.stringify({ dailyCompleted: false, passports: [], receipts: [] }));
  const { layer, name } = await createLayer('repeat-migration', storage);
  const first = await layer.migration.migrate();
  const second = await layer.migration.migrate();
  assert.equal(first.status, 'migrated');
  assert.equal(second.status, 'already_migrated');
  assert.equal((await layer.repositories.migrationRuns.list()).length, 1);
  assert.equal((await layer.repositories.legacyRecords.list()).length, 1);
  await closeAndDelete(layer, name);
});

test('concurrent migration claims allow exactly one commit for a source checksum', async () => {
  const storage = new MemoryStorage();
  storage.setItem('thinkback-data-v1', JSON.stringify({ passports: [{ company: 'One Company' }], receipts: [] }));
  const { layer, name } = await createLayer('concurrent-migration', storage);
  const results = await Promise.all([layer.migration.migrate(), layer.migration.migrate()]);
  assert.deepEqual(results.map((result) => result.status).sort(), ['already_migrated', 'migrated']);
  assert.equal((await layer.repositories.companies.list()).length, 1);
  assert.equal((await layer.repositories.companyModels.list()).length, 1);
  assert.equal((await layer.repositories.migrationRuns.list()).length, 1);
  await closeAndDelete(layer, name);
});

test('interrupted migration is recoverable and never writes partial target data', async () => {
  const storage = new MemoryStorage();
  storage.setItem('thinkback-data-v1', JSON.stringify({ passports: [{ company: 'Interrupted Co' }], receipts: [] }));
  const first = await createLayer('interrupted', storage, { migrationHooks: { beforeCommit() { throw new Error('simulated interruption'); } } });
  const result = await first.layer.migration.migrate();
  assert.equal(result.status, 'failed');
  assert.equal((await first.layer.repositories.companies.list()).length, 0);
  assert.equal((await first.layer.repositories.legacyRecords.list()).length, 0);
  assert.notEqual(storage.getItem('thinkback-data-v1'), null);
  first.layer.close();

  const recovered = await initializeDataLayer({ indexedDB, databaseName: first.name, legacyStorage: storage, idGenerator: new SequentialIds(), clock: new FixedClock(), hasher: new Sha256Hasher() });
  const recoveredResult = await recovered.migration.migrate();
  assert.equal(recoveredResult.status, 'migrated');
  assert.equal((await recovered.repositories.companies.list()).length, 1);
  await closeAndDelete(recovered, first.name);
});

test('migration refuses to commit when another tab changes the legacy source', async () => {
  const storage = new MemoryStorage();
  const original = JSON.stringify({ passports: [{ company: 'Original Co' }], receipts: [] });
  const changed = JSON.stringify({ passports: [{ company: 'Original Co' }, { company: 'New Co' }], receipts: [] });
  storage.setItem('thinkback-data-v1', original);
  const { layer, name } = await createLayer('changed-source', storage, {
    migrationHooks: { beforeCommit() { storage.setItem('thinkback-data-v1', changed); } },
  });

  const result = await layer.migration.migrate();
  assert.equal(result.status, 'failed');
  assert.equal(result.errorCode, 'LEGACY_SOURCE_CHANGED');
  assert.equal(storage.getItem('thinkback-data-v1'), changed);
  assert.equal((await layer.repositories.companies.list()).length, 0);
  assert.equal((await layer.repositories.companyModels.list()).length, 0);
  assert.equal((await layer.repositories.legacyRecords.list()).length, 0);
  assert.equal((await layer.repositories.migrationRuns.list()).length, 0);
  await closeAndDelete(layer, name);
});

test('migration UI approval remains valid only for the exact backed-up source bytes', async () => {
  const hasher = new Sha256Hasher();
  const original = JSON.stringify({ passports: [{ company: 'Original Co' }], receipts: [] });
  const changed = JSON.stringify({ passports: [{ company: 'Changed Co' }], receipts: [] });
  const checksum = await hasher.hash(original);
  assert.equal(await legacySourceMatchesBackup(original, checksum, hasher), true);
  assert.equal(await legacySourceMatchesBackup(changed, checksum, hasher), false);
  assert.equal(await legacySourceMatchesBackup(null, checksum, hasher), false);
  assert.equal(await legacySourceMatchesBackup(original, null, hasher), false);
});

test('snapshot repository has no mutation API and returned payloads are deeply frozen', async () => {
  const { layer, name } = await createLayer('snapshot');
  await layer.repositories.companies.create(company());
  const source = draft();
  await layer.repositories.decisionDrafts.create(source);
  const snapshot = await createDecisionSnapshot(source, 'en', { idGenerator: new SequentialIds(), clock: new FixedClock(), hasher: new Sha256Hasher() });
  await layer.repositories.decisionSnapshots.create(snapshot);
  assert.equal(layer.repositories.decisionSnapshots.update, undefined);
  assert.equal(layer.repositories.decisionSnapshots.delete, undefined);
  const stored = await layer.repositories.decisionSnapshots.get(snapshot.id);
  assert.ok(Object.isFrozen(stored));
  assert.ok(Object.isFrozen(stored.immutablePayload));
  assert.throws(() => { stored.immutablePayload.coreBelief = 'mutated'; }, TypeError);
  assert.equal((await layer.repositories.decisionSnapshots.get(snapshot.id)).immutablePayload.coreBelief, source.coreBelief);
  await assert.rejects(
    layer.repositories.decisionSnapshots.create({ ...snapshot, id: 'snapshot-with-stale-hash', immutablePayload: { ...snapshot.immutablePayload, coreBelief: 'tampered' } }),
    /content hash/,
  );
  await closeAndDelete(layer, name);
});

test('the public API hides low-level storage and Snapshot reads detect raw corruption', async () => {
  assert.equal(publicApi.IndexedDbDatabase, undefined);
  const { layer, name } = await createLayer('snapshot-raw-corruption');
  assert.equal('database' in layer.repositories, false);
  assert.equal('database' in layer.repositories.companies, false);
  assert.equal('database' in layer.repositories.decisionSnapshots, false);
  assert.equal('database' in layer.transfer, false);
  assert.equal('dependencies' in layer.migration, false);
  assert.equal(layer.repositories.legacyRecords.delete, undefined);
  assert.equal(layer.repositories.legacyRecords.update, undefined);
  const source = draft();
  await layer.repositories.companies.create(company());
  await layer.repositories.decisionDrafts.create(source);
  const snapshot = await createDecisionSnapshot(source, 'en', { idGenerator: new SequentialIds(), clock: new FixedClock(), hasher: new Sha256Hasher() });
  await layer.repositories.decisionSnapshots.create(snapshot);
  await rawPut(name, 'decisionSnapshots', { ...snapshot, immutablePayload: { ...snapshot.immutablePayload, coreBelief: 'raw mutation' } });
  await assert.rejects(layer.repositories.decisionSnapshots.get(snapshot.id), /Corrupted DecisionSnapshot/);
  await closeAndDelete(layer, name);
});

test('amendments are append-only and must name the current chain tip', async () => {
  const { layer, name } = await createLayer('amendments');
  await layer.repositories.companies.create(company());
  const source = draft();
  await layer.repositories.decisionDrafts.create(source);
  const snapshot = await createDecisionSnapshot(source, 'en', { idGenerator: new SequentialIds(), clock: new FixedClock(), hasher: new Sha256Hasher() });
  await layer.repositories.decisionSnapshots.create(snapshot);
  const first = { id: 'amend-1', schemaVersion: SCHEMA_VERSION, snapshotId: snapshot.id, previousAmendmentIdOptional: null, reasonForChange: 'New evidence', changedFields: ['coreBelief'], amendmentPayload: { coreBelief: 'Revised as an amendment' }, createdAt: '2026-08-10T00:00:00.000Z' };
  await layer.repositories.decisionAmendments.append(first);
  const invalidSecond = { ...first, id: 'amend-2', createdAt: '2026-08-11T00:00:00.000Z' };
  await assert.rejects(layer.repositories.decisionAmendments.append(invalidSecond), /append to amend-1/);
  await layer.repositories.decisionAmendments.append({ ...invalidSecond, previousAmendmentIdOptional: 'amend-1' });
  assert.deepEqual((await layer.repositories.decisionAmendments.forSnapshot(snapshot.id)).map((entry) => entry.id), ['amend-1', 'amend-2']);
  assert.equal(layer.repositories.decisionAmendments.update, undefined);
  await closeAndDelete(layer, name);
});

test('concurrent Amendments cannot fork one Snapshot chain tip', async () => {
  const { layer, name } = await createLayer('concurrent-amendments');
  await layer.repositories.companies.create(company());
  const source = draft();
  await layer.repositories.decisionDrafts.create(source);
  const snapshot = await createDecisionSnapshot(source, 'en', { idGenerator: new SequentialIds(), clock: new FixedClock(), hasher: new Sha256Hasher() });
  await layer.repositories.decisionSnapshots.create(snapshot);
  const base = { schemaVersion: SCHEMA_VERSION, snapshotId: snapshot.id, previousAmendmentIdOptional: null, reasonForChange: 'New evidence', changedFields: ['coreBelief'], amendmentPayload: { coreBelief: 'Changed' }, createdAt: '2026-08-10T00:00:00.000Z' };
  const results = await Promise.allSettled([
    layer.repositories.decisionAmendments.append({ ...base, id: 'concurrent-a' }),
    layer.repositories.decisionAmendments.append({ ...base, id: 'concurrent-b' }),
  ]);
  assert.deepEqual(results.map((result) => result.status).sort(), ['fulfilled', 'rejected']);
  assert.equal((await layer.repositories.decisionAmendments.forSnapshot(snapshot.id)).length, 1);
  await closeAndDelete(layer, name);
});

test('repositories support validated create, query, update, and round trip', async () => {
  const { layer, name } = await createLayer('repository-roundtrip');
  const original = company('company-roundtrip', 'Round Trip Co');
  await layer.repositories.companies.create(original);
  assert.equal((await layer.repositories.companies.get(original.id)).name, 'Round Trip Co');
  assert.equal((await layer.repositories.companies.findByIndex('name', 'Round Trip Co')).length, 1);
  await layer.repositories.companies.update({ ...original, notesOptional: 'Updated locally', updatedAt: '2026-08-10T00:00:00.000Z' });
  assert.equal((await layer.repositories.companies.get(original.id)).notesOptional, 'Updated locally');
  await assert.rejects(layer.repositories.companies.create({ ...original, id: 'invalid-time', createdAt: '2026-08-09' }), ValidationError);
  await assert.rejects(layer.repositories.companyModels.create({
    id: 'orphan-model', schemaVersion: SCHEMA_VERSION, companyId: 'missing-company', version: 1,
    whatItSells: '', whoPays: '', howItMakesMoney: '', whyCustomersStay: '', mainAlternatives: '', structuralWeaknesses: '', biggestUnknowns: '', evidenceIds: [],
    createdAt: '2026-08-09T00:00:00.000Z', supersededAtOptional: null,
  }), /Invalid data graph/);
  await closeAndDelete(layer, name);
});

test('all twelve persistent domain entity repositories round-trip valid records', async () => {
  const { layer, name } = await createLayer('all-entity-roundtrip');
  const ids = await seedCompleteDomain(layer);
  assert.equal((await layer.repositories.appSettings.get(ids.settingsId)).onboardingCompleted, true);
  assert.equal((await layer.repositories.decisionColorAssessments.get('color-1')).version, 'questions-1');
  assert.equal((await layer.repositories.companies.findByIndex('name', 'Example Company')).length, 1);
  assert.equal((await layer.repositories.companyModels.findByIndex('companyId', 'company-1'))[0].id, 'model-1');
  assert.equal((await layer.repositories.evidence.get('evidence-1')).sourceType, 'filing');
  assert.equal((await layer.repositories.decisionDrafts.get('draft-1')).intent, 'consider');
  assert.equal((await layer.repositories.decisionSnapshots.findBySourceDraft('draft-1'))[0].id, ids.snapshotId);
  assert.equal((await layer.repositories.decisionAmendments.forSnapshot(ids.snapshotId))[0].id, 'amendment-1');
  assert.equal((await layer.repositories.riskAssessments.get('risk-1')).engineVersion, 'risk-1');
  assert.equal((await layer.repositories.practiceProgress.get('practice-1')).practiceCaseId, 'case-1');
  assert.equal((await layer.repositories.decisionReviews.get('review-1')).outcomeCategoryOptional, 'unresolved');
  assert.equal((await layer.repositories.learningProgress.get('learning-1')).status, 'in_progress');
  await closeAndDelete(layer, name);
});

test('delete-all clears every versioned user store and recreates only fresh default settings', async () => {
  const { layer, name } = await createLayer('delete-all');
  const previous = await seedCompleteDomain(layer);
  const fresh = await layer.deleteAllLocalData();
  assert.notEqual(fresh.id, previous.settingsId);
  assert.equal(fresh.onboardingCompleted, false);
  assert.equal(fresh.onboardingExperienceSelected, false);
  for (const [store, repository] of Object.entries(layer.repositories)) {
    if (store === 'appSettings') assert.deepEqual((await repository.list()).map((entry) => entry.id), [fresh.id]);
    else assert.equal((await repository.list()).length, 0, `${store} should be empty after delete-all`);
  }
  await closeAndDelete(layer, name);
});

test('export/import validates schema, preserves UTC strings, and round-trips records', async () => {
  const source = await createLayer('export-source');
  await seedCompleteDomain(source.layer);
  const serialized = await source.layer.transfer.serialize();
  const parsed = JSON.parse(serialized);
  assert.equal(parsed.schemaVersion, 2);
  assert.equal(parsed.exportedAt, '2026-08-09T00:00:00.000Z');
  assert.equal(typeof parsed.checksum, 'string');
  assert.equal(parsed.records.decisionSnapshots.length, 1);
  assert.equal(parsed.records.learningProgress.length, 1);

  const target = await createLayer('export-target');
  const preparation = await target.layer.transfer.prepareImport(serialized, 'replace');
  assert.equal(typeof preparation.preReplaceExport, 'string');
  await target.layer.transfer.parse(preparation.preReplaceExport);
  await assert.rejects(
    target.layer.transfer.commitPreparedImport({ ...preparation, currentRecordsFingerprint: undefined }, { replaceConfirmed: true, backupSaved: true }),
    /Invalid import preparation/,
  );
  await assert.rejects(target.layer.transfer.commitPreparedImport(preparation), /not confirmed/);
  assert.equal((await target.layer.repositories.companies.list()).length, 0, 'Unconfirmed replacement changes nothing');
  const summary = await target.layer.transfer.commitPreparedImport(preparation, { replaceConfirmed: true, backupSaved: true });
  assert.equal(summary.added.companies, 1);
  assert.deepEqual(await target.layer.repositories.companies.get('company-1'), await source.layer.repositories.companies.get('company-1'));
  assert.deepEqual(await target.layer.repositories.decisionSnapshots.get('snapshot-1'), await source.layer.repositories.decisionSnapshots.get('snapshot-1'));
  assert.deepEqual(await target.layer.repositories.learningProgress.get('learning-1'), await source.layer.repositories.learningProgress.get('learning-1'));
  const mergePreparation = await target.layer.transfer.prepareImport(serialized, 'merge');
  const secondSummary = await target.layer.transfer.commitPreparedImport(mergePreparation);
  assert.equal(secondSummary.skippedIdentical.companies, 1);
  assert.equal(secondSummary.skippedIdentical.decisionSnapshots, 1);

  const tampered = JSON.parse(serialized);
  tampered.records.decisionSnapshots[0].immutablePayload.coreBelief = 'Tampered after lock';
  const tamperedWithValidEnvelopeChecksum = await withRecomputedExportChecksum(tampered);
  await assert.rejects(target.layer.transfer.prepareImport(JSON.stringify(tamperedWithValidEnvelopeChecksum), 'replace'), /content hash/);
  assert.equal((await target.layer.repositories.decisionSnapshots.get('snapshot-1')).immutablePayload.coreBelief, 'Customers value the service.');

  const staleChecksum = JSON.parse(serialized);
  staleChecksum.records.companies[0].name = 'Changed without updating the checksum';
  await assert.rejects(target.layer.transfer.parse(JSON.stringify(staleChecksum)), /checksum/);

  parsed.schemaVersion = 99;
  await assert.rejects(target.layer.transfer.parse(JSON.stringify(parsed)), /Invalid export file/);
  assert.equal((await target.layer.repositories.companies.list()).length, 1);
  await closeAndDelete(source.layer, source.name);
  await closeAndDelete(target.layer, target.name);
});

test('import rejects orphaned records and stale preparations without changing local data', async () => {
  const source = await createLayer('invalid-graph-source');
  await seedCompleteDomain(source.layer);
  const parsed = JSON.parse(await source.layer.transfer.serialize());
  parsed.records.decisionSnapshots = [];
  parsed.records.decisionAmendments = [];
  parsed.records.decisionReviews = [];
  parsed.records.riskAssessments = [];
  parsed.records.decisionDrafts[0].companyIdOptional = 'missing-company';
  const orphaned = await withRecomputedExportChecksum(parsed);

  const target = await createLayer('invalid-graph-target');
  await assert.rejects(target.layer.transfer.prepareImport(JSON.stringify(orphaned), 'replace'), /Invalid data graph/);
  assert.equal((await target.layer.repositories.companies.list()).length, 0);

  const valid = await source.layer.transfer.serialize();
  const preparation = await target.layer.transfer.prepareImport(valid, 'replace');
  await target.layer.repositories.companies.create(company('concurrent-local-change', 'Local change'));
  await assert.rejects(
    target.layer.transfer.commitPreparedImport(preparation, { replaceConfirmed: true, backupSaved: true }),
    /Local data changed/,
  );
  assert.equal((await target.layer.repositories.companies.get('concurrent-local-change')).name, 'Local change');
  await closeAndDelete(source.layer, source.name);
  await closeAndDelete(target.layer, target.name);
});

test('replace import cannot erase a write racing its final stale-data check', async () => {
  const source = await createLayer('replace-race-source');
  const serialized = await source.layer.transfer.serialize();
  const hasher = new ArmableHasher();
  const target = await createLayer('replace-race-target', new MemoryStorage(), { hasher });
  const preparation = await target.layer.transfer.prepareImport(serialized, 'replace');
  const concurrent = await initializeDataLayer({
    indexedDB,
    databaseName: target.name,
    legacyStorage: new MemoryStorage(),
    idGenerator: new SequentialIds(),
    clock: new FixedClock(),
    hasher: new Sha256Hasher(),
  });
  hasher.arm(2, () => concurrent.repositories.companies.create(company('racing-company', 'Racing Company')));

  await assert.rejects(
    target.layer.transfer.commitPreparedImport(preparation, { replaceConfirmed: true, backupSaved: true }),
    /Local data changed/,
  );
  assert.equal((await target.layer.repositories.companies.get('racing-company')).name, 'Racing Company');
  concurrent.close();
  await closeAndDelete(source.layer, source.name);
  await closeAndDelete(target.layer, target.name);
});

test('import rejects a cyclic Amendment graph without changing local data', async () => {
  const source = await createLayer('cyclic-amendment-source');
  await seedCompleteDomain(source.layer);
  const parsed = JSON.parse(await source.layer.transfer.serialize());
  const original = parsed.records.decisionAmendments[0];
  parsed.records.decisionAmendments = [
    { ...original, id: 'cycle-a', previousAmendmentIdOptional: 'cycle-b' },
    { ...original, id: 'cycle-b', previousAmendmentIdOptional: 'cycle-a' },
  ];
  const cyclic = await withRecomputedExportChecksum(parsed);

  const target = await createLayer('cyclic-amendment-target');
  await assert.rejects(target.layer.transfer.prepareImport(JSON.stringify(cyclic), 'replace'), /Invalid data graph/);
  assert.equal((await target.layer.repositories.decisionAmendments.list()).length, 0);
  await closeAndDelete(source.layer, source.name);
  await closeAndDelete(target.layer, target.name);
});

test('runtime validators reject unsupported future record schemas and non-UTC timestamps', () => {
  const future = validateEntity('companies', { ...company(), schemaVersion: 99 });
  assert.equal(future.ok, false);
  const localTime = validateEntity('companies', { ...company(), createdAt: '2026-08-09T09:00:00+09:00' });
  assert.equal(localTime.ok, false);
  const impossibleDate = validateEntity('decisionDrafts', { ...draft(), reviewDateOptional: '2026-02-30' });
  assert.equal(impossibleDate.ok, false);
});
