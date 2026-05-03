import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ClaimCard } from "../types";

const STORAGE_KEY = "claimly_claim_catalog_v1";

function isClaimCardLike(value: unknown): value is ClaimCard {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Partial<ClaimCard>;
  return (
    typeof item.claim_id === "string" &&
    typeof item.brand === "string" &&
    typeof item.title === "string" &&
    typeof item.mode_default === "string" &&
    typeof item.status === "string" &&
    typeof item.official_info_url === "string" &&
    typeof item.official_claim_url === "string"
  );
}

export async function readStoredClaimCatalog(): Promise<ClaimCard[] | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const claims = parsed.filter(isClaimCardLike).map((claim) => ({ ...claim }));
    return claims.length > 0 ? claims : null;
  } catch {
    return null;
  }
}

export async function writeStoredClaimCatalog(claims: ClaimCard[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(claims));
}
