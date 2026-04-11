import AsyncStorage from "@react-native-async-storage/async-storage";
import { resolveCanonicalClaimId } from "../lib/claimIdAliases";

const MANUAL_KEY = "claimly_manual_payout_reports_v1";
const SKIPPED_FEE_KEY = "claimly_outcome_fee_skipped_claim_ids_v1";

type ManualRow = { cents: number; at: string };

async function readManualMap(): Promise<Record<string, ManualRow>> {
  try {
    const raw = await AsyncStorage.getItem(MANUAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ManualRow>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function writeManualMap(map: Record<string, ManualRow>): Promise<void> {
  await AsyncStorage.setItem(MANUAL_KEY, JSON.stringify(map));
}

export async function readManualPayoutReports(): Promise<Record<string, ManualRow>> {
  return readManualMap();
}

/** User confirmed they received a payout (manual path, cents > 0). */
export async function setManualPayoutReport(claimId: string, cents: number): Promise<void> {
  const id = resolveCanonicalClaimId(String(claimId || "").trim());
  if (!id || !Number.isFinite(cents) || cents <= 0) return;
  const map = await readManualMap();
  map[id] = { cents: Math.round(cents), at: new Date().toISOString() };
  await writeManualMap(map);
}

export async function deleteManualPayoutReport(claimId: string): Promise<void> {
  const id = resolveCanonicalClaimId(String(claimId || "").trim());
  if (!id) return;
  const map = await readManualMap();
  if (map[id] == null) return;
  delete map[id];
  await writeManualMap(map);
}

export async function readOutcomeFeeSkippedClaimIds(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(SKIPPED_FEE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.map((x) => resolveCanonicalClaimId(String(x || "").trim())).filter(Boolean));
  } catch {
    return new Set();
  }
}

export async function skipOutcomeFeeForClaim(claimId: string): Promise<void> {
  const id = resolveCanonicalClaimId(String(claimId || "").trim());
  if (!id) return;
  const next = await readOutcomeFeeSkippedClaimIds();
  next.add(id);
  await AsyncStorage.setItem(SKIPPED_FEE_KEY, JSON.stringify(Array.from(next)));
}
