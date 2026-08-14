import {
  EXPERIENCE_LEVELS,
  ONBOARDING_STEPS,
  PRODUCT_MODES,
  type AppSettings,
  type ExperienceLevel,
  type OnboardingStep,
  type ProductMode,
} from "./domain.js";

export const ONBOARDING_ACTIVITIES = ["decision_color", "practice", "decision_note"] as const;
export type OnboardingActivity = (typeof ONBOARDING_ACTIVITIES)[number];
export const DEEP_MODE_AVAILABLE = false;

export interface OnboardingSettingsView extends AppSettings {
  onboardingStep: OnboardingStep;
  onboardingSkipped: boolean;
  onboardingExperienceSelected: boolean;
  currentMode: ProductMode;
}

const SECONDARY_ACTIVITY: Readonly<Record<ExperienceLevel, OnboardingActivity | null>> = Object.freeze({
  new: "practice",
  exploring: "practice",
  active_unstructured: "decision_note",
  advanced: null,
});

const ACTIVITY_ROUTE: Readonly<Record<OnboardingActivity, string>> = Object.freeze({
  decision_color: "#profile",
  practice: "#practice",
  decision_note: "#decisions",
});

function assertExperienceLevel(value: string): asserts value is ExperienceLevel {
  if (!EXPERIENCE_LEVELS.includes(value as ExperienceLevel)) throw new Error(`UNKNOWN_EXPERIENCE_LEVEL:${value}`);
}

function assertOnboardingActivity(value: string): asserts value is OnboardingActivity {
  if (!ONBOARDING_ACTIVITIES.includes(value as OnboardingActivity)) throw new Error(`UNKNOWN_ONBOARDING_ACTIVITY:${value}`);
}

export function normalizeOnboardingSettings(settings: AppSettings): OnboardingSettingsView {
  const onboardingStep = ONBOARDING_STEPS.includes(settings.onboardingStep ?? "welcome") ? settings.onboardingStep ?? "welcome" : "welcome";
  const storedMode = PRODUCT_MODES.includes(settings.currentMode ?? "starter") ? settings.currentMode ?? "starter" : "starter";
  const currentMode = DEEP_MODE_AVAILABLE ? storedMode : "starter";
  return {
    ...settings,
    onboardingStep,
    onboardingSkipped: settings.onboardingSkipped ?? false,
    onboardingExperienceSelected: settings.onboardingExperienceSelected ?? settings.onboardingCompleted,
    currentMode,
    deepModeEnabled: DEEP_MODE_AVAILABLE && settings.deepModeEnabled,
  };
}

export function settingsForExperience(settings: AppSettings, experienceLevel: string): OnboardingSettingsView {
  assertExperienceLevel(experienceLevel);
  return normalizeOnboardingSettings({
    ...settings,
    experienceLevel,
    onboardingExperienceSelected: true,
    starterModeEnabled: true,
    deepModeEnabled: false,
    currentMode: "starter",
  });
}

export function activitiesForExperience(experienceLevel: string): Readonly<{ primary: OnboardingActivity; secondary: OnboardingActivity | null; deepModeUnavailable: boolean }> {
  assertExperienceLevel(experienceLevel);
  return Object.freeze({
    primary: "decision_color",
    secondary: SECONDARY_ACTIVITY[experienceLevel],
    deepModeUnavailable: experienceLevel === "advanced" && !DEEP_MODE_AVAILABLE,
  });
}

export function completeOnboarding(settings: AppSettings, activity: string): Readonly<{ settings: OnboardingSettingsView; route: string }> {
  assertOnboardingActivity(activity);
  const current = normalizeOnboardingSettings(settings);
  if (!current.onboardingExperienceSelected) throw new Error("ONBOARDING_EXPERIENCE_REQUIRED");
  const allowed = activitiesForExperience(current.experienceLevel);
  if (activity !== allowed.primary && activity !== allowed.secondary) throw new Error(`ACTIVITY_NOT_AVAILABLE_FOR_EXPERIENCE:${activity}`);
  return Object.freeze({
    settings: normalizeOnboardingSettings({
      ...current,
      onboardingCompleted: true,
      onboardingSkipped: false,
      onboardingStep: "activity",
      currentMode: current.currentMode,
      deepModeEnabled: current.deepModeEnabled,
    }),
    route: ACTIVITY_ROUTE[activity],
  });
}

export function restartOnboarding(settings: AppSettings): OnboardingSettingsView {
  return normalizeOnboardingSettings({ ...settings, onboardingCompleted: false, onboardingSkipped: false, onboardingStep: "welcome" });
}

export function skipOnboarding(settings: AppSettings): OnboardingSettingsView {
  return normalizeOnboardingSettings({ ...settings, onboardingCompleted: false, onboardingSkipped: true });
}
