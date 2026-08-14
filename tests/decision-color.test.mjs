import assert from 'node:assert/strict';
import test from 'node:test';
import { indexedDB } from 'fake-indexeddb';

import {
  DECISION_COLOR_ASSESSMENT_VERSION,
  DECISION_COLOR_QUESTIONS,
  DECISION_COLOR_QUESTION_COUNT,
  DECISION_COLOR_SCORING_VERSION,
  buildDecisionColorAssessment,
  initializeDataLayer,
  scoreDecisionColor,
  selectDecisionColorAssessment,
  validateDecisionColorAssessment,
} from '../dist/index.js';

class MemoryStorage {
  getItem() { return null; }
  setItem() {}
  removeItem() {}
}

function answersForColors(colors) {
  return Object.fromEntries(DECISION_COLOR_QUESTIONS.slice(0, colors.length).map((question, index) => {
    const option = question.options.find((candidate) => candidate.color === colors[index]);
    assert.ok(option, `Question ${question.id} must include a ${colors[index]} option`);
    return [question.id, option.id];
  }));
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

function deleteDatabase(databaseName) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(databaseName);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error(`Database ${databaseName} deletion was blocked`));
  });
}

function updateRecord(current, answers, updatedAt) {
  return buildDecisionColorAssessment({
    id: current.id,
    answers,
    currentQuestionIndex: current.currentQuestionIndex,
    status: current.status,
    createdAt: current.createdAt,
    updatedAt,
    completedAt: current.completedAt,
  });
}

function record({ id, colors, status = 'completed', createdAt = '2026-08-09T00:00:00.000Z', updatedAt = createdAt }) {
  const completedAt = status === 'completed' ? updatedAt : null;
  return buildDecisionColorAssessment({
    id,
    answers: answersForColors(colors),
    currentQuestionIndex: status === 'completed' ? 11 : Math.min(colors.length, 11),
    status,
    createdAt,
    updatedAt,
    completedAt,
  });
}

test('all-one-color results award twelve points and preserve the full distribution', () => {
  const score = scoreDecisionColor(answersForColors(Array(12).fill('coral')));
  assert.equal(score.answeredCount, DECISION_COLOR_QUESTION_COUNT);
  assert.equal(score.isComplete, true);
  assert.deepEqual({ ...score.rawColorCounts }, { coral: 12, indigo: 0, amber: 0, sage: 0 });
  assert.deepEqual({ ...score.normalizedColorScores }, { coral: 1, indigo: 0, amber: 0, sage: 0 });
  assert.equal(score.primaryColor, 'coral');
  assert.equal(score.secondaryColor, 'indigo');
  assert.deepEqual(score.leadingColors, ['coral']);
  assert.equal(score.blendStrength, 'not_blended');
  assert.equal(score.resultKind, 'single');
});

test('equal top-color counts produce a deterministic blended result', () => {
  const score = scoreDecisionColor(answersForColors([...Array(6).fill('coral'), ...Array(6).fill('indigo')]));
  assert.deepEqual(score.rankedColors.slice(0, 2), ['coral', 'indigo']);
  assert.equal(score.rawColorCounts.coral, 6);
  assert.equal(score.rawColorCounts.indigo, 6);
  assert.deepEqual(score.leadingColors, ['coral', 'indigo']);
  assert.equal(score.isBlended, true);
  assert.equal(score.blendStrength, 'blended');
  assert.equal(score.resultKind, 'blended');
});

test('three-way and four-way ties preserve every co-leading color', () => {
  const threeWay = scoreDecisionColor(answersForColors([
    ...Array(4).fill('coral'),
    ...Array(4).fill('indigo'),
    ...Array(4).fill('amber'),
  ]));
  assert.deepEqual(threeWay.leadingColors, ['coral', 'indigo', 'amber']);
  assert.equal(threeWay.resultKind, 'blended');

  const fourWay = scoreDecisionColor(answersForColors([
    'coral', 'indigo', 'amber', 'sage',
    'coral', 'indigo', 'amber', 'sage',
    'coral', 'indigo', 'amber', 'sage',
  ]));
  assert.deepEqual(fourWay.leadingColors, ['coral', 'indigo', 'amber', 'sage']);
  assert.deepEqual({ ...fourWay.rawColorCounts }, { coral: 3, indigo: 3, amber: 3, sage: 3 });
  assert.equal(fourWay.resultKind, 'blended');
});

test('a one-point top-color difference is strongly blended', () => {
  const score = scoreDecisionColor(answersForColors([...Array(6).fill('coral'), ...Array(5).fill('indigo'), 'amber']));
  assert.deepEqual(score.rankedColors.slice(0, 2), ['coral', 'indigo']);
  assert.equal(score.isBlended, false);
  assert.equal(score.blendStrength, 'strongly_blended');
  assert.equal(score.resultKind, 'strongly_blended');
});

test('a normal mixed result ranks descending and normalizes every color against twelve', () => {
  const score = scoreDecisionColor(answersForColors([...Array(7).fill('sage'), ...Array(3).fill('amber'), 'coral', 'indigo']));
  assert.deepEqual(score.rankedColors, ['sage', 'amber', 'coral', 'indigo']);
  assert.deepEqual({ ...score.rawColorCounts }, { coral: 1, indigo: 1, amber: 3, sage: 7 });
  assert.equal(score.normalizedColorScores.sage, 7 / 12);
  assert.equal(score.blendStrength, 'not_blended');
  assert.equal(score.resultKind, 'primary');
});

test('scoring does not depend on answer object insertion order', () => {
  const answers = answersForColors([...Array(5).fill('amber'), ...Array(4).fill('sage'), ...Array(2).fill('indigo'), 'coral']);
  const reversed = Object.fromEntries(Object.entries(answers).reverse());
  assert.deepEqual(scoreDecisionColor(reversed), scoreDecisionColor(answers));
});

test('assessment and scoring versions persist through the validated repository', async () => {
  const databaseName = `decision-color-version-${Date.now()}-${Math.random()}`;
  const layer = await initializeDataLayer({ indexedDB, databaseName, legacyStorage: new MemoryStorage() });
  const assessment = record({ id: 'versioned-result', colors: Array(12).fill('indigo') });
  await layer.repositories.decisionColorAssessments.create(assessment);
  layer.close();

  const reopened = await initializeDataLayer({ indexedDB, databaseName, legacyStorage: new MemoryStorage() });
  const stored = await reopened.repositories.decisionColorAssessments.get(assessment.id);
  assert.equal(stored.version, DECISION_COLOR_ASSESSMENT_VERSION);
  assert.equal(stored.scoringVersion, DECISION_COLOR_SCORING_VERSION);
  assert.equal(stored.completedAt, '2026-08-09T00:00:00.000Z');
  reopened.close();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(databaseName);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
});

test('retakes preserve completed history and incomplete work resumes after reload', async () => {
  const databaseName = `decision-color-history-${Date.now()}-${Math.random()}`;
  let layer = await initializeDataLayer({ indexedDB, databaseName, legacyStorage: new MemoryStorage() });
  const first = record({ id: 'first-result', colors: Array(12).fill('sage'), updatedAt: '2026-08-09T00:00:00.000Z' });
  const second = buildDecisionColorAssessment({
    id: 'second-in-progress',
    answers: answersForColors(['coral', 'indigo', 'amber']),
    currentQuestionIndex: 3,
    status: 'in_progress',
    createdAt: '2026-08-10T00:00:00.000Z',
    updatedAt: '2026-08-10T00:03:00.000Z',
    completedAt: null,
  });
  await layer.repositories.decisionColorAssessments.create(first);
  await layer.repositories.decisionColorAssessments.create(second);
  assert.equal((await layer.repositories.decisionColorAssessments.list()).length, 2);
  layer.close();

  layer = await initializeDataLayer({ indexedDB, databaseName, legacyStorage: new MemoryStorage() });
  const records = await layer.repositories.decisionColorAssessments.list();
  const resumed = selectDecisionColorAssessment(records);
  assert.equal(resumed.id, second.id);
  assert.equal(resumed.currentQuestionIndex, 3);
  assert.deepEqual({ ...resumed.answers }, { q1: 'q1-a1', q2: 'q2-a1', q3: 'q3-a1' });
  assert.equal(records.find((candidate) => candidate.id === first.id).status, 'completed');
  layer.close();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(databaseName);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
});

test('abandoned attempts are retained but are not selected for resume', () => {
  const completed = record({ id: 'completed', colors: Array(12).fill('amber'), updatedAt: '2026-08-09T00:00:00.000Z' });
  const abandoned = record({ id: 'abandoned', colors: Array(12).fill('sage'), status: 'abandoned', updatedAt: '2026-08-11T00:00:00.000Z' });
  assert.equal(selectDecisionColorAssessment([completed, abandoned]).id, completed.id);
});

test('unknown questions and answer IDs are rejected instead of silently changing scores', () => {
  assert.throws(() => scoreDecisionColor({ q13: 'q13-a1' }), /UNKNOWN_DECISION_COLOR_QUESTION/);
  assert.throws(() => scoreDecisionColor({ q1: 'q1-a9' }), /INVALID_DECISION_COLOR_ANSWER/);
});

test('current-version records cannot persist counts that disagree with their answers', () => {
  const valid = record({ id: 'consistent', colors: Array(12).fill('coral') });
  assert.equal(validateDecisionColorAssessment(valid).ok, true);
  const inconsistent = { ...valid, rawColorCounts: { ...valid.rawColorCounts, coral: 11, indigo: 1 } };
  const result = validateDecisionColorAssessment(inconsistent);
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /must match the versioned scoring result/);
});

test('optimistic assessment writes preserve newer answers and cannot resurrect deleted data', async () => {
  const databaseName = `decision-color-conflict-${Date.now()}-${Math.random()}`;
  const layer = await initializeDataLayer({ indexedDB, databaseName, legacyStorage: new MemoryStorage() });
  const initial = buildDecisionColorAssessment({
    id: 'shared-assessment',
    answers: {},
    currentQuestionIndex: 0,
    status: 'in_progress',
    createdAt: '2026-08-09T00:00:00.000Z',
    updatedAt: '2026-08-09T00:00:00.000Z',
    completedAt: null,
  });
  await layer.repositories.decisionColorAssessments.create(initial);

  const staleA = await layer.repositories.decisionColorAssessments.get(initial.id);
  const staleB = await layer.repositories.decisionColorAssessments.get(initial.id);
  const answerA = updateRecord(staleA, answersForColors(['coral']), '2026-08-09T00:01:00.000Z');
  assert.equal(await layer.repositories.decisionColorAssessments.updateIfUnchanged(answerA, staleA), true);

  const staleAnswerB = updateRecord(staleB, answersForColors(['coral', 'indigo']), '2026-08-09T00:02:00.000Z');
  assert.equal(await layer.repositories.decisionColorAssessments.updateIfUnchanged(staleAnswerB, staleB), false);
  const latest = await layer.repositories.decisionColorAssessments.get(initial.id);
  const mergedAnswerB = updateRecord(latest, { ...latest.answers, ...answersForColors(['coral', 'indigo']) }, '2026-08-09T00:03:00.000Z');
  assert.equal(await layer.repositories.decisionColorAssessments.updateIfUnchanged(mergedAnswerB, latest), true);
  assert.deepEqual({ ...(await layer.repositories.decisionColorAssessments.get(initial.id)).answers }, answersForColors(['coral', 'indigo']));

  const beforeDeletion = await layer.repositories.decisionColorAssessments.get(initial.id);
  const delayedUpdate = updateRecord(beforeDeletion, { ...beforeDeletion.answers, ...answersForColors(['coral', 'indigo', 'amber']) }, '2026-08-09T00:04:00.000Z');
  await layer.deleteAllLocalData();
  assert.equal(await layer.repositories.decisionColorAssessments.updateIfUnchanged(delayedUpdate, beforeDeletion), false);
  assert.equal(await layer.repositories.decisionColorAssessments.get(initial.id), null);

  layer.close();
  await deleteDatabase(databaseName);
});

test('recoverable assessment reads retain malformed raw records without blocking valid work', async () => {
  const databaseName = `decision-color-recovery-${Date.now()}-${Math.random()}`;
  const layer = await initializeDataLayer({ indexedDB, databaseName, legacyStorage: new MemoryStorage() });
  const valid = record({ id: 'readable-result', colors: Array(12).fill('sage') });
  const malformed = { id: 'malformed-result', schemaVersion: 2, answers: { q1: 'not-an-option' }, privateNote: 'preserve exactly' };
  await layer.repositories.decisionColorAssessments.create(valid);
  await rawPut(databaseName, 'decisionColorAssessments', malformed);

  await assert.rejects(() => layer.repositories.decisionColorAssessments.list());
  const recovered = await layer.repositories.decisionColorAssessments.listRecoverably();
  assert.deepEqual(recovered.records.map((candidate) => candidate.id), [valid.id]);
  assert.equal(recovered.invalidRecords.length, 1);
  assert.deepEqual(recovered.invalidRecords[0].raw, malformed);
  assert.ok(recovered.invalidRecords[0].errors.length > 0);

  const next = record({ id: 'new-readable-result', colors: Array(12).fill('amber') });
  await layer.repositories.decisionColorAssessments.create(next);
  const current = await layer.repositories.decisionColorAssessments.get(valid.id);
  const retimed = updateRecord(current, current.answers, '2026-08-09T00:05:00.000Z');
  assert.equal(await layer.repositories.decisionColorAssessments.updateIfUnchanged(retimed, current), true);
  assert.deepEqual((await layer.repositories.decisionColorAssessments.listRecoverably()).records.map((candidate) => candidate.id).sort(), [next.id, valid.id].sort());

  layer.close();
  await deleteDatabase(databaseName);
});
