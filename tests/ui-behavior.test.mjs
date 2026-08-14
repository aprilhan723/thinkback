import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DECISION_STATES,
  createReviewDraftStore,
  decisionQuestionDestination,
  dueDecisionSnapshots,
  fieldIndexesBelowLength,
  firstDueReceiptKey,
  isFormControlMeaningful,
  isReceiptDue,
  nextTabIndex,
  reviewOutcomeFor,
  reviewOutcomeUpdate,
  updateReceiptByKey,
} from '../src/ui-logic.js';
import { routeQueryParam } from '../src/ui-routing.js';

test('guided practice links resolve only their explicit local route parameters', () => {
  const hash = '#practice?case=mellow-cup-v1&walkthrough=1';
  assert.equal(routeQueryParam(hash, 'case'), 'mellow-cup-v1');
  assert.equal(routeQueryParam(hash, 'walkthrough'), '1');
  assert.equal(routeQueryParam('#practice', 'case'), null);
});

test('due-review selection points to a due record and ignores completed reviews', () => {
  const receipts = [
    { id: 'newer-not-due', reviewDate: '2026-08-12', reflection: '' },
    { id: 'due', reviewDate: '2026-08-08', reflection: '' },
    { id: 'reviewed', reviewDate: '2026-08-07', reflection: 'Already reflected' },
  ];
  assert.equal(isReceiptDue(receipts[0], '2026-08-09'), false);
  assert.equal(isReceiptDue(receipts[1], '2026-08-09'), true);
  assert.equal(isReceiptDue(receipts[2], '2026-08-09'), false);
  assert.equal(firstDueReceiptKey(receipts, '2026-08-09'), 'due');
});

test('versioned due reviews use stored snapshots immediately and the latest review state', () => {
  const snapshots = [
    { id: 'due', immutablePayload: { reviewDateOptional: '2026-08-08' } },
    { id: 'later', immutablePayload: { reviewDateOptional: '2026-08-12' } },
    { id: 'complete', immutablePayload: { reviewDateOptional: '2026-08-07' } },
  ];
  const reviews = [
    { snapshotId: 'complete', updatedAt: '2026-08-08T00:00:00.000Z', completedAtOptional: null },
    { snapshotId: 'complete', updatedAt: '2026-08-09T00:00:00.000Z', completedAtOptional: '2026-08-09T00:00:00.000Z' },
  ];
  assert.deepEqual(dueDecisionSnapshots(snapshots, reviews, '2026-08-09').map((snapshot) => snapshot.id), ['due']);
});

test('Risk Radar top questions route or focus the field that can answer them', () => {
  assert.deepEqual(decisionQuestionDestination('unknown_business_model', { companyIdOptional: 'company-1' }), { route: 'companies', recordId: 'company-1' });
  assert.deepEqual(decisionQuestionDestination('unknown_business_model', { practiceCaseIdOptional: 'case-1' }), { route: 'practice', recordId: 'case-1' });
  assert.deepEqual(decisionQuestionDestination('evidence_fog', {}), { focusId: 'decisionEvidenceTitle' });
  assert.deepEqual(decisionQuestionDestination('horizon_clash', {}), { focusId: 'decisionMoneyFitOptions' });
  assert.deepEqual(decisionQuestionDestination('missing_countercase', {}), { focusId: 'decisionBiggestConcern' });
  assert.deepEqual(decisionQuestionDestination(null, {}), { focusId: 'decisionDraftTitle' });
});

test('review drafts survive rerenders and a new outcome never overwrites legacy outcome metadata', () => {
  const drafts = createReviewDraftStore();
  const legacyReceipt = { outcome: 'Poor judgment · lucky result', reflection: '' };
  drafts.write('receipt-1', 'Unsaved reflection');
  assert.equal(drafts.read('receipt-1', legacyReceipt.reflection), 'Unsaved reflection');

  const updated = { ...legacyReceipt, ...reviewOutcomeUpdate('challenged') };
  assert.equal(updated.outcome, legacyReceipt.outcome);
  assert.equal(updated.reviewOutcome, 'challenged');
  assert.equal(reviewOutcomeFor(updated), 'challenged');
  assert.equal(drafts.read('receipt-1', updated.reflection), 'Unsaved reflection');
  drafts.clear('receipt-1');
  assert.equal(drafts.read('receipt-1', 'Saved reflection'), 'Saved reflection');

  const records = ['preserved malformed value', legacyReceipt];
  const updatedRecords = updateReceiptByKey(records, 'legacy-0', reviewOutcomeUpdate('supported'));
  assert.equal(updatedRecords[0], records[0]);
  assert.equal(updatedRecords[1].outcome, legacyReceipt.outcome);
  assert.equal(updatedRecords[1].reviewOutcome, 'supported');
});

test('decision states, answer validation, reset detection, and tab movement use stable behavior', () => {
  assert.deepEqual([...DECISION_STATES], ['undecided', 'wait', 'pass', 'act']);
  assert.deepEqual(fieldIndexesBelowLength(['long enough answer', 'short', 'I do not know yet'], 12), [1]);
  assert.equal(isFormControlMeaningful({ type: 'range', value: '80', defaultValue: '50' }), true);
  assert.equal(isFormControlMeaningful({ type: 'radio', checked: false, defaultChecked: true }), true);
  assert.equal(isFormControlMeaningful({ type: 'text', value: '', defaultValue: '' }), false);
  assert.equal(nextTabIndex(0, 'ArrowRight', 2), 1);
  assert.equal(nextTabIndex(0, 'ArrowLeft', 2), 1);
  assert.equal(nextTabIndex(1, 'Home', 2), 0);
  assert.equal(nextTabIndex(0, 'End', 2), 1);
});
