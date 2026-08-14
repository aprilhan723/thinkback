import assert from 'node:assert/strict';
import test from 'node:test';

import {
  blindReviewReady,
  completeDecisionReview,
  decisionReviewPhase,
  revealDecisionReviewOutcome,
  saveBlindDecisionReview,
} from '../dist/index.js';

const timestamp = '2026-08-14T00:00:00.000Z';

function review() {
  return {
    id: 'review-1', schemaVersion: 2, snapshotId: 'snapshot-1', expectationResolutions: [],
    evidenceChanges: '', processReflection: '', outcomeRevealedAtOptional: null,
    outcomeCategoryOptional: null, outcomeNoteOptional: null, lessonOptional: null,
    completedAtOptional: null, createdAt: timestamp, updatedAt: timestamp,
  };
}

test('blind review must be preserved before outcome information can be revealed', () => {
  const initial = review();
  assert.equal(decisionReviewPhase(initial), 'blind');
  assert.equal(blindReviewReady(initial), false);
  assert.throws(() => revealDecisionReviewOutcome(initial, timestamp), /BLIND_PHASE_INCOMPLETE/);

  const blind = saveBlindDecisionReview(initial, {
    evidenceChanges: 'Renewal evidence became available, while margin evidence is still missing.',
    processReflection: 'I treated a customer anecdote as broader evidence than it was.',
  }, '2026-08-14T00:10:00.000Z');
  assert.equal(blindReviewReady(blind), true);
  assert.equal(blind.outcomeRevealedAtOptional, null);

  const revealed = revealDecisionReviewOutcome(blind, '2026-08-14T00:20:00.000Z');
  assert.equal(decisionReviewPhase(revealed), 'outcome');
  assert.equal(revealed.evidenceChanges, blind.evidenceChanges);
  assert.throws(() => saveBlindDecisionReview(revealed, {
    evidenceChanges: 'Rewritten after seeing the outcome.',
    processReflection: blind.processReflection,
  }, '2026-08-14T00:30:00.000Z'), /BLIND_PHASE_CLOSED/);
});

test('a completed review records a neutral outcome category and reusable lesson', () => {
  const blind = saveBlindDecisionReview(review(), {
    evidenceChanges: 'New evidence contradicted one assumption.',
    processReflection: 'I would define the disconfirming evidence earlier.',
  }, '2026-08-14T00:10:00.000Z');
  const revealed = revealDecisionReviewOutcome(blind, '2026-08-14T00:20:00.000Z');
  assert.throws(() => completeDecisionReview(revealed, {
    outcomeCategory: 'good_judgment', outcomeNote: 'The price rose.', lesson: 'Repeat it.',
  }, '2026-08-14T00:30:00.000Z'), /OUTCOME_CATEGORY_INVALID/);

  const completed = completeDecisionReview(revealed, {
    outcomeCategory: 'mixed',
    outcomeNote: 'One expectation was supported and another remained unresolved.',
    lesson: 'Separate renewal evidence from customer-growth evidence next time.',
  }, '2026-08-14T00:30:00.000Z');
  assert.equal(decisionReviewPhase(completed), 'complete');
  assert.equal(completed.outcomeCategoryOptional, 'mixed');
  assert.equal(completed.completedAtOptional, '2026-08-14T00:30:00.000Z');
  assert.throws(() => completeDecisionReview(completed, {
    outcomeCategory: 'mixed', outcomeNote: 'Rewrite.', lesson: 'Rewrite.',
  }, '2026-08-14T00:40:00.000Z'), /OUTCOME_PHASE_UNAVAILABLE/);
});
