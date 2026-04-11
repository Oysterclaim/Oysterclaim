import AsyncStorage from "@react-native-async-storage/async-storage";
import { resolveCanonicalClaimId } from "../lib/claimIdAliases";

const KEY = "claimly_my_claims_dismissed_claim_ids_v1";

export async function readDismissedClaimIds(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.map((x) => resolveCanonicalClaimId(String(x || "").trim())).filter(Boolean));
  } catch {
    return new Set();
  }
}

/** User removed a claim from My Claims — hide from Paid even if Gmail/manual payout still references it. */
export async function dismissClaimFromMyClaims(claimId: string): Promise<void> {
  const id = resolveCanonicalClaimId(String(claimId || "").trim());
  if (!id) return;
  const next = await readDismissedClaimIds();
  next.add(id);
  await AsyncStorage.setItem(KEY, JSON.stringify(Array.from(next)));
}
