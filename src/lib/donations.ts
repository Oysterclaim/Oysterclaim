import Constants from "expo-constants";

const extra = (Constants.expoConfig?.extra ?? {}) as { oysterDonationUrl?: string };
const DONATION_URL = String(
  extra.oysterDonationUrl ?? process.env.EXPO_PUBLIC_OYSTER_DONATION_URL ?? "https://oysterclaim.com/support",
).trim();

export function getDonationUrl(): string {
  return DONATION_URL;
}

export function isDonationEnabled(): boolean {
  return /^https:\/\//i.test(DONATION_URL);
}
