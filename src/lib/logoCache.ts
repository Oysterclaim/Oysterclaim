import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "logo_cache_v1";
const FAILURE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const SUCCESS_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

type CacheRecord = {
  okAt?: number;
  failAt?: number;
};

type CacheState = Record<string, CacheRecord>;

let inMemory: CacheState | null = null;
let inFlightLoad: Promise<CacheState> | null = null;

function now(): number {
  return Date.now();
}

function normalizeKey(hostOrUri: string): string {
  const raw = String(hostOrUri || "").trim().toLowerCase();
  if (!raw) return "";
  // Accept either host or https://logos.hunter.io/<host>
  const withoutProto = raw.replace(/^https?:\/\//i, "");
  const host = (withoutProto.split("/")[0] ?? "").replace(/^www\./i, "").trim();
  return host;
}

function prune(state: CacheState): CacheState {
  const t = now();
  const out: CacheState = {};
  for (const [k, v] of Object.entries(state)) {
    const okFresh = typeof v.okAt === "number" && t - v.okAt < SUCCESS_TTL_MS;
    const failFresh = typeof v.failAt === "number" && t - v.failAt < FAILURE_TTL_MS;
    if (okFresh || failFresh) out[k] = v;
  }
  return out;
}

async function loadState(): Promise<CacheState> {
  if (inMemory) return inMemory;
  if (inFlightLoad) return inFlightLoad;
  inFlightLoad = (async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as CacheState) : {};
      inMemory = prune(parsed ?? {});
      return inMemory;
    } catch {
      inMemory = {};
      return inMemory;
    } finally {
      inFlightLoad = null;
    }
  })();
  return inFlightLoad;
}

async function writeState(next: CacheState): Promise<void> {
  inMemory = prune(next);
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(inMemory));
  } catch {
    // best-effort
  }
}

export async function shouldSkipRemoteLogo(hostOrUri: string): Promise<boolean> {
  const key = normalizeKey(hostOrUri);
  if (!key) return false;
  const state = await loadState();
  const rec = state[key];
  if (!rec?.failAt) return false;
  return now() - rec.failAt < FAILURE_TTL_MS;
}

export async function markRemoteLogoFailed(hostOrUri: string): Promise<void> {
  const key = normalizeKey(hostOrUri);
  if (!key) return;
  const state = await loadState();
  await writeState({ ...state, [key]: { ...(state[key] ?? {}), failAt: now() } });
}

export async function markRemoteLogoOk(hostOrUri: string): Promise<void> {
  const key = normalizeKey(hostOrUri);
  if (!key) return;
  const state = await loadState();
  await writeState({ ...state, [key]: { ...(state[key] ?? {}), okAt: now() } });
}

