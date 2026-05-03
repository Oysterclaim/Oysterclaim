import AsyncStorage from "@react-native-async-storage/async-storage";

export type GmailConnectionSnapshot = {
  userId: string;
  connected: boolean;
};

const STORAGE_KEY = "claimly_gmail_connection_v1";
const EMPTY_SNAPSHOT: GmailConnectionSnapshot = {
  userId: "",
  connected: false,
};

let cachedSnapshot: GmailConnectionSnapshot = EMPTY_SNAPSHOT;
let cachedSnapshotLoaded = false;

function normalizeSnapshot(value: unknown): GmailConnectionSnapshot {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return EMPTY_SNAPSHOT;
  }

  const snapshot = value as Partial<GmailConnectionSnapshot>;
  const userId = String(snapshot.userId ?? "").trim();
  if (!userId) {
    return EMPTY_SNAPSHOT;
  }

  return {
    userId,
    connected: Boolean(snapshot.connected),
  };
}

function applySnapshot(snapshot: GmailConnectionSnapshot): GmailConnectionSnapshot {
  cachedSnapshot = snapshot;
  cachedSnapshotLoaded = true;
  return cachedSnapshot;
}

export function getCachedGmailConnectionSnapshot(): GmailConnectionSnapshot {
  return cachedSnapshot;
}

export function hasCachedGmailConnectionSnapshot(): boolean {
  return cachedSnapshotLoaded;
}

export function hasCachedGmailConnectionForUser(userId: string | null | undefined): boolean {
  const normalizedUserId = String(userId ?? "").trim();
  return cachedSnapshotLoaded && normalizedUserId.length > 0 && cachedSnapshot.userId === normalizedUserId;
}

export async function readStoredGmailConnectionSnapshot(): Promise<GmailConnectionSnapshot> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return applySnapshot(EMPTY_SNAPSHOT);
  }

  try {
    return applySnapshot(normalizeSnapshot(JSON.parse(raw)));
  } catch {
    return applySnapshot(EMPTY_SNAPSHOT);
  }
}

export async function writeStoredGmailConnectionSnapshot(snapshot: GmailConnectionSnapshot): Promise<GmailConnectionSnapshot> {
  const normalizedSnapshot = normalizeSnapshot(snapshot);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(normalizedSnapshot));
  return applySnapshot(normalizedSnapshot);
}

export async function prewarmGmailConnectionState(): Promise<void> {
  await readStoredGmailConnectionSnapshot();
}
