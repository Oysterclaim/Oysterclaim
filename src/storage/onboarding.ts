import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";

const ONBOARDING_COMPLETED_KEY = "claimly_onboarding_completed_v1";
const ONBOARDING_COMPLETED_BUILD_KEY = "claimly_onboarding_completed_build_v1";
const ONBOARDING_BRAND_SELECTIONS_KEY = "claimly_onboarding_brand_selections_v1";
const ONBOARDING_WATCH_ITEMS_KEY = "claimly_onboarding_watch_items_v1";
const ONBOARDING_FORCED_RESET_APPLIED_BUILD_KEY = "claimly_onboarding_forced_reset_applied_build_v1";
// Keep onboarding persistent across app updates. If you ever need to force a reset for a specific
// broken build migration, temporarily add its build signature here.
const ONE_TIME_ONBOARDING_RESET_BUILD_SIGNATURES = new Set<string>();

type ExpoConfigBuildFields = {
  version?: string;
  ios?: { buildNumber?: string };
  android?: { versionCode?: number | string };
};

function getCurrentOnboardingBuildVersion(): string | null {
  const expoConfig = (Constants.expoConfig as ExpoConfigBuildFields | null | undefined) ?? null;
  const manifestVersion = String((Constants.manifest2 as { version?: string } | null | undefined)?.version ?? "").trim();
  const appVersion = String(Constants.nativeAppVersion ?? expoConfig?.version ?? manifestVersion).trim();
  const nativeBuildVersion = String(Constants.nativeBuildVersion ?? expoConfig?.ios?.buildNumber ?? expoConfig?.android?.versionCode ?? "").trim();

  if (appVersion && nativeBuildVersion) return `${appVersion}+${nativeBuildVersion}`;
  if (appVersion) return appVersion;
  if (nativeBuildVersion) return nativeBuildVersion;
  return null;
}

async function maybeForceOnboardingResetForCurrentBuild(): Promise<void> {
  const currentBuildVersion = getCurrentOnboardingBuildVersion();
  if (!currentBuildVersion) return;
  if (!ONE_TIME_ONBOARDING_RESET_BUILD_SIGNATURES.has(currentBuildVersion)) return;

  const appliedBuildVersion = String(await AsyncStorage.getItem(ONBOARDING_FORCED_RESET_APPLIED_BUILD_KEY) ?? "").trim();
  if (appliedBuildVersion === currentBuildVersion) return;

  await AsyncStorage.multiRemove([
    ONBOARDING_COMPLETED_KEY,
    ONBOARDING_COMPLETED_BUILD_KEY,
    ONBOARDING_BRAND_SELECTIONS_KEY,
    ONBOARDING_WATCH_ITEMS_KEY,
  ]);
  await AsyncStorage.setItem(ONBOARDING_FORCED_RESET_APPLIED_BUILD_KEY, currentBuildVersion);
}

export async function hasCompletedOnboarding(): Promise<boolean> {
  await maybeForceOnboardingResetForCurrentBuild();
  const raw = await AsyncStorage.getItem(ONBOARDING_COMPLETED_KEY);
  return raw === "true";
}

export async function setOnboardingCompleted(): Promise<void> {
  const currentBuildVersion = getCurrentOnboardingBuildVersion();
  if (!currentBuildVersion) {
    await AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, "true");
    return;
  }
  await AsyncStorage.multiSet([
    [ONBOARDING_COMPLETED_KEY, "true"],
    [ONBOARDING_COMPLETED_BUILD_KEY, currentBuildVersion],
  ]);
}

function normalizeBrandKey(value: string): string {
  return String(value || "").trim().toLowerCase();
}

function normalizeBrandSelections(values: string[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    const normalized = normalizeBrandKey(value);
    if (!normalized) continue;
    if (!out.includes(normalized)) out.push(normalized);
  }
  return out;
}

export async function readOnboardingBrandSelections(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(ONBOARDING_BRAND_SELECTIONS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeBrandSelections(parsed.map((value) => String(value ?? "")));
  } catch {
    return [];
  }
}

export async function setOnboardingBrandSelections(values: string[]): Promise<void> {
  const normalized = normalizeBrandSelections(values);
  await AsyncStorage.setItem(ONBOARDING_BRAND_SELECTIONS_KEY, JSON.stringify(normalized));
}

export async function readOnboardingWatchItems<T>(): Promise<T[]> {
  const raw = await AsyncStorage.getItem(ONBOARDING_WATCH_ITEMS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export async function setOnboardingWatchItems<T>(items: T[]): Promise<void> {
  await AsyncStorage.setItem(ONBOARDING_WATCH_ITEMS_KEY, JSON.stringify(Array.isArray(items) ? items : []));
}

export async function resetOnboarding(): Promise<void> {
  await AsyncStorage.multiRemove([
    ONBOARDING_COMPLETED_KEY,
    ONBOARDING_COMPLETED_BUILD_KEY,
    ONBOARDING_BRAND_SELECTIONS_KEY,
    ONBOARDING_WATCH_ITEMS_KEY,
  ]);
}
