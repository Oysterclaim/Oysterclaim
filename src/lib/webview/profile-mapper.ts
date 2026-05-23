import type { ProfileData } from "../../storage/profile";
import { formatPostalForCountry, getCountryLabel, getRegionLabel } from "../geo";

const PROFILE_KEY_ALIAS_MAP: Record<string, string> = {
  "identity.firstname": "identity.first_name",
  "identity.lastname": "identity.last_name",
  "address.street": "address.street1",
  "address.state": "address.region",
  "address.postalcode": "address.postal_code",
  "address.zip": "address.postal_code",
  "contact.phone_number": "contact.phone",
};

export function normalizeProfileKey(key: string): string {
  const normalized = key.toLowerCase().trim();
  return PROFILE_KEY_ALIAS_MAP[normalized] || normalized;
}

/**
 * Map adapter profile key to ProfileData field.
 * Keys are normalized to lowercase for matching.
 */
export function resolveProfileValue(key: string, profile: ProfileData): string {
  const normalized = normalizeProfileKey(key);

  // Identity
  if (normalized === "identity.first_name" || normalized === "identity.firstname") {
    return profile.firstName;
  }
  if (normalized === "identity.last_name" || normalized === "identity.lastname") {
    return profile.lastName;
  }
  if (normalized === "identity.full_name" || normalized === "identity.name") {
    return `${profile.firstName} ${profile.lastName}`.trim();
  }

  // Address
  if (normalized === "address.street1" || normalized === "address.street") {
    return profile.street;
  }
  if (normalized === "address.city") {
    return profile.city;
  }
  if (normalized === "address.region" || normalized === "address.state") {
    return getRegionLabel(profile.country, profile.region);
  }
  if (
    normalized === "address.postal_code" ||
    normalized === "address.postalcode" ||
    normalized === "address.zip"
  ) {
    return formatPostalForCountry(profile.country, profile.postalCode);
  }
  if (normalized === "address.country") {
    return getCountryLabel(profile.country);
  }

  // Contact
  if (normalized === "contact.email") {
    return profile.email;
  }
  if (normalized === "contact.phone" || normalized === "contact.phone_number") {
    return profile.phone;
  }

  return "";
}
