import type { ProfileData } from "../storage/profile";

const PREFILL_RECOMMENDED_FIELDS: Array<keyof ProfileData> = [
  "phone",
  "street",
  "city",
  "region",
  "postalCode",
];

export function needsProfilePrefill(profile: ProfileData): boolean {
  return PREFILL_RECOMMENDED_FIELDS.some((field) => !String(profile[field] ?? "").trim());
}
