import "./legacy-storage.js";
import { productConfig } from "./src/config/product.js";
import { applicationNavigation, message } from "./src/content/en.js";
import {
  DECISION_STATES,
  REVIEW_OUTCOMES,
  createReviewDraftStore,
  decisionQuestionDestination,
  dueDecisionSnapshots,
  fieldIndexesBelowLength,
  firstDueReceiptKey,
  isFormControlMeaningful,
  isReceiptDue,
  nextTabIndex,
  receiptKey,
  reviewOutcomeFor,
  reviewOutcomeUpdate,
  updateReceiptByKey,
} from "./src/ui-logic.js";
import { APP_ROUTES, PUBLIC_ROUTES, ROUTE_TITLE_KEYS, decisionSubview, hashRoute, isApplicationRoute, normalizeRoute, routeQueryParam } from "./src/ui-routing.js";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const defaultData = { dailyCompleted: false, passports: [], receipts: [] };
const COMPANY_MISSION_DRAFT_RECOVERY_KEY = "decision-learning-company-mission-recovery-v1";
const DECISION_DRAFT_RECOVERY_KEY = "decision-learning-decision-draft-recovery-v1";
const legacyStorageRepository = window.ThinkBackLegacyStorage;
const initialLoad = legacyStorageRepository.loadSafely();

let storageIssue = initialLoad.ok ? null : { kind: "unreadable", rawValue: initialLoad.rawValue };
let data = initialLoad.ok ? initialLoad.value : { ...defaultData, passports: [], receipts: [] };
let persistedRaw = initialLoad.rawValue;
let selectedReceiptKey = null;
let suppressNextRouteFocus = false;
let confirmAction = null;
let confirmTrigger = null;
let toastTimer = null;
let restoreMobileNavFocus = true;
const reviewDrafts = createReviewDraftStore();
let onboardingApi = null;
let onboardingLayer = null;
let onboardingSettings = null;
let onboardingInitialization = null;
let onboardingSaveQueue = Promise.resolve(true);
let onboardingSaveSequence = 0;
let onboardingUnavailableNotified = false;
let decisionColorAssessment = null;
let decisionColorSaveQueue = Promise.resolve(null);
let decisionColorLoadQueue = Promise.resolve(null);
let decisionColorSaveSequence = 0;
let decisionColorLoadSequence = 0;
let invalidDecisionColorRecords = [];
let versionedDeletionInProgress = false;
let decisionColorShareCard = null;
let decisionColorShareSvg = "";
let decisionColorShareObjectUrl = null;
let decisionColorShareTrigger = null;
let practiceRecords = [];
let invalidPracticeRecords = [];
let practiceCasesNeedingRecovery = new Set();
let activePracticeCaseId = null;
let pendingPracticeCaseId = null;
let activePracticeStepIndex = 0;
let practiceCompletedCount = 0;
let practiceLoadSequence = 0;
let practiceSaveSequence = 0;
let practiceSaveQueue = Promise.resolve(null);
let practiceAutosaveTimer = null;
let practiceAutosavePending = null;
let companyRecords = [];
let companyModelRecords = [];
let companyEvidenceRecords = [];
let invalidCompanyRecords = [];
let activeCompanyId = null;
let pendingCompanyMissionId = null;
let activeCompanyModelId = null;
let activeCompanyPersisted = null;
let activeCompanyModelPersisted = null;
let companyLoadSequence = 0;
let companySaveSequence = 0;
let companySaveQueue = Promise.resolve(null);
let companyAutosaveTimer = null;
let companyAutosavePending = false;
let legacyCompanyBackupReady = false;
let legacyCompanyBackupChecksum = null;
let legacyCompanyMigrationComplete = false;
let decisionDraftRecords = [];
let decisionSnapshotRecords = [];
let decisionAmendmentRecords = [];
let decisionRiskRecords = [];
let decisionReviewRecords = [];
let activeDecisionDraft = null;
let activeDecisionDraftPersisted = null;
let selectedSnapshotId = null;
let pendingDecisionCompanyId = null;
let decisionLoadSequence = 0;
let todayReviewLoadSequence = 0;
let decisionSaveSequence = 0;
let decisionSaveQueue = Promise.resolve(null);
let decisionAutosaveTimer = null;
let decisionRadarTimer = null;
let decisionLockTrigger = null;
let decisionAmendmentTrigger = null;
let preparedImport = null;
let importSafetyExportStarted = false;

function applyStaticContent() {
  document.documentElement.lang = productConfig.locale.split("-")[0];
  $('meta[name="description"]').content = message("meta.description");
  $('meta[name="theme-color"]').content = productConfig.themeColor;
  $$('[data-product-name]').forEach((element) => { element.textContent = productConfig.name; });
  $$('[data-i18n]').forEach((element) => { element.textContent = message(element.dataset.i18n); });
  $$('[data-i18n-placeholder]').forEach((element) => { element.placeholder = message(element.dataset.i18nPlaceholder); });
  $$('[data-i18n-aria-label]').forEach((element) => { element.setAttribute("aria-label", message(element.dataset.i18nAriaLabel)); });
  $$('[data-onboarding-progress]').forEach((element) => { element.textContent = message("onboarding.progress", { current: element.dataset.onboardingProgress }); });
  $$('[data-step-number]').forEach((element) => { element.textContent = message(element.dataset.i18n, { number: element.dataset.stepNumber }); });
  const decisionEvidenceType = $('#decisionEvidenceType');
  if (decisionEvidenceType) {
    decisionEvidenceType.replaceChildren();
    ["filing", "earnings", "company_material", "industry_data", "reputable_secondary", "social", "personal_note"].forEach((code) => {
      decisionEvidenceType.append(new Option(message(`companies.source.type.${code}`), code));
    });
  }
}

function buildApplicationNavigation(container) {
  for (const item of applicationNavigation) {
    const link = document.createElement("a");
    const symbol = document.createElement("span");
    const label = document.createElement("span");
    link.href = `#${item.route}`;
    link.dataset.routeLink = "";
    link.dataset.appRoute = item.route;
    symbol.className = "nav-symbol";
    symbol.setAttribute("aria-hidden", "true");
    symbol.textContent = item.symbol;
    label.textContent = message(item.labelKey);
    link.append(symbol, label);
    container.append(link);
  }
}

function notify(key, values = {}) {
  const toast = $('#toast');
  toast.textContent = message(key, values);
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function saveData(nextData = data) {
  if (storageIssue) {
    renderStorageIssue();
    notify("toast.storage.blocked");
    return false;
  }
  const result = legacyStorageRepository.saveSafely(nextData, persistedRaw);
  if (!result.ok) {
    storageIssue = { kind: result.code === "LEGACY_CONFLICT" ? "conflict" : "unavailable", rawValue: result.rawValue };
    renderStorageIssue();
    notify(result.code === "LEGACY_CONFLICT" ? "toast.storage.conflict" : "toast.storage.failed");
    return false;
  }
  persistedRaw = result.rawValue;
  data = nextData;
  legacyCompanyBackupReady = false;
  legacyCompanyBackupChecksum = null;
  if ($('#legacyCompanyImport')) renderLegacyCompanyImport();
  updateActivity();
  return true;
}

function renderStorageIssue() {
  const region = $('#storageRecovery');
  if (!storageIssue) {
    region.hidden = true;
    return;
  }
  region.hidden = false;
  const conflict = storageIssue.kind === "conflict";
  const canDownload = typeof storageIssue.rawValue === "string";
  $('#downloadUnreadableData').disabled = !canDownload;
  $('#resetUnreadableData').hidden = conflict;
  $('#storageRecoveryTitle').textContent = message(conflict ? "state.storage.conflict.heading" : "state.storage.heading");
  $('#storageRecoveryMessage').textContent = message(conflict ? "state.storage.conflict" : canDownload ? "state.storage.raw" : "state.storage.unavailable");
}

function renderOnboardingMode() {
  const mode = onboardingSettings?.currentMode === "deep" ? "deep" : "starter";
  $$('[data-mode-indicator]').forEach((indicator) => { indicator.textContent = message(`mode.${mode}`); });
  const status = $('#onboardingSettingsStatus');
  if (!status) return;
  const statusKey = mode === "deep"
    ? "settings.onboarding.status.deep"
    : onboardingSettings?.experienceLevel === "advanced" && onboardingSettings?.deepModeEnabled
      ? "settings.onboarding.status.advanced"
      : "settings.onboarding.status.starter";
  status.textContent = message(statusKey);
}

function renderOnboardingAvailability(available) {
  const state = $('#onboardingUnavailableState');
  if (state) state.hidden = available;
}

async function ensureOnboardingData() {
  if (onboardingLayer && onboardingApi && onboardingSettings) return true;
  if (!onboardingInitialization) {
    onboardingInitialization = (async () => {
      const api = await import("./dist/index.js");
      const layer = await api.initializeDataLayer({ legacyStorage: window.localStorage });
      const storedSettings = (await layer.repositories.appSettings.list())[0];
      if (!storedSettings) throw new Error("APP_SETTINGS_UNAVAILABLE");
      onboardingApi = api;
      onboardingLayer = layer;
      onboardingSettings = api.normalizeOnboardingSettings(storedSettings);
      onboardingUnavailableNotified = false;
      renderOnboardingMode();
      renderOnboardingAvailability(true);
      return true;
    })().catch(() => {
      onboardingInitialization = null;
      onboardingApi = null;
      onboardingLayer = null;
      onboardingSettings = null;
      renderOnboardingAvailability(false);
      return false;
    });
  }
  const pendingInitialization = onboardingInitialization;
  const available = await pendingInitialization;
  if (!available && !onboardingUnavailableNotified) {
    onboardingUnavailableNotified = true;
    notify("onboarding.unavailable");
  }
  return available;
}

function onboardingSaveStatus(key = "") {
  $('#onboardingSaveStatus').textContent = key ? message(key) : "";
}

function queueOnboardingUpdate(transform, announceSaved = true) {
  if (versionedDeletionInProgress) return Promise.resolve(false);
  const sequence = ++onboardingSaveSequence;
  onboardingSaveStatus("onboarding.saving");
  const save = async () => {
    if (!onboardingLayer || !onboardingApi) throw new Error("ONBOARDING_REPOSITORY_UNAVAILABLE");
    const storedSettings = (await onboardingLayer.repositories.appSettings.list())[0];
    if (!storedSettings) throw new Error("APP_SETTINGS_UNAVAILABLE");
    const current = onboardingApi.normalizeOnboardingSettings(storedSettings);
    const next = onboardingApi.normalizeOnboardingSettings(transform(current));
    const updated = { ...next, updatedAt: new Date().toISOString() };
    await onboardingLayer.repositories.appSettings.update(updated);
    onboardingSettings = updated;
    renderOnboardingMode();
    if (announceSaved && sequence === onboardingSaveSequence) onboardingSaveStatus("onboarding.saved");
    return true;
  };
  onboardingSaveQueue = onboardingSaveQueue.then(save, save).catch(() => {
    if (sequence === onboardingSaveSequence) onboardingSaveStatus("onboarding.saveError");
    return false;
  });
  return onboardingSaveQueue;
}

function renderOnboardingSelectionState() {
  const selected = $('input[name="onboardingExperience"]:checked')?.value ?? "";
  $$('[data-onboarding-selection-state]').forEach((state) => {
    state.textContent = message(state.dataset.onboardingSelectionState === selected ? "onboarding.selection.selected" : "onboarding.selection.notSelected");
  });
}

function renderOnboardingActivity() {
  if (!onboardingApi || !onboardingSettings) return;
  const activities = onboardingApi.activitiesForExperience(onboardingSettings.experienceLevel);
  const primary = $('#onboardingPrimaryActivity');
  const secondary = $('#onboardingSecondaryActivity');
  const unavailable = $('#onboardingUnavailableActivity');
  primary.dataset.activity = activities.primary;
  primary.textContent = message(`onboarding.activity.${activities.primary}`);
  if (activities.secondary) {
    secondary.hidden = false;
    secondary.dataset.activity = activities.secondary;
    secondary.textContent = message(`onboarding.activity.${activities.secondary}`);
  } else {
    secondary.hidden = true;
    delete secondary.dataset.activity;
  }
  unavailable.hidden = !activities.deepModeUnavailable;
  $('#onboardingActivitySummary').textContent = message("onboarding.activity.summary", {
    experience: message(`onboarding.experience.${onboardingSettings.experienceLevel}.title`),
  });
}

function showOnboardingStep(step, announce = true) {
  const dialog = $('#onboardingDialog');
  const safeStep = step === "activity" && !onboardingSettings?.onboardingExperienceSelected ? "experience" : step;
  const headings = {
    welcome: $('#onboardingWelcomeTitle'),
    experience: $('#onboardingExperienceTitle'),
    activity: $('#onboardingActivityTitle'),
  };
  const descriptions = {
    welcome: "onboardingWelcomeDescription",
    experience: "onboardingExperienceInstruction",
    activity: "onboardingActivityInstruction",
  };
  $$('[data-onboarding-step]').forEach((section) => { section.hidden = section.dataset.onboardingStep !== safeStep; });
  const heading = headings[safeStep];
  dialog.setAttribute("aria-labelledby", heading.id);
  dialog.setAttribute("aria-describedby", descriptions[safeStep]);
  $('#onboardingExperienceError').hidden = true;
  $('.onboarding-choice-group').removeAttribute("aria-invalid");
  if (safeStep === "experience") {
    $$('input[name="onboardingExperience"]').forEach((radio) => {
      radio.checked = Boolean(onboardingSettings?.onboardingExperienceSelected) && radio.value === onboardingSettings?.experienceLevel;
    });
    renderOnboardingSelectionState();
  }
  if (safeStep === "activity") renderOnboardingActivity();
  if (!dialog.open) dialog.showModal();
  if (announce) $('#onboardingStepAnnouncement').textContent = `${message("onboarding.progress", { current: safeStep === "welcome" ? 1 : safeStep === "experience" ? 2 : 3 })}: ${heading.textContent}`;
  window.setTimeout(() => heading.focus(), 0);
}

async function offerOnboarding() {
  if (!await ensureOnboardingData() || !onboardingSettings) return;
  const route = normalizeRoute(location.hash);
  if (!isApplicationRoute(route)) return;
  if (onboardingSettings.onboardingCompleted || onboardingSettings.onboardingSkipped) {
    if (route === "profile") await prepareDecisionColorAssessment(true);
    return;
  }
  if ($('#onboardingDialog').open) return;
  showOnboardingStep(onboardingSettings.onboardingStep);
}

function closeOnboarding(focusRoute = false) {
  const dialog = $('#onboardingDialog');
  if (dialog.open) dialog.close();
  if (focusRoute) {
    const heading = routeHeading(normalizeRoute(location.hash));
    if (heading) window.setTimeout(() => heading.focus(), 0);
  }
}

async function skipCurrentOnboarding() {
  if (!await ensureOnboardingData() || !onboardingApi) return;
  if (await queueOnboardingUpdate((current) => onboardingApi.skipOnboarding(current))) {
    closeOnboarding(true);
    if (normalizeRoute(location.hash) === "profile") await prepareDecisionColorAssessment(true);
  }
}

async function completeOnboardingActivity(activity) {
  if (!onboardingApi) return;
  let route = "#today";
  const saved = await queueOnboardingUpdate((current) => {
    const completion = onboardingApi.completeOnboarding(current, activity);
    route = completion.route;
    return completion.settings;
  });
  if (!saved) return;
  closeOnboarding();
  navigateTo(route);
}

async function deleteVersionedLocalData() {
  if (!await ensureOnboardingData() || !onboardingApi || !onboardingLayer) return false;
  versionedDeletionInProgress = true;
  decisionColorLoadSequence += 1;
  try {
    await settleVersionedWork();
    const freshSettings = await onboardingLayer.deleteAllLocalData();
    onboardingSettings = onboardingApi.normalizeOnboardingSettings(freshSettings);
    onboardingSaveQueue = Promise.resolve(true);
    decisionColorAssessment = null;
    decisionColorSaveQueue = Promise.resolve(null);
    decisionColorLoadQueue = Promise.resolve(null);
    invalidDecisionColorRecords = [];
    practiceRecords = [];
    invalidPracticeRecords = [];
    practiceCasesNeedingRecovery = new Set();
    activePracticeCaseId = null;
    pendingPracticeCaseId = null;
    activePracticeStepIndex = 0;
    practiceCompletedCount = 0;
    practiceSaveQueue = Promise.resolve(null);
    practiceAutosavePending = null;
    clearTimeout(practiceAutosaveTimer);
    practiceAutosaveTimer = null;
    companyRecords = [];
    companyModelRecords = [];
    companyEvidenceRecords = [];
    invalidCompanyRecords = [];
    activeCompanyId = null;
    pendingCompanyMissionId = null;
    activeCompanyModelId = null;
    activeCompanyPersisted = null;
    activeCompanyModelPersisted = null;
    companySaveQueue = Promise.resolve(null);
    companyAutosavePending = false;
    clearTimeout(companyAutosaveTimer);
    companyAutosaveTimer = null;
    legacyCompanyBackupReady = false;
    legacyCompanyBackupChecksum = null;
    legacyCompanyMigrationComplete = false;
    decisionDraftRecords = [];
    decisionSnapshotRecords = [];
    decisionAmendmentRecords = [];
    decisionRiskRecords = [];
    decisionReviewRecords = [];
    activeDecisionDraft = null;
    activeDecisionDraftPersisted = null;
    selectedSnapshotId = null;
    pendingDecisionCompanyId = null;
    decisionSaveQueue = Promise.resolve(null);
    clearTimeout(decisionAutosaveTimer);
    clearTimeout(decisionRadarTimer);
    decisionAutosaveTimer = null;
    decisionRadarTimer = null;
    try {
      localStorage.removeItem(COMPANY_MISSION_DRAFT_RECOVERY_KEY);
      localStorage.removeItem(DECISION_DRAFT_RECOVERY_KEY);
    } catch { /* IndexedDB deletion remains authoritative. */ }
    renderDecisionColorRecovery();
    renderPracticeRecovery();
    renderCompanyMissionRecovery();
    renderOnboardingMode();
    updateActivity();
    return true;
  } catch {
    return false;
  } finally {
    versionedDeletionInProgress = false;
  }
}

function routeHeading(route) {
  const section = $(`[data-route="${route}"]`, isApplicationRoute(route) ? $('#appMain') : $('#publicMain'));
  return section?.querySelector("h1") ?? null;
}

function updateRoute(focusHeading = true) {
  const rawRoute = hashRoute(location.hash);
  const route = normalizeRoute(location.hash);
  const applicationRoute = isApplicationRoute(route);

  $('#publicHeader').hidden = applicationRoute;
  $('#publicMain').hidden = applicationRoute;
  $('#appShell').hidden = !applicationRoute;
  $$('.public-route').forEach((section) => { section.hidden = section.dataset.route !== route; });
  $$('.app-route').forEach((section) => { section.hidden = section.dataset.route !== route; });

  $$('[data-public-nav]').forEach((link) => {
    if (link.dataset.publicNav === route) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  $$('[data-app-route]').forEach((link) => {
    if (link.dataset.appRoute === route) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });

  if (route === "decisions") {
    setDecisionTab(decisionSubview(location.hash), false);
    void prepareDecisionSnapshots();
  } else if (activeDecisionDraft) {
    writeDecisionDraftRecovery("route_change");
    void flushDecisionAutosave();
  }
  if (route === "today") void prepareTodayReviews();
  if (route === "decisions" && decisionSubview(location.hash) === "saved") renderReceipts();
  if (route === "practice") {
    const requestedCaseId = routeQueryParam(location.hash, "case");
    if (requestedCaseId) pendingPracticeCaseId = requestedCaseId;
    void preparePracticeMode();
  } else if (activePracticeCaseId) void flushPracticeAutosave();
  if (route === "companies") void prepareCompanyMission();
  else if (activeCompanyId) void flushCompanyAutosave();

  const heading = routeHeading(route);
  $('#skipLink').href = heading ? `#${heading.id}` : applicationRoute ? "#appMain" : "#publicMain";
  document.title = `${message(ROUTE_TITLE_KEYS[route])} — ${productConfig.name}`;
  if (rawRoute in { passport: 1, decision: 1, review: 1 }) history.replaceState(null, "", `#${route}${rawRoute === "review" ? "-saved" : ""}`);

  if (focusHeading && heading) {
    window.scrollTo({ top: 0 });
    window.setTimeout(() => heading.focus({ preventScroll: true }), 0);
  }
  if ($('#mobileNavDialog').open) {
    restoreMobileNavFocus = false;
    $('#mobileNavDialog').close();
  }
  if (!applicationRoute && $('#onboardingDialog').open) $('#onboardingDialog').close();
  if (route !== "profile" && $('#decisionColorShareDialog').open) $('#decisionColorShareDialog').close();
  if (applicationRoute) void offerOnboarding();
}

function navigateTo(hash, focusHeading = true) {
  if (location.hash === hash) updateRoute(focusHeading);
  else {
    suppressNextRouteFocus = !focusHeading;
    location.hash = hash;
  }
}

function updateConnectionStatus() {
  $('#offlineStatus').hidden = navigator.onLine !== false;
}

async function prepareOfflineShell() {
  const status = $('#offlineReadinessStatus');
  if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) {
    if (status) status.textContent = message("settings.offline.unavailable");
    return;
  }
  try {
    await navigator.serviceWorker.register("./service-worker.js", { scope: "./" });
    await navigator.serviceWorker.ready;
    if (status) status.textContent = message("settings.offline.ready");
  } catch {
    if (status) status.textContent = message("settings.offline.unavailable");
  }
}

function validReceipts() {
  return data.receipts.filter((receipt) => typeof receipt === "object" && receipt !== null && !Array.isArray(receipt));
}

function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function updateActivity() {
  $('#lessonStat').textContent = String(practiceCompletedCount);
  const currentMissionCount = companyModelRecords.filter((model) => companyRecords.some((company) => company.id === model.companyId && company.archivedAtOptional === null)).length;
  $('#passportStat').textContent = String(currentMissionCount + (legacyCompanyMigrationComplete ? 0 : data.passports.length));
  $('#receiptStat').textContent = String(decisionSnapshotRecords.length + (legacyCompanyMigrationComplete ? 0 : data.receipts.length));
  updateReviewQueue();
}

async function prepareTodayReviews() {
  const sequence = ++todayReviewLoadSequence;
  const action = $('#reviewQueueAction');
  $('#reviewQueueTitle').textContent = message("today.reviews.loading.heading");
  $('#reviewQueueBody').textContent = message("today.reviews.loading.body");
  action.hidden = true;
  action.closest('.review-queue')?.setAttribute("aria-busy", "true");
  if (!await ensureOnboardingData() || !onboardingLayer) {
    if (sequence === todayReviewLoadSequence) {
      $('#reviewQueueTitle').textContent = message("today.reviews.error.heading");
      $('#reviewQueueBody').textContent = message("today.reviews.error.body");
      action.hidden = false;
      action.textContent = message("today.reviews.error.action");
      action.href = "#decisions-saved";
      action.closest('.review-queue')?.removeAttribute("aria-busy");
    }
    return;
  }
  try {
    const [snapshots, reviews, migrated] = await Promise.all([
      onboardingLayer.repositories.decisionSnapshots.list(),
      onboardingLayer.repositories.decisionReviews.list(),
      currentLegacyMigrationComplete(),
    ]);
    if (sequence !== todayReviewLoadSequence) return;
    decisionSnapshotRecords = snapshots.sort((left, right) => right.lockedAt.localeCompare(left.lockedAt));
    decisionReviewRecords = reviews;
    legacyCompanyMigrationComplete = migrated;
    action.closest('.review-queue')?.removeAttribute("aria-busy");
    updateActivity();
  } catch {
    if (sequence !== todayReviewLoadSequence) return;
    $('#reviewQueueTitle').textContent = message("today.reviews.error.heading");
    $('#reviewQueueBody').textContent = message("today.reviews.error.body");
    action.hidden = false;
    action.textContent = message("today.reviews.error.action");
    action.href = "#decisions-saved";
    action.closest('.review-queue')?.removeAttribute("aria-busy");
  }
}

function dueReceipts() {
  const todayKey = localDateKey();
  const versioned = dueDecisionSnapshots(decisionSnapshotRecords, decisionReviewRecords, todayKey);
  const legacy = legacyCompanyMigrationComplete ? [] : validReceipts().filter((receipt) => isReceiptDue(receipt, todayKey));
  return [...versioned, ...legacy];
}

function decisionReviewForSnapshot(snapshotId) {
  return decisionReviewRecords
    .filter((item) => item.snapshotId === snapshotId)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0] ?? null;
}

function updateReviewQueue() {
  const due = dueReceipts();
  const hasDue = due.length > 0;
  const headingKey = !hasDue ? "today.reviews.heading.none" : due.length === 1 ? "today.reviews.heading.one" : "today.reviews.heading.many";
  $('#reviewQueueTitle').textContent = message(headingKey, { count: due.length });
  $('#reviewQueueBody').textContent = message(hasDue ? "today.reviews.body.some" : "today.reviews.body.none");
  const action = $('#reviewQueueAction');
  action.hidden = false;
  action.textContent = message(hasDue ? "today.reviews.action.some" : "today.reviews.action.none");
  action.href = hasDue ? "#decisions-saved" : "#practice";
}

function setDecisionTab(tab, focus = true) {
  const saved = tab === "saved";
  const newTab = $('#decisionNewTab');
  const savedTab = $('#decisionSavedTab');
  newTab.setAttribute("aria-selected", String(!saved));
  savedTab.setAttribute("aria-selected", String(saved));
  newTab.tabIndex = saved ? -1 : 0;
  savedTab.tabIndex = saved ? 0 : -1;
  $('#decisionNewPanel').hidden = saved;
  $('#decisionSavedPanel').hidden = !saved;
  if (saved) renderDecisionSnapshots();
  if (focus) (saved ? savedTab : newTab).focus();
}

function selectDecisionTab(tab) {
  setDecisionTab(tab);
  const hash = tab === "saved" ? "#decisions-saved" : "#decisions";
  if (location.hash !== hash) history.pushState(null, "", hash);
}

function openConfirmation(trigger, options) {
  const dialog = $('#confirmDialog');
  confirmTrigger = trigger;
  confirmAction = options.onAccept;
  $('#confirmDialogTitle').textContent = message(options.titleKey);
  $('#confirmDialogBody').textContent = message(options.bodyKey);
  $('#confirmDialogAccept').textContent = message(options.acceptKey);
  $('#confirmDialogAccept').className = `button ${options.destructive === false ? "button-primary" : "button-danger"}`;
  const downloadButton = $('#confirmDialogDownload');
  downloadButton.hidden = options.offerExport !== true;
  dialog.showModal();
  $('#confirmDialogCancel').focus();
}

function formHasMeaningfulInput(form) {
  return [...form.elements].some((control) => control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement ? isFormControlMeaningful(control) : false);
}

function practiceRecordsForCase(caseId) {
  return practiceRecords
    .filter((record) => record.practiceCaseId === caseId)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

function practiceRecordForCase(caseId) {
  return practiceRecordsForCase(caseId)[0] ?? null;
}

function replacePracticeRecord(updated) {
  practiceRecords = [...practiceRecords.filter((record) => record.id !== updated.id), updated];
}

function activePracticeCase() {
  return onboardingApi?.practiceCaseById(activePracticeCaseId ?? "") ?? null;
}

function activePracticeProgress() {
  return activePracticeCaseId ? practiceRecordForCase(activePracticeCaseId) : null;
}

function practiceProgressStatus(progress) {
  if (!progress || !onboardingApi) return message("practice.status.notStarted");
  const count = onboardingApi.completedPracticeStepCount(progress);
  if (onboardingApi.isPracticeCaseComplete(progress)) return message("practice.status.completed");
  return count === 0 ? message("practice.status.notStarted") : message("practice.status.unfinished", { count });
}

function updatePracticeActivityCount() {
  if (!onboardingApi) return;
  practiceCompletedCount = onboardingApi.PRACTICE_CASES.filter((practiceCase) => {
    const progress = practiceRecordForCase(practiceCase.id);
    return progress && onboardingApi.isPracticeCaseComplete(progress);
  }).length;
  updateActivity();
}

function showPracticeRouteState(state, bodyKey = "practice.error.body") {
  $('#practiceLoading').hidden = state !== "loading";
  $('#practiceError').hidden = state !== "error";
  $('#practiceCaseChooser').hidden = state !== "chooser";
  $('#practiceWorkspace').hidden = state !== "workspace";
  if (state === "error") $('#practiceErrorBody').textContent = message(bodyKey);
}

function renderPracticeCaseList() {
  if (!onboardingApi) return;
  const list = $('#practiceCaseList');
  list.replaceChildren();
  for (const practiceCase of onboardingApi.PRACTICE_CASES) {
    const needsRecovery = practiceCasesNeedingRecovery.has(practiceCase.id);
    const progress = practiceRecordForCase(practiceCase.id);
    const count = progress ? onboardingApi.completedPracticeStepCount(progress) : 0;
    const complete = progress ? onboardingApi.isPracticeCaseComplete(progress) : false;
    const actionKey = needsRecovery ? "practice.card.action.recovery" : complete ? "practice.card.action.review" : count > 0 ? "practice.card.action.continue" : "practice.card.action.start";
    const statusText = needsRecovery ? message("practice.status.recovery") : practiceProgressStatus(progress);
    const button = createElement("button", "practice-case-card");
    button.type = "button";
    button.dataset.practiceCaseId = practiceCase.id;
    button.disabled = needsRecovery;
    if (needsRecovery) button.setAttribute("aria-describedby", "practiceRecoveryMessage");
    button.append(
      createElement("span", "feature-label", message("practice.choose.eyebrow")),
      createElement("strong", "practice-case-name", practiceCase.title),
      createElement("span", "practice-case-description", practiceCase.description),
    );
    const footer = createElement("span", "practice-case-footer");
    footer.append(createElement("span", "practice-case-status", statusText), createElement("span", "practice-case-action", message(actionKey)));
    button.append(footer);
    if (!needsRecovery) button.addEventListener("click", () => { void openPracticeCase(practiceCase.id, true); });
    list.append(button);
  }
}

function renderPracticeRecovery() {
  const region = $('#practiceRecovery');
  region.hidden = invalidPracticeRecords.length === 0;
  if (invalidPracticeRecords.length === 0) return;
  $('#practiceRecoveryMessage').textContent = message(invalidPracticeRecords.length === 1 ? "practice.recovery.body.one" : "practice.recovery.body.many", { count: invalidPracticeRecords.length });
}

function renderPracticeSources(practiceCase) {
  const list = $('#practiceSourceList');
  list.replaceChildren();
  for (const source of practiceCase.sources) {
    const details = createElement("details", "practice-source-card");
    const summary = document.createElement("summary");
    const disclosureState = createElement("span", "", message("practice.source.open"));
    const factsId = `practice-source-${practiceCase.id}-${source.id}`;
    summary.setAttribute("aria-expanded", "false");
    summary.setAttribute("aria-controls", factsId);
    summary.append(createElement("strong", "", source.title), disclosureState);
    const facts = document.createElement("ul");
    facts.id = factsId;
    source.facts.forEach((fact) => facts.append(createElement("li", "", fact)));
    details.append(summary, facts);
    details.addEventListener("toggle", () => {
      summary.setAttribute("aria-expanded", String(details.open));
      disclosureState.textContent = message(details.open ? "practice.source.close" : "practice.source.open");
    });
    list.append(details);
  }
}

function renderPracticeRadar(progress) {
  const radar = onboardingApi.practiceRiskRadarView(progress);
  const list = $('#practiceRadarList');
  list.replaceChildren();
  for (const result of radar.areas) {
    const item = createElement("li", `practice-radar-item radar-${result.status}`);
    const heading = createElement("div", "practice-radar-item-heading");
    heading.append(
      createElement("strong", "", message(`practice.radar.area.${result.area}`)),
      createElement("span", "practice-radar-status", message(`practice.radar.status.${result.status}`)),
    );
    item.append(
      heading,
      createElement("p", "", message(`practice.radar.reason.${result.status}`)),
      createElement("small", "", message(`practice.radar.next.${result.status}`)),
    );
    list.append(item);
  }

  const topZone = radar.topZone;
  const topPanel = $('#practiceRadarTopZone');
  const noZone = $('#practiceRadarNoZone');
  topPanel.hidden = topZone === null;
  noZone.hidden = topZone !== null;
  if (topZone) {
    $('#practiceRadarTopZoneTitle').textContent = message(`riskRadar.zone.${topZone.zone}.name`);
    $('#practiceRadarTopZoneFrame').textContent = message(`riskRadar.zone.${topZone.zone}.frame`);
    const reasons = $('#practiceRadarTopZoneReasons');
    reasons.replaceChildren(...topZone.reasons.map((reason) => createElement("li", "", message(reason.messageKey))));
    $('#practiceRadarQuestion').textContent = message(topZone.reflectionQuestionKey);
  }

  const otherPanel = $('#practiceRadarOtherZones');
  otherPanel.hidden = radar.otherZones.length === 0;
  otherPanel.open = false;
  const otherList = $('#practiceRadarOtherZonesList');
  otherList.replaceChildren();
  if (radar.otherZones.length > 0) {
    $('#practiceRadarOtherZonesSummary').textContent = message(
      radar.otherZones.length === 1 ? "practice.radar.other.one" : "practice.radar.other.many",
      { count: radar.otherZones.length },
    );
    otherList.append(...radar.otherZones.map((result) => {
      const card = createElement("section", "risk-radar-other-card");
      card.append(
        createElement("h4", "", message(`riskRadar.zone.${result.zone}.name`)),
        createElement("p", "", message(`riskRadar.zone.${result.zone}.frame`)),
      );
      const reasons = createElement("ul", "risk-radar-reasons");
      reasons.append(...result.reasons.map((reason) => createElement("li", "", message(reason.messageKey))));
      card.append(reasons);
      return card;
    }));
  }
}

function renderPracticeStepNavigation(practiceCase, progress) {
  const list = $('#practiceStepNavigation');
  list.replaceChildren();
  practiceCase.questions.forEach((question, index) => {
    const completed = progress.completedSteps.includes(question.id);
    const current = index === activePracticeStepIndex;
    const item = document.createElement("li");
    const button = createElement("button", "practice-step-button");
    button.type = "button";
    if (current) button.setAttribute("aria-current", "step");
    button.append(
      createElement("span", "practice-step-number", String(index + 1)),
      createElement("span", "practice-step-name", question.sectionLabel),
      createElement("span", "practice-step-state", message(current ? "practice.step.state.current" : completed ? "practice.step.state.completed" : "practice.step.state.unfinished")),
    );
    button.addEventListener("click", () => { void moveToPracticeStep(index, true); });
    item.append(button);
    list.append(item);
  });
}

function renderPracticeProgressState() {
  const practiceCase = activePracticeCase();
  const progress = activePracticeProgress();
  if (!practiceCase || !progress) return;
  const question = practiceCase.questions[activePracticeStepIndex];
  if (!question) return;
  const completed = progress.completedSteps.includes(question.id);
  const submitting = $('#practiceQuestionForm').getAttribute("aria-busy") === "true";
  $('#practiceCaseStatus').textContent = practiceProgressStatus(progress);
  $('#practiceInterpretation').hidden = !completed;
  $('#practiceSubmit').textContent = message(submitting ? "practice.answer.submitting" : completed ? "practice.answer.update" : "practice.answer.submit");
  $('#practiceComplete').hidden = !onboardingApi.isPracticeCaseComplete(progress);
  renderPracticeStepNavigation(practiceCase, progress);
  renderPracticeRadar(progress);
  renderPracticeCaseList();
  updatePracticeActivityCount();
}

function renderPracticeQuestion(focusQuestion = false) {
  const practiceCase = activePracticeCase();
  const progress = activePracticeProgress();
  if (!practiceCase || !progress) return;
  activePracticeStepIndex = Math.max(0, Math.min(activePracticeStepIndex, practiceCase.questions.length - 1));
  const question = practiceCase.questions[activePracticeStepIndex];
  $('#practiceStepProgress').textContent = message("practice.step.progress", { current: activePracticeStepIndex + 1 });
  $('#practiceProgressBar').max = practiceCase.questions.length;
  $('#practiceProgressBar').value = activePracticeStepIndex + 1;
  $('#practiceQuestionSection').textContent = question.sectionLabel;
  $('#practiceQuestionTitle').textContent = question.prompt;
  $('#practiceQuestionHelper').textContent = question.helper;
  $('#practiceAnswer').value = onboardingApi.practiceAnswer(progress, question.id);
  $('#practiceAnswer').dataset.practiceCaseId = practiceCase.id;
  $('#practiceAnswer').dataset.practiceQuestionId = question.id;
  $('#practiceAnswer').removeAttribute("aria-invalid");
  $('#practiceAnswerError').hidden = true;
  $('#practiceInterpretationBody').textContent = question.interpretation;
  $('#practicePrevious').disabled = activePracticeStepIndex === 0;
  $('#practiceNext').hidden = activePracticeStepIndex === practiceCase.questions.length - 1;
  renderPracticeProgressState();
  if (focusQuestion) window.setTimeout(() => $('#practiceQuestionTitle').focus(), 0);
}

function renderPracticeWorkspace(focusHeading = false) {
  const practiceCase = activePracticeCase();
  const progress = activePracticeProgress();
  if (!practiceCase || !progress) return;
  showPracticeRouteState("workspace");
  $('#practiceCaseTitle').textContent = practiceCase.title;
  $('#practiceCaseDescription').textContent = practiceCase.description;
  $('#practiceWalkthroughNote').hidden = routeQueryParam(location.hash, "walkthrough") !== "1";
  renderPracticeSources(practiceCase);
  renderPracticeQuestion(false);
  if (focusHeading) {
    $('#practiceWorkspace').scrollIntoView({ block: "start" });
    window.setTimeout(() => $('#practiceCaseTitle').focus(), 0);
  }
}

async function preparePracticeMode() {
  const sequence = ++practiceLoadSequence;
  showPracticeRouteState("loading");
  if (!await ensureOnboardingData() || !onboardingLayer || !onboardingApi) {
    if (sequence === practiceLoadSequence) showPracticeRouteState("error");
    return;
  }
  try {
    await flushPracticeAutosave();
    const result = await onboardingLayer.repositories.practiceProgress.listRecoverably();
    if (sequence !== practiceLoadSequence) return;
    invalidPracticeRecords = result.invalidRecords;
    practiceCasesNeedingRecovery = new Set(onboardingApi.practiceRecoveryCaseIds(invalidPracticeRecords));
    renderPracticeRecovery();
    practiceRecords = result.records;
    updatePracticeActivityCount();
    if (pendingPracticeCaseId && onboardingApi.practiceCaseById(pendingPracticeCaseId)) {
      const caseId = pendingPracticeCaseId;
      pendingPracticeCaseId = null;
      await openPracticeCase(caseId, true);
      return;
    }
    if (activePracticeCaseId && !practiceCasesNeedingRecovery.has(activePracticeCaseId) && onboardingApi.practiceCaseById(activePracticeCaseId) && practiceRecordForCase(activePracticeCaseId)) {
      renderPracticeWorkspace(false);
      return;
    }
    const unfinished = onboardingApi.latestUnfinishedPracticeProgress(practiceRecords);
    if (unfinished) {
      activePracticeCaseId = unfinished.practiceCaseId;
      activePracticeStepIndex = onboardingApi.nextPracticeQuestionIndex(unfinished);
      renderPracticeWorkspace(false);
      return;
    }
    activePracticeCaseId = null;
    renderPracticeCaseList();
    showPracticeRouteState("chooser");
  } catch {
    if (sequence === practiceLoadSequence) showPracticeRouteState("error");
  }
}

async function ensurePracticeProgress(caseId) {
  if (practiceCasesNeedingRecovery.has(caseId)) throw new Error("PRACTICE_CASE_RECOVERY_REQUIRED");
  const existing = practiceRecordForCase(caseId);
  if (existing) return existing;
  const timestamp = new Date().toISOString();
  const created = onboardingApi.createPracticeProgress(`practice-progress:${caseId}`, caseId, timestamp);
  try {
    await onboardingLayer.repositories.practiceProgress.create(created);
    replacePracticeRecord(created);
    return created;
  } catch {
    const concurrent = (await onboardingLayer.repositories.practiceProgress.findByIndex("practiceCaseId", caseId))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0];
    if (!concurrent) throw new Error("PRACTICE_PROGRESS_CREATE_FAILED");
    replacePracticeRecord(concurrent);
    return concurrent;
  }
}

async function openPracticeCase(caseId, focusHeading = false) {
  if (!await ensureOnboardingData() || !onboardingApi?.practiceCaseById(caseId)) {
    showPracticeRouteState("error");
    return;
  }
  try {
    const progress = await ensurePracticeProgress(caseId);
    activePracticeCaseId = caseId;
    activePracticeStepIndex = onboardingApi.nextPracticeQuestionIndex(progress);
    renderPracticeWorkspace(focusHeading);
  } catch {
    showPracticeRouteState("error");
  }
}

async function updatePracticeProgressIfUnchanged(progressId, transform) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const current = await onboardingLayer.repositories.practiceProgress.get(progressId);
    if (!current) throw new Error("PRACTICE_PROGRESS_UNAVAILABLE");
    const updated = transform(current);
    if (await onboardingLayer.repositories.practiceProgress.updateIfUnchanged(updated, current)) return updated;
  }
  throw new Error("PRACTICE_WRITE_CONFLICT");
}

function practiceSaveStatus(key = "") {
  const status = $('#practiceSaveStatus');
  const nextText = key ? message(key) : "";
  if (status.textContent !== nextText) status.textContent = nextText;
}

function queuePracticeUpdate(progressId, transform, announceSaved = true) {
  if (versionedDeletionInProgress) return Promise.resolve(null);
  const sequence = ++practiceSaveSequence;
  practiceSaveStatus("practice.saving");
  const save = async () => {
    if (!onboardingLayer || !onboardingApi) throw new Error("PRACTICE_REPOSITORY_UNAVAILABLE");
    const updated = await updatePracticeProgressIfUnchanged(progressId, transform);
    replacePracticeRecord(updated);
    if (activePracticeProgress()?.id === updated.id) renderPracticeProgressState();
    if (announceSaved && sequence === practiceSaveSequence) practiceSaveStatus("practice.saved");
    return updated;
  };
  practiceSaveQueue = practiceSaveQueue.then(save, save).catch((error) => {
    if (sequence === practiceSaveSequence) practiceSaveStatus(error?.message === "PRACTICE_WRITE_CONFLICT" ? "practice.saveConflict" : "practice.saveError");
    return null;
  });
  return practiceSaveQueue;
}

function persistPendingPracticeAutosave() {
  const pending = practiceAutosavePending;
  practiceAutosavePending = null;
  practiceAutosaveTimer = null;
  if (!pending || !onboardingApi) return Promise.resolve(null);
  return queuePracticeUpdate(pending.progressId, (current) => onboardingApi.updatePracticeAnswer(
    current,
    pending.questionId,
    pending.answer,
    new Date().toISOString(),
  ));
}

function schedulePracticeAutosave() {
  const practiceCase = activePracticeCase();
  const progress = activePracticeProgress();
  const question = practiceCase?.questions[activePracticeStepIndex];
  if (!practiceCase || !progress || !question) return;
  const answer = $('#practiceAnswer').value;
  const preview = onboardingApi.updatePracticeAnswer(progress, question.id, answer, new Date().toISOString());
  replacePracticeRecord(preview);
  renderPracticeProgressState();
  practiceAutosavePending = { progressId: progress.id, questionId: question.id, answer };
  clearTimeout(practiceAutosaveTimer);
  practiceAutosaveTimer = window.setTimeout(() => { void persistPendingPracticeAutosave(); }, 350);
}

async function flushPracticeAutosave() {
  if (practiceAutosaveTimer !== null) clearTimeout(practiceAutosaveTimer);
  if (practiceAutosavePending) await persistPendingPracticeAutosave();
  await practiceSaveQueue;
}

function setPracticeSubmitting(submitting) {
  const form = $('#practiceQuestionForm');
  if (submitting) form.setAttribute("aria-busy", "true");
  else form.removeAttribute("aria-busy");
  $('#practiceSubmit').disabled = submitting;
  $('#practicePrevious').disabled = submitting || activePracticeStepIndex === 0;
  $('#practiceNext').disabled = submitting;
  renderPracticeProgressState();
}

async function moveToPracticeStep(index, focusQuestion = false) {
  await flushPracticeAutosave();
  const practiceCase = activePracticeCase();
  if (!practiceCase || index < 0 || index >= practiceCase.questions.length) return;
  activePracticeStepIndex = index;
  practiceSaveStatus("");
  renderPracticeQuestion(focusQuestion);
}

async function showPracticeCaseChooser(focusHeading = true) {
  await flushPracticeAutosave();
  activePracticeCaseId = null;
  if (routeQueryParam(location.hash, "case")) history.replaceState(null, "", "#practice");
  $('#practiceWalkthroughNote').hidden = true;
  renderPracticeCaseList();
  showPracticeRouteState("chooser");
  if (focusHeading) window.setTimeout(() => $('#practiceCaseChooserTitle').focus(), 0);
}

async function resetActivePracticeCase() {
  const practiceCase = activePracticeCase();
  if (!practiceCase || !onboardingLayer || !onboardingApi || practiceCasesNeedingRecovery.has(practiceCase.id) || versionedDeletionInProgress) return;
  await flushPracticeAutosave();
  try {
    const existing = await onboardingLayer.repositories.practiceProgress.findByIndex("practiceCaseId", practiceCase.id);
    const replacement = onboardingApi.createPracticeProgress(`practice-progress:${practiceCase.id}`, practiceCase.id, new Date().toISOString());
    const replaced = await onboardingLayer.repositories.practiceProgress.replaceCaseProgress(existing, replacement);
    if (!replaced) throw new Error("PRACTICE_WRITE_CONFLICT");
    practiceRecords = [...practiceRecords.filter((record) => record.practiceCaseId !== practiceCase.id), replacement];
    activePracticeStepIndex = 0;
    practiceSaveStatus("");
    renderPracticeWorkspace(true);
    notify("practice.reset.done");
  } catch {
    notify("practice.reset.error");
  }
}

function clearFormErrors(form, summary) {
  $$('[aria-invalid="true"]', form).forEach((field) => field.removeAttribute("aria-invalid"));
  $$('.field-error', form).forEach((error) => {
    error.textContent = "";
    error.hidden = true;
  });
  summary.querySelector("ul").replaceChildren();
  summary.hidden = true;
}

function showFormErrors(form, summary, errors) {
  clearFormErrors(form, summary);
  const list = summary.querySelector("ul");
  for (const { field, messageKey } of errors) {
    const text = message(messageKey);
    field.setAttribute("aria-invalid", "true");
    const fieldError = $(`#${field.getAttribute("aria-errormessage")}`);
    if (fieldError) {
      fieldError.textContent = text;
      fieldError.hidden = false;
    }
    const item = document.createElement("li");
    const link = createElement("a", "", text);
    link.href = `#${field.id}`;
    link.addEventListener("click", (event) => {
      event.preventDefault();
      field.focus();
    });
    item.append(link);
    list.append(item);
  }
  summary.hidden = false;
  summary.focus();
}

function activeCompanyRecord() {
  return companyRecords.find((company) => company.id === activeCompanyId) ?? null;
}

function activeCompanyModel() {
  return companyModelRecords.find((model) => model.id === activeCompanyModelId) ?? null;
}

function modelForCompany(companyId) {
  return companyModelRecords
    .filter((model) => model.companyId === companyId && model.supersededAtOptional === null)
    .sort((left, right) => right.version - left.version)[0] ?? null;
}

function evidenceForModel(model) {
  const ids = new Set(model?.evidenceIds ?? []);
  return companyEvidenceRecords.filter((evidence) => ids.has(evidence.id));
}

function replaceCompanyRecord(updated) {
  companyRecords = [...companyRecords.filter((company) => company.id !== updated.id), updated];
}

function replaceCompanyModel(updated) {
  companyModelRecords = [...companyModelRecords.filter((model) => model.id !== updated.id), updated];
}

function companyMissionEditableFingerprint(company, model) {
  if (!company || !model || !onboardingApi) return "";
  return JSON.stringify({
    companyId: company.id,
    modelId: model.id,
    name: company.name,
    tickerOptional: company.tickerOptional,
    notesOptional: company.notesOptional,
    fields: Object.fromEntries(onboardingApi.COMPANY_MISSION_FIELD_IDS.map((fieldId) => [fieldId, model[fieldId]])),
    unknownFieldIds: [...(model.unknownFieldIds ?? [])],
    sourceDraftOptional: model.sourceDraftOptional ?? null,
  });
}

function readCompanyMissionDraftRecovery() {
  if (!onboardingApi) return null;
  try {
    const raw = localStorage.getItem(COMPANY_MISSION_DRAFT_RECOVERY_KEY);
    if (!raw) return null;
    const recovery = JSON.parse(raw);
    if (recovery?.format !== "decision-learning-company-mission-recovery" || recovery.version !== 1) return null;
    const companyDraftValid = recovery.company && typeof recovery.company === "object"
      && typeof recovery.company.id === "string" && typeof recovery.company.name === "string"
      && (recovery.company.tickerOptional === null || typeof recovery.company.tickerOptional === "string")
      && (recovery.company.notesOptional === null || typeof recovery.company.notesOptional === "string")
      && typeof recovery.company.updatedAt === "string";
    if (!companyDraftValid || !onboardingApi.validateEntity("companyModels", recovery.model).ok) return null;
    if (!onboardingApi.validateEntity("companies", recovery.expectedCompany).ok || !onboardingApi.validateEntity("companyModels", recovery.expectedModel).ok) return null;
    if (recovery.model.companyId !== recovery.company.id) return null;
    if (recovery.expectedCompany.id !== recovery.company.id || recovery.expectedModel.id !== recovery.model.id) return null;
    return recovery;
  } catch {
    return null;
  }
}

function writeCompanyMissionDraftRecovery(desired, reason = "pending") {
  if (!desired || !onboardingApi || !activeCompanyPersisted || !activeCompanyModelPersisted) return false;
  try {
    const recovery = {
      format: "decision-learning-company-mission-recovery",
      version: 1,
      savedAt: new Date().toISOString(),
      reason,
      company: desired.company,
      model: desired.model,
      expectedCompany: activeCompanyPersisted,
      expectedModel: activeCompanyModelPersisted,
    };
    localStorage.setItem(COMPANY_MISSION_DRAFT_RECOVERY_KEY, JSON.stringify(recovery));
    return true;
  } catch {
    return false;
  }
}

function clearCompanyMissionDraftRecovery(company = null, model = null) {
  try {
    if (company && model) {
      const recovery = readCompanyMissionDraftRecovery();
      if (recovery && companyMissionEditableFingerprint(recovery.company, recovery.model) !== companyMissionEditableFingerprint(company, model)) return;
    }
    localStorage.removeItem(COMPANY_MISSION_DRAFT_RECOVERY_KEY);
  } catch { /* The saved IndexedDB record remains available if recovery cleanup is blocked. */ }
}

function restoreCompanyMissionDraft(companies, models) {
  const recovery = readCompanyMissionDraftRecovery();
  if (!recovery) return false;
  const persistedCompany = companies.find((company) => company.id === recovery.company.id);
  const persistedModel = models.find((model) => model.id === recovery.model.id && model.companyId === recovery.company.id);
  if (!persistedCompany || !persistedModel || persistedCompany.archivedAtOptional !== null) return false;
  if (companyMissionEditableFingerprint(recovery.company, recovery.model) === companyMissionEditableFingerprint(persistedCompany, persistedModel)) {
    clearCompanyMissionDraftRecovery();
    return false;
  }
  const { company: recoveredCompany, model: recoveredModel } = onboardingApi.mergeRecoveredCompanyMission(
    persistedCompany,
    persistedModel,
    recovery.company,
    recovery.model,
    recovery.expectedCompany,
    recovery.expectedModel,
    new Date().toISOString(),
  );
  replaceCompanyRecord(recoveredCompany);
  replaceCompanyModel(recoveredModel);
  activeCompanyId = persistedCompany.id;
  activeCompanyModelId = persistedModel.id;
  activeCompanyPersisted = persistedCompany;
  activeCompanyModelPersisted = persistedModel;
  renderCompanyMissionWorkspace(false);
  companySaveStatus("companies.recovery.restored");
  return true;
}

function renderCompanyMissionRecovery() {
  const region = $('#companyMissionRecovery');
  if (!region) return;
  region.hidden = invalidCompanyRecords.length === 0;
  if (invalidCompanyRecords.length === 0) return;
  $('#companyMissionRecoveryMessage').textContent = message(invalidCompanyRecords.length === 1 ? "companies.recovery.body.one" : "companies.recovery.body.many", { count: invalidCompanyRecords.length });
}

function showCompanyRouteState(state, bodyKey = "companies.error.body") {
  $('#companyMissionLoading').hidden = state !== "loading";
  $('#companyMissionError').hidden = state !== "error";
  $('#companyMissionLanding').hidden = state !== "landing";
  $('#companyMissionWorkspace').hidden = state !== "workspace";
  if (state === "error") $('#companyMissionErrorBody').textContent = message(bodyKey);
}

function companyMissionEvidence(model) {
  return evidenceForModel(model).filter((evidence) => evidence.companyIdOptional === model.companyId);
}

function companyCoverage(model) {
  return onboardingApi.companyMissionCoverage(model, companyMissionEvidence(model));
}

function companyCardStatus(model) {
  const coverage = companyCoverage(model);
  if (coverage.every((item) => item.status === "answered")) return "answered";
  if (coverage.some((item) => item.status === "open_question")) return "openQuestions";
  return "inProgress";
}

function duplicateCompanyCount(name, currentCompanyId = null) {
  const versioned = onboardingApi?.duplicateCompanyIds(companyRecords, name, currentCompanyId).length ?? 0;
  const normalized = name.trim().toLowerCase();
  const legacy = !legacyCompanyMigrationComplete && normalized
    ? data.passports.filter((passport) => typeof passport?.company === "string" && passport.company.trim().toLowerCase() === normalized).length
    : 0;
  return versioned + legacy;
}

function renderDuplicateWarning(input, warning, currentCompanyId = null) {
  const count = duplicateCompanyCount(input.value, currentCompanyId);
  warning.hidden = count === 0;
  warning.textContent = count === 0 ? "" : message(count === 1 ? "companies.duplicate.one" : "companies.duplicate.many", { count });
}

function createCompanyCard(company, model, archived = false) {
  const card = createElement("article", "company-card");
  card.dataset.companyId = company.id;
  const copy = document.createElement("div");
  const meta = [company.tickerOptional, message(`companies.card.status.${companyCardStatus(model)}`)].filter(Boolean).join(" · ");
  copy.append(createElement("h3", "", company.name), createElement("p", "", meta));
  const action = createElement("button", `button ${archived ? "button-secondary" : "button-quiet"}`, message(archived ? "companies.card.restore" : "companies.card.action"));
  action.type = "button";
  if (archived) action.addEventListener("click", () => { void restoreCompany(company, model, action); });
  else action.addEventListener("click", () => openCompanyMission(company.id, model.id, true));
  card.append(copy, action);
  return card;
}

function renderCompanyMissionList() {
  const list = $('#companyMissionList');
  const archivedList = $('#archivedCompanyList');
  list.replaceChildren();
  archivedList.replaceChildren();
  const companiesWithModels = companyRecords
    .map((company) => ({ company, model: modelForCompany(company.id) }))
    .filter((entry) => entry.model !== null)
    .sort((left, right) => right.company.updatedAt.localeCompare(left.company.updatedAt));
  const current = companiesWithModels.filter((entry) => entry.company.archivedAtOptional === null);
  const archived = companiesWithModels.filter((entry) => entry.company.archivedAtOptional !== null);
  current.forEach(({ company, model }) => list.append(createCompanyCard(company, model)));
  archived.forEach(({ company, model }) => archivedList.append(createCompanyCard(company, model, true)));
  $('#companyMissionEmpty').hidden = current.length > 0;
  $('#archivedCompaniesSection').hidden = archived.length === 0;
  updateActivity();
}

function renderLegacyCompanyImport() {
  const region = $('#legacyCompanyImport');
  const count = data.passports.length + data.receipts.length;
  region.hidden = count === 0 || legacyCompanyMigrationComplete;
  if (region.hidden) return;
  $('#legacyCompanyImportSummary').textContent = message(count === 1 ? "companies.legacy.summary.one" : "companies.legacy.summary.many", { count });
  $('#migrateLegacyCompanies').disabled = !legacyCompanyBackupReady;
}

function renderCompanyMissionLanding(focusHeading = false) {
  activeCompanyId = null;
  activeCompanyModelId = null;
  activeCompanyPersisted = null;
  activeCompanyModelPersisted = null;
  $('#companyRiskRadarPanel').hidden = true;
  renderLegacyCompanyImport();
  renderCompanyMissionList();
  showCompanyRouteState("landing");
  if (focusHeading) window.setTimeout(() => $('#savedCompaniesTitle').focus(), 0);
}

function renderCompanyUnknownState(model) {
  const unknowns = new Set(model.unknownFieldIds ?? []);
  $$('[data-company-unknown]').forEach((button) => {
    const selected = unknowns.has(button.dataset.companyUnknown);
    button.setAttribute("aria-pressed", String(selected));
    const state = $(`[data-company-unknown-state="${button.dataset.companyUnknown}"]`);
    state.textContent = message(selected ? "companies.unknown.selected" : "companies.unknown.notSelected");
  });
}

function renderCompanyCoverage(model) {
  const coverage = companyCoverage(model);
  const list = $('#companyCoverageList');
  const navigation = $('#companyMissionStepNavigation');
  list.replaceChildren();
  navigation.replaceChildren();
  coverage.forEach((item, index) => {
    const label = message(`companies.coverage.field.${item.fieldId}`);
    const status = message(`companies.coverage.status.${item.status}`);
    const row = document.createElement("li");
    row.append(createElement("strong", "", label), createElement("span", "", status));
    list.append(row);
    const navItem = document.createElement("li");
    const button = createElement("button", "", `${index + 1}. ${label} · ${status}`);
    button.type = "button";
    button.addEventListener("click", () => {
      const heading = $(`#company-step-${item.fieldId}-title`);
      heading?.scrollIntoView({ block: "start" });
      window.setTimeout(() => heading?.focus({ preventScroll: true }), 0);
    });
    navItem.append(button);
    navigation.append(navItem);
  });
}

function renderCompanySources(model) {
  const sources = companyMissionEvidence(model);
  const list = $('#companySourceList');
  list.replaceChildren();
  if (sources.length === 0) {
    list.append(createElement("p", "empty-copy", message("companies.source.empty")));
    return;
  }
  for (const source of sources) {
    const card = createElement("article", "company-source-card");
    const created = new Date(source.createdAt);
    const date = Number.isNaN(created.valueOf()) ? "" : created.toLocaleDateString(productConfig.locale);
    card.append(
      createElement("h4", "", source.title),
      createElement("small", "", message("companies.source.meta", { type: message(`companies.source.type.${source.sourceType}`), date })),
      createElement("p", "", source.note),
    );
    if (source.locatorOptional) card.append(createElement("p", "", source.locatorOptional));
    if (source.sourceUrlOptional) card.append(createElement("p", "", source.sourceUrlOptional));
    list.append(card);
  }
}

function companySaveStatus(key = "") {
  const status = $('#companyMissionSaveStatus');
  const text = key ? message(key) : "";
  if (status.textContent !== text) status.textContent = text;
}

function updateCompanySourceTypeHelp() {
  $('#companySourceTypeHelp').textContent = message(`companies.source.help.${$('#companySourceType').value}`);
}

function companySourceDraftFromForm() {
  return {
    title: $('#companySourceTitle').value,
    sourceType: $('#companySourceType').value,
    sourceUrl: $('#companySourceUrl').value,
    note: $('#companySourceNote').value,
    date: $('#companySourceDate').value,
    locator: $('#companySourceLocation').value,
  };
}

function updateActiveCompanySourceDraft() {
  const model = activeCompanyModel();
  if (!model) return;
  replaceCompanyModel({ ...model, sourceDraftOptional: companySourceDraftFromForm() });
  scheduleCompanyAutosave();
}

function renderCompanyMissionWorkspace(focusHeading = false) {
  const company = activeCompanyRecord();
  const model = activeCompanyModel();
  if (!company || !model) return;
  showCompanyRouteState("workspace");
  $('#companyMissionForm').hidden = false;
  $('#companyMissionTitle').textContent = company.name.trim() || activeCompanyPersisted?.name || message("companies.heading");
  $('#companyMissionMeta').textContent = message("companies.workspace.meta", { sourceCount: companyMissionEvidence(model).length });
  $('#companyName').value = company.name;
  $('#companyTicker').value = company.tickerOptional ?? "";
  $('#companyNote').value = company.notesOptional ?? "";
  for (const fieldId of onboardingApi.COMPANY_MISSION_FIELD_IDS) $(`#${fieldId}`).value = model[fieldId];
  const sourceDraft = model.sourceDraftOptional;
  $('#companySourceTitle').value = sourceDraft?.title ?? "";
  $('#companySourceType').value = sourceDraft?.sourceType ?? "filing";
  $('#companySourceUrl').value = sourceDraft?.sourceUrl ?? "";
  $('#companySourceNote').value = sourceDraft?.note ?? "";
  $('#companySourceDate').value = sourceDraft?.date ?? "";
  $('#companySourceLocation').value = sourceDraft?.locator ?? "";
  renderDuplicateWarning($('#companyName'), $('#companyEditDuplicateWarning'), company.id);
  renderCompanyUnknownState(model);
  renderCompanyCoverage(model);
  renderCompanySources(model);
  updateCompanySourceTypeHelp();
  $('#companyRiskRadarPanel').hidden = true;
  if (focusHeading) window.setTimeout(() => $('#companyMissionTitle').focus(), 0);
}

function openCompanyMission(companyId, modelId, focusHeading = false) {
  const company = companyRecords.find((record) => record.id === companyId);
  const model = companyModelRecords.find((record) => record.id === modelId && record.companyId === companyId);
  if (!company || !model || company.archivedAtOptional !== null) return;
  activeCompanyId = company.id;
  activeCompanyModelId = model.id;
  activeCompanyPersisted = company;
  activeCompanyModelPersisted = model;
  companySaveStatus("");
  renderCompanyMissionWorkspace(focusHeading);
}

async function currentLegacyMigrationComplete() {
  if (!persistedRaw || (data.passports.length === 0 && data.receipts.length === 0) || !onboardingApi || !onboardingLayer) return false;
  const checksum = await new onboardingApi.Sha256Hasher().hash(persistedRaw);
  const runs = await onboardingLayer.repositories.migrationRuns.findByIndex("sourceChecksum", checksum);
  return runs.some((run) => run.status === "completed");
}

async function prepareCompanyMission() {
  const sequence = ++companyLoadSequence;
  showCompanyRouteState("loading");
  if (!await ensureOnboardingData() || !onboardingLayer || !onboardingApi) {
    if (sequence === companyLoadSequence) showCompanyRouteState("error");
    return;
  }
  try {
    const [companyRead, modelRead, evidenceRead, migrated] = await Promise.all([
      onboardingLayer.repositories.companies.listRecoverably(),
      onboardingLayer.repositories.companyModels.listRecoverably(),
      onboardingLayer.repositories.evidence.listRecoverably(),
      currentLegacyMigrationComplete(),
    ]);
    if (sequence !== companyLoadSequence) return;
    companyRecords = companyRead.records;
    companyModelRecords = modelRead.records;
    companyEvidenceRecords = evidenceRead.records;
    invalidCompanyRecords = [
      ...companyRead.invalidRecords.map((record) => ({ store: "companies", ...record })),
      ...modelRead.invalidRecords.map((record) => ({ store: "companyModels", ...record })),
      ...evidenceRead.invalidRecords.map((record) => ({ store: "evidence", ...record })),
    ];
    legacyCompanyMigrationComplete = migrated;
    renderCompanyMissionRecovery();
    renderLegacyCompanyImport();
    if (pendingCompanyMissionId) {
      const company = companyRecords.find((record) => record.id === pendingCompanyMissionId && record.archivedAtOptional === null);
      const model = company ? modelForCompany(company.id) : null;
      pendingCompanyMissionId = null;
      if (company && model) {
        openCompanyMission(company.id, model.id, true);
        return;
      }
    }
    if (restoreCompanyMissionDraft(companyRead.records, modelRead.records)) return;
    const activeCompany = activeCompanyRecord();
    const activeModel = activeCompanyModel();
    if (activeCompany && activeModel && activeCompany.archivedAtOptional === null) {
      activeCompanyPersisted = activeCompany;
      activeCompanyModelPersisted = activeModel;
      renderCompanyMissionWorkspace(false);
      return;
    }
    const resumable = companyRecords
      .filter((company) => company.archivedAtOptional === null)
      .map((company) => ({ company, model: modelForCompany(company.id) }))
      .filter((entry) => entry.model && companyCoverage(entry.model).some((item) => item.status === "not_checked"))
      .sort((left, right) => right.company.updatedAt.localeCompare(left.company.updatedAt))[0];
    if (resumable?.model) {
      openCompanyMission(resumable.company.id, resumable.model.id, false);
      return;
    }
    renderCompanyMissionLanding(false);
  } catch {
    if (sequence === companyLoadSequence) showCompanyRouteState("error");
  }
}

async function createCompanyMissionFromEntry() {
  const form = $('#companyEntryForm');
  const summary = $('#companyEntryErrorSummary');
  if (!$('#companyEntryName').value.trim()) {
    showFormErrors(form, summary, [{ field: $('#companyEntryName'), messageKey: "companies.error.name" }]);
    return;
  }
  clearFormErrors(form, summary);
  if (!await ensureOnboardingData() || !onboardingLayer || !onboardingApi) {
    showCompanyRouteState("error");
    return;
  }
  const timestamp = new Date().toISOString();
  const records = onboardingApi.createCompanyMissionRecords(
    crypto.randomUUID(),
    crypto.randomUUID(),
    $('#companyEntryName').value,
    $('#companyEntryTicker').value,
    $('#companyEntryNote').value,
    timestamp,
  );
  try {
    await onboardingLayer.repositories.companies.createMission(records.company, records.model);
    companyRecords = [...companyRecords, records.company];
    companyModelRecords = [...companyModelRecords, records.model];
    form.reset();
    renderDuplicateWarning($('#companyEntryName'), $('#companyDuplicateWarning'));
    openCompanyMission(records.company.id, records.model.id, true);
    updateActivity();
  } catch {
    showCompanyRouteState("error");
  }
}

function updateActiveCompanyPreviewFromForm() {
  const company = activeCompanyRecord();
  const model = activeCompanyModel();
  if (!company || !model) return false;
  const updatedCompany = {
    ...company,
    name: $('#companyName').value,
    tickerOptional: $('#companyTicker').value.trim() || null,
    notesOptional: $('#companyNote').value || null,
    updatedAt: new Date().toISOString(),
  };
  replaceCompanyRecord(updatedCompany);
  renderDuplicateWarning($('#companyName'), $('#companyEditDuplicateWarning'), company.id);
  $('#companyMissionTitle').textContent = updatedCompany.name.trim() || company.name;
  return updatedCompany.name.trim() !== "";
}

function desiredCompanyMissionState() {
  const company = activeCompanyRecord();
  const model = activeCompanyModel();
  if (!company || !model) return null;
  return {
    company: { ...company, name: company.name.trim(), notesOptional: company.notesOptional || null },
    model: { ...model, unknownFieldIds: [...(model.unknownFieldIds ?? [])] },
  };
}

function companyMissionDraftIsPersisted() {
  const company = activeCompanyRecord();
  const model = activeCompanyModel();
  if (!company || !model || !activeCompanyPersisted || !activeCompanyModelPersisted) return false;
  if (company.name.trim() !== activeCompanyPersisted.name
    || company.tickerOptional !== activeCompanyPersisted.tickerOptional
    || company.notesOptional !== activeCompanyPersisted.notesOptional) return false;
  if (onboardingApi.COMPANY_MISSION_FIELD_IDS.some((fieldId) => model[fieldId] !== activeCompanyModelPersisted[fieldId])) return false;
  if (JSON.stringify(model.unknownFieldIds ?? []) !== JSON.stringify(activeCompanyModelPersisted.unknownFieldIds ?? [])) return false;
  return JSON.stringify(model.sourceDraftOptional ?? null) === JSON.stringify(activeCompanyModelPersisted.sourceDraftOptional ?? null);
}

function validateActiveCompanyName() {
  if ($('#companyName').value.trim()) return true;
  showFormErrors($('#companyMissionForm'), $('#companyMissionErrorSummary'), [{ field: $('#companyName'), messageKey: "companies.error.name" }]);
  return false;
}

function queueCompanyMissionUpdate(desired) {
  if (versionedDeletionInProgress || !activeCompanyPersisted || !activeCompanyModelPersisted) return Promise.resolve(null);
  const recoveryAvailable = writeCompanyMissionDraftRecovery(desired, "save_pending");
  const companyId = desired.company.id;
  const modelId = desired.model.id;
  const sequence = ++companySaveSequence;
  companySaveStatus("companies.saving");
  const save = async () => {
    if (!onboardingLayer || activeCompanyPersisted?.id !== companyId || activeCompanyModelPersisted?.id !== modelId) throw new Error("COMPANY_MISSION_UNAVAILABLE");
    const nextCompany = {
      ...activeCompanyPersisted,
      name: desired.company.name,
      tickerOptional: desired.company.tickerOptional,
      notesOptional: desired.company.notesOptional,
      updatedAt: desired.company.updatedAt,
    };
    const nextModel = {
      ...activeCompanyModelPersisted,
      ...Object.fromEntries(onboardingApi.COMPANY_MISSION_FIELD_IDS.map((fieldId) => [fieldId, desired.model[fieldId]])),
      unknownFieldIds: [...(desired.model.unknownFieldIds ?? [])],
      sourceDraftOptional: desired.model.sourceDraftOptional ?? null,
    };
    const updated = await onboardingLayer.repositories.companies.updateMissionIfUnchanged(nextCompany, activeCompanyPersisted, nextModel, activeCompanyModelPersisted);
    if (!updated) throw new Error("COMPANY_MISSION_WRITE_CONFLICT");
    activeCompanyPersisted = nextCompany;
    activeCompanyModelPersisted = nextModel;
    clearCompanyMissionDraftRecovery(nextCompany, nextModel);
    if (activeCompanyId === companyId) {
      renderCompanyCoverage(activeCompanyModel());
      renderCompanyMissionList();
    }
    if (sequence === companySaveSequence) companySaveStatus("companies.saved");
    return { company: nextCompany, model: nextModel };
  };
  companySaveQueue = companySaveQueue.then(save, save).catch((error) => {
    if (sequence === companySaveSequence) {
      const conflict = error?.message === "COMPANY_MISSION_WRITE_CONFLICT";
      companySaveStatus(recoveryAvailable ? (conflict ? "companies.saveConflict" : "companies.saveError") : "toast.storage.failed");
    }
    return null;
  });
  return companySaveQueue;
}

function persistPendingCompanyAutosave() {
  companyAutosaveTimer = null;
  if (!companyAutosavePending) return Promise.resolve(null);
  companyAutosavePending = false;
  const desired = desiredCompanyMissionState();
  return desired ? queueCompanyMissionUpdate(desired) : Promise.resolve(null);
}

function scheduleCompanyAutosave() {
  const validName = updateActiveCompanyPreviewFromForm();
  const model = activeCompanyModel();
  if (!model) return;
  renderCompanyCoverage(model);
  renderCompanyUnknownState(model);
  const recoveryAvailable = writeCompanyMissionDraftRecovery(desiredCompanyMissionState(), "autosave_pending");
  if (!validName) {
    clearTimeout(companyAutosaveTimer);
    companyAutosaveTimer = null;
    companyAutosavePending = false;
    companySaveStatus(recoveryAvailable ? "companies.saveError" : "toast.storage.failed");
    return;
  }
  companyAutosavePending = true;
  clearTimeout(companyAutosaveTimer);
  companyAutosaveTimer = window.setTimeout(() => { void persistPendingCompanyAutosave(); }, 350);
}

async function flushCompanyAutosave(includeRecoveredDraft = false) {
  if (includeRecoveredDraft && !companyAutosavePending && !companyMissionDraftIsPersisted()) {
    const recovery = readCompanyMissionDraftRecovery();
    const currentCompany = activeCompanyRecord();
    const currentModel = activeCompanyModel();
    if (recovery && currentCompany && currentModel
      && recovery.company.id === currentCompany.id && recovery.model.id === currentModel.id) {
      companyAutosavePending = true;
    }
  }
  if (companyAutosaveTimer !== null) clearTimeout(companyAutosaveTimer);
  if (companyAutosavePending) await persistPendingCompanyAutosave();
  await companySaveQueue;
}

async function addCompanySource() {
  const form = $('#companyMissionForm');
  const summary = $('#companyMissionErrorSummary');
  const errors = [];
  if (!$('#companySourceTitle').value.trim()) errors.push({ field: $('#companySourceTitle'), messageKey: "companies.error.sourceTitle" });
  if (!$('#companySourceNote').value.trim()) errors.push({ field: $('#companySourceNote'), messageKey: "companies.error.sourceNote" });
  let sourceUrl = null;
  let publishedAt = null;
  try { sourceUrl = onboardingApi.optionalSourceUrl($('#companySourceUrl').value); }
  catch { errors.push({ field: $('#companySourceUrl'), messageKey: "companies.error.sourceUrl" }); }
  try { publishedAt = onboardingApi.dateOnlyToUtc($('#companySourceDate').value); }
  catch { errors.push({ field: $('#companySourceDate'), messageKey: "companies.error.sourceDate" }); }
  if (errors.length > 0) {
    showFormErrors(form, summary, errors);
    return;
  }
  clearFormErrors(form, summary);
  await flushCompanyAutosave(true);
  if (!companyMissionDraftIsPersisted() || !activeCompanyPersisted || !activeCompanyModelPersisted || !onboardingLayer) return;
  const evidence = onboardingApi.createCompanyEvidence(
    crypto.randomUUID(),
    activeCompanyPersisted.id,
    $('#companySourceTitle').value,
    $('#companySourceType').value,
    sourceUrl,
    publishedAt,
    $('#companySourceLocation').value,
    $('#companySourceNote').value,
    new Date().toISOString(),
  );
  const nextModel = { ...activeCompanyModelPersisted, sourceDraftOptional: null, evidenceIds: [...activeCompanyModelPersisted.evidenceIds, evidence.id] };
  try {
    const saved = await onboardingLayer.repositories.companyModels.addEvidenceIfUnchanged(evidence, nextModel, activeCompanyModelPersisted);
    if (!saved) throw new Error("COMPANY_MISSION_WRITE_CONFLICT");
    companyEvidenceRecords = [...companyEvidenceRecords, evidence];
    activeCompanyModelPersisted = nextModel;
    replaceCompanyModel(nextModel);
    clearCompanyMissionDraftRecovery(activeCompanyPersisted, nextModel);
    renderCompanyMissionWorkspace(false);
    companySaveStatus("companies.saved");
  } catch (error) {
    companySaveStatus(error?.message === "COMPANY_MISSION_WRITE_CONFLICT" ? "companies.saveConflict" : "companies.saveError");
  }
}

async function archiveActiveCompany() {
  if (!validateActiveCompanyName()) return;
  await flushCompanyAutosave(true);
  if (!companyMissionDraftIsPersisted() || !activeCompanyPersisted || !onboardingLayer) return;
  const archived = { ...activeCompanyPersisted, archivedAtOptional: new Date().toISOString(), updatedAt: new Date().toISOString() };
  try {
    const saved = await onboardingLayer.repositories.companies.updateIfUnchanged(archived, activeCompanyPersisted);
    if (!saved) throw new Error("COMPANY_MISSION_WRITE_CONFLICT");
    replaceCompanyRecord(archived);
    clearCompanyMissionDraftRecovery(activeCompanyPersisted, activeCompanyModelPersisted);
    notify("companies.archived");
    renderCompanyMissionLanding(true);
  } catch {
    companySaveStatus("companies.saveConflict");
  }
}

async function restoreCompany(company, model, trigger) {
  if (!onboardingLayer) return;
  const restored = { ...company, archivedAtOptional: null, updatedAt: new Date().toISOString() };
  try {
    const saved = await onboardingLayer.repositories.companies.updateIfUnchanged(restored, company);
    if (!saved) throw new Error("COMPANY_MISSION_WRITE_CONFLICT");
    replaceCompanyRecord(restored);
    renderCompanyMissionList();
    notify("companies.restored");
    window.setTimeout(() => {
      const restoredCard = $$('[data-company-id]').find((card) => card.dataset.companyId === restored.id);
      (restoredCard?.querySelector("button") ?? $('#savedCompaniesTitle')).focus();
    }, 0);
  } catch {
    trigger.setAttribute("aria-describedby", "companyMissionErrorBody");
    showCompanyRouteState("error");
  }
}

function renderCompanyRiskRadar() {
  const model = activeCompanyModel();
  if (!model) return;
  const assessment = onboardingApi.evaluateRiskRadar(onboardingApi.riskRadarInputFromCompany(
    model,
    companyMissionEvidence(model),
    new Date().toISOString(),
  ));
  const list = $('#companyRiskRadarList');
  list.replaceChildren();
  for (const area of onboardingApi.RISK_AREAS) {
    const status = assessment.areaStatuses[area];
    const item = createElement("li", `practice-radar-item radar-${status}`);
    const heading = createElement("div", "practice-radar-item-heading");
    heading.append(
      createElement("strong", "", message(`companies.radar.area.${area}`)),
      createElement("span", "practice-radar-status", message(`companies.radar.status.${status}`)),
    );
    item.append(
      heading,
      createElement("p", "risk-radar-area-explanation", message(`companies.radar.area.${area}.explanation`)),
      createElement("p", "risk-radar-status-explanation", message(`companies.radar.reason.${status}`)),
    );
    if (status !== "clear") item.append(createElement("small", "risk-radar-next", message(`companies.radar.next.${area}`)));
    list.append(item);
  }

  const topZone = assessment.zoneResults[0] ?? null;
  const topPanel = $('#companyRiskRadarTopZone');
  const noZone = $('#companyRiskRadarNoZone');
  topPanel.hidden = topZone === null;
  noZone.hidden = topZone !== null;
  if (topZone) {
    $('#companyRiskRadarTopZoneTitle').textContent = message(`riskRadar.zone.${topZone.zone}.name`);
    $('#companyRiskRadarTopZoneFrame').textContent = message(`riskRadar.zone.${topZone.zone}.frame`);
    const reasons = $('#companyRiskRadarTopZoneReasons');
    reasons.replaceChildren(...topZone.reasons.map((reason) => createElement("li", "", message(reason.messageKey))));
    $('#companyRiskRadarQuestion').textContent = message(topZone.reflectionQuestionKey);
  }

  const otherZones = assessment.zoneResults.slice(1);
  const otherPanel = $('#companyRiskRadarOtherZones');
  otherPanel.hidden = otherZones.length === 0;
  otherPanel.open = false;
  if (otherZones.length > 0) {
    $('#companyRiskRadarOtherZonesSummary').textContent = message(
      otherZones.length === 1 ? "companies.radar.other.one" : "companies.radar.other.many",
      { count: otherZones.length },
    );
    const otherList = $('#companyRiskRadarOtherZonesList');
    otherList.replaceChildren(...otherZones.map((result) => {
      const card = createElement("section", "risk-radar-other-card");
      card.append(
        createElement("h4", "", message(`riskRadar.zone.${result.zone}.name`)),
        createElement("p", "", message(`riskRadar.zone.${result.zone}.frame`)),
      );
      const reasons = createElement("ul", "risk-radar-reasons");
      reasons.append(...result.reasons.map((reason) => createElement("li", "", message(reason.messageKey))));
      card.append(reasons);
      return card;
    }));
  }
  $('#companyMissionForm').hidden = true;
  $('#companyRiskRadarPanel').hidden = false;
  window.setTimeout(() => $('#companyRiskRadarTitle').focus(), 0);
}

async function downloadLegacyCompanyBackup() {
  if (!onboardingApi) return;
  const current = legacyStorageRepository.readRawSafely();
  if (!current.ok || !current.value) {
    $('#legacyCompanyMigrationStatus').textContent = message("companies.legacy.error");
    return;
  }
  const exportedAt = new Date().toISOString();
  const checksum = await new onboardingApi.Sha256Hasher().hash(current.value);
  const backup = {
    format: "decision-learning-legacy-backup",
    sourceKey: legacyStorageRepository.key,
    exportedAt,
    rawValue: current.value,
    checksum,
    parserVersion: 1,
  };
  download(`${productConfig.downloadSlug}-legacy-backup-${exportedAt.slice(0, 10)}.json`, JSON.stringify(backup, null, 2));
  legacyCompanyBackupReady = true;
  legacyCompanyBackupChecksum = checksum;
  renderLegacyCompanyImport();
  $('#legacyCompanyMigrationStatus').textContent = message("companies.legacy.backupReady");
}

async function migrateLegacyCompanyData() {
  if (!legacyCompanyBackupReady || !legacyCompanyBackupChecksum || !onboardingLayer || !onboardingApi) return;
  const current = legacyStorageRepository.readRawSafely();
  const approved = current.ok && await onboardingApi.legacySourceMatchesBackup(current.value, legacyCompanyBackupChecksum, new onboardingApi.Sha256Hasher());
  if (!approved) {
    legacyCompanyBackupReady = false;
    legacyCompanyBackupChecksum = null;
    renderLegacyCompanyImport();
    $('#legacyCompanyMigrationStatus').textContent = message("companies.legacy.backupChanged");
    return;
  }
  $('#legacyCompanyMigrationStatus').textContent = message("companies.legacy.importing");
  const result = await onboardingLayer.migration.migrate();
  if (result.status === "migrated" || result.status === "already_migrated") {
    $('#legacyCompanyMigrationStatus').textContent = message(result.status === "migrated" ? "companies.legacy.imported" : "companies.legacy.already");
    legacyCompanyMigrationComplete = true;
    await prepareCompanyMission();
    return;
  }
  $('#legacyCompanyMigrationStatus').textContent = message("companies.legacy.error");
}

function decisionValidationErrors(includeName = true) {
  const errors = [];
  if (includeName && !$('#decisionCompany').value.trim()) errors.push({ field: $('#decisionCompany'), messageKey: "decisions.error.name" });
  for (const index of fieldIndexesBelowLength(decisionFields.map((field) => field.value), 12)) {
    errors.push({ field: decisionFields[index], messageKey: "decisions.error.answer" });
  }
  return errors;
}

function resetDecisionForm() {
  $('#decisionForm').reset();
  $('#decisionConfidenceValue').value = "50%";
  clearFormErrors($('#decisionForm'), $('#decisionErrorSummary'));
  resetChallenge();
}

function resetChallenge() {
  $('#coachTitle').textContent = message("decisions.challenge.empty.heading");
  $('#coachText').textContent = message("decisions.challenge.empty.body");
}

function generateChallenge() {
  const errors = decisionValidationErrors(false);
  if (errors.length > 0) {
    showFormErrors($('#decisionForm'), $('#decisionErrorSummary'), errors);
    return null;
  }
  clearFormErrors($('#decisionForm'), $('#decisionErrorSummary'));
  const combined = decisionFields.map((field) => field.value.toLowerCase()).join(" ");
  let key = "skeptic";
  if (!/compet|rival|alternative|substitut/.test(combined)) key = "competition";
  else if (!/margin|profit|cash|cost|debt|economic/.test(combined)) key = "economics";
  else if (!/price|value|valuation|expensive|cheap|multiple|expect/.test(combined)) key = "expectations";
  const challenge = { title: message(`decisions.challenge.${key}.heading`), text: message(`decisions.challenge.${key}.body`) };
  $('#coachTitle').textContent = challenge.title;
  $('#coachText').textContent = challenge.text;
  $('#coachTitle').setAttribute("tabindex", "-1");
  $('#coachTitle').focus();
  return challenge;
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function receiptEntries() {
  return validReceipts().map((receipt, index) => ({ receipt, key: receiptKey(receipt, index) }));
}

function updateReceipt(targetKey, updates) {
  return saveData({ ...data, receipts: updateReceiptByKey(data.receipts, targetKey, updates) });
}

function renderEmptyReview() {
  const panel = $('#reviewPanel');
  panel.className = "review-panel empty-state";
  panel.replaceChildren(createElement("h2", "", message("state.empty.reviews.heading")), createElement("p", "", message("state.empty.reviews.body")));
}

function renderLegacyReceipts() {
  const entries = receiptEntries();
  const list = $('#receiptList');
  list.replaceChildren();
  $('#receiptCount').textContent = message("decisions.saved.count", { count: entries.length });
  if (entries.length === 0) {
    list.append(createElement("div", "empty-state", message("state.empty.decisions")));
    renderEmptyReview();
    return;
  }
  if (!entries.some((entry) => entry.key === selectedReceiptKey)) selectedReceiptKey = entries[0].key;
  for (const entry of entries) {
    const button = createElement("button", "receipt-item");
    const createdAt = new Date(entry.receipt.createdAt);
    const dateText = Number.isNaN(createdAt.valueOf()) ? "" : createdAt.toLocaleDateString(productConfig.locale);
    const reviewDate = typeof entry.receipt.reviewDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(entry.receipt.reviewDate)
      ? new Date(`${entry.receipt.reviewDate}T00:00:00`)
      : null;
    const reviewDateText = reviewDate && !Number.isNaN(reviewDate.valueOf()) ? reviewDate.toLocaleDateString(productConfig.locale) : "";
    const reviewStatus = reviewDateText
      ? message(isReceiptDue(entry.receipt, localDateKey()) ? "decisions.saved.reviewDue" : "decisions.saved.reviewScheduled", { date: reviewDateText })
      : "";
    button.type = "button";
    if (entry.key === selectedReceiptKey) button.setAttribute("aria-current", "true");
    button.append(createElement("strong", "", String(entry.receipt.company ?? "")), createElement("span", "", [dateText, Number.isFinite(entry.receipt.confidence) ? `${entry.receipt.confidence}%` : "", reviewStatus].filter(Boolean).join(" · ")));
    button.addEventListener("click", () => {
      selectedReceiptKey = entry.key;
      renderLegacyReceipts();
    });
    list.append(button);
  }
  const selected = entries.find((entry) => entry.key === selectedReceiptKey) ?? entries[0];
  renderReview(selected.receipt, selected.key);
}

function renderReview(receipt, key) {
  const panel = $('#reviewPanel');
  panel.className = "review-panel review-detail";
  panel.replaceChildren();
  const createdAt = new Date(receipt.createdAt);
  const meta = [Number.isNaN(createdAt.valueOf()) ? "" : createdAt.toLocaleString(productConfig.locale), Number.isFinite(receipt.confidence) ? `${receipt.confidence}%` : ""].filter(Boolean).join(" · ");
  panel.append(createElement("p", "eyebrow", message("decisions.review.original")), createElement("h2", "", String(receipt.company ?? "")), createElement("p", "", meta));
  const details = document.createElement("dl");
  const challengeText = typeof receipt.challenge === "object" && receipt.challenge !== null ? receipt.challenge.text : "";
  const fields = [
    ["decisions.field.state", message(`decisions.state.${DECISION_STATES.includes(receipt.state) ? receipt.state : "undecided"}.label`)],
    ["decisions.field.reason", receipt.thesis],
    ["decisions.field.expectations", receipt.expectations],
    ["decisions.field.concern", receipt.risk],
    ["decisions.field.change", receipt.evidence],
    ["decisions.field.challenge", challengeText],
  ];
  for (const [key, value] of fields) details.append(createElement("dt", "", message(key)), createElement("dd", "", String(value ?? "")));
  panel.append(details, createElement("h3", "", message("decisions.review.prompt")));

  const selectedOutcome = reviewOutcomeFor(receipt);
  const outcomes = createElement("div", "outcome-grid");
  outcomes.setAttribute("role", "group");
  outcomes.setAttribute("aria-label", message("decisions.review.prompt"));
  for (const code of REVIEW_OUTCOMES) {
    const button = createElement("button", "", message(`decisions.review.option.${code}`));
    button.type = "button";
    button.setAttribute("aria-pressed", String(selectedOutcome === code));
    button.addEventListener("click", () => {
      if (updateReceipt(key, reviewOutcomeUpdate(code))) renderReceipts();
    });
    outcomes.append(button);
  }
  panel.append(outcomes);
  if (receipt.outcome && !REVIEW_OUTCOMES.includes(receipt.outcome)) panel.append(createElement("p", "review-warning", message("decisions.review.legacy")));
  panel.append(createElement("p", "review-warning", message("decisions.review.warning")));

  const noteLabel = createElement("label", "review-note-label", message("decisions.review.note.label"));
  const note = createElement("textarea", "review-note");
  note.rows = 5;
  note.placeholder = message("decisions.review.note.placeholder");
  note.value = reviewDrafts.read(key, String(receipt.reflection ?? ""));
  note.addEventListener("input", () => reviewDrafts.write(key, note.value));
  noteLabel.append(note);
  const save = createElement("button", "button button-primary", message("decisions.review.save"));
  save.type = "button";
  save.addEventListener("click", () => {
    if (updateReceipt(key, { reflection: note.value.trim() })) {
      reviewDrafts.clear(key);
      notify("decisions.review.saved");
    }
  });
  panel.append(noteLabel, save);
}

const DECISION_INTENT_CODES = ["watch", "learn_more", "wait", "consider", "review_existing", "pass"];
const WHY_NOW_CODES = ["company_update", "price_move", "social_buzz", "recommendation", "planned_review", "recover_loss", "other"];
const PERSONAL_FIT_CODES = ["yes", "no", "not_sure", "not_applicable"];
const DECISION_TEXT_FIELDS = [
  ["whyNowExplanation", "decisionWhyNow"],
  ["coreBelief", "decisionCoreBelief"],
  ["mustHappen", "decisionMustHappen"],
  ["biggestConcern", "decisionBiggestConcern"],
  ["changeMindCondition", "decisionChangeMind"],
];

function clearDecisionDraftRecovery(draftId = null) {
  try {
    if (draftId !== null) {
      const raw = localStorage.getItem(DECISION_DRAFT_RECOVERY_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.draft?.id !== draftId) return;
    }
    localStorage.removeItem(DECISION_DRAFT_RECOVERY_KEY);
  } catch { /* Invalid recovery bytes remain available through the full local export. */ }
}

function writeDecisionDraftRecovery(reason) {
  if (!activeDecisionDraft || !activeDecisionDraftPersisted || !onboardingApi) return false;
  if (!onboardingApi.decisionDraftHasUnpersistedChanges(activeDecisionDraft, activeDecisionDraftPersisted)) {
    clearDecisionDraftRecovery(activeDecisionDraft.id);
    return true;
  }
  try {
    localStorage.setItem(DECISION_DRAFT_RECOVERY_KEY, JSON.stringify({
      format: "decision-draft-recovery-v1",
      savedAt: new Date().toISOString(),
      reason,
      draft: activeDecisionDraft,
      expectedPersisted: activeDecisionDraftPersisted,
    }));
    return true;
  } catch {
    return false;
  }
}

function readDecisionDraftRecovery() {
  if (!onboardingApi) return null;
  try {
    const raw = localStorage.getItem(DECISION_DRAFT_RECOVERY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.format !== "decision-draft-recovery-v1") return null;
    const draft = onboardingApi.validateDecisionDraft(parsed.draft);
    const expected = onboardingApi.validateDecisionDraft(parsed.expectedPersisted);
    if (!draft.ok || !expected.ok || draft.value.id !== expected.value.id) return null;
    return { draft: draft.value, expectedPersisted: expected.value };
  } catch {
    return null;
  }
}

function restoreDecisionDraftRecovery(drafts) {
  const recovery = readDecisionDraftRecovery();
  if (!recovery || !onboardingApi) return false;
  const stored = drafts.find((draft) => draft.id === recovery.draft.id);
  if (!stored || onboardingApi.isLockedDecisionDraft(stored)) return false;
  try {
    const recovered = onboardingApi.recoverDecisionDraft(recovery.draft, recovery.expectedPersisted, stored, new Date().toISOString());
    if (!onboardingApi.decisionDraftHasUnpersistedChanges(recovered, stored)) {
      clearDecisionDraftRecovery(stored.id);
      return false;
    }
    activeDecisionDraft = recovered;
    activeDecisionDraftPersisted = structuredClone(stored);
    renderDecisionDraftForm(false);
    setDecisionSaveStatus("decisions.recovery.restored");
    scheduleDecisionAutosave();
    return true;
  } catch {
    return false;
  }
}

function restoreActiveDecisionDraft(drafts) {
  if (!activeDecisionDraft || !activeDecisionDraftPersisted || !onboardingApi?.decisionDraftHasUnpersistedChanges(activeDecisionDraft, activeDecisionDraftPersisted)) return false;
  const stored = drafts.find((draft) => draft.id === activeDecisionDraft.id);
  if (!stored || onboardingApi.isLockedDecisionDraft(stored)) return false;
  try {
    activeDecisionDraft = onboardingApi.recoverDecisionDraft(activeDecisionDraft, activeDecisionDraftPersisted, stored, new Date().toISOString());
    activeDecisionDraftPersisted = structuredClone(stored);
    writeDecisionDraftRecovery("in_memory_restore");
    renderDecisionDraftForm(false);
    setDecisionSaveStatus("decisions.recovery.restored");
    scheduleDecisionAutosave();
    return true;
  } catch {
    return false;
  }
}

function buildRadioOptions(container, name, values, labelKey, selected, onChange) {
  container.replaceChildren();
  values.forEach((value) => {
    const label = createElement("label");
    const input = document.createElement("input");
    const text = createElement("span", "", message(`${labelKey}.${value}`));
    input.type = "radio";
    input.name = name;
    input.value = value;
    input.checked = String(selected ?? "") === String(value);
    input.addEventListener("change", onChange);
    label.append(input, text);
    container.append(label);
  });
}

function decisionSubjectName(record) {
  if (!record) return message("decisions.subject.placeholder");
  if (record.companyIdOptional) return companyRecords.find((company) => company.id === record.companyIdOptional)?.name ?? message("decisions.subject.unknownCompany");
  return onboardingApi?.practiceCaseById(record.practiceCaseIdOptional)?.title ?? message("decisions.subject.unknownPractice");
}

function unlockedDecisionDrafts() {
  return decisionDraftRecords.filter((draft) => !onboardingApi.isLockedDecisionDraft(draft)).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

function decisionEvidenceForDraft(draft = activeDecisionDraft) {
  if (!draft || !onboardingApi) return [];
  return companyEvidenceRecords.filter((evidence) => onboardingApi.decisionEvidenceMatchesDraft(evidence, draft));
}

function linkedDecisionEvidence(payload = activeDecisionDraft) {
  if (!payload) return [];
  const linked = new Set(payload.evidenceIds ?? []);
  return companyEvidenceRecords.filter((evidence) => linked.has(evidence.id));
}

function renderDecisionSubjectOptions() {
  const select = $('#decisionSubject');
  const previous = pendingDecisionCompanyId ? `company:${pendingDecisionCompanyId}` : select.value;
  select.replaceChildren(new Option(message("decisions.subject.placeholder"), ""));
  const companies = companyRecords.filter((company) => company.archivedAtOptional === null);
  if (companies.length) {
    const group = document.createElement("optgroup");
    group.label = message("nav.companies");
    companies.forEach((company) => group.append(new Option(company.name, `company:${company.id}`)));
    select.append(group);
  }
  const practice = document.createElement("optgroup");
  practice.label = message("nav.practice");
  onboardingApi.PRACTICE_CASES.forEach((practiceCase) => practice.append(new Option(message("decisions.subject.practiceOption", { title: practiceCase.title }), `practice:${practiceCase.id}`)));
  select.append(practice);
  if ([...select.options].some((option) => option.value === previous)) {
    select.value = previous;
    if (pendingDecisionCompanyId && previous === `company:${pendingDecisionCompanyId}`) pendingDecisionCompanyId = null;
  }
}

function renderDecisionDraftList() {
  const list = $('#decisionDraftList');
  list.replaceChildren();
  const drafts = unlockedDecisionDrafts();
  if (!drafts.length) return;
  list.append(createElement("h3", "", message("decisions.drafts.heading")));
  drafts.forEach((draft) => {
    const button = createElement("button", "receipt-item", decisionSubjectName(draft));
    button.type = "button";
    button.append(createElement("span", "", new Date(draft.updatedAt).toLocaleString(productConfig.locale)));
    button.addEventListener("click", () => openDecisionDraft(draft.id, true));
    list.append(button);
  });
}

function showDecisionStart(focus = false) {
  activeDecisionDraft = null;
  activeDecisionDraftPersisted = null;
  $('#decisionDraftPanel').hidden = true;
  $('#decisionPreLock').hidden = true;
  $('#decisionStartPanel').hidden = false;
  renderDecisionSubjectOptions();
  renderDecisionDraftList();
  if (focus) window.setTimeout(() => $('#decisionStartTitle').focus(), 0);
}

function setDecisionSaveStatus(key = "") {
  const status = $('#decisionSaveStatus');
  const text = key ? message(key) : "";
  if (status.textContent !== text) status.textContent = text;
}

function readRadio(name) {
  return $(`input[name="${name}"]:checked`)?.value ?? null;
}

function draftFromDecisionForm(base) {
  const moneyAnswer = readRadio("decisionMoneyFit");
  const essentialsAnswer = readRadio("decisionEssentialsFit");
  return {
    ...base,
    intent: readRadio("decisionIntent"),
    whyNowTrigger: $('#decisionWhyNowTrigger').value || null,
    whyNowExplanation: $('#decisionWhyNow').value,
    coreBelief: $('#decisionCoreBelief').value,
    mustHappen: $('#decisionMustHappen').value,
    biggestConcern: $('#decisionBiggestConcern').value,
    changeMindCondition: $('#decisionChangeMind').value,
    reviewDateOptional: $('#decisionReviewDate').value || null,
    confidenceLevel: onboardingApi.confidenceLevel(Number(readRadio("decisionConfidence"))),
    urgencyLevel: onboardingApi.urgencyLevel(Number(readRadio("decisionUrgency"))),
    moneyNeededBeforeReviewAnswer: moneyAnswer,
    majorLossAffectsEssentialsAnswer: essentialsAnswer,
    moneyNeededBeforeReview: onboardingApi.personalFitBoolean(moneyAnswer),
    majorLossAffectsEssentials: onboardingApi.personalFitBoolean(essentialsAnswer),
    evidenceIds: $$('input[name="decisionEvidenceLink"]:checked').map((input) => input.value),
    openQuestionAcknowledged: false,
    currentStep: "draft",
    updatedAt: new Date().toISOString(),
  };
}

function currentDecisionRadar(draft = activeDecisionDraft) {
  if (!draft || !onboardingApi) return null;
  const model = draft.companyIdOptional
    ? companyModelRecords.filter((item) => item.companyId === draft.companyIdOptional && item.supersededAtOptional === null).sort((a, b) => b.version - a.version)[0] ?? null
    : null;
  return onboardingApi.evaluateRiskRadar(onboardingApi.riskRadarInputFromDecision(
    draft,
    model,
    linkedDecisionEvidence(draft),
    new Date().toISOString(),
    draft.practiceCaseIdOptional ? "practice" : "starter",
  ));
}

function renderDecisionRadarInto(container, radar) {
  container.replaceChildren();
  if (!radar) return;
  const list = document.createElement("ul");
  list.className = "risk-radar-list-compact";
  onboardingApi.RISK_AREAS.forEach((area) => list.append(createElement("li", "", message("decisions.radar.area", {
    area: message(`decisions.radar.area.${area}`),
    status: message(`decisions.radar.status.${radar.areaStatuses[area]}`),
  }))));
  container.append(list);
  if (radar.recommendedReflectionQuestionKeyOptional) {
    container.append(createElement("p", "snapshot-top-question", message("decisions.radar.top", { question: message(radar.recommendedReflectionQuestionKeyOptional) })));
  } else container.append(createElement("p", "snapshot-radar-note", message("decisions.radar.noZone")));
}

function scheduleDecisionRadar() {
  clearTimeout(decisionRadarTimer);
  decisionRadarTimer = setTimeout(() => renderDecisionRadarInto($('#decisionDraftRadar'), currentDecisionRadar()), 450);
}

function renderDecisionEvidence() {
  const container = $('#decisionEvidenceList');
  container.replaceChildren();
  const available = decisionEvidenceForDraft();
  if (!available.length) {
    container.append(createElement("p", "snapshot-radar-note", message("decisions.evidence.empty")));
    return;
  }
  const linked = new Set(activeDecisionDraft?.evidenceIds ?? []);
  available.forEach((evidence) => {
    const label = createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = "decisionEvidenceLink";
    input.value = evidence.id;
    input.checked = linked.has(evidence.id);
    input.addEventListener("change", handleDecisionFieldChange);
    label.append(input, createElement("span", "", `${evidence.title} · ${message(`companies.source.type.${evidence.sourceType}`)}`));
    container.append(label);
  });
}

function renderDecisionDraftForm(focus = false) {
  const draft = activeDecisionDraft;
  if (!draft) return;
  $('#decisionStartPanel').hidden = true;
  $('#decisionPreLock').hidden = true;
  $('#decisionDraftPanel').hidden = false;
  $('#decisionDraftTitle').textContent = decisionSubjectName(draft);
  $('#decisionDraftSubjectMeta').textContent = draft.practiceCaseIdOptional ? message("practice.fictionNote") : message("decisions.body");
  buildRadioOptions($('#decisionIntentOptions'), "decisionIntent", DECISION_INTENT_CODES, "decisions.intent", draft.intent, handleDecisionFieldChange);
  const trigger = $('#decisionWhyNowTrigger');
  trigger.replaceChildren(new Option(message("decisions.choose"), ""));
  WHY_NOW_CODES.forEach((code) => trigger.append(new Option(message(`decisions.whyNow.${code}`), code)));
  trigger.value = draft.whyNowTrigger ?? "";
  DECISION_TEXT_FIELDS.forEach(([field, id]) => { $(`#${id}`).value = draft[field]; });
  $('#decisionReviewDate').value = draft.reviewDateOptional ?? "";
  buildRadioOptions($('#decisionConfidenceOptions'), "decisionConfidence", [1, 2, 3, 4, 5], "decisions.confidence", draft.confidenceLevel, handleDecisionFieldChange);
  buildRadioOptions($('#decisionMoneyFitOptions'), "decisionMoneyFit", PERSONAL_FIT_CODES, "decisions.personalFit", draft.moneyNeededBeforeReviewAnswer ?? (draft.moneyNeededBeforeReview === true ? "yes" : draft.moneyNeededBeforeReview === false ? "no" : null), handleDecisionFieldChange);
  buildRadioOptions($('#decisionEssentialsFitOptions'), "decisionEssentialsFit", PERSONAL_FIT_CODES, "decisions.personalFit", draft.majorLossAffectsEssentialsAnswer ?? (draft.majorLossAffectsEssentials === true ? "yes" : draft.majorLossAffectsEssentials === false ? "no" : null), handleDecisionFieldChange);
  buildRadioOptions($('#decisionUrgencyOptions'), "decisionUrgency", [1, 2, 3, 4, 5], "decisions.urgency", draft.urgencyLevel, handleDecisionFieldChange);
  renderDecisionEvidence();
  renderDecisionRadarInto($('#decisionDraftRadar'), currentDecisionRadar(draft));
  clearFormErrors($('#decisionForm'), $('#decisionErrorSummary'));
  if (focus) window.setTimeout(() => $('#decisionDraftTitle').focus(), 0);
}

function openDecisionDraft(id, focus = false) {
  const draft = decisionDraftRecords.find((item) => item.id === id && !onboardingApi.isLockedDecisionDraft(item));
  if (!draft) return showDecisionStart(focus);
  activeDecisionDraft = structuredClone(draft);
  activeDecisionDraftPersisted = structuredClone(draft);
  renderDecisionDraftForm(focus);
}

function handleDecisionFieldChange() {
  if (!activeDecisionDraft) return;
  activeDecisionDraft = draftFromDecisionForm(activeDecisionDraft);
  if (!writeDecisionDraftRecovery("field_change")) setDecisionSaveStatus("toast.storage.failed");
  clearFormErrors($('#decisionForm'), $('#decisionErrorSummary'));
  scheduleDecisionAutosave();
  scheduleDecisionRadar();
}

function queueDecisionDraftSave() {
  if (!activeDecisionDraft || !activeDecisionDraftPersisted || versionedDeletionInProgress) return Promise.resolve(null);
  const sequence = ++decisionSaveSequence;
  const desired = structuredClone(activeDecisionDraft);
  const expectedId = desired.id;
  const save = async () => {
    if (!onboardingLayer || !activeDecisionDraftPersisted || activeDecisionDraftPersisted.id !== expectedId) throw new Error("DECISION_DRAFT_UNAVAILABLE");
    setDecisionSaveStatus("decisions.savingDraft");
    const saved = await onboardingLayer.repositories.decisionDrafts.updateIfUnchanged(desired, activeDecisionDraftPersisted);
    if (!saved) throw new Error("DECISION_DRAFT_CONFLICT");
    activeDecisionDraftPersisted = structuredClone(desired);
    decisionDraftRecords = [...decisionDraftRecords.filter((item) => item.id !== desired.id), structuredClone(desired)];
    if (!onboardingApi.decisionDraftHasUnpersistedChanges(activeDecisionDraft, desired)) clearDecisionDraftRecovery(desired.id);
    if (sequence === decisionSaveSequence) setDecisionSaveStatus("decisions.savedDraft");
    return desired;
  };
  decisionSaveQueue = decisionSaveQueue.then(save, save).catch((error) => {
    writeDecisionDraftRecovery(error?.message === "DECISION_DRAFT_CONFLICT" ? "write_conflict" : "write_failure");
    if (sequence === decisionSaveSequence) setDecisionSaveStatus(error?.message === "DECISION_DRAFT_CONFLICT" ? "decisions.saveConflict" : "decisions.saveError");
    return null;
  });
  return decisionSaveQueue;
}

function scheduleDecisionAutosave() {
  clearTimeout(decisionAutosaveTimer);
  decisionAutosaveTimer = setTimeout(() => { void queueDecisionDraftSave(); }, 550);
}

function flushDecisionAutosave() {
  if (!decisionAutosaveTimer) return decisionSaveQueue;
  clearTimeout(decisionAutosaveTimer);
  decisionAutosaveTimer = null;
  return queueDecisionDraftSave();
}

async function saveDecisionDraftAndReturn() {
  await flushDecisionAutosave();
  if (onboardingApi?.decisionDraftHasUnpersistedChanges(activeDecisionDraft, activeDecisionDraftPersisted)) {
    writeDecisionDraftRecovery("explicit_return_failed");
    const status = $('#decisionSaveStatus');
    status.tabIndex = -1;
    status.focus();
    return false;
  }
  showDecisionStart(true);
  return true;
}

async function createDecisionDraftFromSubject() {
  if (!await ensureOnboardingData() || !onboardingApi || !onboardingLayer) return;
  const value = $('#decisionSubject').value;
  if (!value) {
    $('#decisionSubjectError').hidden = false;
    $('#decisionSubject').setAttribute("aria-invalid", "true");
    $('#decisionSubject').focus();
    return;
  }
  const [kind, id] = value.split(":");
  const timestamp = new Date().toISOString();
  const draft = onboardingApi.createDecisionDraft(crypto.randomUUID(), {
    companyIdOptional: kind === "company" ? id : null,
    practiceCaseIdOptional: kind === "practice" ? id : null,
  }, timestamp);
  try {
    await onboardingLayer.repositories.decisionDrafts.create(draft);
    decisionDraftRecords.push(draft);
    openDecisionDraft(draft.id, true);
    updateActivity();
  } catch {
    $('#decisionSubjectError').textContent = message("decisions.saveError");
    $('#decisionSubjectError').hidden = false;
  }
}

async function prepareDecisionSnapshots() {
  const sequence = ++decisionLoadSequence;
  $('#decisionLoading').hidden = false;
  $('#decisionLoadError').hidden = true;
  $('#decisionStartPanel').hidden = true;
  $('#decisionDraftPanel').hidden = true;
  $('#decisionPreLock').hidden = true;
  if (!await ensureOnboardingData() || !onboardingLayer || !onboardingApi) {
    if (sequence === decisionLoadSequence) { $('#decisionLoading').hidden = true; $('#decisionLoadError').hidden = false; }
    return;
  }
  try {
    const [drafts, snapshots, amendments, risks, reviews, companies, models, evidence, migrated] = await Promise.all([
      onboardingLayer.repositories.decisionDrafts.list(),
      onboardingLayer.repositories.decisionSnapshots.list(),
      onboardingLayer.repositories.decisionAmendments.list(),
      onboardingLayer.repositories.riskAssessments.list(),
      onboardingLayer.repositories.decisionReviews.list(),
      onboardingLayer.repositories.companies.list(),
      onboardingLayer.repositories.companyModels.list(),
      onboardingLayer.repositories.evidence.list(),
      currentLegacyMigrationComplete(),
    ]);
    if (sequence !== decisionLoadSequence) return;
    decisionDraftRecords = drafts;
    decisionSnapshotRecords = snapshots.sort((a, b) => b.lockedAt.localeCompare(a.lockedAt));
    decisionAmendmentRecords = amendments;
    decisionRiskRecords = risks;
    decisionReviewRecords = reviews;
    companyRecords = companies;
    companyModelRecords = models;
    companyEvidenceRecords = evidence;
    legacyCompanyMigrationComplete = migrated;
    $('#decisionLoading').hidden = true;
    updateActivity();
    if (decisionSubview(location.hash) === "saved") {
      renderDecisionSnapshots();
      return;
    }
    if (pendingDecisionCompanyId) {
      showDecisionStart(false);
      return;
    }
    if (restoreActiveDecisionDraft(drafts) || restoreDecisionDraftRecovery(drafts)) return;
    const existing = activeDecisionDraft && drafts.find((item) => item.id === activeDecisionDraft.id && !onboardingApi.isLockedDecisionDraft(item));
    const latest = existing ?? unlockedDecisionDrafts()[0];
    if (latest) openDecisionDraft(latest.id, false);
    else showDecisionStart(false);
  } catch {
    if (sequence === decisionLoadSequence) { $('#decisionLoading').hidden = true; $('#decisionLoadError').hidden = false; }
  }
}

function decisionFieldElement(field) {
  const ids = {
    subject: "decisionSubject",
    intent: "decisionIntentOptions",
    whyNowTrigger: "decisionWhyNowTrigger",
    whyNowExplanation: "decisionWhyNow",
    coreBelief: "decisionCoreBelief",
    mustHappen: "decisionMustHappen",
    biggestConcern: "decisionBiggestConcern",
    changeMindCondition: "decisionChangeMind",
    reviewDateOptional: "decisionReviewDate",
    confidenceLevel: "decisionConfidenceOptions",
    urgencyLevel: "decisionUrgencyOptions",
    moneyNeededBeforeReviewAnswer: "decisionMoneyFitOptions",
    majorLossAffectsEssentialsAnswer: "decisionEssentialsFitOptions",
    evidenceIds: "decisionEvidenceTitle",
  };
  return $(`#${ids[field]}`) ?? $('#decisionDraftTitle');
}

function showDecisionLockIssues(issues) {
  const summary = $('#decisionErrorSummary');
  const list = $('ul', summary);
  list.replaceChildren();
  issues.forEach((issue) => {
    const field = decisionFieldElement(issue.field);
    const fieldKey = `decisions.field.${issue.field}`;
    let fieldLabel = issue.field;
    try { fieldLabel = message(fieldKey); } catch { /* Domain codes remain visible if new fields are introduced without UI copy. */ }
    const link = createElement("a", "", message("decisions.incompleteField", { field: fieldLabel }));
    if (!field.id) field.id = `decision-field-${issue.field}`;
    if (!field.matches("input, select, textarea, button, [tabindex]")) field.tabIndex = -1;
    field.setAttribute("aria-invalid", "true");
    link.href = `#${field.id}`;
    link.addEventListener("click", () => window.setTimeout(() => field.focus(), 0));
    const item = document.createElement("li");
    item.append(link);
    list.append(item);
  });
  summary.hidden = false;
  summary.focus();
}

function decisionSummaryRows(draft) {
  const fit = [draft.moneyNeededBeforeReviewAnswer, draft.majorLossAffectsEssentialsAnswer].map((value) => value ? message(`decisions.personalFit.${value}`) : message("decisions.radar.status.not_checked")).join(" · ");
  return [
    ["decisions.field.intent", draft.intent ? message(`decisions.intent.${draft.intent}`) : "—"],
    ["decisions.field.coreBelief", draft.coreBelief],
    ["decisions.field.mustHappen", draft.mustHappen],
    ["decisions.field.biggestConcern", draft.biggestConcern],
    ["decisions.field.changeMindCondition", draft.changeMindCondition],
    ["decisions.field.reviewDate", draft.reviewDateOptional ?? "—"],
    ["decisions.field.confidence", draft.confidenceLevel ? message(`decisions.confidence.${draft.confidenceLevel}`) : "—"],
    ["decisions.field.evidence", linkedDecisionEvidence(draft).map((item) => item.title).join(", ") || "—"],
    ["decisions.field.personalFit", fit],
    ["decisions.field.urgency", draft.urgencyLevel ? String(draft.urgencyLevel) : "—"],
  ];
}

function renderDecisionSummary(container, draft) {
  container.replaceChildren();
  decisionSummaryRows(draft).forEach(([key, value]) => container.append(createElement("dt", "", message(key)), createElement("dd", "", String(value))));
}

async function showDecisionPreLock() {
  if (!activeDecisionDraft) return;
  activeDecisionDraft = draftFromDecisionForm(activeDecisionDraft);
  const saved = await flushDecisionAutosave();
  if (!saved && onboardingApi.decisionDraftHasUnpersistedChanges(activeDecisionDraft, activeDecisionDraftPersisted)) return;
  const issues = onboardingApi.decisionDraftLockIssues(activeDecisionDraft);
  if (issues.length) {
    showDecisionLockIssues(issues);
    return;
  }
  const radar = currentDecisionRadar(activeDecisionDraft);
  renderDecisionSummary($('#decisionPreLockSummary'), activeDecisionDraft);
  renderDecisionRadarInto($('#decisionPreLockRadar'), radar);
  $('#decisionAcknowledge').checked = activeDecisionDraft.openQuestionAcknowledged === true;
  $('#decisionAcknowledgeError').hidden = true;
  $('#decisionDraftPanel').hidden = true;
  $('#decisionPreLock').hidden = false;
  window.setTimeout(() => $('#decisionPreLockTitle').focus(), 0);
}

function editDecisionSnapshot(focusId = "decisionDraftTitle") {
  $('#decisionPreLock').hidden = true;
  $('#decisionDraftPanel').hidden = false;
  window.setTimeout(() => $(`#${focusId}`)?.focus(), 0);
}

function answerDecisionTopQuestion() {
  const radar = currentDecisionRadar();
  const destination = decisionQuestionDestination(radar?.topPriorityZoneOptional, activeDecisionDraft);
  if (destination.route === "companies") {
    pendingCompanyMissionId = destination.recordId;
    navigateTo("#companies");
    return;
  }
  if (destination.route === "practice") {
    pendingPracticeCaseId = destination.recordId;
    navigateTo("#practice");
    return;
  }
  const focusId = destination.focusId;
  editDecisionSnapshot(focusId);
  if (focusId === "decisionEvidenceTitle") $('#decisionEvidenceCreator').open = true;
}

function openDecisionLockDialog(trigger) {
  const radar = currentDecisionRadar();
  if (radar?.topPriorityZoneOptional && !$('#decisionAcknowledge').checked) {
    $('#decisionAcknowledgeError').hidden = false;
    $('#decisionAcknowledge').focus();
    return;
  }
  decisionLockTrigger = trigger;
  $('#decisionLockAgreement').checked = false;
  $('#decisionLockConfirm').disabled = true;
  $('#decisionLockError').hidden = true;
  $('#decisionLockStatus').textContent = "";
  $('#decisionLockDialog').showModal();
  $('#decisionLockCancel').focus();
}

async function preserveDecisionSnapshot() {
  if (!$('#decisionLockAgreement').checked || !activeDecisionDraft || !onboardingApi || !onboardingLayer) {
    $('#decisionLockError').textContent = message("decisions.lock.required");
    $('#decisionLockError').hidden = false;
    return;
  }
  $('#decisionLockConfirm').disabled = true;
  $('#decisionLockStatus').textContent = message("decisions.lock.saving");
  try {
    await flushDecisionAutosave();
    const current = await onboardingLayer.repositories.decisionDrafts.get(activeDecisionDraft.id);
    if (!current || onboardingApi.isLockedDecisionDraft(current)) throw new Error("DECISION_DRAFT_UNAVAILABLE");
    if (onboardingApi.decisionDraftLockIssues(current).length) throw new Error("DECISION_DRAFT_INCOMPLETE");
    const radar = currentDecisionRadar(current);
    if (!radar || (radar.topPriorityZoneOptional && current.openQuestionAcknowledged !== true)) throw new Error("DECISION_OPEN_QUESTION_UNACKNOWLEDGED");
    const dependencies = { idGenerator: new onboardingApi.BrowserIdGenerator(), clock: new onboardingApi.SystemClock(), hasher: new onboardingApi.Sha256Hasher() };
    const snapshot = await onboardingApi.createDecisionSnapshot(current, productConfig.locale, dependencies);
    const risk = onboardingApi.riskAssessmentFromResult(crypto.randomUUID(), radar, { draftIdOptional: null, snapshotIdOptional: snapshot.id, createdAt: snapshot.lockedAt });
    const archived = onboardingApi.archiveDraftForSnapshot(current, snapshot.id, snapshot.lockedAt);
    const locked = await onboardingLayer.repositories.decisionDrafts.lockIfUnchanged(current, archived, snapshot, risk);
    if (!locked) throw new Error("DECISION_DRAFT_CONFLICT");
    selectedSnapshotId = snapshot.id;
    clearDecisionDraftRecovery(current.id);
    activeDecisionDraft = null;
    activeDecisionDraftPersisted = null;
    $('#decisionLockDialog').close();
    history.pushState(null, "", "#decisions-saved");
    setDecisionTab("saved", false);
    await prepareDecisionSnapshots();
    const heading = $('#reviewPanel h2');
    if (heading) { heading.tabIndex = -1; window.setTimeout(() => heading.focus(), 0); }
  } catch {
    $('#decisionLockError').textContent = message("decisions.lock.error");
    $('#decisionLockError').hidden = false;
    $('#decisionLockStatus').textContent = "";
    $('#decisionLockConfirm').disabled = false;
  }
}

function renderLockedRadar(container, risk) {
  if (!risk) {
    container.replaceChildren(createElement("p", "snapshot-radar-note", message("decisions.radar.status.not_checked")));
    return;
  }
  renderDecisionRadarInto(container, {
    areaStatuses: risk.areaStatuses,
    recommendedReflectionQuestionKeyOptional: risk.topPriorityZoneOptional ? `riskRadar.zone.${risk.topPriorityZoneOptional}.question` : null,
  });
}

function snapshotAmendments(snapshotId) {
  return decisionAmendmentRecords.filter((item) => item.snapshotId === snapshotId);
}

function renderSnapshotUpdates(container, snapshot) {
  container.replaceChildren();
  const comparisons = onboardingApi.decisionAmendmentComparisons(snapshot, snapshotAmendments(snapshot.id));
  if (!comparisons.length) {
    container.append(createElement("p", "snapshot-radar-note", message("decisions.locked.noUpdates")));
    return;
  }
  comparisons.forEach((update) => {
    const article = createElement("article", "amendment-card");
    article.append(createElement("h4", "", update.reasonForChange), createElement("p", "", new Date(update.createdAt).toLocaleString(productConfig.locale)));
    update.changes.forEach((change) => {
      const comparison = createElement("div", "amendment-comparison");
      comparison.append(createElement("strong", "", message(`decisions.field.${change.field}`)), createElement("span", "", `${message("decisions.amendment.before")}: ${formatDecisionAmendmentValue(change.field, change.before)}`), createElement("span", "", `${message("decisions.amendment.after")}: ${formatDecisionAmendmentValue(change.field, change.after)}`));
      article.append(comparison);
    });
    container.append(article);
  });
}

function formatDecisionAmendmentValue(field, value) {
  if (field === "intent" && typeof value === "string") return message(`decisions.intent.${value}`);
  if (field === "confidenceLevel" && typeof value === "number") return message(`decisions.confidence.${value}`);
  if (field === "evidenceIds" && Array.isArray(value)) {
    return value.map((id) => companyEvidenceRecords.find((item) => item.id === id)?.title ?? message("decisions.evidence.unknown")).join(", ") || message("decisions.evidence.none");
  }
  return String(value ?? "");
}

function decisionEvidenceForSnapshot(snapshot) {
  const linked = new Set(snapshot.immutablePayload.evidenceIds ?? []);
  if (snapshot.companyIdOptional) return companyEvidenceRecords.filter((evidence) => evidence.companyIdOptional === snapshot.companyIdOptional);
  return companyEvidenceRecords.filter((evidence) => evidence.companyIdOptional === null
    && (evidence.practiceCaseIdOptional === snapshot.practiceCaseIdOptional || (evidence.practiceCaseIdOptional == null && linked.has(evidence.id))));
}

function renderSnapshotReviewEditor(container, snapshot) {
  let persistedReview = decisionReviewForSnapshot(snapshot.id);
  if (!persistedReview) return;
  const section = createElement("section", "snapshot-review-editor");
  const phase = onboardingApi.decisionReviewPhase(persistedReview);
  const status = createElement("p", "decision-review-save-status");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  const saveUpdate = async (updated) => {
    const saved = await onboardingLayer.repositories.decisionReviews.updateIfUnchanged(updated, persistedReview);
    if (!saved) return false;
    persistedReview = updated;
    decisionReviewRecords = [...decisionReviewRecords.filter((item) => item.id !== updated.id), updated];
    return true;
  };

  if (phase === "blind") {
    const eyebrow = createElement("p", "feature-label", message("decisions.review.blind.eyebrow"));
    const heading = createElement("h3", "", message("decisions.review.blind.heading"));
    const intro = createElement("p", "snapshot-review-intro", message("decisions.review.blind.body"));
    const evidenceLabel = createElement("label", "", message("decisions.review.evidenceChanges"));
    const evidence = document.createElement("textarea"); evidence.rows = 3; evidence.value = persistedReview.evidenceChanges;
    const processLabel = createElement("label", "", message("decisions.review.processReflection"));
    const process = document.createElement("textarea"); process.rows = 3; process.value = persistedReview.processReflection;
    evidenceLabel.append(evidence); processLabel.append(process);
    const actions = createElement("div", "form-actions decision-review-actions");
    const save = createElement("button", "button button-secondary", message("decisions.review.saveDraft")); save.type = "button";
    const reveal = createElement("button", "button button-primary", message("decisions.review.reveal.action")); reveal.type = "button";
    reveal.disabled = !onboardingApi.blindReviewReady(persistedReview);
    const warning = createElement("p", "review-warning", message("decisions.review.reveal.warning"));

    save.addEventListener("click", async () => {
      save.disabled = true;
      reveal.disabled = true;
      status.textContent = message("decisions.review.saving");
      try {
        const updated = onboardingApi.saveBlindDecisionReview(persistedReview, { evidenceChanges: evidence.value, processReflection: process.value }, new Date().toISOString());
        if (!await saveUpdate(updated)) {
          status.textContent = message("decisions.review.saveConflict");
          return;
        }
        renderDecisionSnapshotDetail(snapshot);
        window.setTimeout(() => $('.snapshot-review-editor .button-primary', $('#reviewPanel'))?.focus(), 0);
      } catch (error) {
        status.textContent = message(String(error?.message ?? "").includes("REQUIRED") ? "decisions.review.required" : "decisions.review.saveError");
      } finally {
        save.disabled = false;
        reveal.disabled = !onboardingApi.blindReviewReady(persistedReview);
      }
    });

    reveal.addEventListener("click", async () => {
      save.disabled = true;
      reveal.disabled = true;
      status.textContent = message("decisions.review.reveal.saving");
      try {
        const updated = onboardingApi.revealDecisionReviewOutcome(persistedReview, new Date().toISOString());
        if (!await saveUpdate(updated)) {
          status.textContent = message("decisions.review.saveConflict");
          return;
        }
        renderDecisionSnapshotDetail(snapshot);
        window.setTimeout(() => $('.snapshot-review-editor input', $('#reviewPanel'))?.focus(), 0);
      } catch {
        status.textContent = message("decisions.review.reveal.error");
      } finally {
        save.disabled = false;
        reveal.disabled = !onboardingApi.blindReviewReady(persistedReview);
      }
    });

    actions.append(save, reveal);
    section.append(eyebrow, heading, intro, evidenceLabel, processLabel, warning, actions, status);
    container.append(section);
    return;
  }

  const preserved = createElement("section", "blind-review-preserved");
  preserved.append(createElement("h3", "", message("decisions.review.blind.preserved", {
    date: new Date(persistedReview.outcomeRevealedAtOptional).toLocaleString(productConfig.locale),
  })));
  const blindSummary = document.createElement("dl");
  blindSummary.append(
    createElement("dt", "", message("decisions.review.evidenceChanges")),
    createElement("dd", "", persistedReview.evidenceChanges),
    createElement("dt", "", message("decisions.review.processReflection")),
    createElement("dd", "", persistedReview.processReflection),
  );
  preserved.append(blindSummary);
  section.append(preserved);

  if (phase === "complete") {
    section.append(
      createElement("p", "feature-label", message("decisions.review.complete.eyebrow")),
      createElement("h3", "", message("decisions.review.complete.heading")),
      createElement("p", "snapshot-review-intro", message("decisions.review.complete.body")),
    );
    const outcomeSummary = document.createElement("dl");
    outcomeSummary.append(
      createElement("dt", "", message("decisions.review.complete.outcome")),
      createElement("dd", "", message(`decisions.review.outcome.${persistedReview.outcomeCategoryOptional}`)),
      createElement("dt", "", message("decisions.review.complete.fact")),
      createElement("dd", "", persistedReview.outcomeNoteOptional ?? "—"),
      createElement("dt", "", message("decisions.review.complete.lesson")),
      createElement("dd", "", persistedReview.lessonOptional ?? "—"),
    );
    section.append(outcomeSummary);
    container.append(section);
    return;
  }

  section.append(
    createElement("p", "feature-label", message("decisions.review.outcome.eyebrow")),
    createElement("h3", "", message("decisions.review.outcome.heading")),
    createElement("p", "snapshot-review-intro", message("decisions.review.outcome.body")),
  );
  const outcomeGroup = document.createElement("fieldset");
  outcomeGroup.className = "review-outcome-options";
  outcomeGroup.append(createElement("legend", "", message("decisions.review.outcome.legend")));
  onboardingApi.REVIEW_OUTCOME_CATEGORIES.forEach((category) => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio"; input.name = `review-outcome-${persistedReview.id}`; input.value = category;
    input.checked = persistedReview.outcomeCategoryOptional === category;
    label.append(input, createElement("span", "", message(`decisions.review.outcome.${category}`)));
    outcomeGroup.append(label);
  });
  const outcomeNoteLabel = createElement("label", "", message("decisions.review.outcome.note"));
  const outcomeNote = document.createElement("textarea"); outcomeNote.rows = 3; outcomeNote.value = persistedReview.outcomeNoteOptional ?? ""; outcomeNoteLabel.append(outcomeNote);
  const lessonLabel = createElement("label", "", message("decisions.review.outcome.lesson"));
  const lesson = document.createElement("textarea"); lesson.rows = 3; lesson.value = persistedReview.lessonOptional ?? ""; lessonLabel.append(lesson);
  const complete = createElement("button", "button button-primary", message("decisions.review.outcome.complete")); complete.type = "button";
  complete.addEventListener("click", async () => {
    complete.disabled = true;
    status.textContent = message("decisions.review.outcome.saving");
    try {
      const category = $(`input[name="review-outcome-${persistedReview.id}"]:checked`, outcomeGroup)?.value ?? "";
      const updated = onboardingApi.completeDecisionReview(persistedReview, { outcomeCategory: category, outcomeNote: outcomeNote.value, lesson: lesson.value }, new Date().toISOString());
      if (!await saveUpdate(updated)) {
        status.textContent = message("decisions.review.saveConflict");
        return;
      }
      renderDecisionSnapshotDetail(snapshot);
      updateReviewQueue();
      window.setTimeout(() => $('.snapshot-review-editor h3:last-of-type', $('#reviewPanel'))?.focus(), 0);
    } catch (error) {
      const detail = String(error?.message ?? "");
      status.textContent = message(detail.includes("REQUIRED") || detail.includes("CATEGORY") ? "decisions.review.outcome.required" : "decisions.review.outcome.error");
    } finally {
      complete.disabled = false;
    }
  });
  section.append(outcomeGroup, outcomeNoteLabel, lessonLabel, complete, status);
  container.append(section);
}

function renderDecisionSnapshotDetail(snapshot) {
  const panel = $('#reviewPanel');
  panel.className = "review-panel review-detail";
  panel.replaceChildren();
  const title = createElement("h2", "", message("decisions.locked.heading"));
  panel.append(createElement("p", "eyebrow", decisionSubjectName(snapshot)), title, createElement("p", "", message("decisions.locked.preserved", { date: new Date(snapshot.lockedAt).toLocaleString(productConfig.locale) })));
  const summary = document.createElement("dl");
  renderDecisionSummary(summary, snapshot.immutablePayload);
  panel.append(summary);
  if (snapshot.immutablePayload.intent === "wait" || snapshot.immutablePayload.intent === "pass") panel.append(createElement("p", "review-warning", message(`decisions.intent.${snapshot.immutablePayload.intent}.note`)));
  panel.append(createElement("h3", "", message("decisions.locked.evidence")));
  const evidenceList = document.createElement("ul");
  linkedDecisionEvidence(snapshot.immutablePayload).forEach((item) => evidenceList.append(createElement("li", "", `${item.title} · ${message(`companies.source.type.${item.sourceType}`)}`)));
  if (!evidenceList.childElementCount) evidenceList.append(createElement("li", "", "—"));
  panel.append(evidenceList, createElement("h3", "", message("decisions.locked.radar")));
  const radar = createElement("div", "locked-radar");
  renderLockedRadar(radar, decisionRiskRecords.find((item) => item.snapshotIdOptional === snapshot.id));
  panel.append(radar, createElement("p", "status-message status-success", message("decisions.locked.integrity")), createElement("p", "snapshot-radar-note", message("decisions.locked.integrityNote")), createElement("h3", "", message("decisions.locked.updates")));
  const updates = createElement("div", "amendment-history"); renderSnapshotUpdates(updates, snapshot); panel.append(updates);
  const actions = createElement("div", "form-actions");
  const addUpdate = createElement("button", "button button-primary", message("decisions.locked.addUpdate")); addUpdate.type = "button"; addUpdate.addEventListener("click", (event) => openDecisionAmendmentDialog(snapshot, event.currentTarget));
  const review = createElement("button", "button button-secondary", message("decisions.locked.review")); review.type = "button"; review.addEventListener("click", () => { void startSnapshotReview(snapshot); });
  const exportOne = createElement("button", "button button-secondary", message("decisions.locked.export")); exportOne.type = "button"; exportOne.addEventListener("click", () => exportSingleSnapshot(snapshot));
  const back = createElement("button", "button button-quiet", message("decisions.locked.return")); back.type = "button"; back.addEventListener("click", () => selectDecisionTab("new"));
  actions.append(addUpdate, review, exportOne, back); panel.append(actions);
  renderSnapshotReviewEditor(panel, snapshot);
}

function renderDecisionSnapshots() {
  const list = $('#receiptList');
  if (!list || !$('#reviewPanel')) return;
  list.replaceChildren();
  const legacyEntries = legacyCompanyMigrationComplete ? [] : receiptEntries();
  const total = decisionSnapshotRecords.length + legacyEntries.length;
  $('#receiptCount').textContent = message("decisions.saved.count", { count: total });
  if (total === 0) {
    list.append(createElement("div", "empty-state", message("state.empty.decisions")));
    renderEmptyReview();
    return;
  }
  const snapshotSelected = decisionSnapshotRecords.some((item) => item.id === selectedSnapshotId);
  const legacySelected = legacyEntries.some((entry) => entry.key === selectedReceiptKey);
  if (!snapshotSelected && !legacySelected) {
    selectedSnapshotId = decisionSnapshotRecords[0]?.id ?? null;
    selectedReceiptKey = selectedSnapshotId ? null : legacyEntries[0]?.key ?? null;
  }
  decisionSnapshotRecords.forEach((snapshot) => {
    const button = createElement("button", "receipt-item", decisionSubjectName(snapshot));
    button.type = "button";
    if (snapshot.id === selectedSnapshotId) button.setAttribute("aria-current", "true");
    const intentLabel = snapshot.immutablePayload.intent ? message(`decisions.intent.${snapshot.immutablePayload.intent}`) : "—";
    button.append(createElement("span", "", `${intentLabel} · ${new Date(snapshot.lockedAt).toLocaleDateString(productConfig.locale)}`));
    button.addEventListener("click", () => { selectedSnapshotId = snapshot.id; selectedReceiptKey = null; renderDecisionSnapshots(); });
    list.append(button);
  });
  legacyEntries.forEach((entry) => {
    const button = createElement("button", "receipt-item");
    const createdAt = new Date(entry.receipt.createdAt);
    const dateText = Number.isNaN(createdAt.valueOf()) ? "" : createdAt.toLocaleDateString(productConfig.locale);
    button.type = "button";
    if (entry.key === selectedReceiptKey) button.setAttribute("aria-current", "true");
    button.append(
      createElement("strong", "", String(entry.receipt.company ?? message("decisions.subject.unknownCompany"))),
      createElement("span", "", [message("decisions.saved.legacyLabel"), dateText].filter(Boolean).join(" · ")),
    );
    button.addEventListener("click", () => { selectedReceiptKey = entry.key; selectedSnapshotId = null; renderDecisionSnapshots(); });
    list.append(button);
  });
  const selected = decisionSnapshotRecords.find((item) => item.id === selectedSnapshotId);
  if (selected) renderDecisionSnapshotDetail(selected);
  else {
    const legacy = legacyEntries.find((entry) => entry.key === selectedReceiptKey) ?? legacyEntries[0];
    if (legacy) renderReview(legacy.receipt, legacy.key);
  }
}

function renderReceipts() { renderDecisionSnapshots(); }

async function startSnapshotReview(snapshot) {
  let review = decisionReviewForSnapshot(snapshot.id);
  try {
    if (!review) {
    const timestamp = new Date().toISOString();
      const proposed = { id: crypto.randomUUID(), schemaVersion: onboardingLayer.schemaVersion, snapshotId: snapshot.id, expectationResolutions: [], evidenceChanges: "", processReflection: "", outcomeRevealedAtOptional: null, outcomeCategoryOptional: null, outcomeNoteOptional: null, lessonOptional: null, completedAtOptional: null, createdAt: timestamp, updatedAt: timestamp };
      review = await onboardingLayer.repositories.decisionReviews.getOrCreate(proposed);
      decisionReviewRecords = [...decisionReviewRecords.filter((item) => item.snapshotId !== snapshot.id), review];
    }
  } catch {
    notify("decisions.review.saveError");
    return;
  }
  renderDecisionSnapshotDetail(snapshot);
  window.setTimeout(() => $('.snapshot-review-editor textarea', $('#reviewPanel'))?.focus(), 0);
}

function exportSingleSnapshot(snapshot) {
  const risk = decisionRiskRecords.find((item) => item.snapshotIdOptional === snapshot.id);
  if (!risk) return;
  const content = onboardingApi.createSingleDecisionSnapshotExport(snapshot, risk, snapshotAmendments(snapshot.id), linkedDecisionEvidence(snapshot.immutablePayload), new Date().toISOString());
  download(`${productConfig.downloadSlug}-decision-snapshot-${snapshot.lockedAt.slice(0, 10)}.json`, JSON.stringify(content, null, 2));
}

function openDecisionAmendmentDialog(snapshot, trigger) {
  selectedSnapshotId = snapshot.id;
  decisionAmendmentTrigger = trigger;
  const dialog = $('#decisionAmendmentDialog');
  dialog.dataset.snapshotId = snapshot.id;
  $('#decisionAmendmentReason').value = "";
  $('#decisionAmendmentError').hidden = true;
  const fields = $('#decisionAmendmentFields'); fields.replaceChildren();
  onboardingApi.DECISION_AMENDABLE_FIELDS.forEach((field) => {
    const label = createElement("label"); const input = document.createElement("input");
    input.type = "checkbox"; input.value = field; input.name = "decisionAmendmentField";
    input.addEventListener("change", renderDecisionAmendmentInputs);
    label.append(input, createElement("span", "", message(`decisions.field.${field}`))); fields.append(label);
  });
  renderDecisionAmendmentInputs(); dialog.showModal(); $('#decisionAmendmentCancel').focus();
}

function renderDecisionAmendmentInputs() {
  const container = $('#decisionAmendmentInputs'); container.replaceChildren();
  const snapshot = decisionSnapshotRecords.find((item) => item.id === $('#decisionAmendmentDialog').dataset.snapshotId);
  if (!snapshot) return;
  const effective = onboardingApi.decisionAmendmentEffectiveValues(snapshot, snapshotAmendments(snapshot.id));
  $$('input[name="decisionAmendmentField"]:checked').forEach((checkbox) => {
    const field = checkbox.value;
    if (field === "intent" || field === "confidenceLevel") {
      const label = createElement("label", "", message("decisions.amendment.newValue", { field: message(`decisions.field.${field}`) }));
      const select = document.createElement("select"); select.dataset.amendmentField = field;
      const values = field === "intent" ? DECISION_INTENT_CODES : [1, 2, 3, 4, 5];
      values.forEach((value) => select.append(new Option(message(field === "intent" ? `decisions.intent.${value}` : `decisions.confidence.${value}`), String(value))));
      select.value = String(effective[field] ?? values[0]);
      label.append(select); container.append(label);
      return;
    }
    if (field === "evidenceIds") {
      const fieldset = document.createElement("fieldset"); fieldset.className = "check-list amendment-evidence-list"; fieldset.dataset.amendmentEvidenceGroup = "";
      fieldset.append(createElement("legend", "", message("decisions.amendment.updatedEvidence")));
      const current = new Set(Array.isArray(effective.evidenceIds) ? effective.evidenceIds : []);
      const available = decisionEvidenceForSnapshot(snapshot);
      if (!available.length) fieldset.append(createElement("p", "snapshot-radar-note", message("decisions.evidence.empty")));
      available.forEach((evidence) => {
        const label = document.createElement("label"); const input = document.createElement("input");
        input.type = "checkbox"; input.name = "decisionAmendmentEvidence"; input.value = evidence.id; input.checked = current.has(evidence.id);
        label.append(input, createElement("span", "", evidence.title)); fieldset.append(label);
      });
      container.append(fieldset);
      return;
    }
    const label = createElement("label", "", message("decisions.amendment.newWording", { field: message(`decisions.field.${field}`) }));
    const textarea = document.createElement("textarea"); textarea.rows = 3; textarea.dataset.amendmentField = field;
    label.append(textarea); container.append(label);
  });
}

async function saveDecisionAmendment() {
  const snapshot = decisionSnapshotRecords.find((item) => item.id === $('#decisionAmendmentDialog').dataset.snapshotId);
  if (!snapshot) return;
  const changes = Object.fromEntries($$('[data-amendment-field]').map((input) => [input.dataset.amendmentField, input.dataset.amendmentField === "confidenceLevel" ? Number(input.value) : input.value]));
  if ($('[data-amendment-evidence-group]')) changes.evidenceIds = $$('input[name="decisionAmendmentEvidence"]:checked').map((input) => input.value);
  try {
    const amendment = onboardingApi.createDecisionAmendment(snapshot, snapshotAmendments(snapshot.id), { reasonForChange: $('#decisionAmendmentReason').value, changes }, { idGenerator: new onboardingApi.BrowserIdGenerator(), clock: new onboardingApi.SystemClock() });
    await onboardingLayer.repositories.decisionAmendments.append(amendment);
    decisionAmendmentRecords.push(amendment);
    $('#decisionAmendmentDialog').close();
    renderDecisionSnapshots();
    const heading = $('#reviewPanel h2');
    if (heading) { heading.tabIndex = -1; window.setTimeout(() => heading.focus(), 0); }
  } catch {
    $('#decisionAmendmentError').textContent = message("decisions.amendment.error");
    $('#decisionAmendmentError').hidden = false;
  }
}

async function addDecisionEvidence() {
  if (!activeDecisionDraft || !activeDecisionDraftPersisted) return;
  await flushDecisionAutosave();
  if (onboardingApi?.decisionDraftHasUnpersistedChanges(activeDecisionDraft, activeDecisionDraftPersisted)) {
    writeDecisionDraftRecovery("evidence_save_blocked");
    $('#decisionEvidenceError').textContent = message("decisions.saveError");
    $('#decisionEvidenceError').hidden = false;
    return;
  }
  const title = $('#decisionEvidenceTitleInput').value.trim();
  const note = $('#decisionEvidenceNote').value.trim();
  let url = null;
  try { url = onboardingApi.optionalSourceUrl($('#decisionEvidenceUrl').value); } catch { /* handled below */ }
  if (!title || !note || ($('#decisionEvidenceUrl').value.trim() && !url)) {
    $('#decisionEvidenceError').textContent = message("decisions.evidence.error"); $('#decisionEvidenceError').hidden = false; return;
  }
  const timestamp = new Date().toISOString();
  const evidence = { id: crypto.randomUUID(), schemaVersion: onboardingLayer.schemaVersion, companyIdOptional: activeDecisionDraft.companyIdOptional, practiceCaseIdOptional: activeDecisionDraft.practiceCaseIdOptional, title, sourceType: $('#decisionEvidenceType').value, sourceUrlOptional: url, publishedAtOptional: null, locatorOptional: null, note, createdAt: timestamp };
  const next = { ...activeDecisionDraftPersisted, evidenceIds: [...new Set([...activeDecisionDraftPersisted.evidenceIds, evidence.id])], openQuestionAcknowledged: false, updatedAt: timestamp };
  try {
    const saved = await onboardingLayer.repositories.decisionDrafts.addEvidenceIfUnchanged(evidence, next, activeDecisionDraftPersisted);
    if (!saved) throw new Error("DECISION_DRAFT_CONFLICT");
    companyEvidenceRecords.push(evidence); activeDecisionDraft = next; activeDecisionDraftPersisted = structuredClone(next);
    clearDecisionDraftRecovery(next.id);
    decisionDraftRecords = [...decisionDraftRecords.filter((item) => item.id !== next.id), next];
    $('#decisionEvidenceTitleInput').value = ""; $('#decisionEvidenceUrl').value = ""; $('#decisionEvidenceNote').value = ""; $('#decisionEvidenceError').hidden = true; $('#decisionEvidenceCreator').open = false;
    renderDecisionEvidence(); renderDecisionRadarInto($('#decisionDraftRadar'), currentDecisionRadar(next)); setDecisionSaveStatus("decisions.savedDraft");
  } catch { $('#decisionEvidenceError').textContent = message("decisions.saveError"); $('#decisionEvidenceError').hidden = false; }
}

function download(filename, content, type = "application/json") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function exportData() {
  let versioned = null;
  if (await ensureOnboardingData() && onboardingLayer) {
    try {
      await settleVersionedWork();
      versioned = JSON.parse(await onboardingLayer.transfer.serialize());
    }
    catch { versioned = null; }
  }
  const exportedAt = new Date().toISOString();
  let companyDraftRecovery = null;
  let decisionDraftRecovery = null;
  try {
    companyDraftRecovery = localStorage.getItem(COMPANY_MISSION_DRAFT_RECOVERY_KEY);
    decisionDraftRecovery = localStorage.getItem(DECISION_DRAFT_RECOVERY_KEY);
  } catch { /* The export still includes all readable repositories. */ }
  const envelope = { format: "decision-learning-local-export", exportedAt, legacyVersion1: data, versioned, decisionColorRecovery: invalidDecisionColorRecords, practiceRecovery: invalidPracticeRecords, companyRecovery: invalidCompanyRecords, companyDraftRecovery, decisionDraftRecovery };
  download(`${productConfig.downloadSlug}-export-${exportedAt.slice(0, 10)}.json`, JSON.stringify(envelope, null, 2));
  notify(versioned ? "toast.exported" : "toast.exportedPartial");
}

async function exportRestorableData() {
  if (!await ensureOnboardingData() || !onboardingLayer) {
    notify("toast.exportedPartial");
    return;
  }
  try {
    await settleVersionedWork();
    const serialized = await onboardingLayer.transfer.serialize();
    const exportedAt = JSON.parse(serialized).exportedAt ?? new Date().toISOString();
    download(`${productConfig.downloadSlug}-restorable-${String(exportedAt).slice(0, 10)}.json`, serialized);
    notify("toast.exported");
  } catch {
    notify("toast.exportedPartial");
  }
}

function clearImportPreview() {
  preparedImport = null;
  importSafetyExportStarted = false;
  $('#settingsImportPreviewPanel').hidden = true;
  $('#settingsImportPreviewSummary').textContent = "";
  $('#settingsImportConflicts').hidden = true;
  $('#settingsImportReplaceSafety').hidden = true;
  $('#settingsImportReplaceAgreement').checked = false;
  $('#settingsImportReplaceAgreement').disabled = true;
  $('#settingsImportCommit').disabled = true;
  $('#settingsImportStatus').textContent = "";
}

function updateImportCommitState() {
  if (!preparedImport) {
    $('#settingsImportCommit').disabled = true;
    return;
  }
  const hasConflicts = preparedImport.preview.conflicts.length > 0;
  const replaceReady = preparedImport.mode !== "replace" || (importSafetyExportStarted && $('#settingsImportReplaceAgreement').checked);
  $('#settingsImportCommit').disabled = hasConflicts || !replaceReady;
}

async function previewRestorableImport() {
  const file = $('#settingsImportFile').files?.[0];
  if (!file) {
    $('#settingsImportStatus').textContent = message("settings.import.fileRequired");
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    clearImportPreview();
    $('#settingsImportStatus').textContent = message("settings.import.fileTooLarge");
    return;
  }
  if (!await ensureOnboardingData() || !onboardingLayer) {
    $('#settingsImportStatus').textContent = message("settings.import.invalid");
    return;
  }
  $('#settingsImportPreview').disabled = true;
  $('#settingsImportStatus').textContent = message("settings.import.reading");
  try {
    await settleVersionedWork();
    const mode = $('input[name="settingsImportMode"]:checked')?.value === "merge" ? "merge" : "replace";
    const serialized = await file.text();
    preparedImport = await onboardingLayer.transfer.prepareImport(serialized, mode);
    importSafetyExportStarted = false;
    const incoming = Object.values(preparedImport.preview.incomingCounts).reduce((sum, count) => sum + count, 0);
    const identical = Object.values(preparedImport.preview.identicalCounts).reduce((sum, count) => sum + count, 0);
    $('#settingsImportPreviewSummary').textContent = message("settings.import.preview.summary", { incoming, identical });
    const conflictCount = preparedImport.preview.conflicts.length;
    $('#settingsImportConflicts').hidden = conflictCount === 0;
    $('#settingsImportConflicts').textContent = conflictCount ? message(conflictCount === 1 ? "settings.import.preview.conflict.one" : "settings.import.preview.conflict.many", { count: conflictCount }) : "";
    $('#settingsImportReplaceSafety').hidden = mode !== "replace";
    $('#settingsImportReplaceAgreement').checked = false;
    $('#settingsImportReplaceAgreement').disabled = true;
    $('#settingsImportPreviewPanel').hidden = false;
    $('#settingsImportStatus').textContent = message("settings.import.ready");
    updateImportCommitState();
    window.setTimeout(() => $('#settingsImportPreviewTitle').focus(), 0);
  } catch {
    clearImportPreview();
    $('#settingsImportStatus').textContent = message("settings.import.invalid");
  } finally {
    $('#settingsImportPreview').disabled = false;
  }
}

function downloadImportSafetyExport() {
  if (!preparedImport?.preReplaceExport) return;
  const exportedAt = new Date().toISOString();
  download(`${productConfig.downloadSlug}-before-restore-${exportedAt.slice(0, 10)}.json`, preparedImport.preReplaceExport);
  importSafetyExportStarted = true;
  $('#settingsImportReplaceAgreement').disabled = false;
  $('#settingsImportStatus').textContent = message("settings.import.backupReady");
  updateImportCommitState();
}

async function commitRestorableImport() {
  if (!preparedImport || !onboardingLayer || $('#settingsImportCommit').disabled) return;
  $('#settingsImportCommit').disabled = true;
  $('#settingsImportStatus').textContent = message("settings.import.restoring");
  try {
    const confirmation = preparedImport.mode === "replace" ? { replaceConfirmed: true, backupSaved: importSafetyExportStarted } : undefined;
    await onboardingLayer.transfer.commitPreparedImport(preparedImport, confirmation);
    $('#settingsImportStatus').textContent = message("settings.import.done");
    window.setTimeout(() => location.reload(), 500);
  } catch {
    $('#settingsImportStatus').textContent = message("settings.import.failed");
    preparedImport = null;
  } finally {
    updateImportCommitState();
  }
}

function decisionColorSaveStatus(key = "") {
  $('#decisionColorSaveStatus').textContent = key ? message(key) : "";
}

function buildDecisionColorRecord(current, changes = {}) {
  const timestamp = new Date().toISOString();
  return onboardingApi.buildDecisionColorAssessment({
    id: current.id,
    answers: changes.answers ?? current.answers,
    currentQuestionIndex: changes.currentQuestionIndex ?? current.currentQuestionIndex ?? 0,
    status: changes.status ?? current.status ?? (current.completedAt ? "completed" : "in_progress"),
    createdAt: current.createdAt ?? current.completedAt ?? timestamp,
    updatedAt: timestamp,
    completedAt: changes.completedAt === undefined ? current.completedAt : changes.completedAt,
  });
}

function createDecisionColorRecord() {
  const timestamp = new Date().toISOString();
  return onboardingApi.buildDecisionColorAssessment({
    id: crypto.randomUUID(),
    answers: {},
    currentQuestionIndex: 0,
    status: "in_progress",
    createdAt: timestamp,
    updatedAt: timestamp,
    completedAt: null,
  });
}

async function settleVersionedWork() {
  await flushPracticeAutosave();
  await flushCompanyAutosave();
  await flushDecisionAutosave();
  let pending;
  do {
    pending = [onboardingSaveQueue, decisionColorLoadQueue, decisionColorSaveQueue, practiceSaveQueue, companySaveQueue, decisionSaveQueue];
    await Promise.all(pending);
  } while (pending[0] !== onboardingSaveQueue || pending[1] !== decisionColorLoadQueue || pending[2] !== decisionColorSaveQueue || pending[3] !== practiceSaveQueue || pending[4] !== companySaveQueue || pending[5] !== decisionSaveQueue);
}

async function updateDecisionColorAssessment(assessmentId, transform) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const current = await onboardingLayer.repositories.decisionColorAssessments.get(assessmentId);
    if (!current) throw new Error("DECISION_COLOR_ASSESSMENT_UNAVAILABLE");
    const updated = transform(current);
    if (await onboardingLayer.repositories.decisionColorAssessments.updateIfUnchanged(updated, current)) return updated;
  }
  throw new Error("DECISION_COLOR_WRITE_CONFLICT");
}

function queueDecisionColorUpdate(transform, announceSaved = true) {
  if (versionedDeletionInProgress) return Promise.resolve(null);
  const sequence = ++decisionColorSaveSequence;
  const assessmentId = decisionColorAssessment?.id;
  decisionColorSaveStatus("profile.save.saving");
  const save = async () => {
    if (!onboardingLayer || !onboardingApi || !assessmentId) throw new Error("DECISION_COLOR_REPOSITORY_UNAVAILABLE");
    const updated = await updateDecisionColorAssessment(assessmentId, transform);
    if (decisionColorAssessment?.id === assessmentId) decisionColorAssessment = updated;
    if (announceSaved && sequence === decisionColorSaveSequence) decisionColorSaveStatus("profile.save.saved");
    return updated;
  };
  decisionColorSaveQueue = decisionColorSaveQueue.then(save, save).catch((error) => {
    if (sequence === decisionColorSaveSequence) decisionColorSaveStatus(error?.message === "DECISION_COLOR_WRITE_CONFLICT" ? "profile.save.conflict" : "profile.save.error");
    return null;
  });
  return decisionColorSaveQueue;
}

function renderDecisionColorSelectionState() {
  const selected = $('input[name="decisionColorAnswer"]:checked')?.value ?? "";
  $$('[data-decision-color-selection]').forEach((state) => {
    state.textContent = message(state.dataset.decisionColorSelection === selected ? "profile.selection.selected" : "profile.selection.notSelected");
  });
}

function renderDecisionColorQuestion(focusQuestion = true) {
  if (!onboardingApi || !decisionColorAssessment) return;
  decisionColorShareCard = null;
  if ($('#decisionColorShareDialog').open) $('#decisionColorShareDialog').close();
  const questionCount = onboardingApi.DECISION_COLOR_QUESTION_COUNT;
  const currentIndex = Math.min(Math.max(decisionColorAssessment.currentQuestionIndex ?? 0, 0), questionCount - 1);
  const question = onboardingApi.DECISION_COLOR_QUESTIONS[currentIndex];
  if (!question) return;

  $('#decisionColorLoading').hidden = true;
  $('#decisionColorResult').hidden = true;
  $('#decisionColorForm').hidden = false;
  $('#decisionColorProgressText').textContent = message("profile.progress", { current: currentIndex + 1, total: questionCount });
  $('#decisionColorProgress').setAttribute("aria-valuenow", String(currentIndex + 1));
  $('#decisionColorProgressFill').style.width = `${((currentIndex + 1) / questionCount) * 100}%`;
  $('#decisionColorQuestionTitle').textContent = message(`profile.assessment.${question.id}.question`);
  $('#decisionColorPrevious').disabled = currentIndex === 0;
  $('#decisionColorNext').disabled = false;
  $('#decisionColorNext').textContent = message(currentIndex === questionCount - 1 ? "profile.finish" : "profile.next");
  $('#decisionColorQuestionGroup').removeAttribute("aria-invalid");
  $('#decisionColorError').hidden = true;
  decisionColorSaveStatus();

  const options = $('#decisionColorOptions');
  options.replaceChildren();
  const selectedAnswer = decisionColorAssessment.answers[question.id];
  question.options.forEach((option, optionIndex) => {
    const label = createElement("label", "card-choice decision-color-option");
    const input = document.createElement("input");
    const copy = document.createElement("span");
    const answer = document.createElement("span");
    const state = document.createElement("small");
    input.type = "radio";
    input.name = "decisionColorAnswer";
    input.value = option.id;
    input.checked = selectedAnswer === option.id;
    answer.textContent = message(`profile.assessment.${question.id}.answer${optionIndex + 1}`);
    state.dataset.decisionColorSelection = option.id;
    copy.append(answer, state);
    label.append(input, copy);
    input.addEventListener("change", () => {
      $('#decisionColorQuestionGroup').removeAttribute("aria-invalid");
      $('#decisionColorError').hidden = true;
      $('#decisionColorRestart').hidden = false;
      renderDecisionColorSelectionState();
      void queueDecisionColorUpdate((current) => buildDecisionColorRecord(current, { answers: { ...current.answers, [question.id]: option.id } }));
    });
    options.append(label);
  });
  renderDecisionColorSelectionState();
  $('#decisionColorRestart').hidden = onboardingApi.scoreDecisionColor(decisionColorAssessment.answers).answeredCount === 0;
  if (focusQuestion) window.setTimeout(() => $('#decisionColorQuestionTitle').focus(), 0);
}

function decisionColorPercentages(score) {
  return Object.fromEntries(onboardingApi.DECISION_COLORS.map((color) => [
    color,
    new Intl.NumberFormat(productConfig.locale, { maximumFractionDigits: 1 }).format(score.normalizedColorScores[color] * 100),
  ]));
}

function createDecisionColorProfileCard(color, roleKey) {
  const article = createElement("article", `color-profile-card accent-${color}`);
  const role = createElement("p", "feature-label", message(roleKey));
  const heading = createElement("h3", "", message(`profile.color.${color}.name`));
  const tagline = createElement("p", "color-profile-tagline", message(`profile.color.${color}.tagline`));
  const details = document.createElement("dl");
  for (const [labelKey, valueKey, className] of [
    ["profile.color.detail.strength", `profile.color.${color}.strength`, ""],
    ["profile.color.detail.blindSpot", `profile.color.${color}.blindSpot`, ""],
    ["profile.color.detail.question", `profile.color.${color}.question`, "color-profile-question"],
  ]) {
    const wrapper = document.createElement("div");
    const term = createElement("dt", "", message(labelKey));
    const detail = createElement("dd", className, message(valueKey));
    wrapper.append(term, detail);
    details.append(wrapper);
  }
  article.append(role, heading, tagline, details);
  return article;
}

function renderDecisionColorResultError(focusResult = true) {
  decisionColorShareCard = null;
  $('#decisionColorLoading').hidden = true;
  $('#decisionColorForm').hidden = true;
  $('#decisionColorResult').hidden = false;
  $('#decisionColorResultContent').hidden = true;
  $('#decisionColorResultError').hidden = false;
  $('#decisionColorResult').setAttribute("aria-labelledby", "decisionColorResultErrorTitle");
  if (focusResult) window.setTimeout(() => $('#decisionColorResultErrorTitle').focus(), 0);
}

function createDecisionColorShareModel(score) {
  const percentages = decisionColorPercentages(score);
  const hasMultipleLeaders = score.leadingColors.length > 2;
  const primaryName = hasMultipleLeaders ? "" : message(`profile.color.${score.primaryColor}.name`);
  const hasSecondary = !hasMultipleLeaders && Boolean(score.secondaryColor && score.rawColorCounts[score.secondaryColor] > 0);
  const secondaryName = hasSecondary ? message(`profile.color.${score.secondaryColor}.name`) : "";
  const altKey = hasMultipleLeaders ? "profile.share.alt.multiway" : hasSecondary ? "profile.share.alt.blended" : "profile.share.alt.single";
  const altText = message(altKey, {
    primary: primaryName,
    secondary: secondaryName,
    coral: percentages.coral,
    indigo: percentages.indigo,
    amber: percentages.amber,
    sage: percentages.sage,
  });
  const colorNames = Object.fromEntries(onboardingApi.DECISION_COLORS.map((color) => [color, message(`profile.color.${color}.name`)]));
  const tagline = hasMultipleLeaders
    ? message("profile.share.multiwayTagline")
    : score.resultKind === "blended" || score.resultKind === "strongly_blended"
      ? message("profile.share.blendedTagline")
      : message(`profile.color.${score.primaryColor}.tagline`);
  const nativeTextKey = hasMultipleLeaders
    ? "profile.share.native.text.multiway"
    : hasSecondary ? "profile.share.native.text.blended" : "profile.share.native.text.single";
  return onboardingApi.createDecisionColorShareCard(score, {
    productName: productConfig.name,
    eyebrow: message("profile.share.card.eyebrow"),
    colorNames,
    tagline,
    altText,
    qualifier: message("profile.share.qualifier"),
    nativeTitle: message("profile.share.native.title"),
    nativeText: message(nativeTextKey, {
      primary: primaryName,
      secondary: secondaryName,
      tagline,
    }),
    publicReference: onboardingApi.safeDecisionColorLandingReference(productConfig.publicLandingUrl),
  });
}

function renderDecisionColorResult(record, focusResult = true) {
  if (!onboardingApi) return;
  let summary;
  try {
    summary = onboardingApi.summarizeDecisionColorResult(record);
  } catch {
    renderDecisionColorResultError(focusResult);
    return;
  }
  const resultData = summary.score;
  const hasMultipleLeaders = resultData.leadingColors.length > 2;
  const primaryName = message(`profile.color.${resultData.primaryColor}.name`);
  const hasSecondary = Boolean(resultData.secondaryColor && resultData.rawColorCounts[resultData.secondaryColor] > 0);
  const secondaryName = hasSecondary ? message(`profile.color.${resultData.secondaryColor}.name`) : "";
  const headingKey = hasMultipleLeaders
    ? "profile.result.heading.multiway"
    : resultData.resultKind === "single"
    ? "profile.result.heading.single"
    : resultData.resultKind === "blended"
      ? "profile.result.heading"
      : resultData.resultKind === "strongly_blended"
        ? "profile.result.heading.strong"
        : "profile.result.heading.primary";
  $('#colorResultTitle').textContent = message(headingKey, { colorA: primaryName, colorB: secondaryName, count: resultData.leadingColors.length });
  const blendNote = $('#colorResultBlendNote');
  blendNote.hidden = !hasMultipleLeaders && !["blended", "strongly_blended"].includes(resultData.resultKind);
  if (!blendNote.hidden) {
    blendNote.textContent = hasMultipleLeaders
      ? message("profile.result.blend.multiway", { count: resultData.leadingColors.length })
      : message(resultData.resultKind === "blended" ? "profile.result.blend.equal" : "profile.result.blend.close");
  }

  const profiles = $('#colorResultProfiles');
  profiles.replaceChildren();
  if (hasMultipleLeaders) {
    for (const color of resultData.leadingColors) profiles.append(createDecisionColorProfileCard(color, "profile.result.role.sharedLeading"));
  } else {
    const shared = resultData.resultKind === "blended";
    profiles.append(createDecisionColorProfileCard(resultData.primaryColor, shared ? "profile.result.role.shared" : "profile.result.role.primary"));
    if (hasSecondary) {
      profiles.append(createDecisionColorProfileCard(resultData.secondaryColor, shared ? "profile.result.role.shared" : "profile.result.role.secondary"));
    } else {
      const empty = createElement("article", "color-profile-card color-profile-empty");
      empty.append(
        createElement("p", "feature-label", message("profile.result.role.secondary")),
        createElement("p", "", message("profile.result.secondary.none")),
      );
      profiles.append(empty);
    }
  }

  const percentages = decisionColorPercentages(resultData);
  $('#colorResultSummary').textContent = message("profile.result.summary", percentages);
  const distribution = $('#colorResultDistribution');
  distribution.replaceChildren();
  for (const color of onboardingApi.DECISION_COLORS) {
    const item = createElement("li", `accent-${color}`);
    const heading = createElement("div", "palette-distribution-heading");
    const name = createElement("span", "", message(`profile.color.${color}.name`));
    const weight = createElement("strong", "", message("profile.result.weight", {
      color: message(`profile.color.${color}.name`),
      count: resultData.rawColorCounts[color],
      total: onboardingApi.DECISION_COLOR_QUESTION_COUNT,
      percent: percentages[color],
    }));
    const bar = createElement("div", "palette-bar");
    const fill = createElement("span", "palette-bar-fill");
    bar.setAttribute("aria-hidden", "true");
    fill.style.width = `${resultData.normalizedColorScores[color] * 100}%`;
    heading.append(name, weight);
    bar.append(fill);
    item.append(heading, bar);
    distribution.append(item);
  }
  $('#colorResultDate').textContent = new Intl.DateTimeFormat(productConfig.locale, { dateStyle: "long" }).format(new Date(summary.assessmentDate));
  $('#colorResultVersion').textContent = summary.assessmentVersion;
  decisionColorShareCard = createDecisionColorShareModel(resultData);
  $('#decisionColorLoading').hidden = true;
  $('#decisionColorForm').hidden = true;
  $('#decisionColorResultError').hidden = true;
  $('#decisionColorResultContent').hidden = false;
  $('#decisionColorResult').hidden = false;
  $('#decisionColorResult').setAttribute("aria-labelledby", "colorResultTitle");
  if (focusResult) window.setTimeout(() => $('#colorResultTitle').focus(), 0);
}

function releaseDecisionColorSharePreview() {
  if (decisionColorShareObjectUrl) URL.revokeObjectURL(decisionColorShareObjectUrl);
  decisionColorShareObjectUrl = null;
  decisionColorShareSvg = "";
  $('#decisionColorShareImage').removeAttribute("src");
}

function openDecisionColorSharePreview(trigger) {
  if (!onboardingApi || !decisionColorShareCard) {
    renderDecisionColorResultError(true);
    return;
  }
  releaseDecisionColorSharePreview();
  decisionColorShareTrigger = trigger;
  decisionColorShareSvg = onboardingApi.renderDecisionColorShareCardSvg(decisionColorShareCard);
  const blob = new Blob([decisionColorShareSvg], { type: "image/svg+xml;charset=utf-8" });
  decisionColorShareObjectUrl = URL.createObjectURL(blob);
  const image = $('#decisionColorShareImage');
  image.src = decisionColorShareObjectUrl;
  $('#decisionColorShareAlt').textContent = decisionColorShareCard.altText;
  const nativeSupported = typeof navigator.share === "function";
  $('#decisionColorShareAvailability').textContent = message(nativeSupported ? "profile.share.dialog.supported" : "profile.share.dialog.unsupported");
  $('#decisionColorShareNative').hidden = !nativeSupported;
  $('#decisionColorShareDownload').className = `button ${nativeSupported ? "button-secondary" : "button-primary"}`;
  $('#decisionColorShareStatus').textContent = "";
  $('#decisionColorShareDialog').showModal();
  $('#decisionColorShareCancel').focus();
}

function renderDecisionColorRecovery(records = invalidDecisionColorRecords) {
  const region = $('#decisionColorRecovery');
  if (!region) return;
  region.hidden = records.length === 0;
  if (records.length === 0) return;
  $('#decisionColorRecoveryMessage').textContent = message(records.length === 1 ? "profile.recovery.body.one" : "profile.recovery.body.many", { count: records.length });
}

function prepareDecisionColorAssessment(focusAssessment = false) {
  if (versionedDeletionInProgress) return Promise.resolve(null);
  const loadSequence = ++decisionColorLoadSequence;
  const load = async () => {
    $('#decisionColorLoading').hidden = false;
    $('#decisionColorLoadingMessage').textContent = message("profile.loading");
    if (!await ensureOnboardingData() || !onboardingApi || !onboardingLayer) {
      $('#decisionColorLoadingMessage').textContent = message("profile.unavailable");
      return null;
    }
    try {
      const result = await onboardingLayer.repositories.decisionColorAssessments.listRecoverably();
      invalidDecisionColorRecords = result.invalidRecords;
      renderDecisionColorRecovery();
      let selected = onboardingApi.selectDecisionColorAssessment(result.records);
      if (!selected) {
        selected = createDecisionColorRecord();
        await onboardingLayer.repositories.decisionColorAssessments.create(selected);
      }
      if (loadSequence !== decisionColorLoadSequence || normalizeRoute(location.hash) !== "profile") return null;
      decisionColorAssessment = selected;
      if (selected.status === "completed" || selected.completedAt !== null) renderDecisionColorResult(selected, focusAssessment);
      else renderDecisionColorQuestion(focusAssessment);
      return selected;
    } catch {
      if (loadSequence === decisionColorLoadSequence) $('#decisionColorLoadingMessage').textContent = message("profile.unavailable");
      return null;
    }
  };
  decisionColorLoadQueue = decisionColorLoadQueue.then(load, load);
  return decisionColorLoadQueue;
}

function startNewDecisionColorAssessment(abandonCurrent = false) {
  if (versionedDeletionInProgress) return Promise.resolve(null);
  const start = async () => {
    if (!await ensureOnboardingData() || !onboardingApi || !onboardingLayer) return null;
    const previous = decisionColorAssessment;
    const next = createDecisionColorRecord();
    try {
      await onboardingLayer.repositories.decisionColorAssessments.create(next);
    } catch {
      decisionColorSaveStatus("profile.restart.error");
      return null;
    }
    decisionColorAssessment = next;
    let abandonFailed = false;
    if (abandonCurrent && previous && previous.status === "in_progress") {
      try {
        await updateDecisionColorAssessment(previous.id, (current) => buildDecisionColorRecord(current, { status: "abandoned", completedAt: null }));
      } catch {
        abandonFailed = true;
      }
    }
    renderDecisionColorQuestion(true);
    if (abandonFailed) decisionColorSaveStatus("profile.restart.abandonError");
    else notify("profile.restart.started");
    return next;
  };
  decisionColorSaveQueue = decisionColorSaveQueue.then(start, start);
  return decisionColorSaveQueue;
}

applyStaticContent();
buildApplicationNavigation($('#desktopAppNav'));
buildApplicationNavigation($('#mobileAppNav'));
window.addEventListener("load", () => { void prepareOfflineShell(); }, { once: true });

const today = new Date();
$('#todayDate').textContent = today.toLocaleDateString(productConfig.locale, { weekday: "long", month: "long", day: "numeric" });
const hour = today.getHours();
$('#todayTitle').textContent = message(hour < 12 ? "today.greeting.morning" : hour < 18 ? "today.greeting.afternoon" : "today.greeting.evening");

window.addEventListener("hashchange", () => {
  const focus = !suppressNextRouteFocus;
  suppressNextRouteFocus = false;
  updateRoute(focus);
});
window.addEventListener("popstate", () => updateRoute(true));
window.addEventListener("pagehide", () => { void flushPracticeAutosave(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") void flushPracticeAutosave();
});
window.addEventListener("online", updateConnectionStatus);
window.addEventListener("offline", updateConnectionStatus);
window.addEventListener("storage", (event) => {
  if (event.key !== legacyStorageRepository.key || event.newValue === persistedRaw) return;
  legacyCompanyBackupReady = false;
  legacyCompanyBackupChecksum = null;
  renderLegacyCompanyImport();
  storageIssue = { kind: "conflict", rawValue: event.newValue };
  renderStorageIssue();
  notify("toast.storage.conflict");
});

$('#mobileNavOpen').addEventListener("click", () => {
  restoreMobileNavFocus = true;
  $('#mobileNavDialog').showModal();
  $('#mobileNavClose').focus();
});
$('#mobileNavClose').addEventListener("click", () => $('#mobileNavDialog').close());
$('#mobileNavDialog').addEventListener("close", () => {
  if (restoreMobileNavFocus) $('#mobileNavOpen').focus();
});
$('#mobileAppNav').addEventListener("click", (event) => {
  if (event.target.closest("a")) {
    restoreMobileNavFocus = false;
    $('#mobileNavDialog').close();
  }
});

$('#onboardingDialog').addEventListener("cancel", (event) => {
  event.preventDefault();
  void skipCurrentOnboarding();
});
$$('[data-onboarding-skip]').forEach((button) => button.addEventListener("click", () => { void skipCurrentOnboarding(); }));
$('#onboardingWelcomeContinue').addEventListener("click", async () => {
  if (!onboardingApi) return;
  const saved = await queueOnboardingUpdate((current) => ({ ...current, onboardingStep: "experience" }));
  if (saved) showOnboardingStep("experience");
});
$$('input[name="onboardingExperience"]').forEach((radio) => radio.addEventListener("change", () => {
  $('#onboardingExperienceError').hidden = true;
  $('.onboarding-choice-group').removeAttribute("aria-invalid");
  renderOnboardingSelectionState();
  if (!onboardingApi) return;
  void queueOnboardingUpdate((current) => onboardingApi.settingsForExperience(current, radio.value));
}));
$('#onboardingExperienceContinue').addEventListener("click", async () => {
  const selected = $('input[name="onboardingExperience"]:checked');
  if (!selected) {
    $('#onboardingExperienceError').hidden = false;
    $('.onboarding-choice-group').setAttribute("aria-invalid", "true");
    $('input[name="onboardingExperience"]').focus();
    return;
  }
  if (!onboardingApi) return;
  const saved = await queueOnboardingUpdate((current) => ({ ...onboardingApi.settingsForExperience(current, selected.value), onboardingStep: "activity" }));
  if (saved) showOnboardingStep("activity");
});
$('#onboardingExperienceBack').addEventListener("click", async () => {
  const saved = await queueOnboardingUpdate((current) => ({ ...current, onboardingStep: "welcome" }));
  if (saved) showOnboardingStep("welcome");
});
$('#onboardingActivityBack').addEventListener("click", async () => {
  const saved = await queueOnboardingUpdate((current) => ({ ...current, onboardingStep: "experience" }));
  if (saved) showOnboardingStep("experience");
});
$('#onboardingPrimaryActivity').addEventListener("click", (event) => { void completeOnboardingActivity(event.currentTarget.dataset.activity); });
$('#onboardingSecondaryActivity').addEventListener("click", (event) => { void completeOnboardingActivity(event.currentTarget.dataset.activity); });
$('#restartOnboarding').addEventListener("click", async () => {
  if (!await ensureOnboardingData() || !onboardingApi) return;
  const saved = await queueOnboardingUpdate((current) => onboardingApi.restartOnboarding(current));
  if (!saved) return;
  showOnboardingStep("welcome");
  notify("toast.onboarding.restarted");
});
$('#retryOnboarding').addEventListener("click", async () => {
  onboardingUnavailableNotified = false;
  if (!await ensureOnboardingData()) return;
  notify("toast.onboarding.available");
  if (isApplicationRoute(normalizeRoute(location.hash))) void offerOnboarding();
});

$('#reviewQueueAction').addEventListener("click", () => {
  const due = dueReceipts()[0];
  if (due) selectedSnapshotId = due.id;
});

$('#confirmDialogCancel').addEventListener("click", () => $('#confirmDialog').close());
$('#confirmDialog').addEventListener("cancel", () => { confirmAction = null; });
$('#confirmDialog').addEventListener("close", () => {
  confirmAction = null;
  if (confirmTrigger?.isConnected) confirmTrigger.focus();
  confirmTrigger = null;
});
$('#confirmDialogAccept').addEventListener("click", () => {
  const action = confirmAction;
  confirmAction = null;
  $('#confirmDialog').close();
  action?.();
});
$('#confirmDialogDownload').addEventListener("click", exportData);

$('#decisionColorShareCancel').addEventListener("click", () => $('#decisionColorShareDialog').close());
$('#decisionColorShareDialog').addEventListener("close", () => {
  releaseDecisionColorSharePreview();
  if (decisionColorShareTrigger?.isConnected) decisionColorShareTrigger.focus();
  decisionColorShareTrigger = null;
});
$('#decisionColorShareDownload').addEventListener("click", () => {
  if (!decisionColorShareSvg) return;
  download(`${productConfig.downloadSlug}-decision-palette.svg`, decisionColorShareSvg, "image/svg+xml;charset=utf-8");
  $('#decisionColorShareStatus').textContent = message("profile.share.status.downloaded");
});
$('#decisionColorShareNative').addEventListener("click", async () => {
  if (!onboardingApi || !decisionColorShareCard || !decisionColorShareSvg) return;
  const button = $('#decisionColorShareNative');
  button.disabled = true;
  try {
    const file = typeof File === "function"
      ? new File([decisionColorShareSvg], `${productConfig.downloadSlug}-decision-palette.svg`, { type: "image/svg+xml" })
      : null;
    const result = await onboardingApi.shareDecisionColorCardNatively(navigator, decisionColorShareCard, file);
    if (result === "unsupported") {
      button.hidden = true;
      $('#decisionColorShareDownload').className = "button button-primary";
      $('#decisionColorShareAvailability').textContent = message("profile.share.dialog.unsupported");
    } else if (result === "cancelled") {
      $('#decisionColorShareStatus').textContent = message("profile.share.status.cancelled");
    } else {
      $('#decisionColorShareDialog').close();
      notify("profile.share.status.shared");
    }
  } catch {
    $('#decisionColorShareStatus').textContent = message("profile.share.status.error");
  } finally {
    button.disabled = false;
  }
});

$('#downloadUnreadableData').addEventListener("click", () => {
  if (typeof storageIssue?.rawValue !== "string") return;
  download(`${productConfig.downloadSlug}-unreadable-data-${new Date().toISOString().slice(0, 10)}.txt`, storageIssue.rawValue, "text/plain");
  notify("toast.raw.downloaded");
});
$('#downloadDecisionColorRecovery').addEventListener("click", () => {
  if (invalidDecisionColorRecords.length === 0) return;
  try {
    const exportedAt = new Date().toISOString();
    const recovery = { format: "decision-color-local-recovery", exportedAt, invalidRecords: invalidDecisionColorRecords };
    download(`${productConfig.downloadSlug}-decision-color-recovery-${exportedAt.slice(0, 10)}.json`, JSON.stringify(recovery, null, 2));
    notify("profile.recovery.downloaded");
  } catch {
    notify("profile.recovery.downloadError");
  }
});
$('#downloadPracticeRecovery').addEventListener("click", () => {
  if (invalidPracticeRecords.length === 0) return;
  try {
    const exportedAt = new Date().toISOString();
    const recovery = { format: "practice-local-recovery", exportedAt, invalidRecords: invalidPracticeRecords };
    download(`${productConfig.downloadSlug}-practice-recovery-${exportedAt.slice(0, 10)}.json`, JSON.stringify(recovery, null, 2));
    notify("practice.recovery.downloaded");
  } catch {
    notify("practice.recovery.downloadError");
  }
});
$('#downloadCompanyMissionRecovery').addEventListener("click", () => {
  if (invalidCompanyRecords.length === 0) return;
  try {
    const exportedAt = new Date().toISOString();
    const recovery = { format: "company-mission-local-recovery", exportedAt, invalidRecords: invalidCompanyRecords };
    download(`${productConfig.downloadSlug}-company-mission-recovery-${exportedAt.slice(0, 10)}.json`, JSON.stringify(recovery, null, 2));
    notify("companies.recovery.downloaded");
  } catch {
    notify("companies.recovery.downloadError");
  }
});
$('#resetUnreadableData').addEventListener("click", (event) => openConfirmation(event.currentTarget, {
  titleKey: "dialog.storage.title",
  bodyKey: "dialog.storage.body",
  acceptKey: "dialog.confirm.storage",
  onAccept: () => {
    const result = legacyStorageRepository.clearSafely(storageIssue?.rawValue);
    if (!result.ok) {
      storageIssue = { kind: result.code === "LEGACY_CONFLICT" ? "conflict" : "unavailable", rawValue: result.rawValue };
      renderStorageIssue();
      notify(result.code === "LEGACY_CONFLICT" ? "toast.storage.conflict" : "toast.storage.resetFailed");
      return;
    }
    persistedRaw = null;
    storageIssue = null;
    data = { ...defaultData, passports: [], receipts: [] };
    selectedReceiptKey = null;
    renderStorageIssue();
    updateActivity();
    renderReceipts();
    notify("toast.storage.reset");
  },
}));

$('#practiceRetry').addEventListener("click", () => { void preparePracticeMode(); });
$('#practiceBackToCases').addEventListener("click", () => { void showPracticeCaseChooser(true); });
$('#practiceChooseAnother').addEventListener("click", () => { void showPracticeCaseChooser(true); });
$('#practicePrevious').addEventListener("click", () => { void moveToPracticeStep(activePracticeStepIndex - 1, true); });
$('#practiceNext').addEventListener("click", () => { void moveToPracticeStep(activePracticeStepIndex + 1, true); });
$('#practiceAnswer').addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || (!event.metaKey && !event.ctrlKey)) return;
  event.preventDefault();
  $('#practiceQuestionForm').requestSubmit();
});
$('#practiceAnswer').addEventListener("input", () => {
  $('#practiceAnswer').removeAttribute("aria-invalid");
  $('#practiceAnswerError').hidden = true;
  schedulePracticeAutosave();
});
$('#practiceAnswer').addEventListener("blur", () => { void flushPracticeAutosave(); });
$('#practiceQuestionForm').addEventListener("submit", async (event) => {
  event.preventDefault();
  const practiceCase = activePracticeCase();
  const progress = activePracticeProgress();
  const question = practiceCase?.questions[activePracticeStepIndex];
  const answer = $('#practiceAnswer').value;
  if (!practiceCase || !progress || !question) return;
  if (!answer.trim()) {
    $('#practiceAnswer').setAttribute("aria-invalid", "true");
    $('#practiceAnswerError').hidden = false;
    $('#practiceAnswer').focus();
    return;
  }
  setPracticeSubmitting(true);
  let updated = null;
  try {
    await flushPracticeAutosave();
    updated = await queuePracticeUpdate(progress.id, (current) => {
      const timestamp = new Date().toISOString();
      const withAnswer = onboardingApi.updatePracticeAnswer(current, question.id, answer, timestamp);
      return onboardingApi.submitPracticeStep(withAnswer, question.id, timestamp);
    });
  } finally {
    setPracticeSubmitting(false);
  }
  if (!updated || activePracticeCaseId !== practiceCase.id) return;
  renderPracticeQuestion(false);
  window.setTimeout(() => $('#practiceInterpretationTitle').focus(), 0);
});
$('#practiceReset').addEventListener("click", (event) => {
  if (!activePracticeCase()) return;
  openConfirmation(event.currentTarget, {
    titleKey: "practice.reset.dialog.title",
    bodyKey: "practice.reset.dialog.body",
    acceptKey: "practice.reset.dialog.accept",
    onAccept: () => { void resetActivePracticeCase(); },
  });
});

$('#companyMissionRetry').addEventListener("click", () => { void prepareCompanyMission(); });
$('#newCompanyMission').addEventListener("click", () => {
  $('#companyEntryForm').scrollIntoView({ block: "start" });
  window.setTimeout(() => $('#companyEntryTitle').focus({ preventScroll: true }), 0);
});
$('#companyEntryName').addEventListener("input", () => renderDuplicateWarning($('#companyEntryName'), $('#companyDuplicateWarning')));
$('#companyEntryForm').addEventListener("submit", (event) => {
  event.preventDefault();
  void createCompanyMissionFromEntry();
});
$('#companyMissionBack').addEventListener("click", async () => {
  if (!validateActiveCompanyName()) return;
  await flushCompanyAutosave(true);
  if (!companyMissionDraftIsPersisted()) return;
  renderCompanyMissionLanding(true);
});
['companyName', 'companyTicker', 'companyNote'].forEach((id) => {
  const field = $(`#${id}`);
  field.addEventListener("input", scheduleCompanyAutosave);
  field.addEventListener("blur", () => { void flushCompanyAutosave(); });
});
$$('[data-company-field]').forEach((field) => {
  field.addEventListener("input", () => {
    const model = activeCompanyModel();
    if (!model || !onboardingApi) return;
    replaceCompanyModel(onboardingApi.updateCompanyMissionField(model, field.dataset.companyField, field.value, false));
    scheduleCompanyAutosave();
  });
  field.addEventListener("blur", () => { void flushCompanyAutosave(); });
});
$$('[data-company-unknown]').forEach((button) => button.addEventListener("click", () => {
  const fieldId = button.dataset.companyUnknown;
  const model = activeCompanyModel();
  const field = $(`#${fieldId}`);
  if (!model || !field || !onboardingApi) return;
  const selected = !new Set(model.unknownFieldIds ?? []).has(fieldId);
  const unknownLabel = message("companies.unknown.action");
  if (selected) field.value = unknownLabel;
  else if (field.value === unknownLabel) field.value = "";
  replaceCompanyModel(onboardingApi.updateCompanyMissionField(model, fieldId, field.value, selected));
  scheduleCompanyAutosave();
  field.focus();
}));
['companySourceTitle', 'companySourceUrl', 'companySourceDate', 'companySourceLocation', 'companySourceNote'].forEach((id) => {
  const field = $(`#${id}`);
  field.addEventListener("input", updateActiveCompanySourceDraft);
  field.addEventListener("blur", () => { void flushCompanyAutosave(); });
});
$('#companySourceType').addEventListener("change", () => {
  updateCompanySourceTypeHelp();
  updateActiveCompanySourceDraft();
});
$('#companyAddSource').addEventListener("click", () => { void addCompanySource(); });
$('#companyRiskRadar').addEventListener("click", async () => {
  if (!validateActiveCompanyName()) return;
  await flushCompanyAutosave(true);
  if (!companyMissionDraftIsPersisted()) return;
  renderCompanyRiskRadar();
});
$('#companyBackToMission').addEventListener("click", () => {
  $('#companyRiskRadarPanel').hidden = true;
  $('#companyMissionForm').hidden = false;
  window.setTimeout(() => $('#companyMissionTitle').focus(), 0);
});
$('#companyToDecision').addEventListener("click", async () => {
  await flushCompanyAutosave(true);
  if (!companyMissionDraftIsPersisted()) return;
  const company = activeCompanyPersisted;
  if (!company) return;
  pendingDecisionCompanyId = company.id;
  navigateTo("#decisions");
});
$('#companySaveLater').addEventListener("click", async () => {
  if (!validateActiveCompanyName()) return;
  await flushCompanyAutosave(true);
  if (!companyMissionDraftIsPersisted()) return;
  renderCompanyMissionLanding(true);
});
$('#companyArchive').addEventListener("click", (event) => openConfirmation(event.currentTarget, {
  titleKey: "companies.archive.dialog.title",
  bodyKey: "companies.archive.dialog.body",
  acceptKey: "companies.archive.dialog.accept",
  destructive: false,
  onAccept: () => { void archiveActiveCompany(); },
}));
$('#downloadLegacyCompanyBackup').addEventListener("click", () => { void downloadLegacyCompanyBackup(); });
$('#migrateLegacyCompanies').addEventListener("click", (event) => openConfirmation(event.currentTarget, {
  titleKey: "companies.migration.dialog.title",
  bodyKey: "companies.migration.dialog.body",
  acceptKey: "companies.migration.dialog.accept",
  destructive: false,
  onAccept: () => { void migrateLegacyCompanyData(); },
}));
$('#practiceToCompanyMission').addEventListener("click", () => {
  navigateTo("#companies");
  notify("companies.practice.context");
});

$('#decisionRetry').addEventListener("click", () => { void prepareDecisionSnapshots(); });
$('#decisionSubject').addEventListener("change", () => { $('#decisionSubject').removeAttribute("aria-invalid"); $('#decisionSubjectError').hidden = true; });
$('#decisionStart').addEventListener("click", () => { void createDecisionDraftFromSubject(); });
$('#decisionNewDraft').addEventListener("click", () => { void saveDecisionDraftAndReturn(); });
DECISION_TEXT_FIELDS.map(([, id]) => id).concat(["decisionWhyNowTrigger", "decisionReviewDate"]).forEach((id) => {
  const field = $(`#${id}`);
  field.addEventListener("input", handleDecisionFieldChange);
  field.addEventListener("change", handleDecisionFieldChange);
  field.addEventListener("blur", () => { void flushDecisionAutosave(); });
});
$('#decisionForm').addEventListener("submit", (event) => { event.preventDefault(); void showDecisionPreLock(); });
$('#decisionSaveLater').addEventListener("click", () => { void saveDecisionDraftAndReturn(); });
$('#decisionAddEvidence').addEventListener("click", () => { void addDecisionEvidence(); });
$('#decisionEditSnapshot').addEventListener("click", () => editDecisionSnapshot());
$('#decisionAnswerQuestion').addEventListener("click", answerDecisionTopQuestion);
$('#decisionReviewAddEvidence').addEventListener("click", () => { editDecisionSnapshot("decisionEvidenceTitle"); $('#decisionEvidenceCreator').open = true; });
$('#decisionReviewConfidence').addEventListener("click", () => editDecisionSnapshot("decisionConfidenceOptions"));
$('#decisionAcknowledge').addEventListener("change", () => {
  if (!activeDecisionDraft) return;
  activeDecisionDraft = { ...activeDecisionDraft, openQuestionAcknowledged: $('#decisionAcknowledge').checked, updatedAt: new Date().toISOString() };
  writeDecisionDraftRecovery("question_acknowledgement");
  $('#decisionAcknowledgeError').hidden = true;
  scheduleDecisionAutosave();
});
$('#decisionOpenLock').addEventListener("click", (event) => openDecisionLockDialog(event.currentTarget));
$('#decisionLockAgreement').addEventListener("change", () => { $('#decisionLockConfirm').disabled = !$('#decisionLockAgreement').checked; $('#decisionLockError').hidden = true; });
$('#decisionLockCancel').addEventListener("click", () => $('#decisionLockDialog').close());
$('#decisionLockConfirm').addEventListener("click", () => { void preserveDecisionSnapshot(); });
$('#decisionLockDialog').addEventListener("close", () => { if (decisionLockTrigger?.isConnected) decisionLockTrigger.focus(); decisionLockTrigger = null; });
$('#decisionAmendmentCancel').addEventListener("click", () => $('#decisionAmendmentDialog').close());
$('#decisionAmendmentSave').addEventListener("click", () => { void saveDecisionAmendment(); });
$('#decisionAmendmentDialog').addEventListener("close", () => {
  if (decisionAmendmentTrigger?.isConnected) decisionAmendmentTrigger.focus();
  decisionAmendmentTrigger = null;
});

const decisionTabs = [$('#decisionNewTab'), $('#decisionSavedTab')];
decisionTabs[0].addEventListener("click", () => selectDecisionTab("new"));
decisionTabs[1].addEventListener("click", () => selectDecisionTab("saved"));
decisionTabs.forEach((tab, index) => tab.addEventListener("keydown", (event) => {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const nextIndex = nextTabIndex(index, event.key, decisionTabs.length);
  selectDecisionTab(nextIndex === 0 ? "new" : "saved");
}));

$('#decisionColorForm').addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!onboardingApi || !decisionColorAssessment) return;
  const selected = $('input[name="decisionColorAnswer"]:checked');
  if (!selected) {
    $('#decisionColorQuestionGroup').setAttribute("aria-invalid", "true");
    $('#decisionColorError').hidden = false;
    $('input[name="decisionColorAnswer"]').focus();
    return;
  }
  const currentIndex = decisionColorAssessment.currentQuestionIndex ?? 0;
  const question = onboardingApi.DECISION_COLOR_QUESTIONS[currentIndex];
  if (!question) return;
  const isFinalQuestion = currentIndex === onboardingApi.DECISION_COLOR_QUESTION_COUNT - 1;
  const completedAt = isFinalQuestion ? new Date().toISOString() : null;
  $('#decisionColorNext').disabled = true;
  const updated = await queueDecisionColorUpdate((current) => buildDecisionColorRecord(current, {
    answers: { ...current.answers, [question.id]: selected.value },
    currentQuestionIndex: isFinalQuestion ? currentIndex : currentIndex + 1,
    status: isFinalQuestion ? "completed" : "in_progress",
    completedAt,
  }), false);
  if (!updated) {
    $('#decisionColorNext').disabled = false;
    return;
  }
  if (isFinalQuestion) renderDecisionColorResult(updated, true);
  else renderDecisionColorQuestion(true);
});

$('#decisionColorPrevious').addEventListener("click", async () => {
  if (!decisionColorAssessment) return;
  const currentIndex = decisionColorAssessment.currentQuestionIndex ?? 0;
  if (currentIndex === 0) return;
  const updated = await queueDecisionColorUpdate((current) => buildDecisionColorRecord(current, { currentQuestionIndex: currentIndex - 1 }), false);
  if (updated) renderDecisionColorQuestion(true);
});

$('#decisionColorRestart').addEventListener("click", (event) => openConfirmation(event.currentTarget, {
  titleKey: "profile.restart.dialog.title",
  bodyKey: "profile.restart.dialog.body",
  acceptKey: "profile.restart.dialog.accept",
  onAccept: () => { void startNewDecisionColorAssessment(true); },
}));

$('#decisionColorRetake').addEventListener("click", () => { void startNewDecisionColorAssessment(false); });
$('#decisionColorResultErrorAction').addEventListener("click", () => { void startNewDecisionColorAssessment(false); });
$('#decisionColorSharePreview').addEventListener("click", (event) => openDecisionColorSharePreview(event.currentTarget));

$('#exportAll').addEventListener("click", exportData);
$('#settingsExport').addEventListener("click", exportRestorableData);
$('#settingsImportFile').addEventListener("change", clearImportPreview);
$$('input[name="settingsImportMode"]').forEach((input) => input.addEventListener("change", clearImportPreview));
$('#settingsImportPreview').addEventListener("click", () => { void previewRestorableImport(); });
$('#settingsImportBackup').addEventListener("click", downloadImportSafetyExport);
$('#settingsImportReplaceAgreement').addEventListener("change", updateImportCommitState);
$('#settingsImportCommit').addEventListener("click", () => { void commitRestorableImport(); });
$('#clearData').addEventListener("click", (event) => openConfirmation(event.currentTarget, {
  titleKey: "dialog.delete.title",
  bodyKey: "dialog.delete.body",
  acceptKey: "dialog.confirm.delete",
  offerExport: true,
  onAccept: async () => {
    const versionedDeleted = await deleteVersionedLocalData();
    const result = legacyStorageRepository.clearSafely(persistedRaw);
    if (!result.ok) {
      storageIssue = { kind: result.code === "LEGACY_CONFLICT" ? "conflict" : "unavailable", rawValue: result.rawValue };
      renderStorageIssue();
      notify(versionedDeleted ? "toast.deletedPartial" : "toast.deletedFailed");
      return;
    }
    persistedRaw = null;
    data = { ...defaultData, passports: [], receipts: [] };
    selectedReceiptKey = null;
    updateActivity();
    renderReceipts();
    notify(versionedDeleted ? "toast.deleted" : "toast.deletedPartial");
  },
}));

renderStorageIssue();
renderOnboardingMode();
updateActivity();
renderReceipts();
updateConnectionStatus();
$('#appLoading').hidden = true;
updateRoute(false);
