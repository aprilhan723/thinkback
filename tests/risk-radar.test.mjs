import assert from 'node:assert/strict';
import test from 'node:test';
import { indexedDB } from 'fake-indexeddb';

import {
  RISK_RADAR_ENGINE_VERSION,
  SCHEMA_VERSION,
  evaluateRiskRadar,
  initializeDataLayer,
  riskAssessmentFromResult,
  riskRadarInputFromDecision,
  riskRadarInputFromPractice,
  validateEntity,
} from '../dist/index.js';

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.get(key) ?? null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
}

const ASSESSED_AT = '2026-08-10T12:00:00.000Z';

function completeInput(overrides = {}) {
  const input = {
    sourceKind: 'starter',
    assessedAt: ASSESSED_AT,
    company: {
      whatItSells: 'Planning software.',
      whoPays: 'Operations teams.',
      howItMakesMoney: 'Annual subscriptions.',
    },
    evidence: [
      { sourceType: 'filing' },
      { sourceType: 'reputable_secondary' },
    ],
    decision: {
      discoveredAtOptional: '2026-08-01T12:00:00.000Z',
      whyNowTrigger: 'planned_review',
      whyNowExplanation: 'This is the date I planned to review it.',
      urgencyLevel: 2,
      mustHappen: 'Renewal must remain durable.',
      reviewDateOptional: '2026-10-01',
      expectationCheck: 'Compare the next retention disclosure.',
      biggestConcern: 'A bundled competitor could weaken renewal.',
      changeMindCondition: 'Two periods of materially lower renewal.',
      waitPassAlternativeReason: 'Wait for the next retention disclosure.',
      confidenceLevel: 2,
      moneyNeededBeforeReview: false,
      majorLossAffectsEssentials: false,
      timeHorizonAcknowledged: true,
    },
  };
  return {
    ...input,
    ...overrides,
    company: { ...input.company, ...(overrides.company ?? {}) },
    decision: { ...input.decision, ...(overrides.decision ?? {}) },
  };
}

function zones(input) {
  return evaluateRiskRadar(input).triggeredZones;
}

test('Risk Radar calculates the six transparent 0–3 area scores without displaying an overall score', () => {
  const result = evaluateRiskRadar(completeInput());
  assert.deepEqual(result.areaScores, {
    understanding: 3,
    evidence: 3,
    expectations: 3,
    countercase: 3,
    personal_fit: 3,
    decision_state: 3,
  });
  assert.deepEqual(result.areaStatuses, {
    understanding: 'clear',
    evidence: 'clear',
    expectations: 'clear',
    countercase: 'clear',
    personal_fit: 'clear',
    decision_state: 'clear',
  });
  assert.deepEqual(result.triggeredZones, []);
  assert.equal(result.topPriorityZoneOptional, null);
  assert.equal(result.recommendedReflectionQuestionKeyOptional, null);
  assert.equal('overallScore' in result, false);
});

const ruleCases = [
  {
    name: 'evidence_fog',
    trigger: completeInput({ evidence: [{ sourceType: 'social' }], decision: { confidenceLevel: 4 } }),
    nearMiss: completeInput({ evidence: [{ sourceType: 'social' }], decision: { confidenceLevel: 3 } }),
  },
  {
    name: 'fomo_heat',
    trigger: completeInput({ decision: { whyNowTrigger: 'price_move', discoveredAtOptional: '2026-08-10T00:00:00.000Z', urgencyLevel: 4 } }),
    nearMiss: completeInput({ decision: { whyNowTrigger: 'price_move', discoveredAtOptional: '2026-08-09T11:59:59.000Z', urgencyLevel: 4 } }),
  },
  {
    name: 'borrowed_conviction',
    trigger: completeInput({ company: { whatItSells: '' }, decision: { whyNowTrigger: 'recommendation' } }),
    nearMiss: completeInput({ decision: { whyNowTrigger: 'recommendation' } }),
  },
  {
    name: 'horizon_clash',
    trigger: completeInput({ decision: { moneyNeededBeforeReview: true } }),
    nearMiss: completeInput({ decision: { moneyNeededBeforeReview: false, majorLossAffectsEssentials: false } }),
  },
  {
    name: 'recovery_chase',
    trigger: completeInput({ decision: { whyNowTrigger: 'recover_loss' } }),
    nearMiss: completeInput({ decision: { whyNowTrigger: 'planned_review' } }),
  },
  {
    name: 'unknown_business_model',
    trigger: completeInput({ company: { whoPays: '' } }),
    nearMiss: completeInput(),
  },
  {
    name: 'missing_countercase',
    trigger: completeInput({ decision: { confidenceLevel: 3, biggestConcern: '', changeMindCondition: '' } }),
    nearMiss: completeInput({ decision: { confidenceLevel: 3, biggestConcern: 'A real concern.', changeMindCondition: '' } }),
  },
  {
    name: 'overconfidence_gap',
    trigger: completeInput({
      decision: {
        confidenceLevel: 4,
        mustHappen: '', reviewDateOptional: null, expectationCheck: '',
        moneyNeededBeforeReview: null, majorLossAffectsEssentials: null, timeHorizonAcknowledged: false,
      },
    }),
    nearMiss: completeInput({
      decision: { confidenceLevel: 3, mustHappen: '', reviewDateOptional: null, expectationCheck: '' },
    }),
  },
  {
    name: 'information_pileup',
    trigger: completeInput({
      evidence: Array.from({ length: 5 }, () => ({ sourceType: 'filing' })),
      decision: { mustHappen: '' },
    }),
    nearMiss: completeInput({
      evidence: Array.from({ length: 4 }, () => ({ sourceType: 'filing' })),
      decision: { mustHappen: '' },
    }),
  },
  {
    name: 'thesis_drift',
    trigger: completeInput({
      phase: 'review',
      snapshot: { id: 'snapshot-1', lockedAt: '2026-08-01T00:00:00.000Z', immutablePayload: {} },
      amendments: [{
        id: 'amendment-1', schemaVersion: SCHEMA_VERSION, snapshotId: 'snapshot-1', previousAmendmentIdOptional: null,
        reasonForChange: 'New evidence changed the core explanation.', changedFields: ['coreBelief'],
        amendmentPayload: { coreBelief: 'Changed' }, createdAt: '2026-08-02T00:00:00.000Z',
      }],
    }),
    nearMiss: completeInput({
      phase: 'review',
      snapshot: { id: 'snapshot-1', lockedAt: '2026-08-01T00:00:00.000Z', immutablePayload: {} },
      amendments: [{
        id: 'amendment-1', schemaVersion: SCHEMA_VERSION, snapshotId: 'snapshot-1', previousAmendmentIdOptional: null,
        reasonForChange: 'Formatting only.', changedFields: ['formatting'], amendmentPayload: {}, createdAt: '2026-08-02T00:00:00.000Z',
      }],
    }),
  },
];

for (const rule of ruleCases) {
  test(`${rule.name} triggers only when every required condition is present`, () => {
    assert.equal(zones(rule.trigger).includes(rule.name), true, `${rule.name} should trigger`);
    assert.equal(zones(rule.nearMiss).includes(rule.name), false, `${rule.name} should not trigger for its near miss`);
  });
}

test('Risk Radar uses the required pre-snapshot and review priority orders', () => {
  const pressured = completeInput({
    company: { whoPays: '', howItMakesMoney: '' },
    evidence: [{ sourceType: 'social' }],
    decision: {
      confidenceLevel: 5,
      moneyNeededBeforeReview: true,
      whyNowTrigger: 'recover_loss',
      mustHappen: '', reviewDateOptional: null, expectationCheck: '',
      biggestConcern: '', changeMindCondition: '', waitPassAlternativeReason: '',
    },
  });
  const beforeLock = evaluateRiskRadar(pressured);
  assert.equal(beforeLock.topPriorityZoneOptional, 'horizon_clash');
  assert.equal(beforeLock.zoneResults[0].reflectionQuestionKey, beforeLock.recommendedReflectionQuestionKeyOptional);

  const review = evaluateRiskRadar({
    ...pressured,
    phase: 'review',
    snapshot: { id: 'snapshot-1', lockedAt: '2026-08-01T00:00:00.000Z', immutablePayload: {} },
    amendments: [{
      id: 'amendment-1', schemaVersion: SCHEMA_VERSION, snapshotId: 'snapshot-1', previousAmendmentIdOptional: null,
      reasonForChange: 'The required condition changed.', changedFields: ['mustHappen'], amendmentPayload: { mustHappen: 'Changed' },
      createdAt: '2026-08-02T00:00:00.000Z',
    }],
  });
  assert.equal(review.topPriorityZoneOptional, 'thesis_drift');
  assert.equal(review.triggeredZones[1], 'horizon_clash');
});

test('Risk Radar is deterministic and Starter and Deep DecisionDraft adapters use the same engine', () => {
  const draft = {
    id: 'draft-adapter', schemaVersion: SCHEMA_VERSION, companyIdOptional: null, practiceCaseIdOptional: null,
    intent: 'consider', discoveredAtOptional: '2026-08-01T12:00:00.000Z', whyNowTrigger: 'planned_review',
    whyNowExplanation: 'This is the date I planned to review it.', urgencyLevel: 2,
    coreBelief: 'Customers value the product.', mustHappen: 'Retention must remain durable.',
    biggestConcern: 'A bundled competitor.', changeMindCondition: 'Two periods of lower retention.',
    reviewDateOptional: '2026-10-01', confidenceLevel: 2, evidenceIds: [], moneyNeededBeforeReview: false,
    majorLossAffectsEssentials: false, currentStep: 'risk-radar', createdAt: ASSESSED_AT, updatedAt: ASSESSED_AT,
  };
  const supplements = {
    expectationCheck: 'Compare the next retention disclosure.',
    waitPassAlternativeReason: 'Wait for the next disclosure.',
    timeHorizonAcknowledged: true,
  };
  const starter = riskRadarInputFromDecision(draft, null, [], ASSESSED_AT, 'starter', supplements);
  const first = evaluateRiskRadar(starter);
  const second = evaluateRiskRadar(structuredClone(starter));
  const deep = evaluateRiskRadar(riskRadarInputFromDecision(draft, null, [], ASSESSED_AT, 'deep', supplements));
  assert.deepEqual(first, second);
  assert.deepEqual(first, deep);
  assert.equal(first.engineVersion, RISK_RADAR_ENGINE_VERSION);
});

test('legacy migration placeholders are not treated as user-selected Decision State signals', () => {
  const legacyDraft = {
    id: 'legacy-draft', schemaVersion: SCHEMA_VERSION, companyIdOptional: null, practiceCaseIdOptional: null,
    intent: 'consider', discoveredAtOptional: ASSESSED_AT, whyNowTrigger: 'other', whyNowExplanation: '', urgencyLevel: null,
    coreBelief: 'A preserved legacy belief.', mustHappen: '', biggestConcern: '', changeMindCondition: '',
    reviewDateOptional: null, confidenceLevel: null, evidenceIds: [], moneyNeededBeforeReview: null,
    majorLossAffectsEssentials: null, currentStep: 'legacy_import', createdAt: ASSESSED_AT, updatedAt: ASSESSED_AT,
  };
  const input = riskRadarInputFromDecision(legacyDraft, null, [], ASSESSED_AT, 'starter');
  assert.equal(input.decision.whyNowTrigger, null);
  assert.equal(input.decision.discoveredAtOptional, null);
  assert.equal(evaluateRiskRadar(input).areaScores.decision_state, 0);
});

test('Practice adapter uses only submitted answers and handles partial optional data', () => {
  const progress = {
    id: 'progress-1', schemaVersion: SCHEMA_VERSION, practiceCaseId: 'mellow-cup-v1',
    answers: {
      understanding: 'It earns subscription and shop revenue.',
      customer: 'Members and shop visitors pay.',
      expectation: 'Retention must remain durable.',
      countercase: 'Usage could continue falling.',
      evidence: 'The member-visit source matters most.',
      review: 'Check retention next.',
    },
    completedSteps: ['understanding', 'customer', 'expectation', 'countercase', 'evidence'],
    completedAtOptional: null, createdAt: ASSESSED_AT, updatedAt: ASSESSED_AT,
  };
  const result = evaluateRiskRadar(riskRadarInputFromPractice(progress, ASSESSED_AT));
  assert.equal(result.areaScores.understanding, 2);
  assert.equal(result.areaScores.evidence, 1);
  assert.equal(result.areaScores.expectations, 1);
  assert.equal(result.areaScores.countercase, 1);
  assert.equal(result.areaScores.personal_fit, 0);
  assert.equal(result.areaScores.decision_state, 0);
});

test('Missing optional fields and explicit unknown language remain valid inspectable states', () => {
  const minimal = evaluateRiskRadar({ sourceKind: 'starter', assessedAt: ASSESSED_AT });
  assert.deepEqual(minimal.areaScores, {
    understanding: 0, evidence: 0, expectations: 0, countercase: 0, personal_fit: 0, decision_state: 0,
  });
  assert.equal(minimal.triggeredZones.includes('unknown_business_model'), true);

  const unknown = evaluateRiskRadar(completeInput({ company: { howItMakesMoney: 'I do not know yet' } }));
  assert.equal(unknown.areaScores.understanding, 2);
  assert.equal(unknown.triggeredZones.includes('unknown_business_model'), true);

  for (const response of ['I do not know', "I don't know.", 'I do not know yet!', 'I don’t know yet']) {
    const explicitUnknown = evaluateRiskRadar({
      sourceKind: 'starter', assessedAt: ASSESSED_AT,
      company: { whatItSells: response, whoPays: response, howItMakesMoney: response },
      decision: {
        mustHappen: response, expectationCheck: response, biggestConcern: response,
        changeMindCondition: response, waitPassAlternativeReason: response, whyNowExplanation: response,
      },
    });
    assert.equal(explicitUnknown.areaScores.understanding, 0, response);
    assert.equal(explicitUnknown.areaScores.expectations, 0, response);
    assert.equal(explicitUnknown.areaScores.countercase, 0, response);
    assert.equal(explicitUnknown.areaScores.decision_state, 0, response);
    assert.equal(explicitUnknown.triggeredZones.includes('unknown_business_model'), true, response);
  }
});

test('Transparent output contains process reasons, not investment actions or safety claims', () => {
  const result = evaluateRiskRadar(ruleCases.find((item) => item.name === 'fomo_heat').trigger);
  assert.equal(result.zoneResults[0].reasons.length > 0, true);
  const values = [
    ...result.triggeredZones,
    ...result.zoneResults.flatMap((item) => [item.reflectionQuestionKey, ...item.reasons.flatMap((reason) => [reason.code, reason.messageKey])]),
  ].join(' ');
  assert.doesNotMatch(values, /\b(?:buy|sell|hold|safe|unsafe|price target|expected return)\b/i);
});

test('Risk assessment persistence retains the exact engine version and 0–3 area scores', async () => {
  const databaseName = `risk-radar-${Date.now()}-${Math.random()}`;
  const layer = await initializeDataLayer({ indexedDB, databaseName, legacyStorage: new MemoryStorage() });
  const draft = {
    id: 'draft-1', schemaVersion: SCHEMA_VERSION, companyIdOptional: null, practiceCaseIdOptional: null,
    intent: 'consider', discoveredAtOptional: null, whyNowTrigger: 'planned_review', whyNowExplanation: 'A planned review.',
    urgencyLevel: 2, coreBelief: 'Customers value the product.', mustHappen: 'Retention remains durable.',
    biggestConcern: 'Competition.', changeMindCondition: 'Retention falls.', reviewDateOptional: '2026-10-01',
    confidenceLevel: 2, evidenceIds: [], moneyNeededBeforeReview: false, majorLossAffectsEssentials: false,
    currentStep: 'risk-radar', createdAt: ASSESSED_AT, updatedAt: ASSESSED_AT,
  };
  await layer.repositories.decisionDrafts.create(draft);
  const result = evaluateRiskRadar(completeInput());
  const assessment = riskAssessmentFromResult('assessment-1', result, {
    draftIdOptional: draft.id, snapshotIdOptional: null, createdAt: ASSESSED_AT,
  });
  assert.equal(validateEntity('riskAssessments', assessment).ok, true);
  assert.equal(validateEntity('riskAssessments', {
    ...assessment,
    areaScores: { ...assessment.areaScores, understanding: 1.5 },
  }).ok, false);
  assert.equal(validateEntity('riskAssessments', {
    ...assessment,
    triggeredZones: ['evidence_fog'],
    topPriorityZoneOptional: null,
  }).ok, false);
  assert.equal(validateEntity('riskAssessments', {
    ...assessment,
    areaScores: { ...assessment.areaScores, understanding: 0 },
  }).ok, false, 'A current-engine status must agree with its score and triggered zones');
  const pressuredResult = evaluateRiskRadar(ruleCases.find((item) => item.name === 'fomo_heat').trigger);
  const pressuredAssessment = riskAssessmentFromResult('assessment-pressured', pressuredResult, {
    draftIdOptional: draft.id, snapshotIdOptional: null, createdAt: ASSESSED_AT,
  });
  assert.equal(validateEntity('riskAssessments', pressuredAssessment).ok, true, 'Engine-derived exposed statuses must remain valid');
  await layer.repositories.riskAssessments.create(assessment);
  const restored = await layer.repositories.riskAssessments.get(assessment.id);
  assert.equal(restored.engineVersion, RISK_RADAR_ENGINE_VERSION);
  assert.deepEqual(restored.areaScores, result.areaScores);
  assert.throws(() => riskAssessmentFromResult('assessment-2', result, {
    draftIdOptional: null, snapshotIdOptional: null, createdAt: ASSESSED_AT,
  }), /RISK_ASSESSMENT_REFERENCE_REQUIRED/);
  layer.close();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(databaseName);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
});
