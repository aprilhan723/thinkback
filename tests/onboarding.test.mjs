import assert from 'node:assert/strict';
import test from 'node:test';
import { indexedDB } from 'fake-indexeddb';

import {
  SCHEMA_VERSION,
  activitiesForExperience,
  completeOnboarding,
  initializeDataLayer,
  normalizeOnboardingSettings,
  restartOnboarding,
  settingsForExperience,
  skipOnboarding,
  validateAppSettings,
} from '../dist/index.js';

const timestamp = '2026-08-09T00:00:00.000Z';

function settings(overrides = {}) {
  return {
    id: 'settings-1',
    schemaVersion: SCHEMA_VERSION,
    appVersion: '0.1.0',
    workingProductName: 'ThinkBack',
    onboardingCompleted: false,
    experienceLevel: 'new',
    starterModeEnabled: true,
    deepModeEnabled: false,
    reducedMotionPreference: 'system',
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  };
}

test('implemented experience activities route honestly and unavailable Deep Mode is not actionable', () => {
  const expectedSecondary = {
    new: ['practice', '#practice'],
    exploring: ['practice', '#practice'],
    active_unstructured: ['decision_note', '#decisions'],
    advanced: [null, null],
  };

  for (const level of Object.keys(expectedSecondary)) {
    const selected = settingsForExperience(settings(), level);
    const activities = activitiesForExperience(level);
    assert.equal(activities.primary, 'decision_color');
    assert.equal(activities.secondary, expectedSecondary[level][0]);

    const primary = completeOnboarding(selected, activities.primary);
    assert.equal(primary.route, '#profile');
    assert.equal(primary.settings.onboardingCompleted, true);
    assert.equal(primary.settings.currentMode, 'starter');

    if (activities.secondary) {
      const secondary = completeOnboarding(selected, activities.secondary);
      assert.equal(secondary.route, expectedSecondary[level][1]);
      assert.equal(secondary.settings.onboardingCompleted, true);
    } else {
      assert.equal(activities.deepModeUnavailable, true);
      assert.throws(() => completeOnboarding(selected, 'deep_mode'), /UNKNOWN_ONBOARDING_ACTIVITY/);
    }
  }
});

test('advanced remains in Starter Mode while Deep Mode is not implemented', () => {
  const selected = settingsForExperience(settings(), 'advanced');
  assert.equal(selected.starterModeEnabled, true);
  assert.equal(selected.deepModeEnabled, false);
  assert.equal(selected.currentMode, 'starter');

  const colorFirst = completeOnboarding(selected, 'decision_color');
  assert.equal(colorFirst.settings.currentMode, 'starter');
  assert.throws(() => completeOnboarding(selected, 'deep_mode'), /UNKNOWN_ONBOARDING_ACTIVITY/);
});

test('skipping, restarting, moving backward, and changing the selection preserve recoverable state', () => {
  const exploring = settingsForExperience(settings({ onboardingStep: 'experience' }), 'exploring');
  const activityStep = normalizeOnboardingSettings({ ...exploring, onboardingStep: 'activity' });
  const backToExperience = normalizeOnboardingSettings({ ...activityStep, onboardingStep: 'experience' });
  assert.equal(backToExperience.experienceLevel, 'exploring');
  assert.equal(backToExperience.onboardingExperienceSelected, true);

  const advanced = settingsForExperience(backToExperience, 'advanced');
  assert.equal(advanced.experienceLevel, 'advanced');
  assert.equal(advanced.currentMode, 'starter');
  assert.equal(advanced.deepModeEnabled, false);

  const skipped = skipOnboarding(advanced);
  assert.equal(skipped.onboardingSkipped, true);
  assert.equal(skipped.onboardingCompleted, false);
  const restarted = restartOnboarding(skipped);
  assert.equal(restarted.onboardingStep, 'welcome');
  assert.equal(restarted.onboardingSkipped, false);
  assert.equal(restarted.experienceLevel, 'advanced');
});

test('AppSettings remains backward compatible while validating onboarding state codes', () => {
  assert.equal(validateAppSettings(settings()).ok, true, 'pre-onboarding v2 settings remain readable');
  assert.equal(validateAppSettings(settings({ onboardingStep: 'experience', onboardingSkipped: false, onboardingExperienceSelected: true, currentMode: 'starter' })).ok, true);
  assert.equal(validateAppSettings(settings({ onboardingStep: 'unknown-step' })).ok, false);
  assert.equal(validateAppSettings(settings({ currentMode: 'expert' })).ok, false);
  assert.equal(validateAppSettings(settings({ onboardingCompleted: true, onboardingSkipped: true, onboardingExperienceSelected: true })).ok, false);
  assert.equal(validateAppSettings(settings({ onboardingCompleted: true, onboardingExperienceSelected: false })).ok, false);
  assert.equal(validateAppSettings(settings({ onboardingStep: 'activity', onboardingExperienceSelected: false })).ok, false);
  assert.equal(validateAppSettings(settings({ currentMode: 'deep', deepModeEnabled: false })).ok, false);
  assert.throws(() => completeOnboarding(settings(), 'decision_color'), /ONBOARDING_EXPERIENCE_REQUIRED/);
  const historical = normalizeOnboardingSettings(settings({ currentMode: 'deep', deepModeEnabled: true, onboardingCompleted: true }));
  assert.equal(historical.currentMode, 'starter');
  assert.equal(historical.deepModeEnabled, false);
});

test('repository-backed onboarding progress survives a data-layer reload', async () => {
  const databaseName = `decision-learning-onboarding-${Date.now()}-${Math.random()}`;
  const legacyStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  const first = await initializeDataLayer({ indexedDB, databaseName, legacyStorage });
  const original = (await first.repositories.appSettings.list())[0];
  const selected = settingsForExperience(original, 'active_unstructured');
  await first.repositories.appSettings.update({ ...selected, onboardingStep: 'activity', updatedAt: '2026-08-09T00:01:00.000Z' });
  first.close();

  const second = await initializeDataLayer({ indexedDB, databaseName, legacyStorage });
  const resumed = normalizeOnboardingSettings((await second.repositories.appSettings.list())[0]);
  assert.equal(resumed.onboardingStep, 'activity');
  assert.equal(resumed.experienceLevel, 'active_unstructured');
  assert.equal(resumed.onboardingExperienceSelected, true);
  second.close();

  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(databaseName);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
});
