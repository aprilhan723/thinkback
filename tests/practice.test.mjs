import assert from 'node:assert/strict';
import test from 'node:test';
import { indexedDB } from 'fake-indexeddb';

import {
  PRACTICE_CASES,
  PRACTICE_CONTENT_VERSION,
  PRACTICE_QUESTION_IDS,
  completedPracticeStepCount,
  createPracticeProgress,
  initializeDataLayer,
  isPracticeCaseComplete,
  latestUnfinishedPracticeProgress,
  nextPracticeQuestionIndex,
  practiceAnswer,
  practiceRecoveryCaseIds,
  practiceRiskRadar,
  practiceRiskRadarView,
  submitPracticeStep,
  updatePracticeAnswer,
  validateEntity,
} from '../dist/index.js';

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.get(key) ?? null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
}

let databaseCounter = 0;

function timestamp(second = 0) {
  return `2026-08-10T00:00:${String(second).padStart(2, '0')}.000Z`;
}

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

test('three versioned fictional cases expose the required sources and six shared prompts', () => {
  assert.equal(PRACTICE_CONTENT_VERSION, 'fictional-company-practice-v1');
  assert.deepEqual(PRACTICE_CASES.map((practiceCase) => practiceCase.id), [
    'mellow-cup-v1',
    'luma-grid-v1',
    'orbit-wear-v1',
  ]);
  assert.deepEqual(PRACTICE_CASES.map((practiceCase) => practiceCase.title), ['Mellow Cup', 'LumaGrid', 'OrbitWear']);

  for (const practiceCase of PRACTICE_CASES) {
    assert.equal(practiceCase.contentVersion, PRACTICE_CONTENT_VERSION);
    assert.equal(practiceCase.sources.length, 3);
    assert.deepEqual(practiceCase.questions.map((question) => question.id), PRACTICE_QUESTION_IDS);
    assert.equal(practiceCase.questions.every((question) => question.interpretation.length > 80), true);
  }

  assert.deepEqual(PRACTICE_CASES[0].sources.map((source) => source.title), [
    'Company Update', 'Unit Economics Note', 'Customer Survey Summary',
  ]);
  assert.deepEqual(PRACTICE_CASES[1].sources.map((source) => source.title), [
    'Annual Customer Update', 'Sales Pipeline Brief', 'Competitive Market Note',
  ]);
  assert.deepEqual(PRACTICE_CASES[2].sources.map((source) => source.title), [
    'Product Economics Brief', 'Subscription Retention Note', 'Customer Feedback Summary',
  ]);

  const allContent = JSON.stringify(PRACTICE_CASES);
  assert.doesNotMatch(allContent, /\b(?:buy|sell|hold|ticker|price target|expected return)\b/i);
});

test('practice progress autosaves drafts, reveals only submitted steps, completes, and becomes unfinished after revision', () => {
  let progress = createPracticeProgress('practice-progress:mellow-cup-v1', 'mellow-cup-v1', timestamp());
  assert.equal(practiceAnswer(progress, 'understanding'), '');
  assert.equal(completedPracticeStepCount(progress), 0);
  assert.equal(nextPracticeQuestionIndex(progress), 0);

  progress = updatePracticeAnswer(progress, 'understanding', 'It earns recurring membership payments.', timestamp(1));
  assert.equal(practiceAnswer(progress, 'understanding'), 'It earns recurring membership payments.');
  assert.equal(progress.completedSteps.includes('understanding'), false);
  progress = submitPracticeStep(progress, 'understanding', timestamp(2));
  assert.equal(progress.completedSteps.includes('understanding'), true);

  PRACTICE_QUESTION_IDS.slice(1).forEach((questionId, index) => {
    progress = updatePracticeAnswer(progress, questionId, `My response for ${questionId}.`, timestamp(index + 3));
    progress = submitPracticeStep(progress, questionId, timestamp(index + 3));
  });
  assert.equal(isPracticeCaseComplete(progress), true);
  assert.equal(completedPracticeStepCount(progress), 6);
  assert.equal(progress.completedAtOptional, timestamp(7));

  progress = updatePracticeAnswer(progress, 'evidence', 'A revised evidence response.', timestamp(8));
  assert.equal(isPracticeCaseComplete(progress), false);
  assert.equal(completedPracticeStepCount(progress), 5);
  assert.equal(progress.completedAtOptional, null);
  assert.equal(nextPracticeQuestionIndex(progress), 4);
});

test('Practice Risk Radar reports process coverage without grading personal fit or decision state', () => {
  let progress = createPracticeProgress('practice-progress:luma-grid-v1', 'luma-grid-v1', timestamp());
  let radar = practiceRiskRadar(progress);
  assert.deepEqual(radar.map((area) => [area.area, area.status]), [
    ['understanding', 'exposed'],
    ['evidence', 'not_checked'],
    ['expectations', 'not_checked'],
    ['countercase', 'not_checked'],
    ['personal_fit', 'not_applicable'],
    ['decision_state', 'not_applicable'],
  ]);
  const initialView = practiceRiskRadarView(progress);
  assert.equal(initialView.topZone.zone, 'unknown_business_model');
  assert.deepEqual(initialView.topZone.reasons.map((reason) => reason.code), [
    'customer_explanation_missing',
    'revenue_explanation_missing',
  ]);
  assert.equal(initialView.topZone.reflectionQuestionKey, 'riskRadar.zone.unknown_business_model.question');

  progress = submitPracticeStep(
    updatePracticeAnswer(progress, 'understanding', 'Annual software contracts.', timestamp(1)),
    'understanding',
    timestamp(2),
  );
  radar = practiceRiskRadar(progress);
  assert.equal(radar.find((area) => area.area === 'understanding').status, 'exposed');

  progress = submitPracticeStep(
    updatePracticeAnswer(progress, 'customer', 'Manufacturers pay for the software.', timestamp(3)),
    'customer',
    timestamp(4),
  );
  radar = practiceRiskRadar(progress);
  assert.equal(radar.find((area) => area.area === 'understanding').status, 'clear');
});

test('unsupported cases, questions, and blank submissions are rejected without changing a record', () => {
  assert.throws(() => createPracticeProgress('practice-x', 'real-company', timestamp()), /UNKNOWN_PRACTICE_CASE/);
  const progress = createPracticeProgress('practice-progress:orbit-wear-v1', 'orbit-wear-v1', timestamp());
  assert.throws(() => updatePracticeAnswer(progress, 'score', 'ten', timestamp(1)), /UNKNOWN_PRACTICE_QUESTION/);
  assert.throws(() => submitPracticeStep(progress, 'understanding', timestamp(1)), /PRACTICE_ANSWER_REQUIRED/);
  assert.equal(completedPracticeStepCount(progress), 0);
});

test('stored current-case progress cannot reveal or complete steps without matching answers', async () => {
  const impossible = {
    ...createPracticeProgress('practice-progress:mellow-cup-v1', 'mellow-cup-v1', timestamp()),
    answers: {},
    completedSteps: [...PRACTICE_QUESTION_IDS],
    completedAtOptional: timestamp(1),
    updatedAt: timestamp(1),
  };
  const validation = validateEntity('practiceProgress', impossible);
  assert.equal(validation.ok, false);
  assert.match(validation.errors.join('\n'), /without a non-empty answer/);

  databaseCounter += 1;
  const databaseName = `practice-recovery-test-${databaseCounter}`;
  const layer = await initializeDataLayer({ indexedDB, databaseName, legacyStorage: new MemoryStorage() });
  const valid = createPracticeProgress('practice-progress:luma-grid-v1', 'luma-grid-v1', timestamp());
  await layer.repositories.practiceProgress.create(valid);
  await rawPut(databaseName, 'practiceProgress', impossible);
  const unaffected = createPracticeProgress('practice-progress:orbit-wear-v1', 'orbit-wear-v1', timestamp(2));
  await layer.repositories.practiceProgress.create(unaffected);

  const recoverable = await layer.repositories.practiceProgress.listRecoverably();
  assert.deepEqual(recoverable.records.sort((left, right) => left.id.localeCompare(right.id)), [unaffected, valid].sort((left, right) => left.id.localeCompare(right.id)));
  assert.equal(recoverable.invalidRecords.length, 1);
  assert.deepEqual(practiceRecoveryCaseIds(recoverable.invalidRecords), ['mellow-cup-v1']);

  layer.close();
  await deleteDatabase(databaseName);
});

test('practice repository resume and case reset stay separate from company and other-case records', async () => {
  databaseCounter += 1;
  const databaseName = `practice-test-${databaseCounter}`;
  const layer = await initializeDataLayer({ indexedDB, databaseName, legacyStorage: new MemoryStorage() });
  const mellow = submitPracticeStep(
    updatePracticeAnswer(
      createPracticeProgress('practice-progress:mellow-cup-v1', 'mellow-cup-v1', timestamp()),
      'understanding',
      'Memberships provide recurring payments.',
      timestamp(1),
    ),
    'understanding',
    timestamp(2),
  );
  const luma = updatePracticeAnswer(
    createPracticeProgress('practice-progress:luma-grid-v1', 'luma-grid-v1', timestamp()),
    'understanding',
    'Annual contracts provide revenue.',
    timestamp(3),
  );
  const company = {
    id: 'company-1', schemaVersion: 2, name: 'User company', tickerOptional: null, notesOptional: 'Keep me separate',
    createdAt: timestamp(), updatedAt: timestamp(), archivedAtOptional: null,
  };
  await layer.repositories.practiceProgress.create(mellow);
  await layer.repositories.practiceProgress.create(luma);
  await layer.repositories.companies.create(company);

  const resumed = latestUnfinishedPracticeProgress(await layer.repositories.practiceProgress.list());
  assert.equal(resumed.id, luma.id);
  assert.equal(practiceAnswer(resumed, 'understanding'), 'Annual contracts provide revenue.');

  const reset = createPracticeProgress('practice-progress:mellow-cup-v1', 'mellow-cup-v1', timestamp(4));
  assert.equal(await layer.repositories.practiceProgress.replaceCaseProgress([mellow], reset), true);
  assert.deepEqual(await layer.repositories.practiceProgress.findByIndex('practiceCaseId', 'mellow-cup-v1'), [reset]);
  assert.deepEqual(await layer.repositories.practiceProgress.findByIndex('practiceCaseId', 'luma-grid-v1'), [luma]);
  assert.deepEqual(await layer.repositories.companies.list(), [company]);
  assert.equal((await layer.repositories.decisionDrafts.list()).length, 0);

  layer.close();
  await deleteDatabase(databaseName);
});

test('case reset rejects stale records and cannot resurrect progress after delete-all', async () => {
  databaseCounter += 1;
  const databaseName = `practice-reset-conflict-test-${databaseCounter}`;
  const layer = await initializeDataLayer({ indexedDB, databaseName, legacyStorage: new MemoryStorage() });
  const original = submitPracticeStep(
    updatePracticeAnswer(
      createPracticeProgress('practice-progress:mellow-cup-v1', 'mellow-cup-v1', timestamp()),
      'understanding',
      'Original answer.',
      timestamp(1),
    ),
    'understanding',
    timestamp(2),
  );
  await layer.repositories.practiceProgress.create(original);
  const stale = await layer.repositories.practiceProgress.findByIndex('practiceCaseId', 'mellow-cup-v1');
  const newer = updatePracticeAnswer(original, 'understanding', 'Newer answer from another tab.', timestamp(3));
  await layer.repositories.practiceProgress.update(newer);
  const reset = createPracticeProgress('practice-progress:mellow-cup-v1', 'mellow-cup-v1', timestamp(4));

  assert.equal(await layer.repositories.practiceProgress.replaceCaseProgress(stale, reset), false);
  assert.equal(practiceAnswer(await layer.repositories.practiceProgress.get(original.id), 'understanding'), 'Newer answer from another tab.');

  const current = await layer.repositories.practiceProgress.findByIndex('practiceCaseId', 'mellow-cup-v1');
  await layer.deleteAllLocalData();
  assert.equal(await layer.repositories.practiceProgress.replaceCaseProgress(current, reset), false);
  assert.equal(await layer.repositories.practiceProgress.get(original.id), null);

  layer.close();
  await deleteDatabase(databaseName);
});
