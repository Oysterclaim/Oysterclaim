import type { ProfileData } from "../../storage/profile";

/**
 * Map adapter profile key to ProfileData field.
 * Keys are normalized to lowercase for matching.
 */
export function resolveProfileValue(key: string, profile: ProfileData): string {
  const normalized = key.toLowerCase().trim();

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
    return profile.region;
  }
  if (
    normalized === "address.postal_code" ||
    normalized === "address.postalcode" ||
    normalized === "address.zip"
  ) {
    return profile.postalCode;
  }
  if (normalized === "address.country") {
    return profile.country;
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
