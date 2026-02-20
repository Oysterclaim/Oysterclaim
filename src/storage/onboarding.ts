import AsyncStorage from "@react-native-async-storage/async-storage";

const ONBOARDING_COMPLETED_KEY = "claimly_onboarding_completed_v1";

export async function hasCompletedOnboarding(): Promise<boolean> {
  const raw = await AsyncStorage.getItem(ONBOARDING_COMPLETED_KEY);
  return raw === "true";
}

export async function setOnboardingCompleted(): Promise<void> {
  await AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, "true");
}

export async function resetOnboarding(): Promise<void> {
  await AsyncStorage.removeItem(ONBOARDING_COMPLETED_KEY);
}
