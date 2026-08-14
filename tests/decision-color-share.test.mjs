import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DECISION_COLOR_QUESTIONS,
  buildDecisionColorAssessment,
  createDecisionColorShareCard,
  renderDecisionColorShareCardSvg,
  safeDecisionColorLandingReference,
  scoreDecisionColor,
  shareDecisionColorCardNatively,
  summarizeDecisionColorResult,
} from '../dist/index.js';
import { message } from '../src/content/en.js';

const colorNames = Object.freeze({
  coral: message('profile.color.coral.name'),
  indigo: message('profile.color.indigo.name'),
  amber: message('profile.color.amber.name'),
  sage: message('profile.color.sage.name'),
});

function answersForColors(colors) {
  return Object.fromEntries(DECISION_COLOR_QUESTIONS.slice(0, colors.length).map((question, index) => {
    const option = question.options.find((candidate) => candidate.color === colors[index]);
    assert.ok(option);
    return [question.id, option.id];
  }));
}

function shareContent(overrides = {}) {
  return {
    productName: 'Configurable Product',
    eyebrow: message('profile.share.card.eyebrow'),
    colorNames,
    tagline: 'A short, safe result tagline.',
    altText: 'An accessible four-color Decision Palette summary.',
    qualifier: message('profile.share.qualifier'),
    nativeTitle: 'Configurable Product Decision Palette',
    nativeText: 'My safe Decision Palette summary.',
    publicReference: 'https://example.test/app/#home',
    ...overrides,
  };
}

function completedRecord(colors) {
  return buildDecisionColorAssessment({
    id: 'private-assessment-id',
    answers: answersForColors(colors),
    currentQuestionIndex: 11,
    status: 'completed',
    createdAt: '2026-08-09T00:00:00.000Z',
    updatedAt: '2026-08-10T00:00:00.000Z',
    completedAt: '2026-08-10T00:00:00.000Z',
  });
}

test('every primary Decision Color produces a complete, text-described share model', () => {
  for (const color of ['coral', 'indigo', 'amber', 'sage']) {
    const score = scoreDecisionColor(answersForColors(Array(12).fill(color)));
    const card = createDecisionColorShareCard(score, shareContent({ tagline: message(`profile.color.${color}.tagline`) }));
    assert.equal(card.primaryColor, color);
    assert.equal(card.primaryName, colorNames[color]);
    assert.equal(card.secondaryColor, null);
    assert.equal(card.distribution.length, 4);
    assert.equal(card.distribution.find((item) => item.color === color).percentage, 100);
    assert.equal(typeof message(`profile.color.${color}.strength`), 'string');
    assert.equal(typeof message(`profile.color.${color}.blindSpot`), 'string');
    assert.equal(typeof message(`profile.color.${color}.question`), 'string');
  }
});

test('tie and one-point results retain their top two colors without ranking a tie', () => {
  const tie = scoreDecisionColor(answersForColors([...Array(6).fill('coral'), ...Array(6).fill('indigo')]));
  const tiedCard = createDecisionColorShareCard(tie, shareContent({ tagline: message('profile.share.blendedTagline') }));
  assert.equal(tie.resultKind, 'blended');
  assert.deepEqual([tiedCard.primaryColor, tiedCard.secondaryColor], ['coral', 'indigo']);

  const close = scoreDecisionColor(answersForColors([...Array(6).fill('amber'), ...Array(5).fill('sage'), 'coral']));
  const closeCard = createDecisionColorShareCard(close, shareContent({ tagline: message('profile.share.blendedTagline') }));
  assert.equal(close.resultKind, 'strongly_blended');
  assert.deepEqual([closeCard.primaryColor, closeCard.secondaryColor], ['amber', 'sage']);
});

test('a multi-way tie does not publish an arbitrary primary or secondary identity', () => {
  const score = scoreDecisionColor(answersForColors([
    'coral', 'indigo', 'amber', 'sage',
    'coral', 'indigo', 'amber', 'sage',
    'coral', 'indigo', 'amber', 'sage',
  ]));
  const card = createDecisionColorShareCard(score, shareContent({
    tagline: message('profile.share.multiwayTagline'),
    altText: message('profile.share.alt.multiway', {
      productName: 'Configurable Product', coral: '25', indigo: '25', amber: '25', sage: '25',
    }),
    nativeText: message('profile.share.native.text.multiway'),
  }));
  assert.deepEqual(score.leadingColors, ['coral', 'indigo', 'amber', 'sage']);
  assert.equal(card.primaryColor, null);
  assert.equal(card.primaryName, null);
  assert.equal(card.secondaryColor, null);
  assert.equal(card.secondaryName, null);
  const svg = renderDecisionColorShareCardSvg(card);
  assert.match(svg, /Multiple tendencies share the lead\./);
  assert.doesNotMatch(svg, /Coral Explorer \+ Indigo Investigator/);
});

test('share model and SVG allowlist excludes financial records and local identifiers', () => {
  const score = scoreDecisionColor(answersForColors([...Array(7).fill('indigo'), ...Array(3).fill('sage'), 'coral', 'amber']));
  const privateRecord = {
    company: 'Secret Company Name',
    ticker: 'SECR',
    decision: 'private act',
    evidence: 'private evidence',
    reviewHistory: 'private review',
    personalNotes: 'private note',
    id: '7a3ca82e-e988-4a47-a62f-85d914959234',
  };
  const card = createDecisionColorShareCard(score, { ...shareContent(), privateRecord });
  assert.deepEqual(Object.keys(card).sort(), [
    'altText', 'distribution', 'eyebrow', 'nativeText', 'nativeTitle', 'primaryColor', 'primaryName',
    'productName', 'publicReference', 'qualifier', 'secondaryColor', 'secondaryName', 'tagline',
  ].sort());
  const serialized = `${JSON.stringify(card)}\n${renderDecisionColorShareCardSvg(card)}`;
  for (const privateValue of Object.values(privateRecord)) assert.doesNotMatch(serialized, new RegExp(privateValue));
  assert.match(serialized, /Coral Explorer/);
  assert.match(serialized, /pattern-coral/);
  assert.doesNotMatch(serialized, /<image|https?:\/\/[^<]*\.(?:png|jpg|woff)/i);
});

test('public landing references are included only for a safe public HTTPS page', () => {
  assert.equal(safeDecisionColorLandingReference(null), null);
  assert.equal(safeDecisionColorLandingReference('http://127.0.0.1:8000/#home'), null);
  assert.equal(safeDecisionColorLandingReference('not a url'), null);
  assert.equal(safeDecisionColorLandingReference('https://example.test/app/?private=1#home'), null);
  assert.equal(safeDecisionColorLandingReference('https://user:secret@example.test/#home'), null);
  assert.equal(safeDecisionColorLandingReference('https://example.test/app/#home'), 'https://example.test/app/#home');
});

test('share-card SVG bounds unusually long configured text', () => {
  const score = scoreDecisionColor(answersForColors(Array(12).fill('coral')));
  const repeated = 'W'.repeat(400);
  const card = createDecisionColorShareCard(score, shareContent({
    productName: repeated,
    tagline: repeated,
    publicReference: `https://example.test/${'path-segment-'.repeat(40)}#home`,
  }));
  const svg = renderDecisionColorShareCardSvg(card);
  assert.match(svg, /…/);
  assert.doesNotMatch(svg, /W{100}/);
  assert.doesNotMatch(svg, /path-segment-(?:path-segment-){20}/);
  assert.match(svg, /style="font-size:[\d.]+px"/);
});

test('native sharing uses file and text paths, handles cancellation, and stays unsupported safely', async () => {
  const score = scoreDecisionColor(answersForColors([...Array(7).fill('sage'), ...Array(3).fill('amber'), 'coral', 'indigo']));
  const card = createDecisionColorShareCard(score, shareContent());
  const file = { name: 'decision-palette.svg' };
  let received = null;
  const fileResult = await shareDecisionColorCardNatively({
    canShare: (payload) => Array.isArray(payload.files),
    share: async (payload) => { received = payload; },
  }, card, file);
  assert.equal(fileResult, 'shared_file');
  assert.deepEqual(received.files, [file]);
  assert.doesNotMatch(JSON.stringify(received), /company|ticker|evidence|review|note|private-assessment-id/i);

  received = null;
  const textResult = await shareDecisionColorCardNatively({
    canShare: () => false,
    share: async (payload) => { received = payload; },
  }, card, file);
  assert.equal(textResult, 'shared_text');
  assert.equal('files' in received, false);

  assert.equal(await shareDecisionColorCardNatively({}, card, file), 'unsupported');
  assert.equal(await shareDecisionColorCardNatively({ share: async () => { throw { name: 'AbortError' }; } }, card, null), 'cancelled');
});

test('result summaries survive reload fields and reject missing or incomplete assessments', () => {
  const complete = completedRecord([...Array(7).fill('coral'), ...Array(3).fill('indigo'), 'amber', 'sage']);
  const summary = summarizeDecisionColorResult(complete);
  assert.equal(summary.assessmentDate, complete.completedAt);
  assert.equal(summary.assessmentVersion, complete.version);
  assert.equal(summary.score.isComplete, true);
  assert.throws(() => summarizeDecisionColorResult(null), /DECISION_COLOR_RESULT_MISSING/);

  const incomplete = buildDecisionColorAssessment({
    id: 'incomplete',
    answers: answersForColors(Array(11).fill('coral')),
    currentQuestionIndex: 11,
    status: 'in_progress',
    createdAt: '2026-08-09T00:00:00.000Z',
    updatedAt: '2026-08-09T00:00:00.000Z',
    completedAt: null,
  });
  assert.throws(() => summarizeDecisionColorResult(incomplete), /DECISION_COLOR_RESULT_INCOMPLETE/);
  assert.throws(() => createDecisionColorShareCard(scoreDecisionColor(incomplete.answers), shareContent()), /DECISION_COLOR_SHARE_RESULT_INCOMPLETE/);
});
