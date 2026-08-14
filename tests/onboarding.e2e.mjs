import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { DECISION_COLOR_QUESTIONS, PRACTICE_CASES } from '../dist/index.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contentTypes = Object.freeze({
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
});

let server;
let browser;
let baseUrl;
let browserLaunchBlocked = null;
let serverLaunchBlocked = null;

function serveStatic(request, response) {
  void (async () => {
    const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://local.test').pathname);
    let filePath = resolve(root, `.${pathname}`);
    if (filePath !== root && !filePath.startsWith(`${root}${sep}`)) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    if ((await stat(filePath).catch(() => null))?.isDirectory()) filePath = resolve(filePath, 'index.html');
    const content = await readFile(filePath);
    response.writeHead(200, {
      'cache-control': 'public, max-age=600',
      'content-type': contentTypes[extname(filePath)] ?? 'application/octet-stream',
    });
    response.end(content);
  })().catch(() => response.writeHead(404).end('Not found'));
}

before(async () => {
  server = createServer(serveStatic);
  try {
    await new Promise((resolveListen, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolveListen);
    });
  } catch (error) {
    const detail = String(error?.message ?? error);
    if (!/listen EPERM|operation not permitted/i.test(detail)) throw error;
    serverLaunchBlocked = 'Local server binding is blocked by the host sandbox; run this suite in a normal development shell.';
    return;
  }
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}/`;
  try {
    browser = await chromium.launch({ headless: true });
  } catch (error) {
    const detail = String(error?.message ?? error);
    if (!/Permission denied \(1100\)|bootstrap_check_in|EPERM/.test(detail)) throw error;
    browserLaunchBlocked = 'Chromium process launch is blocked by the host sandbox; run this suite in a normal development shell.';
  }
});

after(async () => {
  await browser?.close();
  if (server?.listening) await new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose()));
});

function requireBrowser(testContext) {
  if (serverLaunchBlocked) {
    testContext.skip(serverLaunchBlocked);
    return false;
  }
  if (!browserLaunchBlocked) return true;
  testContext.skip(browserLaunchBlocked);
  return false;
}

async function waitForStep(page, title) {
  const dialog = page.getByRole('dialog', { name: title });
  await dialog.waitFor({ state: 'visible' });
  await page.waitForFunction((expected) => document.activeElement?.textContent?.trim() === expected, title);
  return dialog;
}

async function skipOnboarding(dialog) {
  await dialog.getByRole('button', { name: 'Skip for now' }).click();
  await dialog.waitFor({ state: 'hidden' });
}

test('keyboard-only onboarding survives Back/Forward and completes at mobile width', async (testContext) => {
  if (!requireBrowser(testContext)) return;
  const context = await browser.newContext({ viewport: { width: 320, height: 700 } });
  const page = await context.newPage();
  await page.goto(baseUrl);
  await page.getByRole('link', { name: 'Open the app' }).click();

  let dialog = await waitForStep(page, 'Start with how you decide.');
  assert.equal(await dialog.getAttribute('aria-describedby'), 'onboardingWelcomeDescription');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  const bounds = await dialog.boundingBox();
  assert.ok(bounds && bounds.width <= 320 && bounds.height <= 700);

  await page.goBack();
  await page.getByRole('heading', { name: 'Know how you decide before you decide what to buy.' }).waitFor();
  assert.equal(await page.locator('#onboardingDialog').evaluate((element) => element.open), false);
  await page.goForward();
  dialog = await waitForStep(page, 'Start with how you decide.');

  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'onboardingWelcomeContinue');
  await page.keyboard.press('Enter');
  await waitForStep(page, 'Where are you starting?');

  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('value')), 'new');
  await page.keyboard.press('ArrowDown');
  const exploring = page.getByRole('radio', { name: /I look at companies/ });
  assert.equal(await exploring.isChecked(), true);
  assert.match(await exploring.locator('xpath=..').innerText(), /Selected/);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'onboardingExperienceContinue');
  await page.keyboard.press('Enter');
  await waitForStep(page, 'Choose a starting activity.');

  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'onboardingSecondaryActivity');
  assert.equal(await page.getByRole('button', { name: 'Try a practice case first' }).isVisible(), true);
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: 'Practice without risking money.' }).waitFor();
  assert.equal(new URL(page.url()).hash, '#practice');
  assert.equal(await page.locator('#onboardingDialog').evaluate((element) => element.open), false);

  await page.reload();
  await page.getByRole('heading', { name: 'Practice without risking money.' }).waitFor();
  assert.equal(await page.locator('#onboardingDialog').evaluate((element) => element.open), false);
  await context.close();
});

test('selection can change, unavailable Deep Mode is honest, and Settings restarts onboarding', async (testContext) => {
  if (!requireBrowser(testContext)) return;
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${baseUrl}#today`);
  await waitForStep(page, 'Start with how you decide.');
  await page.getByRole('button', { name: 'Continue' }).click();
  await waitForStep(page, 'Where are you starting?');
  await page.getByRole('radio', { name: /I already invest/ }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await waitForStep(page, 'Choose a starting activity.');
  await page.getByRole('button', { name: 'Back' }).click();
  await waitForStep(page, 'Where are you starting?');
  await page.getByRole('radio', { name: /deeper decision-review system/ }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await waitForStep(page, 'Choose a starting activity.');
  assert.equal(await page.getByText(/Deep Mode is planned for a later build/).isVisible(), true);
  assert.equal(await page.locator('#onboardingSecondaryActivity').isHidden(), true);
  await page.getByRole('button', { name: 'Discover my Decision Color' }).click();
  await page.getByRole('heading', { name: 'Notice how you tend to decide.' }).waitFor();

  await page.goto(`${baseUrl}#settings`);
  await page.getByRole('button', { name: 'Restart onboarding' }).click();
  await waitForStep(page, 'Start with how you decide.');
  await context.close();
});

test('preloaded onboarding remains available when connectivity drops after landing', async (testContext) => {
  if (!requireBrowser(testContext)) return;
  const context = await browser.newContext();
  const page = await context.newPage();
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto(baseUrl);
  await page.waitForLoadState('networkidle');
  assert.equal(requests.every((url) => new URL(url).origin === new URL(baseUrl).origin), true);
  assert.equal(requests.some((url) => url.endsWith('/dist/index.js')), true);

  await context.setOffline(true);
  await page.evaluate(() => { location.hash = '#today'; });
  await waitForStep(page, 'Start with how you decide.');
  await context.setOffline(false);
  await context.close();
});

test('installed shell cold-starts the guided practice route offline', async (testContext) => {
  if (!requireBrowser(testContext)) return;
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(baseUrl);
  assert.equal(await page.evaluate(async () => Boolean(await navigator.serviceWorker.ready)), true);
  if (!await page.evaluate(() => Boolean(navigator.serviceWorker.controller))) await page.reload();
  await page.evaluate(() => { location.hash = '#practice?case=mellow-cup-v1&walkthrough=1'; });
  await page.getByRole('heading', { name: 'Start with how you decide.' }).waitFor();

  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Start with how you decide.' }).waitFor();
  assert.equal(new URL(page.url()).hash, '#practice?case=mellow-cup-v1&walkthrough=1');
  assert.equal(await page.getByText(/Guided start: read the three short source cards/).count(), 1);
  await context.setOffline(false);
  await context.close();
});

test('Settings exports, previews, and restores a validated local workspace', async (testContext) => {
  if (!requireBrowser(testContext)) return;
  const sourceContext = await browser.newContext({ acceptDownloads: true });
  const sourcePage = await sourceContext.newPage();
  await sourcePage.goto(`${baseUrl}#practice`);
  const onboarding = await waitForStep(sourcePage, 'Start with how you decide.');
  await skipOnboarding(onboarding);
  await sourcePage.locator('[data-practice-case-id="mellow-cup-v1"]').click();
  await sourcePage.locator('#practiceAnswer').fill('The subscription and drinks are separate revenue sources, but costs remain unknown.');
  await sourcePage.getByRole('button', { name: 'Save answer and compare' }).click();
  await sourcePage.locator('#practiceSaveStatus').getByText('Saved in this browser.', { exact: true }).waitFor();
  await sourcePage.goto(`${baseUrl}#settings`);
  const exportDownload = sourcePage.waitForEvent('download');
  await sourcePage.getByRole('button', { name: 'Download restorable export' }).click();
  const exportPath = await (await exportDownload).path();
  assert.ok(exportPath);

  const targetContext = await browser.newContext({ acceptDownloads: true });
  const targetPage = await targetContext.newPage();
  await targetPage.goto(`${baseUrl}#settings`);
  const targetOnboarding = await waitForStep(targetPage, 'Start with how you decide.');
  await skipOnboarding(targetOnboarding);
  await targetPage.locator('#settingsImportFile').setInputFiles(exportPath);
  await targetPage.getByRole('button', { name: 'Validate and preview' }).click();
  await targetPage.getByRole('heading', { name: 'Import preview' }).waitFor();
  assert.equal(await targetPage.getByText(/incoming records/).isVisible(), true);

  const safetyDownload = targetPage.waitForEvent('download');
  await targetPage.getByRole('button', { name: 'Download current safety export' }).click();
  await safetyDownload;
  await targetPage.getByRole('checkbox', { name: /I downloaded the current safety export/ }).check();
  const restoredReload = targetPage.waitForNavigation({ waitUntil: 'domcontentloaded' });
  await targetPage.getByRole('button', { name: 'Restore validated records' }).click();
  await targetPage.getByText('Restore verified. Reloading the local workspace…', { exact: true }).waitFor();
  await restoredReload;
  await targetPage.goto(`${baseUrl}#practice`);
  await targetPage.waitForFunction(() => ['practiceCaseChooser', 'practiceWorkspace', 'practiceError'].some((id) => !document.getElementById(id)?.hidden));
  const restoredState = await targetPage.evaluate(() => ({
    url: location.href,
    chooserHidden: document.getElementById('practiceCaseChooser')?.hidden,
    workspaceHidden: document.getElementById('practiceWorkspace')?.hidden,
    errorHidden: document.getElementById('practiceError')?.hidden,
    dialogOpen: document.getElementById('onboardingDialog')?.open,
    caseTitle: document.getElementById('practiceCaseTitle')?.textContent,
    caseStatus: document.getElementById('practiceCaseStatus')?.textContent,
  }));
  assert.equal(restoredState.workspaceHidden, false, JSON.stringify(restoredState));
  assert.equal(restoredState.caseTitle, 'Mellow Cup', JSON.stringify(restoredState));
  assert.equal(await targetPage.locator('#practiceCaseStatus').textContent(), 'Unfinished · 1 of 6 questions recorded');
  await targetPage.locator('.practice-step-button').first().click();
  assert.equal(await targetPage.locator('#practiceAnswer').inputValue(), 'The subscription and drinks are separate revenue sources, but costs remain unknown.');
  await sourceContext.close();
  await targetContext.close();
});

test('Decision Color completes by keyboard, resumes after reload, and preserves retake history', async (testContext) => {
  if (!requireBrowser(testContext)) return;
  const context = await browser.newContext({ viewport: { width: 320, height: 700 } });
  const page = await context.newPage();
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto(`${baseUrl}#profile`);
  const onboarding = await waitForStep(page, 'Start with how you decide.');
  await skipOnboarding(onboarding);

  async function waitForQuestion(number) {
    await page.getByText(`Question ${number} of 12`, { exact: true }).waitFor();
    const heading = page.locator('#decisionColorQuestionTitle');
    await page.waitForFunction(() => document.activeElement?.id === 'decisionColorQuestionTitle');
    return heading;
  }

  async function answerCurrentQuestion(number, option = 0) {
    await waitForQuestion(number);
    await page.keyboard.press('Tab');
    for (let index = 0; index < option; index += 1) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
    await page.getByText('Answer saved in this browser.', { exact: true }).waitFor();
    for (let attempts = 0; attempts < 5; attempts += 1) {
      if (await page.evaluate(() => document.activeElement?.id === 'decisionColorNext')) break;
      await page.keyboard.press('Tab');
    }
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'decisionColorNext');
    await page.keyboard.press('Enter');
  }

  await waitForQuestion(1);
  for (const name of ['Coral Explorer', 'Indigo Investigator', 'Amber Builder', 'Sage Guardian']) {
    assert.equal(await page.getByText(name, { exact: true }).count(), 0);
  }
  assert.equal(await page.getByRole('radio').count(), 4);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);

  await answerCurrentQuestion(1);
  await answerCurrentQuestion(2, 1);
  await waitForQuestion(3);
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await page.getByText('Answer saved in this browser.', { exact: true }).waitFor();
  await page.reload();
  await waitForQuestion(3);
  assert.equal(await page.getByRole('radio').nth(2).isChecked(), true);

  for (let question = 3; question <= 12; question += 1) await answerCurrentQuestion(question, question === 3 ? 2 : 0);
  await page.getByRole('heading', { name: /Your current palette/ }).waitFor();
  assert.equal(await page.getByText(/of 12 responses/).count(), 4);
  for (const name of ['Coral Explorer', 'Indigo Investigator', 'Amber Builder', 'Sage Guardian']) {
    assert.ok(await page.getByText(name, { exact: true }).count() >= 1);
  }
  assert.equal(await page.getByText('Your current Decision Palette', { exact: true }).isVisible(), true);
  assert.equal(await page.getByText('This is a current decision pattern, not a permanent personality.', { exact: true }).isVisible(), true);
  assert.equal(await page.getByText(/This first result is based on 12 scenarios/).isVisible(), true);
  assert.match(await page.locator('#colorResultDate').textContent(), /^[A-Z][a-z]+ \d{1,2}, \d{4}$/);
  assert.equal(await page.locator('#colorResultVersion').textContent(), 'decision-color-v1');
  assert.equal(await page.locator('#colorResultProfiles article').count(), 2);
  assert.equal(await page.locator('#colorResultDistribution li').count(), 4);
  assert.equal(await page.getByRole('link', { name: 'Try a practice case' }).getAttribute('href'), '#practice');
  assert.equal(await page.getByRole('link', { name: 'Use this on a real company' }).getAttribute('href'), '#companies');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  assert.equal(requests.every((url) => new URL(url).origin === new URL(baseUrl).origin), true);

  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  });
  const shareTrigger = page.getByRole('button', { name: 'Preview share card' });
  await shareTrigger.click();
  let shareDialog = page.getByRole('dialog', { name: 'Preview your private share card' });
  await shareDialog.waitFor();
  assert.equal(await shareDialog.locator('#decisionColorShareNative').isHidden(), true);
  assert.equal(await shareDialog.getByRole('button', { name: 'Download image' }).isVisible(), true);
  assert.equal(await shareDialog.locator('#decisionColorShareImage').getAttribute('alt'), '');
  assert.match(await shareDialog.locator('#decisionColorShareAlt').innerText(), /Distribution: Coral Explorer/);
  assert.match(await shareDialog.innerText(), /No company names, tickers, decisions, evidence, review history, notes, or local identifiers are included/);
  await shareDialog.getByRole('button', { name: 'Cancel' }).click();
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'decisionColorSharePreview');

  await page.evaluate(() => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (payload) => {
        window.__decisionColorShared = {
          title: payload.title,
          text: payload.text,
          url: payload.url ?? null,
          files: (payload.files ?? []).map((file) => ({ name: file.name, type: file.type })),
        };
      },
    });
  });
  await shareTrigger.click();
  shareDialog = page.getByRole('dialog', { name: 'Preview your private share card' });
  await shareDialog.getByRole('button', { name: 'Share card' }).click();
  await shareDialog.waitFor({ state: 'hidden' });
  const sharedPayload = await page.evaluate(() => window.__decisionColorShared);
  assert.equal(sharedPayload.files[0].name, 'thinkback-decision-palette.svg');
  assert.equal(sharedPayload.url, null);
  assert.doesNotMatch(JSON.stringify(sharedPayload), /company|ticker|evidence|review|personal note|private-assessment-id/i);

  await page.reload();
  await page.getByRole('heading', { name: /Your current palette/ }).waitFor();
  await page.getByRole('button', { name: 'Retake the assessment' }).click();
  await waitForQuestion(1);
  assert.equal(await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('decision-learning-db');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const countRequest = database.transaction('decisionColorAssessments').objectStore('decisionColorAssessments').count();
      countRequest.onsuccess = () => { database.close(); resolve(countRequest.result); };
      countRequest.onerror = () => { database.close(); reject(countRequest.error); };
    };
  })), 2);

  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await page.getByText('Answer saved in this browser.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Start a new assessment' }).click();
  const confirmation = page.getByRole('dialog', { name: 'Start a new assessment?' });
  await confirmation.waitFor();
  assert.match(await confirmation.innerText(), /kept in your local history as unfinished/);
  await confirmation.getByRole('button', { name: 'Start a new assessment' }).click();
  await waitForQuestion(1);
  const statuses = await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('decision-learning-db');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const getAllRequest = database.transaction('decisionColorAssessments').objectStore('decisionColorAssessments').getAll();
      getAllRequest.onsuccess = () => { database.close(); resolve(getAllRequest.result.map((record) => record.status).sort()); };
      getAllRequest.onerror = () => { database.close(); reject(getAllRequest.error); };
    };
  }));
  assert.deepEqual(statuses, ['abandoned', 'completed', 'in_progress']);
  await context.close();
});

test('Decision Color presents every co-leader in a four-way tie', async (testContext) => {
  if (!requireBrowser(testContext)) return;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${baseUrl}#profile`);
  const onboarding = await waitForStep(page, 'Start with how you decide.');
  await skipOnboarding(onboarding);

  const targetColors = ['coral', 'indigo', 'amber', 'sage'];
  for (let index = 0; index < DECISION_COLOR_QUESTIONS.length; index += 1) {
    await page.getByText(`Question ${index + 1} of 12`, { exact: true }).waitFor();
    const targetColor = targetColors[index % targetColors.length];
    const optionIndex = DECISION_COLOR_QUESTIONS[index].options.findIndex((option) => option.color === targetColor);
    assert.notEqual(optionIndex, -1);
    await page.getByRole('radio').nth(optionIndex).check();
    await page.getByText('Answer saved in this browser.', { exact: true }).waitFor();
    await page.getByRole('button', { name: index === 11 ? 'See my current palette' : 'Next question' }).click();
  }

  await page.getByRole('heading', { name: 'Your current palette has 4 tendencies sharing the lead.' }).waitFor();
  assert.equal(await page.getByText('Shared leading tendency', { exact: true }).count(), 4);
  assert.equal(await page.locator('#colorResultProfiles article').count(), 4);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);

  await page.getByRole('button', { name: 'Preview share card' }).click();
  const shareDialog = page.getByRole('dialog', { name: 'Preview your private share card' });
  assert.match(await shareDialog.locator('#decisionColorShareAlt').innerText(), /multiple tendencies sharing the lead/i);
  assert.doesNotMatch(await shareDialog.locator('img').getAttribute('src'), /private|company|ticker|decision/i);
  await shareDialog.getByRole('button', { name: 'Cancel' }).click();
  await context.close();
});

test('Practice Mode completes by keyboard at mobile width, resumes drafts, and stays local offline', async (testContext) => {
  if (!requireBrowser(testContext)) return;
  const context = await browser.newContext({ viewport: { width: 320, height: 700 } });
  const page = await context.newPage();
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto(`${baseUrl}#practice`);
  const onboarding = await waitForStep(page, 'Start with how you decide.');
  await skipOnboarding(onboarding);
  await page.getByRole('heading', { name: 'Start with a fictional business.' }).waitFor();
  assert.equal(await page.getByRole('button', { name: /Mellow Cup/ }).count(), 1);
  assert.equal(await page.getByRole('button', { name: /LumaGrid/ }).count(), 1);
  assert.equal(await page.getByRole('button', { name: /OrbitWear/ }).count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);

  const mellow = page.getByRole('button', { name: /Mellow Cup/ });
  await mellow.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: 'Mellow Cup', exact: true }).waitFor();
  assert.equal(await page.locator('.practice-source-card').count(), 3);
  const practiceRadarPriority = page.locator('#practiceRadarTopZone');
  assert.match(await practiceRadarPriority.innerText(), /Unknown Business Model/);
  assert.match(await practiceRadarPriority.innerText(), /The record does not yet explain who pays/);
  assert.match(await practiceRadarPriority.innerText(), /Who pays this company, for what, and why do they keep paying\?/);
  const companyUpdate = page.locator('.practice-source-card').filter({ hasText: 'Company Update' });
  await companyUpdate.locator('summary').focus();
  await page.keyboard.press('Enter');
  assert.equal(await companyUpdate.getAttribute('open'), '');

  const interpretation = page.getByRole('heading', { name: 'One possible interpretation' });
  assert.equal(await interpretation.isHidden(), true);
  assert.equal(await page.locator('#practiceProgressBar').getAttribute('value'), '1');
  assert.equal(await page.locator('#practiceStepNavigation').evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length), 2);
  const answer = page.getByRole('textbox', { name: 'Your response' });
  assert.equal(await answer.getAttribute('placeholder'), null);
  await answer.focus();
  await page.keyboard.type('Membership payments provide recurring revenue.');
  await page.locator('#practiceSaveStatus').getByText('Saved in this browser.', { exact: true }).waitFor();
  assert.equal(await interpretation.isHidden(), true);

  await page.reload();
  await page.getByRole('heading', { name: 'Mellow Cup', exact: true }).waitFor();
  assert.equal(await page.getByRole('textbox', { name: 'Your response' }).inputValue(), 'Membership payments provide recurring revenue.');
  assert.equal(await page.getByText('Question 1 of 6', { exact: true }).isVisible(), true);

  await answer.fill('A draft preserved while using browser Back.');
  await page.evaluate(() => { location.hash = '#today'; });
  await page.getByRole('heading', { name: /Good (morning|afternoon|evening)/ }).waitFor();
  await page.goBack();
  await page.getByRole('heading', { name: 'Mellow Cup', exact: true }).waitFor();
  assert.equal(await page.getByRole('textbox', { name: 'Your response' }).inputValue(), 'A draft preserved while using browser Back.');

  await page.getByRole('textbox', { name: 'Your response' }).focus();
  await page.keyboard.press('Control+Enter');
  await interpretation.waitFor();
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'practiceInterpretationTitle');
  const understandingRadar = page.locator('.practice-radar-item').filter({ hasText: 'Understanding' });
  assert.match(await understandingRadar.innerText(), /Exposed/);

  for (let index = 1; index < 6; index += 1) {
    const step = page.locator('.practice-step-button').nth(index);
    await step.focus();
    await page.keyboard.press('Enter');
    await page.getByText(`Question ${index + 1} of 6`, { exact: true }).waitFor();
    const currentAnswer = page.getByRole('textbox', { name: 'Your response' });
    await currentAnswer.focus();
    await page.keyboard.type(`My plain-language response for question ${index + 1}.`);
    await page.locator('#practiceSaveStatus').getByText('Saved in this browser.', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Save answer and compare' }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('heading', { name: 'One possible interpretation' }).waitFor();
  }

  await page.getByRole('heading', { name: 'Your full reasoning is recorded.' }).waitFor();
  assert.equal(await page.locator('#practiceProgressBar').getAttribute('value'), '6');
  assert.equal((await page.locator('#practiceCaseStatus').textContent()).trim(), 'Completed · 6 of 6 questions recorded');
  assert.equal(await page.getByText('Not part of this practice case', { exact: true }).count(), 2);

  const storeCounts = await page.evaluate(() => new Promise((resolveCounts, reject) => {
    const request = indexedDB.open('decision-learning-db');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction(['practiceProgress', 'companies', 'decisionDrafts'], 'readonly');
      const stores = ['practiceProgress', 'companies', 'decisionDrafts'];
      const counts = {};
      let remaining = stores.length;
      stores.forEach((store) => {
        const countRequest = transaction.objectStore(store).count();
        countRequest.onerror = () => reject(countRequest.error);
        countRequest.onsuccess = () => {
          counts[store] = countRequest.result;
          remaining -= 1;
          if (remaining === 0) { database.close(); resolveCounts(counts); }
        };
      });
    };
  }));
  assert.deepEqual(storeCounts, { practiceProgress: 1, companies: 0, decisionDrafts: 0 });
  assert.equal(requests.every((url) => new URL(url).origin === new URL(baseUrl).origin), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);

  await context.setOffline(true);
  await page.locator('.practice-step-button').nth(0).focus();
  await page.keyboard.press('Enter');
  await page.getByText('Question 1 of 6', { exact: true }).waitFor();
  await context.setOffline(false);
  await context.close();
});

test('every fictional Practice case exposes its required local source cards', async (testContext) => {
  if (!requireBrowser(testContext)) return;
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${baseUrl}#practice`);
  const onboarding = await waitForStep(page, 'Start with how you decide.');
  await skipOnboarding(onboarding);

  for (const practiceCase of PRACTICE_CASES) {
    await page.getByRole('button', { name: new RegExp(practiceCase.title) }).click();
    await page.getByRole('heading', { name: practiceCase.title, exact: true }).waitFor();
    assert.equal(await page.locator('.practice-source-card').count(), 3);
    for (const source of practiceCase.sources) {
      assert.equal(await page.locator('.practice-source-card').filter({ hasText: source.title }).count(), 1);
    }
    assert.equal(await page.getByRole('heading', { name: 'One possible interpretation' }).isHidden(), true);
    await page.getByRole('button', { name: 'Back to cases' }).click();
    await page.getByRole('heading', { name: 'Start with a fictional business.' }).waitFor();
  }
  await context.close();
});

test('malformed Practice progress preserves recovery data without blocking other cases', async (testContext) => {
  if (!requireBrowser(testContext)) return;
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  await page.goto(`${baseUrl}#practice`);
  const onboarding = await waitForStep(page, 'Start with how you decide.');
  await skipOnboarding(onboarding);
  await page.getByRole('heading', { name: 'Start with a fictional business.' }).waitFor();

  await page.evaluate(() => new Promise((resolvePut, reject) => {
    const request = indexedDB.open('decision-learning-db');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction('practiceProgress', 'readwrite');
      transaction.objectStore('practiceProgress').put({
        id: 'practice-progress:mellow-cup-v1',
        schemaVersion: 2,
        practiceCaseId: 'mellow-cup-v1',
        answers: {},
        completedSteps: ['understanding', 'customer', 'expectation', 'countercase', 'evidence', 'review'],
        completedAtOptional: '2026-08-10T00:00:01.000Z',
        createdAt: '2026-08-10T00:00:00.000Z',
        updatedAt: '2026-08-10T00:00:01.000Z',
      });
      transaction.oncomplete = () => { database.close(); resolvePut(); };
      transaction.onerror = () => { database.close(); reject(transaction.error); };
      transaction.onabort = () => { database.close(); reject(transaction.error); };
    };
  }));
  await page.reload();

  await page.getByRole('heading', { name: 'Some saved practice progress needs attention.' }).waitFor();
  assert.equal(await page.getByRole('button', { name: /Mellow Cup/ }).isDisabled(), true);
  assert.equal(await page.getByRole('button', { name: /LumaGrid/ }).isEnabled(), true);
  const [recoveryDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#downloadPracticeRecovery').click(),
  ]);
  assert.match(recoveryDownload.suggestedFilename(), /practice-recovery/);
  await page.getByRole('button', { name: /LumaGrid/ }).click();
  await page.getByRole('heading', { name: 'LumaGrid', exact: true }).waitFor();
  await context.close();
});

test('reset confirmation affects only the selected Practice case', async (testContext) => {
  if (!requireBrowser(testContext)) return;
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${baseUrl}#practice`);
  const onboarding = await waitForStep(page, 'Start with how you decide.');
  await skipOnboarding(onboarding);
  await page.getByRole('button', { name: /LumaGrid/ }).click();
  const answer = page.getByRole('textbox', { name: 'Your response' });
  await answer.fill('Annual contracts create recurring payments.');
  await page.locator('#practiceSaveStatus').getByText('Saved in this browser.', { exact: true }).waitFor();

  const reset = page.getByRole('button', { name: 'Reset this case' });
  await reset.click();
  let dialog = page.getByRole('dialog', { name: 'Reset this practice case?' });
  assert.match(await dialog.innerText(), /Other practice cases, companies, and decisions stay unchanged/);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  assert.equal(await answer.inputValue(), 'Annual contracts create recurring payments.');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'practiceReset');

  await reset.click();
  dialog = page.getByRole('dialog', { name: 'Reset this practice case?' });
  await dialog.getByRole('button', { name: 'Reset this case' }).click();
  await page.getByText('Practice case reset. Other local records were unchanged.', { exact: true }).waitFor();
  assert.equal(await page.getByRole('textbox', { name: 'Your response' }).inputValue(), '');
  assert.equal((await page.locator('#practiceCaseStatus').textContent()).trim(), 'Not started');
  await context.close();
});

test('Company Mission completes by keyboard at mobile width, resumes, stays local, and archives reversibly', async (testContext) => {
  if (!requireBrowser(testContext)) return;
  const context = await browser.newContext({ viewport: { width: 320, height: 760 } });
  const page = await context.newPage();
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto(`${baseUrl}#companies`);
  const onboarding = await waitForStep(page, 'Start with how you decide.');
  await skipOnboarding(onboarding);
  await page.getByRole('heading', { name: 'Understand one company' }).waitFor();

  const entryName = page.locator('#companyEntryName');
  await entryName.focus();
  await page.keyboard.type('Harbor Tools');
  await page.keyboard.press('Tab');
  await page.keyboard.type('HBR');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Learn how the subscription works.');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: 'Harbor Tools' }).waitFor();

  await page.locator('#whatItSells').focus();
  await page.keyboard.type('Planning software for small shipping teams.');
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByRole('heading', { name: 'Harbor Tools' }).waitFor();
  assert.equal(await page.locator('#whatItSells').inputValue(), 'Planning software for small shipping teams.');

  await page.locator('#whoPays').focus();
  await page.keyboard.type('Small shipping teams pay a monthly subscription.');
  await page.locator('[data-company-unknown="howItMakesMoney"]').focus();
  await page.keyboard.press('Space');
  assert.equal(await page.locator('[data-company-unknown="howItMakesMoney"]').getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('#howItMakesMoneyState').innerText(), /Marked as an open question/);
  await page.locator('#whyCustomersStay').focus();
  await page.keyboard.type('Their planning history stays in one workflow.');
  await page.locator('#structuralWeaknesses').focus();
  await page.keyboard.type('A larger logistics platform could bundle the tool.');
  await page.locator('#biggestUnknowns').focus();
  await page.keyboard.type('How many customers renew after one year?');

  await page.locator('#companySourceTitle').focus();
  await page.keyboard.type('Company product guide');
  await page.locator('#companySourceType').selectOption('company_material');
  assert.match(await page.locator('#companySourceTypeHelp').innerText(), /published directly by the company/);
  await page.locator('#companySourceUrl').focus();
  await page.keyboard.type('https://example.com/product-guide');
  await page.locator('#companySourceNote').focus();
  await page.keyboard.type('Return to the section explaining monthly plans.');
  await page.getByRole('button', { name: 'Add this source' }).focus();
  await page.keyboard.press('Enter');
  await page.getByText('Return to the section explaining monthly plans.').waitFor();
  assert.equal(await page.locator('#companySourceTitle').inputValue(), '');
  assert.equal(await page.locator('#companySourceNote').inputValue(), '');

  await page.getByRole('button', { name: 'Check my Risk Radar' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: 'Your Risk Radar' }).waitFor();
  const radarText = await page.locator('#companyRiskRadarPanel').innerText();
  assert.match(radarText, /evaluates your decision process, not the safety or expected return/);
  assert.match(radarText, /Unknown Business Model/);
  assert.match(radarText, /The record does not yet explain how the company makes money/);
  assert.match(radarText, /Who pays this company, for what, and why do they keep paying\?/);
  assert.equal(await page.locator('#companyRiskRadarQuestion').count(), 1);
  assert.equal(await page.locator('#companyRiskRadarPanel').getByText(/overall score|0\/3|1\/3|2\/3|3\/3/i).count(), 0);
  assert.equal(await page.locator('#companyRiskRadarList li').count(), 6);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);

  await page.getByRole('button', { name: 'Return to Company Mission' }).click();
  await page.getByRole('button', { name: 'Archive this company' }).click();
  const dialog = page.getByRole('dialog', { name: 'Archive this company?' });
  await dialog.waitFor();
  await dialog.getByRole('button', { name: 'Archive company' }).click();
  await page.getByText('Archived companies').click();
  await page.getByRole('button', { name: 'Restore' }).click();
  const restoredButton = page.getByRole('button', { name: 'Open Company Mission' });
  await restoredButton.waitFor();
  assert.equal(await restoredButton.evaluate((element) => element === document.activeElement), true);

  assert.equal(requests.every((url) => new URL(url).origin === new URL(baseUrl).origin), true);
  assert.equal(requests.some((url) => url.includes('example.com/product-guide')), false);
  await context.close();
});

test('Company Mission keeps a conflicted draft locally and three-way restores unrelated newer edits', async (testContext) => {
  if (!requireBrowser(testContext)) return;
  const context = await browser.newContext();
  const firstPage = await context.newPage();
  await firstPage.goto(`${baseUrl}#companies`);
  const onboarding = await waitForStep(firstPage, 'Start with how you decide.');
  await skipOnboarding(onboarding);
  await firstPage.getByRole('heading', { name: 'Understand one company' }).waitFor();
  await firstPage.locator('#companyEntryName').fill('Conflict Co');
  await firstPage.getByRole('button', { name: 'Start this Company Mission' }).click();
  await firstPage.getByRole('heading', { name: 'Conflict Co' }).waitFor();

  const secondPage = await context.newPage();
  await secondPage.goto(`${baseUrl}#companies`);
  await secondPage.getByRole('heading', { name: 'Conflict Co' }).waitFor();
  await secondPage.locator('#whoPays').fill('A second-tab customer note.');
  await secondPage.locator('#companyName').focus();
  await secondPage.locator('#companyMissionSaveStatus').getByText('Saved in this browser.', { exact: true }).waitFor();

  await firstPage.locator('#whatItSells').fill('A first-tab product note.');
  await firstPage.locator('#companyName').focus();
  await firstPage.getByText(/Another tab changed this company/).waitFor();
  assert.match(await firstPage.evaluate(() => localStorage.getItem('decision-learning-company-mission-recovery-v1') ?? ''), /A first-tab product note/);
  await secondPage.close();

  await firstPage.reload();
  await firstPage.getByText(/Recovered an unsaved draft/).waitFor();
  assert.equal(await firstPage.locator('#whatItSells').inputValue(), 'A first-tab product note.');
  assert.equal(await firstPage.locator('#whoPays').inputValue(), 'A second-tab customer note.');
  await firstPage.getByRole('button', { name: 'Save and return later' }).click();
  await firstPage.getByRole('button', { name: 'Open Company Mission' }).click();
  assert.equal(await firstPage.locator('#whatItSells').inputValue(), 'A first-tab product note.');
  assert.equal(await firstPage.locator('#whoPays').inputValue(), 'A second-tab customer note.');
  assert.equal(await firstPage.evaluate(() => localStorage.getItem('decision-learning-company-mission-recovery-v1')), null);
  await context.close();
});

test('Decision Snapshot autosaves, resumes, locks by keyboard, exports locally, and keeps visible updates at mobile width', async (testContext) => {
  if (!requireBrowser(testContext)) return;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto(`${baseUrl}#decisions`);
  const onboarding = await waitForStep(page, 'Start with how you decide.');
  await skipOnboarding(onboarding);
  await page.locator('#decisionSubject').selectOption({ label: 'Mellow Cup · fictional' });
  await page.getByRole('button', { name: 'Start a Decision Snapshot' }).click();
  await page.getByRole('heading', { name: 'Mellow Cup' }).waitFor();

  await page.locator('input[name="decisionIntent"][value="wait"]').check();
  await page.locator('#decisionWhyNowTrigger').selectOption('planned_review');
  await page.locator('#decisionWhyNow').fill('This is my planned review before the next update.');
  await page.locator('#decisionCoreBelief').fill('Customers value the simpler ordering workflow.');
  await page.locator('#decisionMustHappen').fill('Repeat customers must continue using the service.');
  await page.locator('#decisionBiggestConcern').fill('Competitors could offer the same convenience.');
  await page.locator('#decisionChangeMind').fill('I would change my view if repeat use declines.');
  await page.locator('#decisionReviewDate').fill('2026-10-01');
  await page.locator('input[name="decisionConfidence"][value="3"]').check();
  await page.locator('input[name="decisionMoneyFit"][value="not_applicable"]').check();
  await page.locator('input[name="decisionEssentialsFit"][value="not_applicable"]').check();
  await page.locator('input[name="decisionUrgency"][value="2"]').check();
  await page.getByText('Create new evidence', { exact: true }).click();
  await page.locator('#decisionEvidenceTitleInput').fill('Practice observation');
  await page.locator('#decisionEvidenceType').selectOption('personal_note');
  await page.locator('#decisionEvidenceNote').fill('Compare repeat use with the fictional case facts.');
  await page.getByRole('button', { name: 'Save and link evidence' }).click();
  await page.locator('#decisionEvidenceList').getByText(/Practice observation/).waitFor();
  await page.getByText('Draft saved in this browser.', { exact: true }).waitFor();

  await page.reload();
  await page.getByRole('heading', { name: 'Mellow Cup' }).waitFor();
  assert.equal(await page.locator('#decisionCoreBelief').inputValue(), 'Customers value the simpler ordering workflow.');
  assert.equal(await page.locator('input[name="decisionIntent"][value="wait"]').isChecked(), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);

  await page.getByRole('button', { name: 'Review before preserving' }).click();
  await page.getByRole('heading', { name: 'Review the Snapshot' }).waitFor();
  assert.match(await page.locator('#decisionPreLockRadar').innerText(), /Top question:/);
  await page.locator('#decisionAcknowledge').focus();
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Continue to preserve' }).focus();
  await page.keyboard.press('Enter');
  const lockDialog = page.getByRole('dialog', { name: 'Preserve this Snapshot?' });
  await lockDialog.waitFor();
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'decisionLockCancel');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'decisionLockAgreement');
  await page.keyboard.press('Space');
  assert.equal(await page.locator('#decisionLockConfirm').isEnabled(), true);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'decisionLockConfirm');
  await page.keyboard.press('Enter');
  await page.locator('#reviewPanel').getByRole('heading', { name: 'Decision Snapshot', exact: true }).waitFor();
  assert.match(await page.locator('#reviewPanel').innerText(), /choosing to delay a decision until specific information becomes available/);
  assert.match(await page.locator('#reviewPanel').innerText(), /Integrity check passed/);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export this record' }).click();
  await download;
  await page.getByRole('button', { name: 'Add an update' }).click();
  await page.locator('#decisionAmendmentReason').fill('The evidence changed my wording.');
  await page.locator('input[name="decisionAmendmentField"][value="coreBelief"]').check();
  await page.locator('[data-amendment-field="coreBelief"]').fill('Customers may value the workflow, but repeat use remains uncertain.');
  await page.getByRole('button', { name: 'Save visible update' }).click();
  await page.locator('.amendment-history').getByText(/Before: Customers value the simpler ordering workflow/).waitFor();
  assert.match(await page.locator('.amendment-history').innerText(), /Before: Customers value the simpler ordering workflow/);
  assert.match(await page.locator('.amendment-history').innerText(), /After: Customers may value the workflow/);

  await page.getByRole('button', { name: 'Review now' }).click();
  await page.getByRole('heading', { name: 'Review your process while the outcome is still hidden.' }).waitFor();
  assert.equal(await page.getByText('How did the outcome relate to the recorded expectation?', { exact: true }).count(), 0);
  await page.getByLabel('What evidence changed?').fill('The repeat-use evidence became more mixed, while the original source remained unchanged.');
  await page.getByLabel('What would you examine differently next time?').fill('I would define the repeat-use threshold before collecting more anecdotes.');
  await page.getByRole('button', { name: 'Preserve blind review' }).click();
  const reveal = page.getByRole('button', { name: 'Preserve notes and reveal outcome phase' });
  await reveal.waitFor();
  await reveal.click();
  await page.getByRole('heading', { name: 'Describe what happened without grading yourself.' }).waitFor();
  assert.match(await page.locator('.blind-review-preserved').innerText(), /define the repeat-use threshold/);
  await page.getByRole('radio', { name: 'The evidence was mixed' }).check();
  await page.getByLabel('What factually happened?').fill('One source supported continued use and another remained unresolved.');
  await page.getByLabel('What process lesson will you carry forward?').fill('Define the evidence threshold before reviewing the outcome.');
  await page.getByRole('button', { name: 'Complete two-phase review' }).click();
  await page.getByRole('heading', { name: 'The reason and the result remain separate.' }).waitFor();
  assert.match(await page.locator('.snapshot-review-editor').innerText(), /One outcome does not prove skill, luck, safety, or future performance/);
  assert.equal(requests.every((url) => new URL(url).origin === new URL(baseUrl).origin), true);
  await context.close();
});
