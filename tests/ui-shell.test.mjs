import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { productConfig } from '../src/config/product.js';
import { applicationNavigation, message, messages } from '../src/content/en.js';
import { APP_ROUTES, PUBLIC_ROUTES, decisionSubview, isApplicationRoute, normalizeRoute } from '../src/ui-routing.js';

const root = new URL('../', import.meta.url);
const html = await readFile(new URL('index.html', root), 'utf8');
const css = await readFile(new URL('styles.css', root), 'utf8');
const script = await readFile(new URL('script.js', root), 'utf8');
const shareSource = await readFile(new URL('src/decision-color-share.ts', root), 'utf8');
const practiceSource = await readFile(new URL('src/practice.ts', root), 'utf8');
const practiceContentSource = await readFile(new URL('src/practice-content.ts', root), 'utf8');
const riskRadarSource = await readFile(new URL('src/risk-radar.ts', root), 'utf8');
const privacyBoundary = await readFile(new URL('docs/PRIVACY_BOUNDARY.md', root), 'utf8');

test('every static catalog reference resolves before startup wiring runs', () => {
  const attributes = ['data-i18n', 'data-i18n-placeholder', 'data-i18n-aria-label'];
  for (const attribute of attributes) {
    for (const match of html.matchAll(new RegExp(`${attribute}="([^"]+)"`, 'g'))) {
      assert.doesNotThrow(() => message(match[1]), `Missing catalog key ${match[1]} referenced by ${attribute}`);
    }
  }
});

test('landing-page content and hierarchy use the canonical English catalog', () => {
  assert.equal(message('landing.eyebrow'), 'A private decision-learning tool');
  assert.equal(message('landing.heading'), 'Know how you decide before you decide what to buy.');
  assert.equal(message('landing.body'), 'Spot your decision habits, map what you have not checked, and preserve your reasoning before the outcome changes the story.');
  assert.equal(message('landing.primary'), 'Discover my Decision Color');
  assert.equal(message('landing.secondary'), 'Try the 5-minute fictional walkthrough');
  assert.equal(message('landing.trust'), 'Private by default. Stored in this browser. No account required.');
  for (const key of ['landing.heading', 'landing.feature.color.heading', 'landing.feature.radar.heading', 'landing.feature.snapshot.heading', 'landing.feature.review.heading', 'landing.privacy.heading', 'landing.final.cta', 'disclaimer.full']) {
    assert.match(html, new RegExp(`data-i18n="${key.replaceAll('.', '\\.') }"`));
  }
});

test('application shell exposes every canonical route through the unchanged hash router', () => {
  assert.deepEqual(PUBLIC_ROUTES, ['home', 'privacy', 'how-it-works']);
  assert.deepEqual(APP_ROUTES, ['today', 'practice', 'companies', 'decisions', 'learn', 'profile', 'settings']);
  assert.deepEqual(applicationNavigation.map((item) => item.route), APP_ROUTES);
  for (const route of [...PUBLIC_ROUTES, ...APP_ROUTES]) {
    assert.equal(normalizeRoute(`#${route}`), route);
    assert.match(html, new RegExp(`data-route="${route}"`));
  }
  assert.equal(normalizeRoute('#passport'), 'companies');
  assert.equal(normalizeRoute('#decision'), 'decisions');
  assert.equal(normalizeRoute('#review'), 'decisions');
  assert.equal(normalizeRoute('#publicHomeTitle'), 'home');
  assert.equal(normalizeRoute('#todayTitle'), 'today');
  assert.equal(normalizeRoute('#settingsTitle'), 'settings');
  assert.equal(normalizeRoute('#unknown'), 'home');
  assert.equal(decisionSubview('#review'), 'saved');
  assert.equal(decisionSubview('#decisions-saved'), 'saved');
  assert.equal(isApplicationRoute('settings'), true);
  assert.equal(isApplicationRoute('privacy'), false);
});

test('keyboard and focus markup contracts are present and avoid custom inaccessible shortcuts', () => {
  assert.match(html, /class="skip-link"[^>]+href="#publicHomeTitle"/);
  assert.equal((html.match(/<h1\b/g) ?? []).length, PUBLIC_ROUTES.length + APP_ROUTES.length);
  assert.doesNotMatch(html, /tabindex="[1-9]/);
  assert.match(html, /role="tablist"/);
  assert.match(script, /"ArrowLeft", "ArrowRight", "Home", "End"/);
  assert.match(css, /:focus-visible/);
  assert.match(html, /<dialog[^>]+id="mobileNavDialog"/);
  assert.match(html, /<dialog[^>]+id="confirmDialog"/);
  assert.match(script, /\.showModal\(\)/);
  assert.match(script, /setTimeout\(\(\) => heading\.focus\(\{ preventScroll: true \}\), 0\)/);
  assert.match(script, /restoreMobileNavFocus = false;[\s\S]+mobileNavDialog'\)\.close\(\)/);
  assert.match(script, /if \(restoreMobileNavFocus\) \$\('#mobileNavOpen'\)\.focus\(\)/);
  assert.doesNotMatch(script, /scrollTo\(\{[^}]+behavior:\s*["']smooth["']/s);
});

test('responsive CSS contracts retain navigation, targets, reflow, and safe-area handling', () => {
  assert.match(css, /@media \(max-width: 55rem\)/);
  assert.match(css, /\.app-sidebar \{ display: none; \}/);
  assert.match(css, /\.mobile-app-header[^}]+display: flex/s);
  assert.match(css, /env\(safe-area-inset-top\)/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /min-height: 2\.85rem/);
  assert.match(css, /@media \(max-width: 42rem\)/);
});

test('interactive controls have catalog-backed accessible names', () => {
  const buttons = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
  assert.ok(buttons.length > 10);
  for (const [, attributes, body] of buttons) {
    assert.ok(attributes.includes('data-i18n=') || attributes.includes('data-i18n-aria-label=') || body.includes('data-i18n='), `Button is missing a catalog-backed name: ${attributes}`);
  }
  assert.match(script, /setAttribute\("aria-current", "page"\)/);
  assert.match(script, /setAttribute\("aria-pressed"/);
  assert.match(html, /role="progressbar"/);
  assert.match(html, /id="companyEntryErrorSummary"[^>]+role="alert"/);
  assert.match(html, /id="companyMissionErrorSummary"[^>]+role="alert"/);
  assert.match(html, /id="decisionErrorSummary"[^>]+role="alert"/);
  assert.ok((html.match(/aria-errormessage=/g) ?? []).length >= 13);
  for (const intent of ['watch', 'learn_more', 'wait', 'consider', 'review_existing', 'pass']) assert.match(script, new RegExp(`DECISION_INTENT_CODES = \\[.*"${intent}"`));
});

test('all production copy and product metadata resolve centrally', () => {
  assert.equal(productConfig.name, 'ThinkBack');
  assert.equal(Object.values(messages).every((value) => typeof value === 'string' && value.length > 0), true);
  assert.doesNotMatch(html, />\s*ThinkBack\s*</);
  assert.doesNotMatch(script, /["'`]ThinkBack["'`]/);
  assert.match(html, /<meta name="theme-color" content=""/);
  assert.match(script, /productConfig\.name/);
  assert.match(script, /productConfig\.themeColor/);
  assert.match(script, /message\(/);
});

test('no external font, script, image, or request API is introduced', () => {
  assert.match(html, /<link rel="icon" href="data:,"/);
  assert.doesNotMatch(html, /(?:src|href)="https?:\/\//i);
  assert.doesNotMatch(css, /@import|@font-face|url\(\s*["']?https?:\/\//i);
  assert.doesNotMatch(script, /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/);
  assert.match(css, /--font-body: ui-sans-serif, system-ui/);
  assert.match(html, /<link rel="modulepreload" href="dist\/index\.js"/);
  for (const moduleName of ['company-mission', 'practice-content', 'practice', 'risk-radar']) {
    assert.match(privacyBoundary, new RegExp(`dist/${moduleName}\\.js`));
  }
});

test('loading, empty, offline, error, dialog, confirmation, card-choice, status, and progress markup patterns exist', () => {
  for (const pattern of ['app-loading', 'empty-state', 'offlineStatus', 'status-error', 'mobileNavDialog', 'confirmDialog', 'segmented-control', 'card-choice', 'status-message', 'progress-steps']) {
    assert.ok(html.includes(pattern) || css.includes(pattern), `Missing UI pattern: ${pattern}`);
  }
});

test('onboarding exposes semantic selection, focus, restart, and mobile-reflow contracts', () => {
  assert.match(html, /<dialog[^>]+id="onboardingDialog"[^>]+aria-labelledby="onboardingWelcomeTitle"[^>]+aria-describedby="onboardingWelcomeDescription"/);
  assert.match(html, /class="onboarding-choice-group"[^>]+aria-describedby="onboardingExperienceInstruction"[^>]+aria-errormessage="onboardingExperienceError"/);
  for (const level of ['new', 'exploring', 'active_unstructured', 'advanced']) {
    assert.match(html, new RegExp(`name="onboardingExperience" value="${level}"`));
    assert.match(html, new RegExp(`data-onboarding-selection-state="${level}"`));
  }
  assert.match(html, /id="onboardingStepAnnouncement"[^>]+role="status"[^>]+aria-live="polite"/);
  assert.match(html, /id="restartOnboarding"[^>]+type="button"/);
  assert.match(html, /id="retryOnboarding"[^>]+type="button"/);
  assert.match(html, /id="onboardingUnavailableActivity"[^>]+hidden/);
  assert.match(script, /dialog\.setAttribute\("aria-describedby", descriptions\[safeStep\]\)/);
  assert.match(script, /!applicationRoute && \$\('#onboardingDialog'\)\.open/);
  assert.match(script, /onboardingLayer\.deleteAllLocalData\(\)/);
  assert.doesNotMatch(script, /resetOnboardingAfterDeletion/);
  assert.match(script, /showOnboardingStep\([^)]*\)/);
  assert.match(script, /\.focus\(\)/);
  assert.match(css, /\.onboarding-choice:has\(input:focus-visible\)/);
  assert.match(css, /\.onboarding-choice:has\(input:checked\)/);
  assert.match(css, /@media \(max-width: 42rem\)[\s\S]+\.onboarding-activity-actions \{ grid-template-columns: 1fr; \}/);
  assert.match(css, /max-height: calc\(100dvh - 1rem\)/);
  assert.doesNotMatch(script, /navigator\.storage\.persist|Notification\.requestPermission/);
  assert.doesNotMatch(html, /name="(?:age|income|wealth|portfolioSize|identity)"/i);
});

test('Decision Color exposes one neutral, resumable question group without leaking color mappings', () => {
  const form = html.match(/<form class="decision-color-assessment"[\s\S]+?<\/form>/)?.[0] ?? '';
  assert.match(form, /<fieldset[^>]+id="decisionColorQuestionGroup"[^>]+aria-errormessage="decisionColorError"/);
  assert.match(form, /id="decisionColorQuestionTitle"[^>]+role="heading"[^>]+aria-level="2"[^>]+tabindex="-1"/);
  assert.match(form, /role="progressbar"[^>]+aria-valuemax="12"/);
  assert.match(form, /id="decisionColorSaveStatus"[^>]+role="status"[^>]+aria-live="polite"/);
  assert.doesNotMatch(form, /value="(?:coral|indigo|amber|sage)"|accent-(?:coral|indigo|amber|sage)/);
  for (let question = 1; question <= 12; question += 1) {
    assert.equal(typeof messages[`profile.assessment.q${question}.question`], 'string');
    for (let answer = 1; answer <= 4; answer += 1) assert.equal(typeof messages[`profile.assessment.q${question}.answer${answer}`], 'string');
  }
  assert.match(script, /buildDecisionColorAssessment/);
  assert.match(script, /decisionColorAssessments\.create/);
  assert.match(script, /decisionColorAssessments\.update/);
  assert.match(script, /profile\.restart\.dialog\.title/);
});

test('Decision Color coordinates critical writes, export, deletion, and malformed-record recovery', () => {
  const exportFunction = script.match(/async function exportData\(\)[\s\S]+?\n\}/)?.[0] ?? '';
  const deleteFunction = script.match(/async function deleteVersionedLocalData\(\)[\s\S]+?\n\}/)?.[0] ?? '';
  assert.match(exportFunction, /await settleVersionedWork\(\)[\s\S]+transfer\.serialize\(\)/);
  assert.match(deleteFunction, /versionedDeletionInProgress = true[\s\S]+await settleVersionedWork\(\)[\s\S]+deleteAllLocalData\(\)/);
  assert.match(script, /updateIfUnchanged\(updated, current\)/);
  assert.match(script, /answers: \{ \.\.\.current\.answers, \[question\.id\]: option\.id \}/);
  assert.match(html, /id="decisionColorRecovery"[^>]+role="region"[^>]+aria-labelledby="decisionColorRecoveryTitle"[^>]+hidden/);
  assert.match(html, /id="decisionColorRecoveryMessage"[^>]+role="status"[^>]+aria-live="polite"/);
  assert.match(html, /id="downloadDecisionColorRecovery"[^>]+type="button"[^>]+data-i18n="profile\.recovery\.download"/);
  assert.equal(messages['profile.progress.note'], 'Each successful save stays in this browser.');
  assert.equal(typeof messages['profile.save.conflict'], 'string');
  assert.equal(typeof messages['profile.restart.error'], 'string');
  assert.equal(typeof messages['profile.restart.abandonError'], 'string');
  assert.equal(typeof messages['profile.result.heading.single'], 'string');
});

test('Decision Color result exposes complete text, metadata, next actions, and mobile reflow', () => {
  assert.equal(messages['profile.result.eyebrow'], 'Your current Decision Palette');
  assert.equal(messages['profile.result.qualifier'], 'This is a current decision pattern, not a permanent personality.');
  assert.equal(messages['profile.result.scenarioQualifier'], 'This first result is based on 12 scenarios. Your observed profile can become more useful after you record and review real decisions.');
  assert.equal(typeof messages['profile.result.heading.multiway'], 'string');
  assert.equal(typeof messages['profile.result.blend.multiway'], 'string');
  for (const color of ['coral', 'indigo', 'amber', 'sage']) {
    for (const detail of ['name', 'tagline', 'strength', 'blindSpot', 'question']) {
      assert.equal(typeof messages[`profile.color.${color}.${detail}`], 'string');
    }
  }
  assert.match(html, /id="colorResultProfiles"/);
  assert.match(html, /id="colorResultSummary"/);
  assert.match(html, /id="colorResultDistribution"/);
  assert.match(html, /id="colorResultDate"/);
  assert.match(html, /id="colorResultVersion"/);
  assert.match(html, /href="#practice"[^>]+data-i18n="profile\.result\.next\.practice"/);
  assert.match(html, /href="#companies"[^>]+data-i18n="profile\.result\.next\.company"/);
  assert.match(html, /id="decisionColorResultError"[^>]+role="alert"[^>]+hidden/);
  assert.match(script, /summarizeDecisionColorResult\(record\)/);
  assert.match(script, /for \(const color of resultData\.leadingColors\)/);
  assert.match(script, /bar\.setAttribute\("aria-hidden", "true"\)/);
  assert.match(css, /@media \(max-width: 42rem\)[\s\S]+\.color-profile-grid,[\s\S]+grid-template-columns: 1fr/);
});

test('share preview is local, allowlisted, accessible, and cancelable', () => {
  assert.match(html, /<dialog[^>]+id="decisionColorShareDialog"[^>]+aria-labelledby="decisionColorShareTitle"[^>]+aria-describedby=/);
  assert.match(html, /<div class="share-card-preview">/);
  assert.match(html, /id="decisionColorShareImage" alt="" aria-hidden="true"/);
  assert.match(html, /<p id="decisionColorShareAlt"><\/p>/);
  assert.match(html, /id="decisionColorShareCancel"[^>]+autofocus/);
  assert.doesNotMatch(script, /image\.alt = decisionColorShareCard\.altText/);
  assert.match(script, /decisionColorShareAlt'\)\.textContent = decisionColorShareCard\.altText/);
  assert.match(script, /createDecisionColorShareCard\(score, \{/);
  assert.match(script, /renderDecisionColorShareCardSvg\(decisionColorShareCard\)/);
  assert.match(script, /shareDecisionColorCardNatively\(navigator, decisionColorShareCard, file\)/);
  assert.match(script, /decisionColorShareDialog'\)\.addEventListener\("close"[\s\S]+decisionColorShareTrigger\.focus\(\)/);
  assert.doesNotMatch(shareSource, /CompanyStudy|DecisionRecord|EvidenceItem|DecisionReview|personalNotes|ticker/i);
  assert.doesNotMatch(`${script}\n${shareSource}`, /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/);
  assert.equal(productConfig.publicLandingUrl, null);
  assert.match(script, /safeDecisionColorLandingReference\(productConfig\.publicLandingUrl\)/);
  assert.doesNotMatch(script, /safeDecisionColorLandingReference\(location\.href/);
  assert.equal(messages['profile.share.dialog.body'], 'Review the card before choosing what happens next. It contains only the product name, your Decision Colors and distribution, a short result tagline, the current-pattern note, and the configured public landing reference when available.');
  assert.equal(messages['profile.share.dialog.privacy'], 'No company names, tickers, decisions, evidence, review history, notes, or local identifiers are included. This page does not upload the card. Sharing begins only after you choose Share card and a destination.');
});

test('Practice Mode exposes the complete accessible fictional-case workflow', () => {
  assert.equal(messages['practice.heading'], 'Practice without risking money.');
  assert.equal(messages['practice.interpretation.heading'], 'One possible interpretation');
  assert.equal(messages['practice.radar.status.not_applicable'], 'Not part of this practice case');
  assert.match(html, /id="practiceCaseChooser"[^>]+aria-labelledby="practiceCaseChooserTitle"[^>]+hidden/);
  assert.match(html, /id="practiceWorkspace"[^>]+aria-labelledby="practiceCaseTitle"[^>]+hidden/);
  assert.match(html, /<form id="practiceQuestionForm" novalidate>/);
  assert.match(html, /<label class="practice-answer-label" for="practiceAnswer"/);
  assert.match(html, /id="practiceProgressBar"[^>]+max="6"[^>]+aria-labelledby="practiceStepProgress"/);
  assert.match(html, /id="practiceAnswer"[^>]+aria-describedby="practiceQuestionHelper practiceKeyboardHint practiceSaveStatus"[^>]+aria-errormessage="practiceAnswerError"/);
  assert.doesNotMatch(html.match(/<textarea id="practiceAnswer"[^>]*>/)?.[0] ?? '', /placeholder=/);
  assert.match(html, /id="practiceInterpretation"[^>]+aria-labelledby="practiceInterpretationTitle"[^>]+hidden/);
  assert.match(html, /id="practiceSaveStatus"[^>]+role="status"[^>]+aria-live="polite"/);
  assert.match(html, /id="practiceRecovery"[^>]+role="region"[^>]+aria-labelledby="practiceRecoveryTitle"[^>]+hidden/);
  assert.match(html, /id="downloadPracticeRecovery"[^>]+type="button"[^>]+data-i18n="practice\.recovery\.download"/);
  assert.match(html, /id="practiceStepNavigation"[^>]+data-i18n-aria-label="practice.steps.label"/);
  assert.match(html, /id="practiceRadarTopZone"[^>]+aria-labelledby="practiceRadarTopZoneTitle"[^>]+hidden/);
  assert.match(html, /<details[^>]+id="practiceRadarOtherZones"[^>]+hidden>/);
  assert.match(html, /id="practiceRadarQuestion"/);
  assert.ok(html.indexOf('class="practice-question-panel"') < html.indexOf('class="practice-radar"'));
  assert.match(script, /createElement\("details", "practice-source-card"\)/);
  assert.match(script, /summary\.append\(/);
  assert.match(script, /summary\.setAttribute\("aria-expanded", String\(details\.open\)\)/);
  assert.match(script, /button\.setAttribute\("aria-current", "step"\)/);
  assert.match(script, /practiceInterpretationTitle'\)\.focus\(\)/);
  assert.match(script, /practiceQuestionForm'\)\.requestSubmit\(\)/);
  assert.match(script, /form\.setAttribute\("aria-busy", "true"\)/);
  assert.match(script, /addEventListener\("pagehide", \(\) => \{ void flushPracticeAutosave\(\); \}\)/);
  assert.match(script, /practiceRiskRadarView\(progress\)/);
  assert.match(script, /practiceRadarTopZoneReasons/);
});

test('Practice Mode is local, versioned, resumable, and separated from real records', () => {
  assert.match(practiceContentSource, /fictional-company-practice-v1/);
  for (const caseId of ['mellow-cup-v1', 'luma-grid-v1', 'orbit-wear-v1']) assert.match(practiceContentSource, new RegExp(caseId));
  assert.match(script, /repositories\.practiceProgress\.listRecoverably\(\)/);
  assert.match(script, /repositories\.practiceProgress\.updateIfUnchanged\(/);
  assert.match(script, /latestUnfinishedPracticeProgress\(practiceRecords\)/);
  assert.match(script, /replaceCaseProgress\(existing, replacement\)/);
  assert.match(script, /practiceRecoveryCaseIds\(invalidPracticeRecords\)/);
  assert.match(script, /practiceRecovery: invalidPracticeRecords/);
  assert.doesNotMatch(script, /if \(invalidPracticeRecords\.length > 0\) \{[\s\S]+?return;/);
  assert.doesNotMatch(script, /practiceCompletedCount \+ \(data\.dailyCompleted/);
  assert.doesNotMatch(`${practiceSource}\n${practiceContentSource}`, /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/);
  assert.doesNotMatch(practiceSource, /repositories\.(?:companies|companyModels|decisionDrafts|decisionSnapshots|decisionReviews)/);
  assert.equal(messages['practice.localNote'], 'Answers and progress stay in this browser. No account is required, and your answers are not uploaded.');
  assert.equal(messages['practice.radar.body'], 'This view tracks which parts of your reasoning are recorded. It does not grade your answer, rate the business, predict a result, or recommend an action.');
});

test('Practice Mode has narrow-screen reflow, visible focus, and non-color status text', () => {
  assert.match(css, /:where\(button, a, input, select, textarea, summary\):focus-visible/);
  assert.match(css, /@media \(max-width: 42rem\)[\s\S]+\.practice-case-grid,[\s\S]+\.practice-question-panel \{ grid-template-columns: 1fr; \}/);
  assert.match(css, /\.practice-workspace-heading \{ grid-template-columns: 1fr; \}/);
  assert.match(css, /\.practice-question-actions \.button \{ width: 100%; \}/);
  assert.match(css, /#practiceStepNavigation \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.practice-question-actions \{ position: sticky;[\s\S]+env\(safe-area-inset-bottom\)/);
  assert.match(css, /\.practice-radar-status/);
  assert.match(script, /message\(`practice\.radar\.status\.\$\{result\.status\}`\)/);
  const autosaveFunction = script.match(/function schedulePracticeAutosave\(\) \{[\s\S]+?\n\}/)?.[0] ?? '';
  assert.doesNotMatch(autosaveFunction, /practiceSaveStatus\(/);
  assert.match(script, /if \(status\.textContent !== nextText\) status\.textContent = nextText/);
});

test('Company Mission exposes one accessible, local, resumable company system', () => {
  assert.equal(messages['companies.heading'], 'Understand one company');
  assert.equal(messages['companies.body'], 'You do not need a complete report. Start by explaining what the company does in your own words.');
  assert.equal(messages['companies.action.radar'], 'Check my Risk Radar');
  assert.equal(messages['companies.action.later'], 'Save and return later');
  assert.match(html, /<form[^>]+id="companyEntryForm"[^>]+novalidate[^>]+aria-labelledby="companyEntryTitle">/);
  assert.match(html, /<form id="companyMissionForm" novalidate>/);
  for (const field of ['whatItSells', 'whoPays', 'howItMakesMoney', 'whyCustomersStay', 'structuralWeaknesses', 'biggestUnknowns']) {
    assert.match(html, new RegExp(`id="${field}"[^>]+data-company-field="${field}"`));
    assert.match(html, new RegExp(`aria-pressed="false"[^>]+data-company-unknown="${field}"`));
  }
  for (const field of ['companySourceTitle', 'companySourceType', 'companySourceUrl', 'companySourceDate', 'companySourceLocation', 'companySourceNote']) assert.match(html, new RegExp(`id="${field}"`));
  assert.match(html, /<fieldset aria-describedby="companySourceHelp">/);
  assert.match(html, /id="companySourceTitle" required/);
  assert.match(html, /id="companySourceNote" rows="4" required/);
  assert.match(html, /id="companyMissionSaveStatus"[^>]+role="status"[^>]+aria-live="polite"/);
  assert.match(html, /id="companyRiskRadarPanel"[^>]+aria-labelledby="companyRiskRadarTitle"[^>]+hidden/);
  assert.match(script, /repositories\.companies\.createMission\(/);
  assert.match(script, /repositories\.companies\.updateMissionIfUnchanged\(/);
  assert.match(script, /repositories\.companyModels\.addEvidenceIfUnchanged\(/);
  assert.match(script, /activeCompanyModelPersisted = nextModel;\s+replaceCompanyModel\(nextModel\)/);
  assert.match(script, /await flushCompanyAutosave\(\)/);
  assert.match(script, /async function addCompanySource\(\)[\s\S]+companyMissionDraftIsPersisted\(\)/);
  assert.match(script, /async function archiveActiveCompany\(\)[\s\S]+validateActiveCompanyName\(\)[\s\S]+companyMissionDraftIsPersisted\(\)/);
  assert.match(script, /company\.archivedAtOptional === null/);
  assert.match(script, /legacyCompanyBackupReady/);
  assert.match(script, /legacyCompanyBackupChecksum/);
  assert.match(script, /legacySourceMatchesBackup/);
  assert.match(script, /repositories\.companies\.listRecoverably\(\)/);
  assert.match(script, /repositories\.companyModels\.listRecoverably\(\)/);
  assert.match(script, /repositories\.evidence\.listRecoverably\(\)/);
  assert.match(script, /COMPANY_MISSION_DRAFT_RECOVERY_KEY/);
  assert.match(script, /companyDraftRecovery[, }]/);
  assert.match(script, /legacyCompanyBackupReady = false;\s+legacyCompanyBackupChecksum = null;\s+renderLegacyCompanyImport\(\)/);
  assert.match(html, /id="companyMissionRecovery"[^>]+aria-labelledby="companyMissionRecoveryTitle"/);
  assert.match(script, /restoredCard\?\.querySelector\("button"\)/);
  assert.doesNotMatch(`${script}\n${practiceSource}`, /tickerSearch|marketData|quoteLookup/);
  assert.doesNotMatch(script, /repositories\.(?:companies|companyModels)\.delete\(/);
  assert.doesNotMatch(script, /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/);
});

test('Company Mission uses non-color text status and narrow-screen reflow', () => {
  for (const status of ['answered', 'open_question', 'not_checked']) assert.equal(typeof messages[`companies.coverage.status.${status}`], 'string');
  for (const area of ['understanding', 'evidence', 'expectations', 'countercase', 'personal_fit', 'decision_state']) assert.equal(typeof messages[`companies.radar.area.${area}`], 'string');
  assert.match(css, /\.unknown-toggle\[aria-pressed="true"\]/);
  assert.match(css, /@media \(max-width: 42rem\)[\s\S]+\.company-card-list,[\s\S]+\.risk-radar-areas > ul \{ grid-template-columns: 1fr; \}/);
  assert.match(css, /\.company-mission-actions \.button \{ width: 100%; \}/);
  assert.match(script, /heading\?\.focus\(\{ preventScroll: true \}\)/);
});

test('Risk Radar presents transparent text status, one top question, and local deterministic derivation', () => {
  assert.equal(messages['companies.radar.heading'], 'Your Risk Radar');
  assert.equal(messages['companies.radar.body'], 'This radar evaluates your decision process, not the safety or expected return of the investment.');
  const areas = ['understanding', 'evidence', 'expectations', 'countercase', 'personal_fit', 'decision_state'];
  for (const area of areas) {
    assert.equal(typeof messages[`companies.radar.area.${area}`], 'string');
    assert.equal(typeof messages[`companies.radar.area.${area}.explanation`], 'string');
    assert.match(messages[`companies.radar.next.${area}`], /^Next:/);
  }
  const zones = ['evidence_fog', 'fomo_heat', 'borrowed_conviction', 'horizon_clash', 'recovery_chase', 'unknown_business_model', 'missing_countercase', 'overconfidence_gap', 'information_pileup', 'thesis_drift'];
  for (const zone of zones) {
    assert.equal(typeof messages[`riskRadar.zone.${zone}.name`], 'string');
    assert.equal(typeof messages[`riskRadar.zone.${zone}.frame`], 'string');
    assert.match(messages[`riskRadar.zone.${zone}.question`], /\?$/);
  }
  assert.ok(html.indexOf('id="companyRiskRadarTopZone"') < html.indexOf('id="companyRiskRadarList"'));
  assert.match(html, /<details[^>]+id="companyRiskRadarOtherZones"[^>]+hidden>/);
  assert.match(html, /id="companyRiskRadarQuestion"/);
  assert.match(script, /evaluateRiskRadar\(onboardingApi\.riskRadarInputFromCompany/);
  assert.match(script, /const otherZones = assessment\.zoneResults\.slice\(1\)/);
  const renderSource = script.slice(script.indexOf('function renderCompanyRiskRadar'), script.indexOf('async function downloadLegacyCompanyBackup'));
  assert.doesNotMatch(renderSource, /areaScores|overallScore|\/3/);
  assert.doesNotMatch(riskRadarSource, /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/);
  assert.match(css, /\.company-risk-radar \.radar-exposed/);
  assert.match(css, /\.risk-radar-other summary/);
});

test('Decision Snapshot exposes accessible draft, lock, immutable view, and local update contracts', () => {
  assert.equal(messages['decisions.heading'], 'Create a Decision Snapshot');
  assert.equal(messages['decisions.lock.heading'], 'Preserve this Snapshot?');
  assert.match(html, /<form id="decisionForm"[^>]+novalidate/);
  assert.match(html, /id="decisionSaveStatus"[^>]+role="status"[^>]+aria-live="polite"/);
  assert.match(html, /<dialog[^>]+id="decisionLockDialog"[^>]+aria-labelledby="decisionLockTitle"[^>]+aria-describedby="decisionLockBody"/);
  assert.match(html, /id="decisionLockAgreement" type="checkbox"/);
  assert.match(html, /id="decisionLockConfirm"[^>]+disabled/);
  assert.match(script, /decisionDrafts\.lockIfUnchanged/);
  assert.match(script, /riskAssessmentFromResult/);
  assert.match(script, /createSingleDecisionSnapshotExport/);
  assert.match(script, /decisionAmendments\.append/);
  assert.match(script, /decisionReviews\.updateIfUnchanged/);
  assert.match(script, /decisionReviews\.getOrCreate/);
  assert.match(script, /DECISION_DRAFT_RECOVERY_KEY/);
  assert.match(script, /decisionDraftHasUnpersistedChanges\(activeDecisionDraft, activeDecisionDraftPersisted\)[\s\S]+return false;[\s\S]+showDecisionStart\(true\)/);
  assert.match(script, /prepareTodayReviews[\s\S]+decisionSnapshots\.list\(\)[\s\S]+decisionReviews\.list\(\)/);
  assert.match(script, /const legacyEntries = legacyCompanyMigrationComplete \? \[\] : receiptEntries\(\)/);
  assert.match(script, /if \(pendingDecisionCompanyId\) \{[\s\S]+showDecisionStart\(false\);[\s\S]+return;/);
  assert.match(script, /decisionQuestionDestination\(radar\?\.topPriorityZoneOptional, activeDecisionDraft\)/);
  for (const field of ['intent', 'confidenceLevel', 'evidenceIds']) assert.match(script, new RegExp(`field === "${field}"`));
  assert.equal(messages['decisions.subject.practiceOption'], '{title} · fictional');
  assert.doesNotMatch(script, /`\$\{practiceCase\.title\} · fictional`/);
  assert.match(script, /decisionLockCancel'\)\.focus\(\)/);
  assert.match(css, /@media \(max-width: 42rem\)[\s\S]+\.decision-intent-grid,[\s\S]+\.snapshot-two-column/);
  assert.doesNotMatch(messages['decisions.body'], /recommend|ready to invest|approval|receipt/i);
});
