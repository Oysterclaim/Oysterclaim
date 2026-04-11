const DONATION_URL = String(process.env.EXPO_PUBLIC_OYSTER_DONATION_URL ?? "https://oysterclaim.com/support").trim();

export function getDonationUrl(): string {
  return DONATION_URL;
}

export function isDonationEnabled(): boolean {
  return /^https:\/\//i.test(DONATION_URL);
}
