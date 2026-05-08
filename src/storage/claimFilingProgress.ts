import AsyncStorage from "@react-native-async-storage/async-storage";

export type ClaimFilingProgress = {
  claimId: string;
  lastUrl: string | null;
  lastStepId: string | null;
  updatedAt: string;
};

type StoredProgressMap = Record<string, ClaimFilingProgress | undefined>;

const STORAGE_KEY = "claimly_claim_filing_progress_v1";
const MAX_URL_LEN = 900;

function normalizeId(value: string): string {
  return String(value || "").trim();
}

function normalizeUrl(value: string | null | undefined): string | null {
  const raw = String(value || "").trim();
  if (!raw) return null;
  if (!raw.startsWith("http")) return null;
  return raw.slice(0, MAX_URL_LEN);
}

function safeParse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function readMap(): Promise<StoredProgressMap> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  const parsed = safeParse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  return parsed as StoredProgressMap;
}

async function writeMap(map: StoredProgressMap): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(map));
}

export async function readClaimFilingProgress(claimId: string): Promise<ClaimFilingProgress | null> {
  const id = normalizeId(claimId);
  if (!id) return null;
  const map = await readMap();
  const rec = map[id];
  if (!rec || rec.claimId !== id) return null;
  return rec;
}

export async function writeClaimFilingProgress(input: {
  claimId: string;
  lastUrl: string | null | undefined;
  lastStepId?: string | null | undefined;
}): Promise<void> {
  const id = normalizeId(input.claimId);
  if (!id) return;
  const lastUrl = normalizeUrl(input.lastUrl);
  const lastStepId = String(input.lastStepId || "").trim() || null;
  const map = await readMap();
  map[id] = {
    claimId: id,
    lastUrl,
    lastStepId,
    updatedAt: new Date().toISOString(),
  };
  await writeMap(map);
}

export async function clearClaimFilingProgress(claimId: string): Promise<void> {
  const id = normalizeId(claimId);
  if (!id) return;
  const map = await readMap();
  if (!map[id]) return;
  delete map[id];
  await writeMap(map);
}

export async function clearAllClaimFilingProgress(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}

