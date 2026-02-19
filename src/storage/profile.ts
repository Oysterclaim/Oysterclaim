import AsyncStorage from "@react-native-async-storage/async-storage";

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

const STORAGE_KEY = "claimly_profile_v1";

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

function normalizeProfile(parsed: unknown): ProfileData {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return DEFAULT_PROFILE;
  const obj = parsed as Partial<ProfileData>;
  return {
    firstName: typeof obj.firstName === "string" ? obj.firstName : "",
    lastName: typeof obj.lastName === "string" ? obj.lastName : "",
    email: typeof obj.email === "string" ? obj.email : "",
    phone: typeof obj.phone === "string" ? obj.phone : "",
    street: typeof obj.street === "string" ? obj.street : "",
    city: typeof obj.city === "string" ? obj.city : "",
    region: typeof obj.region === "string" ? obj.region : "",
    postalCode: typeof obj.postalCode === "string" ? obj.postalCode : "",
    country: typeof obj.country === "string" && obj.country ? obj.country : "US",
  };
}

export async function readProfile(): Promise<ProfileData> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  const parsed = safeParse(raw);
  return normalizeProfile(parsed);
}

export async function writeProfile(data: ProfileData): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}
