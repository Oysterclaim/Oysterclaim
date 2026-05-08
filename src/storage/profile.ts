import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import {
  formatPostalForCountry,
  isValidPostalForCountry,
  normalizeGeography,
  resolveCountryCode,
  resolveRegionCode,
} from "../lib/geo";
import { SECURE_STORE_OPTIONS } from "./secureStoreOptions";

export type ProfileData = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  region: string;
  postalCode: string;
  country: string; // "US", "CA", etc.
};

export type ProfileFieldKey =
  | "identity.first_name"
  | "identity.last_name"
  | "contact.email"
  | "contact.phone"
  | "address.street1"
  | "address.city"
  | "address.region"
  | "address.postal_code"
  | "address.country";

const STORAGE_KEY = "claimly_profile_v1";
const SECURE_PROFILE_KEY = "claimly_secure_profile_v1";
const LEARNED_NOTICE_KEY = "claimly_profile_learned_notice_v1";
export const DEFAULT_REQUIRED_PROFILE_FIELDS: readonly ProfileFieldKey[] = [
  "identity.first_name",
  "identity.last_name",
  "contact.email",
  "contact.phone",
  "address.street1",
  "address.city",
  "address.region",
  "address.postal_code",
];

export type ProfileLearnedNotice = {
  updatedAt: string;
  fields: string[];
  claimId: string | null;
};

function safeParse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

const DEFAULT_PROFILE: ProfileData = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  street: "",
  city: "",
  region: "",
  postalCode: "",
  country: "US",
};

let cachedProfile: ProfileData = DEFAULT_PROFILE;
let cachedProfileLoaded = false;

function canUseBrowserStorage(): boolean {
  return Platform.OS === "web" && typeof window !== "undefined" && !!window.localStorage;
}

function readBrowserStorage(key: string): string | null {
  if (!canUseBrowserStorage()) return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeBrowserStorage(key: string, value: string): void {
  if (!canUseBrowserStorage()) return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Best effort only.
  }
}

function removeBrowserStorage(key: string): void {
  if (!canUseBrowserStorage()) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Best effort only.
  }
}

async function readSecureProfileStorage(): Promise<string | null> {
  if (Platform.OS === "web") return readBrowserStorage(STORAGE_KEY);

  try {
    const secureRaw = await SecureStore.getItemAsync(SECURE_PROFILE_KEY);
    if (secureRaw) return secureRaw;
  } catch {
    // Fall through to one-time legacy migration.
  }

  const legacyRaw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!legacyRaw) return null;

  try {
    await SecureStore.setItemAsync(SECURE_PROFILE_KEY, legacyRaw, SECURE_STORE_OPTIONS);
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {
    // If migration cannot complete, keep using the legacy local copy for this read.
  }
  return legacyRaw;
}

async function writeSecureProfileStorage(value: string): Promise<void> {
  if (Platform.OS === "web") {
    writeBrowserStorage(STORAGE_KEY, value);
    return;
  }

  await SecureStore.setItemAsync(SECURE_PROFILE_KEY, value, SECURE_STORE_OPTIONS);
  await AsyncStorage.removeItem(STORAGE_KEY);
}

function normalizeProfile(parsed: unknown): ProfileData {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return DEFAULT_PROFILE;
  const obj = parsed as Partial<ProfileData>;
  const countryCode = resolveCountryCode(typeof obj.country === "string" ? obj.country : "") || DEFAULT_PROFILE.country;
  const regionInput = typeof obj.region === "string" ? obj.region : "";
  const postalInput = typeof obj.postalCode === "string" ? obj.postalCode : "";
  const { regionCode, postalRaw } = normalizeGeography(countryCode, regionInput, postalInput);

  return {
    firstName: typeof obj.firstName === "string" ? obj.firstName : "",
    lastName: typeof obj.lastName === "string" ? obj.lastName : "",
    email: typeof obj.email === "string" ? obj.email : "",
    phone: typeof obj.phone === "string" ? obj.phone : "",
    street: typeof obj.street === "string" ? obj.street : "",
    city: typeof obj.city === "string" ? obj.city : "",
    region: regionCode,
    postalCode: formatPostalForCountry(countryCode, postalRaw),
    country: countryCode,
  };
}

export async function readProfile(): Promise<ProfileData> {
  const raw = await readSecureProfileStorage();
  const parsed = safeParse(raw);
  cachedProfile = normalizeProfile(parsed);
  cachedProfileLoaded = true;
  return cachedProfile;
}

export async function writeProfile(data: ProfileData): Promise<void> {
  const countryCode = resolveCountryCode(data.country) || DEFAULT_PROFILE.country;
  const regionCode = resolveRegionCode(countryCode, data.region);
  const { postalRaw } = normalizeGeography(countryCode, regionCode, data.postalCode);

  const normalized: ProfileData = {
    ...data,
    country: countryCode,
    region: regionCode,
    postalCode: formatPostalForCountry(countryCode, postalRaw),
  };

  const serialized = JSON.stringify(normalized);
  await writeSecureProfileStorage(serialized);
  cachedProfile = normalized;
  cachedProfileLoaded = true;
}

export function getCachedProfile(): ProfileData {
  return cachedProfile;
}

export function hasCachedProfile(): boolean {
  return cachedProfileLoaded;
}

function normalizeLearnedFieldKey(field: string): string {
  return String(field || "").toLowerCase().trim();
}

function normalizeLearnedFields(fields: string[]): string[] {
  const out: string[] = [];
  for (const field of fields) {
    const normalized = normalizeLearnedFieldKey(field);
    if (!normalized) continue;
    if (!out.includes(normalized)) out.push(normalized);
  }
  return out;
}

export async function markProfileLearnedFromClaim(
  fields: string[],
  options?: { claimId?: string | null },
): Promise<void> {
  const normalizedFields = normalizeLearnedFields(fields);
  if (!normalizedFields.length) return;

  const claimIdRaw = String(options?.claimId || "").trim();
  const claimId = claimIdRaw.length > 0 ? claimIdRaw : null;

  const payload: ProfileLearnedNotice = {
    updatedAt: new Date().toISOString(),
    fields: normalizedFields,
    claimId,
  };

  await AsyncStorage.setItem(LEARNED_NOTICE_KEY, JSON.stringify(payload));
}

export async function readProfileLearnedNotice(): Promise<ProfileLearnedNotice | null> {
  const raw = await AsyncStorage.getItem(LEARNED_NOTICE_KEY);
  const parsed = safeParse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;

  const updatedAt = (parsed as { updatedAt?: unknown }).updatedAt;
  const fields = (parsed as { fields?: unknown }).fields;
  const claimIdRaw = (parsed as { claimId?: unknown }).claimId;

  if (typeof updatedAt !== "string") return null;
  if (!Array.isArray(fields)) return null;

  const normalizedFields = normalizeLearnedFields(fields.map((field) => String(field ?? "")));
  if (!normalizedFields.length) return null;

  const claimId =
    typeof claimIdRaw === "string" && claimIdRaw.trim().length > 0 ? claimIdRaw.trim() : null;

  return {
    updatedAt,
    fields: normalizedFields,
    claimId,
  };
}

export async function clearProfileLearnedNotice(): Promise<void> {
  await AsyncStorage.removeItem(LEARNED_NOTICE_KEY);
  removeBrowserStorage(LEARNED_NOTICE_KEY);
}

export function validateProfileAddress(data: ProfileData): string | null {
  const hasAnyAddressInput = Boolean(
    String(data.street || "").trim() ||
      String(data.city || "").trim() ||
      String(data.region || "").trim() ||
      String(data.postalCode || "").trim(),
  );

  if (!hasAnyAddressInput) {
    return null;
  }

  const countryCode = resolveCountryCode(data.country) || DEFAULT_PROFILE.country;
  const regionCode = resolveRegionCode(countryCode, data.region);
  if (!regionCode) return "Choose a valid state/province.";

  if (!isValidPostalForCountry(countryCode, data.postalCode)) {
    return countryCode === "CA"
      ? "Postal code must be in Canadian format, like A1A 1A1."
      : "ZIP code must be 5 digits (or ZIP+4).";
  }

  return null;
}

function normalizeProfileFieldKey(value: string): ProfileFieldKey | null {
  const key = String(value || "").trim().toLowerCase();
  if (key === "identity.first_name") return "identity.first_name";
  if (key === "identity.last_name") return "identity.last_name";
  if (key === "contact.email") return "contact.email";
  if (key === "contact.phone") return "contact.phone";
  if (key === "address.street1" || key === "address.street") return "address.street1";
  if (key === "address.city") return "address.city";
  if (key === "address.region" || key === "address.state") return "address.region";
  if (key === "address.postal_code" || key === "address.postalcode" || key === "address.zip") {
    return "address.postal_code";
  }
  if (key === "address.country") return "address.country";
  return null;
}

export function getProfileFieldLabel(key: ProfileFieldKey): string {
  if (key === "identity.first_name") return "First name";
  if (key === "identity.last_name") return "Last name";
  if (key === "contact.email") return "Email";
  if (key === "contact.phone") return "Phone";
  if (key === "address.street1") return "Street";
  if (key === "address.city") return "City";
  if (key === "address.region") return "State / Province";
  if (key === "address.postal_code") return "ZIP / Postal code";
  return "Country";
}

export function getProfileFieldValue(profile: ProfileData, key: ProfileFieldKey): string {
  if (key === "identity.first_name") return String(profile.firstName || "").trim();
  if (key === "identity.last_name") return String(profile.lastName || "").trim();
  if (key === "contact.email") return String(profile.email || "").trim();
  if (key === "contact.phone") return String(profile.phone || "").trim();
  if (key === "address.street1") return String(profile.street || "").trim();
  if (key === "address.city") return String(profile.city || "").trim();
  if (key === "address.region") return String(profile.region || "").trim();
  if (key === "address.postal_code") return String(profile.postalCode || "").trim();
  return String(profile.country || "").trim();
}

export function getMissingProfileFields(
  profile: ProfileData,
  requiredFields: readonly string[] = DEFAULT_REQUIRED_PROFILE_FIELDS,
): ProfileFieldKey[] {
  const out: ProfileFieldKey[] = [];
  for (const rawField of requiredFields) {
    const field = normalizeProfileFieldKey(rawField);
    if (!field) continue;
    if (!getProfileFieldValue(profile, field)) out.push(field);
  }
  return out;
}

export function getProfileCompletion(
  profile: ProfileData,
  requiredFields: readonly string[] = DEFAULT_REQUIRED_PROFILE_FIELDS,
): { filled: number; total: number; percent: number; missing: ProfileFieldKey[] } {
  const normalizedFields: ProfileFieldKey[] = [];
  const seen = new Set<ProfileFieldKey>();
  for (const rawField of requiredFields) {
    const field = normalizeProfileFieldKey(rawField);
    if (!field || seen.has(field)) continue;
    seen.add(field);
    normalizedFields.push(field);
  }
  const missing = getMissingProfileFields(profile, normalizedFields);
  const total = normalizedFields.length;
  const filled = Math.max(0, total - missing.length);
  const percent = total > 0 ? Math.round((filled / total) * 100) : 100;
  return { filled, total, percent, missing };
}

export async function resetProfileStorage(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(SECURE_PROFILE_KEY, SECURE_STORE_OPTIONS);
  } catch {
    // Best-effort only.
  }
  await AsyncStorage.multiRemove([STORAGE_KEY, LEARNED_NOTICE_KEY]);
  removeBrowserStorage(STORAGE_KEY);
  removeBrowserStorage(LEARNED_NOTICE_KEY);
  cachedProfile = DEFAULT_PROFILE;
  cachedProfileLoaded = true;
}
