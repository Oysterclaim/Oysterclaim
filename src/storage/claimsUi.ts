import AsyncStorage from "@react-native-async-storage/async-storage";
import { resolveCanonicalClaimId } from "../lib/claimIdAliases";

const HIDDEN_YOUR_CLAIM_IDS_KEY = "claimly_hidden_your_claim_ids_v1";

function normalizeClaimId(value: string): string {
  return String(value || "").trim();
}

function normalizeClaimIds(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const out: string[] = [];
  for (const value of values) {
    const id = normalizeClaimId(String(value ?? ""));
    if (!id) continue;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

export async function readHiddenYourClaimIds(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(HIDDEN_YOUR_CLAIM_IDS_KEY);
  if (!raw) return [];
  try {
    const before = normalizeClaimIds(JSON.parse(raw));
    const expanded = before.map((id) => resolveCanonicalClaimId(id));
    const deduped: string[] = [];
    for (const c of expanded) {
      if (!deduped.includes(c)) deduped.push(c);
    }
    const changed = expanded.some((c, i) => c !== before[i]) || expanded.length !== deduped.length;
    if (changed) {
      await AsyncStorage.setItem(HIDDEN_YOUR_CLAIM_IDS_KEY, JSON.stringify(deduped));
    }
    return deduped;
  } catch {
    return [];
  }
}

export async function hideYourClaimId(claimId: string): Promise<void> {
  const id = resolveCanonicalClaimId(normalizeClaimId(claimId));
  if (!id) return;
  const existing = await readHiddenYourClaimIds();
  if (existing.includes(id)) return;
  const next = [...existing, id];
  await AsyncStorage.setItem(HIDDEN_YOUR_CLAIM_IDS_KEY, JSON.stringify(next));
}

