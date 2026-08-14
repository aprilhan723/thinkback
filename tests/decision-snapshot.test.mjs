import assert from 'node:assert/strict';
import test from 'node:test';
import { indexedDB } from 'fake-indexeddb';
import {
  SCHEMA_VERSION,
  Sha256Hasher,
  archiveDraftForSnapshot,
  createDecisionAmendment,
  createDecisionDraft,
  createDecisionSnapshot,
  createSingleDecisionSnapshotExport,
  decisionAmendmentEffectiveValues,
  decisionAmendmentComparisons,
  decisionDraftHasUnpersistedChanges,
  decisionDraftLockIssues,
  decisionEvidenceMatchesDraft,
  evaluateRiskRadar,
  initializeDataLayer,
  personalFitBoolean,
  recoverDecisionDraft,
  riskAssessmentFromResult,
} from '../dist/index.js';

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.get(key) ?? null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
}

let counter = 0;
async function layerFor(label) {
  counter += 1;
  const databaseName = `decision-snapshot-${label}-${counter}`;
  const layer = await initializeDataLayer({ indexedDB, databaseName, legacyStorage: new MemoryStorage() });
  return { layer, databaseName };
}

async function cleanup(layer, databaseName) {
  layer.close();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(databaseName);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function completedDraft(id = 'draft-1', intent = 'consider') {
  const created = createDecisionDraft(id, { companyIdOptional: 'company-1', practiceCaseIdOptional: null }, '2026-08-10T00:00:00.000Z');
  return {
    ...created,
    intent,
    whyNowTrigger: 'planned_review',
    whyNowExplanation: 'This is the planned date to revisit the company.',
    urgencyLevel: 2,
    coreBelief: 'Customers keep paying because the workflow saves time.',
    mustHappen: 'Retention must remain stable through the next report.',
    biggestConcern: 'A simpler competitor could reduce retention.',
    changeMindCondition: 'Two reports with meaningfully lower retention.',
    reviewDateOptional: '2026-10-01',
    confidenceLevel: 3,
    evidenceIds: ['evidence-1'],
    moneyNeededBeforeReviewAnswer: 'no',
    majorLossAffectsEssentialsAnswer: 'not_applicable',
    moneyNeededBeforeReview: personalFitBoolean('no'),
    majorLossAffectsEssentials: personalFitBoolean('not_applicable'),
    openQuestionAcknowledged: true,
  };
}

async function seedSubject(layer) {
  await layer.repositories.companies.create({
    id: 'company-1', schemaVersion: SCHEMA_VERSION, name: 'Example Company', tickerOptional: null,
    notesOptional: null, createdAt: '2026-08-10T00:00:00.000Z', updatedAt: '2026-08-10T00:00:00.000Z', archivedAtOptional: null,
  });
  await layer.repositories.evidence.create({
    id: 'evidence-1', schemaVersion: SCHEMA_VERSION, companyIdOptional: 'company-1', title: 'Company filing',
    sourceType: 'filing', sourceUrlOptional: null, publishedAtOptional: null, locatorOptional: null,
    note: 'Retention evidence', createdAt: '2026-08-10T00:00:00.000Z',
  });
}

function radarFor(draft) {
  return evaluateRiskRadar({
    sourceKind: 'starter', assessedAt: '2026-08-10T00:00:00.000Z',
    company: { whatItSells: 'Workflow software', whoPays: 'Business customers', howItMakesMoney: 'Subscriptions' },
    evidence: [{ sourceType: 'filing' }], decision: draft,
  });
}

async function snapshotFor(draft, id = 'snapshot-1') {
  return createDecisionSnapshot(draft, 'en-US', {
    idGenerator: { next: () => id },
    clock: { now: () => '2026-08-10T01:00:00.000Z' },
    hasher: new Sha256Hasher(),
  });
}

test('incomplete Decision drafts remain valid and list every missing lock field', () => {
  const draft = createDecisionDraft('draft-empty', { companyIdOptional: null, practiceCaseIdOptional: 'practice-riverbend-v1' }, '2026-08-10T00:00:00.000Z');
  const issues = decisionDraftLockIssues(draft);
  assert.ok(issues.length > 0);
  assert.ok(issues.some((issue) => issue.field === 'intent'));
  assert.ok(issues.some((issue) => issue.field === 'evidenceIds'));
  assert.equal(draft.currentStep, 'draft');
});

test('atomic lock preserves a hashed Snapshot, its Risk Radar, and archives only after success', async () => {
  const { layer, databaseName } = await layerFor('success');
  await seedSubject(layer);
  const draft = completedDraft();
  await layer.repositories.decisionDrafts.create(draft);
  const snapshot = await snapshotFor(draft);
  const risk = riskAssessmentFromResult('risk-1', radarFor(draft), { draftIdOptional: null, snapshotIdOptional: snapshot.id, createdAt: snapshot.lockedAt });
  const archived = archiveDraftForSnapshot(draft, snapshot.id, snapshot.lockedAt);
  assert.equal(await layer.repositories.decisionDrafts.lockIfUnchanged(draft, archived, snapshot, risk), true);
  assert.equal((await layer.repositories.decisionDrafts.get(draft.id)).currentStep, `locked:${snapshot.id}`);
  assert.equal((await layer.repositories.riskAssessments.get(risk.id)).snapshotIdOptional, snapshot.id);
  const stored = await layer.repositories.decisionSnapshots.get(snapshot.id);
  assert.equal(stored.contentHash, await new Sha256Hasher().hash(stored.immutablePayload));
  assert.throws(() => { stored.immutablePayload.coreBelief = 'Rewritten'; }, TypeError);
  await cleanup(layer, databaseName);
});

test('a failed lock transaction retains the editable draft and creates no partial Snapshot', async () => {
  const { layer, databaseName } = await layerFor('failure');
  await seedSubject(layer);
  const draft = completedDraft();
  await layer.repositories.decisionDrafts.create(draft);
  const radar = radarFor(draft);
  await layer.repositories.riskAssessments.create(riskAssessmentFromResult('duplicate-risk', radar, { draftIdOptional: draft.id, snapshotIdOptional: null, createdAt: draft.createdAt }));
  const snapshot = await snapshotFor(draft);
  const duplicateRisk = riskAssessmentFromResult('duplicate-risk', radar, { draftIdOptional: null, snapshotIdOptional: snapshot.id, createdAt: snapshot.lockedAt });
  await assert.rejects(layer.repositories.decisionDrafts.lockIfUnchanged(draft, archiveDraftForSnapshot(draft, snapshot.id, snapshot.lockedAt), snapshot, duplicateRisk));
  assert.equal((await layer.repositories.decisionDrafts.get(draft.id)).currentStep, 'draft');
  assert.equal(await layer.repositories.decisionSnapshots.get(snapshot.id), null);
  assert.equal((await layer.repositories.riskAssessments.get('duplicate-risk')).draftIdOptional, draft.id);
  await cleanup(layer, databaseName);
});

test('stale lock attempts return false without consuming the newer draft', async () => {
  const { layer, databaseName } = await layerFor('stale');
  await seedSubject(layer);
  const draft = completedDraft();
  await layer.repositories.decisionDrafts.create(draft);
  const newer = { ...draft, coreBelief: 'A newer tab changed this wording.', updatedAt: '2026-08-10T00:30:00.000Z' };
  assert.equal(await layer.repositories.decisionDrafts.updateIfUnchanged(newer, draft), true);
  const snapshot = await snapshotFor(draft);
  const risk = riskAssessmentFromResult('risk-stale', radarFor(draft), { draftIdOptional: null, snapshotIdOptional: snapshot.id, createdAt: snapshot.lockedAt });
  assert.equal(await layer.repositories.decisionDrafts.lockIfUnchanged(draft, archiveDraftForSnapshot(draft, snapshot.id, snapshot.lockedAt), snapshot, risk), false);
  assert.equal((await layer.repositories.decisionDrafts.get(draft.id)).coreBelief, newer.coreBelief);
  assert.equal(await layer.repositories.decisionSnapshots.get(snapshot.id), null);
  await cleanup(layer, databaseName);
});

test('append-only updates show before and after while the original Snapshot stays unchanged', async () => {
  const draft = completedDraft();
  const snapshot = await snapshotFor(draft);
  const amendment = createDecisionAmendment(snapshot, [], {
    reasonForChange: 'A new filing changed the evidence.',
    changes: { coreBelief: 'Customers still value the workflow, but retention is less certain.' },
  }, { idGenerator: { next: () => 'amendment-1' }, clock: { now: () => '2026-08-11T00:00:00.000Z' } });
  const comparison = decisionAmendmentComparisons(snapshot, [amendment])[0];
  assert.equal(comparison.changes[0].before, draft.coreBelief);
  assert.equal(comparison.changes[0].after, amendment.amendmentPayload.coreBelief);
  assert.equal(snapshot.immutablePayload.coreBelief, draft.coreBelief);
});

test('append-only updates can record intention, confidence, and evidence without changing the original', async () => {
  const draft = completedDraft();
  const snapshot = await snapshotFor(draft);
  const amendment = createDecisionAmendment(snapshot, [], {
    reasonForChange: 'New evidence changed the current view.',
    changes: { intent: 'wait', confidenceLevel: 2, evidenceIds: ['evidence-1', 'evidence-2'] },
  }, { idGenerator: { next: () => 'amendment-typed' }, clock: { now: () => '2026-08-11T00:00:00.000Z' } });
  const effective = decisionAmendmentEffectiveValues(snapshot, [amendment]);
  assert.equal(effective.intent, 'wait');
  assert.equal(effective.confidenceLevel, 2);
  assert.deepEqual(effective.evidenceIds, ['evidence-1', 'evidence-2']);
  assert.equal(snapshot.immutablePayload.intent, 'consider');
  assert.equal(snapshot.immutablePayload.confidenceLevel, 3);
  assert.deepEqual(snapshot.immutablePayload.evidenceIds, ['evidence-1']);
});

test('Decision draft recovery combines local wording with unrelated newer-tab fields', () => {
  const expected = completedDraft('draft-recovery');
  const local = { ...expected, coreBelief: 'Local unsaved wording.', updatedAt: '2026-08-10T00:10:00.000Z' };
  const stored = { ...expected, biggestConcern: 'A newer tab changed this concern.', updatedAt: '2026-08-10T00:20:00.000Z' };
  assert.equal(decisionDraftHasUnpersistedChanges(local, expected), true);
  const recovered = recoverDecisionDraft(local, expected, stored, '2026-08-10T00:30:00.000Z');
  assert.equal(recovered.coreBelief, local.coreBelief);
  assert.equal(recovered.biggestConcern, stored.biggestConcern);
  assert.equal(decisionDraftHasUnpersistedChanges(recovered, stored), true);
  assert.throws(() => recoverDecisionDraft(local, expected, { ...stored, currentStep: 'locked:snapshot-1' }, '2026-08-10T00:30:00.000Z'));
});

test('Practice evidence is scoped to one case and cross-case atomic links are rejected', async () => {
  const draft = createDecisionDraft('practice-draft', { companyIdOptional: null, practiceCaseIdOptional: 'mellow-cup-v1' }, '2026-08-10T00:00:00.000Z');
  const sameCase = { id: 'practice-evidence', schemaVersion: SCHEMA_VERSION, companyIdOptional: null, practiceCaseIdOptional: 'mellow-cup-v1', title: 'Practice observation', sourceType: 'personal_note', sourceUrlOptional: null, publishedAtOptional: null, locatorOptional: null, note: 'Case-specific note.', createdAt: draft.createdAt };
  const otherCase = { ...sameCase, id: 'other-evidence', practiceCaseIdOptional: 'luma-grid-v1' };
  assert.equal(decisionEvidenceMatchesDraft(sameCase, draft), true);
  assert.equal(decisionEvidenceMatchesDraft(otherCase, draft), false);
  const { layer, databaseName } = await layerFor('practice-evidence-scope');
  await layer.repositories.decisionDrafts.create(draft);
  await assert.rejects(layer.repositories.decisionDrafts.addEvidenceIfUnchanged(otherCase, { ...draft, evidenceIds: [otherCase.id] }, draft));
  assert.equal(await layer.repositories.evidence.get(otherCase.id), null);
  await layer.repositories.evidence.create(otherCase);
  await assert.rejects(layer.repositories.decisionDrafts.updateIfUnchanged({ ...draft, evidenceIds: [otherCase.id] }, draft));
  assert.deepEqual((await layer.repositories.decisionDrafts.get(draft.id)).evidenceIds, []);
  await layer.repositories.evidence.delete(otherCase.id);
  assert.equal(await layer.repositories.decisionDrafts.addEvidenceIfUnchanged(sameCase, { ...draft, evidenceIds: [sameCase.id] }, draft), true);
  assert.equal((await layer.repositories.evidence.get(sameCase.id)).practiceCaseIdOptional, 'mellow-cup-v1');
  await cleanup(layer, databaseName);
});

test('Decision review creation is atomic and stale review saves cannot overwrite newer wording', async () => {
  const { layer, databaseName } = await layerFor('review-concurrency');
  await seedSubject(layer);
  const draft = completedDraft('draft-review');
  await layer.repositories.decisionDrafts.create(draft);
  const snapshot = await snapshotFor(draft, 'snapshot-review');
  const risk = riskAssessmentFromResult('risk-review', radarFor(draft), { draftIdOptional: null, snapshotIdOptional: snapshot.id, createdAt: snapshot.lockedAt });
  assert.equal(await layer.repositories.decisionDrafts.lockIfUnchanged(draft, archiveDraftForSnapshot(draft, snapshot.id, snapshot.lockedAt), snapshot, risk), true);
  const review = (id) => ({ id, schemaVersion: SCHEMA_VERSION, snapshotId: snapshot.id, expectationResolutions: [], evidenceChanges: '', processReflection: '', outcomeRevealedAtOptional: null, outcomeCategoryOptional: null, outcomeNoteOptional: null, lessonOptional: null, completedAtOptional: null, createdAt: '2026-08-10T02:00:00.000Z', updatedAt: '2026-08-10T02:00:00.000Z' });
  const [first, second] = await Promise.all([
    layer.repositories.decisionReviews.getOrCreate(review('review-a')),
    layer.repositories.decisionReviews.getOrCreate(review('review-b')),
  ]);
  assert.equal(first.id, second.id);
  assert.equal((await layer.repositories.decisionReviews.findByIndex('snapshotId', snapshot.id)).length, 1);
  const base = await layer.repositories.decisionReviews.get(first.id);
  const newer = { ...base, evidenceChanges: 'Newer wording.', updatedAt: '2026-08-10T02:10:00.000Z' };
  const stale = { ...base, processReflection: 'Stale-tab wording.', updatedAt: '2026-08-10T02:11:00.000Z' };
  assert.equal(await layer.repositories.decisionReviews.updateIfUnchanged(newer, base), true);
  assert.equal(await layer.repositories.decisionReviews.updateIfUnchanged(stale, base), false);
  assert.equal((await layer.repositories.decisionReviews.get(first.id)).evidenceChanges, 'Newer wording.');
  await cleanup(layer, databaseName);
});

test('Wait and Pass are first-class Snapshot intentions and single-record export is scoped', async () => {
  for (const intent of ['wait', 'pass']) {
    const draft = completedDraft(`draft-${intent}`, intent);
    const snapshot = await snapshotFor(draft, `snapshot-${intent}`);
    assert.equal(snapshot.immutablePayload.intent, intent);
    const risk = riskAssessmentFromResult(`risk-${intent}`, radarFor(draft), { draftIdOptional: null, snapshotIdOptional: snapshot.id, createdAt: snapshot.lockedAt });
    const exported = createSingleDecisionSnapshotExport(snapshot, risk, [], [{
      id: 'evidence-1', schemaVersion: SCHEMA_VERSION, companyIdOptional: 'company-1', title: 'Company filing',
      sourceType: 'filing', sourceUrlOptional: null, publishedAtOptional: null, locatorOptional: null,
      note: 'Retention evidence', createdAt: '2026-08-10T00:00:00.000Z',
    }], '2026-08-12T00:00:00.000Z');
    assert.equal(exported.snapshot.id, snapshot.id);
    assert.equal(exported.evidence.length, 1);
    assert.deepEqual(Object.keys(exported).sort(), ['amendments', 'evidence', 'exportedAt', 'format', 'riskAssessment', 'snapshot']);
  }
});

test('Decision Snapshot implementation has no request primitive', async () => {
  const source = await import('node:fs/promises').then(({ readFile }) => readFile(new URL('../src/decision-snapshot.ts', import.meta.url), 'utf8'));
  assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/);
});
