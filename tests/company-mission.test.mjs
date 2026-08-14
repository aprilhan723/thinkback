import assert from 'node:assert/strict';
import test from 'node:test';
import { indexedDB } from 'fake-indexeddb';

import {
  COMPANY_MISSION_FIELD_IDS,
  SCHEMA_VERSION,
  ValidationError,
  companyMissionCoverage,
  companyMissionRiskRadar,
  createCompanyEvidence,
  createCompanyMissionRecords,
  dateOnlyToUtc,
  duplicateCompanyIds,
  initializeDataLayer,
  mergeRecoveredCompanyMission,
  optionalSourceUrl,
  updateCompanyMissionField,
  validateEntity,
} from '../dist/index.js';

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.get(key) ?? null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
}

let databaseCounter = 0;
function databaseName(label) { databaseCounter += 1; return `company-mission-${label}-${databaseCounter}`; }

function deleteDatabase(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error(`Database ${name} deletion was blocked`));
  });
}

function rawPut(name, storeName, value) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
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

async function openLayer(name, storage = new MemoryStorage()) {
  return initializeDataLayer({ indexedDB, databaseName: name, legacyStorage: storage });
}

test('Company Mission records preserve partial work and explicit unknown state without a score', () => {
  const timestamp = '2026-08-10T00:00:00.000Z';
  const { company, model: emptyModel } = createCompanyMissionRecords('company-1', 'model-1', '  Example Co  ', ' EXM ', ' A personal note. ', timestamp);
  assert.equal(company.name, 'Example Co');
  assert.equal(company.tickerOptional, 'EXM');
  assert.deepEqual(emptyModel.unknownFieldIds, []);
  assert.deepEqual(companyMissionCoverage(emptyModel, []).map((item) => item.status), Array(7).fill('not_checked'));

  let model = updateCompanyMissionField(emptyModel, 'whatItSells', 'A subscription service.', false);
  model = updateCompanyMissionField(model, 'howItMakesMoney', 'I do not know yet', true);
  model = updateCompanyMissionField(model, 'biggestUnknowns', 'Will customers renew?', false);
  const coverage = companyMissionCoverage(model, []);
  assert.equal(coverage.find((item) => item.fieldId === 'whatItSells').status, 'answered');
  assert.equal(coverage.find((item) => item.fieldId === 'howItMakesMoney').status, 'open_question');
  assert.equal(coverage.find((item) => item.fieldId === 'biggestUnknowns').status, 'open_question');
  assert.equal('score' in model, false);
  assert.equal('readiness' in model, false);

  const validation = validateEntity('companyModels', model);
  assert.equal(validation.ok, true);
  const sourceDraft = { title: '', sourceType: 'filing', sourceUrl: '', note: 'A partial source note.', date: '', locator: '' };
  const modelWithSourceDraft = { ...model, sourceDraftOptional: sourceDraft };
  assert.equal(companyMissionCoverage(modelWithSourceDraft, []).find((item) => item.fieldId === 'source').status, 'open_question');
  assert.equal(validateEntity('companyModels', modelWithSourceDraft).ok, true);
  assert.equal(validateEntity('companyModels', { ...model, unknownFieldIds: ['not-a-field'] }).ok, false);
});

test('Company Mission coverage and Risk Radar describe process completeness only', () => {
  const timestamp = '2026-08-10T00:00:00.000Z';
  const { model: initial } = createCompanyMissionRecords('company-1', 'model-1', 'Example Co', null, null, timestamp);
  let model = initial;
  for (const fieldId of COMPANY_MISSION_FIELD_IDS) model = updateCompanyMissionField(model, fieldId, `Plain-language answer for ${fieldId}.`, false);
  const evidence = createCompanyEvidence('evidence-1', 'company-1', 'Annual filing', 'filing', null, timestamp, 'Page 10', 'Revenue discussion.', timestamp);
  model = { ...model, evidenceIds: [evidence.id] };
  assert.deepEqual(companyMissionCoverage(model, [evidence]).map((item) => item.status), [
    'answered', 'answered', 'answered', 'answered', 'answered', 'open_question', 'answered',
  ]);
  assert.deepEqual(companyMissionRiskRadar(model, [evidence]).map((item) => [item.area, item.status]), [
    ['understanding', 'clear'],
    ['evidence', 'clear'],
    ['expectations', 'not_checked'],
    ['countercase', 'foggy'],
    ['personal_fit', 'not_checked'],
    ['decision_state', 'not_checked'],
  ]);
});

test('Company Mission recovery preserves unrelated newer fields while restoring the local draft', () => {
  const timestamp = '2026-08-10T00:00:00.000Z';
  const expected = createCompanyMissionRecords('company-1', 'model-1', 'Recovery Co', null, null, timestamp);
  const draft = {
    company: { ...expected.company, notesOptional: 'Local note', updatedAt: '2026-08-10T00:00:01.000Z' },
    model: updateCompanyMissionField(expected.model, 'whatItSells', 'Local product explanation.', false),
  };
  const persisted = {
    company: { ...expected.company, tickerOptional: 'NEW', updatedAt: '2026-08-10T00:00:02.000Z' },
    model: updateCompanyMissionField(expected.model, 'whoPays', 'Newer customer explanation.', false),
  };
  const recovered = mergeRecoveredCompanyMission(
    persisted.company,
    persisted.model,
    draft.company,
    draft.model,
    expected.company,
    expected.model,
    '2026-08-10T00:00:03.000Z',
  );
  assert.equal(recovered.company.notesOptional, 'Local note');
  assert.equal(recovered.company.tickerOptional, 'NEW');
  assert.equal(recovered.company.updatedAt, '2026-08-10T00:00:03.000Z');
  assert.equal(recovered.model.whatItSells, 'Local product explanation.');
  assert.equal(recovered.model.whoPays, 'Newer customer explanation.');
  assert.throws(() => mergeRecoveredCompanyMission(
    persisted.company,
    persisted.model,
    { ...draft.company, id: 'another-company' },
    draft.model,
    expected.company,
    expected.model,
    timestamp,
  ), /COMPANY_MISSION_RECOVERY_SCOPE_INVALID/);
});

test('Company Mission repository atomically creates, autosaves, links evidence, archives, restores, and reloads', async () => {
  const name = databaseName('round-trip');
  const storage = new MemoryStorage();
  let layer = await openLayer(name, storage);
  const timestamp = '2026-08-10T00:00:00.000Z';
  const records = createCompanyMissionRecords('company-1', 'model-1', 'Round Trip Co', 'RTC', null, timestamp);
  await layer.repositories.companies.createMission(records.company, records.model);

  const editedCompany = { ...records.company, notesOptional: 'Saved after each field change.', updatedAt: '2026-08-10T00:00:01.000Z' };
  const editedModel = {
    ...updateCompanyMissionField(records.model, 'whoPays', 'Teams pay for access.', false),
    sourceDraftOptional: { title: 'Draft title', sourceType: 'filing', sourceUrl: '', note: '', date: '', locator: '' },
  };
  assert.equal(await layer.repositories.companies.updateMissionIfUnchanged(editedCompany, records.company, editedModel, records.model), true);
  assert.equal((await layer.repositories.companyModels.get(records.model.id)).sourceDraftOptional.title, 'Draft title');

  const evidence = createCompanyEvidence('evidence-1', records.company.id, 'Company report', 'company_material', 'https://example.com/report', null, null, 'Return to the customer section.', '2026-08-10T00:00:02.000Z');
  const modelWithEvidence = { ...editedModel, sourceDraftOptional: null, evidenceIds: [evidence.id] };
  assert.equal(await layer.repositories.companyModels.addEvidenceIfUnchanged(evidence, modelWithEvidence, editedModel), true);

  const archived = { ...editedCompany, archivedAtOptional: '2026-08-10T00:00:03.000Z', updatedAt: '2026-08-10T00:00:03.000Z' };
  assert.equal(await layer.repositories.companies.updateIfUnchanged(archived, editedCompany), true);
  const restored = { ...archived, archivedAtOptional: null, updatedAt: '2026-08-10T00:00:04.000Z' };
  assert.equal(await layer.repositories.companies.updateIfUnchanged(restored, archived), true);

  layer.close();
  layer = await openLayer(name, storage);
  assert.equal((await layer.repositories.companies.get(records.company.id)).archivedAtOptional, null);
  assert.equal((await layer.repositories.companyModels.get(records.model.id)).whoPays, 'Teams pay for access.');
  assert.deepEqual((await layer.repositories.companyModels.get(records.model.id)).evidenceIds, [evidence.id]);
  assert.equal((await layer.repositories.companyModels.get(records.model.id)).sourceDraftOptional, null);
  assert.equal((await layer.repositories.evidence.get(evidence.id)).note, evidence.note);
  layer.close();
  await deleteDatabase(name);
});

test('Company Mission transactional updates reject missing evidence and stale writes', async () => {
  const name = databaseName('integrity');
  const layer = await openLayer(name);
  const records = createCompanyMissionRecords('company-1', 'model-1', 'Integrity Co', null, null, '2026-08-10T00:00:00.000Z');
  await layer.repositories.companies.createMission(records.company, records.model);
  const missingEvidence = { ...records.model, evidenceIds: ['missing-evidence'] };
  await assert.rejects(
    layer.repositories.companies.updateMissionIfUnchanged(records.company, records.company, missingEvidence, records.model),
    ValidationError,
  );
  assert.deepEqual((await layer.repositories.companyModels.get(records.model.id)).evidenceIds, []);

  const first = { ...records.company, notesOptional: 'First writer', updatedAt: '2026-08-10T00:00:01.000Z' };
  assert.equal(await layer.repositories.companies.updateMissionIfUnchanged(first, records.company, records.model, records.model), true);
  const stale = { ...records.company, notesOptional: 'Stale writer', updatedAt: '2026-08-10T00:00:02.000Z' };
  assert.equal(await layer.repositories.companies.updateMissionIfUnchanged(stale, records.company, records.model, records.model), false);
  assert.equal((await layer.repositories.companies.get(records.company.id)).notesOptional, 'First writer');
  layer.close();
  await deleteDatabase(name);
});

test('Company Mission rejects cross-company evidence links through every public mutation path', async () => {
  const name = databaseName('evidence-ownership');
  const layer = await openLayer(name);
  const timestamp = '2026-08-10T00:00:00.000Z';
  const first = createCompanyMissionRecords('company-1', 'model-1', 'First Co', null, null, timestamp);
  const second = createCompanyMissionRecords('company-2', 'model-2', 'Second Co', null, null, timestamp);
  await layer.repositories.companies.createMission(first.company, first.model);
  await layer.repositories.companies.createMission(second.company, second.model);
  const evidence = createCompanyEvidence('evidence-2', second.company.id, 'Second source', 'filing', null, null, null, 'Second company only.', timestamp);
  const secondWithEvidence = { ...second.model, evidenceIds: [evidence.id] };
  assert.equal(await layer.repositories.companyModels.addEvidenceIfUnchanged(evidence, secondWithEvidence, second.model), true);

  await assert.rejects(
    layer.repositories.companyModels.update({ ...first.model, evidenceIds: [evidence.id] }),
    ValidationError,
  );
  await assert.rejects(
    layer.repositories.evidence.update({ ...evidence, companyIdOptional: first.company.id }),
    ValidationError,
  );
  assert.equal(layer.repositories.companyModels.updateIfUnchanged, undefined);
  assert.equal(layer.repositories.evidence.updateIfUnchanged, undefined);
  assert.deepEqual((await layer.repositories.companyModels.get(first.model.id)).evidenceIds, []);
  assert.equal((await layer.repositories.evidence.get(evidence.id)).companyIdOptional, second.company.id);
  layer.close();
  await deleteDatabase(name);
});

test('Company Mission recoverable reads keep valid records available beside malformed records', async () => {
  const name = databaseName('recoverable-read');
  const storage = new MemoryStorage();
  let layer = await openLayer(name, storage);
  const valid = createCompanyMissionRecords('company-valid', 'model-valid', 'Valid Co', null, null, '2026-08-10T00:00:00.000Z');
  await layer.repositories.companies.createMission(valid.company, valid.model);
  layer.close();
  await rawPut(name, 'companies', { ...valid.company, id: 'company-invalid', name: 42 });
  await rawPut(name, 'companyModels', { ...valid.model, id: 'model-invalid', companyId: 'company-invalid', evidenceIds: 'not-an-array' });
  await rawPut(name, 'evidence', { id: 'evidence-invalid', schemaVersion: SCHEMA_VERSION, companyIdOptional: 'company-invalid' });

  layer = await openLayer(name, storage);
  const companyRead = await layer.repositories.companies.listRecoverably();
  const modelRead = await layer.repositories.companyModels.listRecoverably();
  const evidenceRead = await layer.repositories.evidence.listRecoverably();
  assert.deepEqual(companyRead.records.map((record) => record.id), [valid.company.id]);
  assert.deepEqual(modelRead.records.map((record) => record.id), [valid.model.id]);
  assert.equal(evidenceRead.records.length, 0);
  assert.equal(companyRead.invalidRecords.length, 1);
  assert.equal(modelRead.invalidRecords.length, 1);
  assert.equal(evidenceRead.invalidRecords.length, 1);
  layer.close();
  await deleteDatabase(name);
});

test('duplicate names warn without blocking and source references validate locally', () => {
  const timestamp = '2026-08-10T00:00:00.000Z';
  const first = createCompanyMissionRecords('company-1', 'model-1', 'Example Co', null, null, timestamp).company;
  const second = createCompanyMissionRecords('company-2', 'model-2', 'example co', null, null, timestamp).company;
  assert.deepEqual(duplicateCompanyIds([first, second], '  EXAMPLE CO ', null), ['company-1', 'company-2']);
  assert.deepEqual(duplicateCompanyIds([first, second], 'example co', 'company-1'), ['company-2']);
  assert.equal(optionalSourceUrl(''), null);
  assert.equal(optionalSourceUrl('https://example.com/report'), 'https://example.com/report');
  assert.throws(() => optionalSourceUrl('javascript:alert(1)'), /INVALID_SOURCE_URL/);
  assert.equal(dateOnlyToUtc('2026-02-28'), '2026-02-28T00:00:00.000Z');
  assert.throws(() => dateOnlyToUtc('2026-02-30'), /INVALID_SOURCE_DATE/);
});

test('legacy Company Passport migration preserves the source and exposes compatible Company Mission fields', async () => {
  const name = databaseName('legacy');
  const storage = new MemoryStorage();
  const raw = JSON.stringify({
    dailyCompleted: false,
    passports: [{ id: 'legacy-1', company: 'Legacy Co', createdAt: '2026-08-01T00:00:00.000Z', customers: 'Small teams', economics: 'Subscriptions', advantage: 'Workflow history', fragility: 'A larger rival' }],
    receipts: [],
  });
  storage.setItem('thinkback-data-v1', raw);
  const layer = await openLayer(name, storage);
  const result = await layer.migration.migrate();
  assert.equal(result.status, 'migrated');
  assert.equal(storage.getItem('thinkback-data-v1'), raw);
  const companies = await layer.repositories.companies.list();
  const models = await layer.repositories.companyModels.list();
  assert.equal(companies[0].name, 'Legacy Co');
  assert.equal(models[0].whoPays, 'Small teams');
  assert.equal(models[0].howItMakesMoney, 'Subscriptions');
  assert.equal(models[0].whyCustomersStay, 'Workflow history');
  assert.equal(models[0].structuralWeaknesses, 'A larger rival');
  assert.deepEqual(models[0].evidenceIds, []);
  assert.equal((await layer.repositories.legacyRecords.list()).some((record) => record.sourceRecordType === 'passport'), true);
  layer.close();
  await deleteDatabase(name);
});
