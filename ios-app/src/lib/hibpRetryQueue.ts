import AsyncStorage from "@react-native-async-storage/async-storage";

const HIBP_RETRY_QUEUE_KEY = "claimly.hibpRetryQueue.v1";
const RETRY_DELAYS_MS = [15 * 60 * 1000, 60 * 60 * 1000, 6 * 60 * 60 * 1000, 24 * 60 * 60 * 1000] as const;

export type PendingHibpRetry = {
  email: string;
  attempts: number;
  nextRetryAt: string;
  lastError: string | null;
  updatedAt: string;
};

function normalizeEmail(email: string): string {
  return String(email || "").trim().toLowerCase();
}

function normalizePendingRetry(input: unknown): PendingHibpRetry | null {
  if (!input || typeof input !== "object") return null;
  const row = input as Record<string, unknown>;
  const email = normalizeEmail(String(row.email ?? ""));
  if (!email) return null;
  const attempts = Math.max(1, Math.round(Number(row.attempts ?? 1) || 1));
  const nextRetryAt = String(row.nextRetryAt ?? "").trim();
  const updatedAt = String(row.updatedAt ?? "").trim() || new Date().toISOString();
  if (!nextRetryAt) return null;
  return {
    email,
    attempts,
    nextRetryAt,
    lastError: String(row.lastError ?? "").trim() || null,
    updatedAt,
  };
}

async function readQueue(): Promise<PendingHibpRetry[]> {
  const raw = await AsyncStorage.getItem(HIBP_RETRY_QUEUE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizePendingRetry).filter((item): item is PendingHibpRetry => Boolean(item));
  } catch {
    return [];
  }
}

async function writeQueue(items: PendingHibpRetry[]): Promise<void> {
  await AsyncStorage.setItem(HIBP_RETRY_QUEUE_KEY, JSON.stringify(items));
}

export function isHibpRateLimitedError(message: string | null | undefined): boolean {
  const normalized = String(message || "").trim().toLowerCase();
  return normalized.includes("rate limit") || normalized.includes("rate limited") || normalized.includes("429");
}

export async function scheduleHibpRetry(email: string, errorMessage?: string | null): Promise<PendingHibpRetry | null> {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) return null;

  const current = await readQueue();
  const existing = current.find((item) => item.email === normalizedEmail) ?? null;
  const attempts = (existing?.attempts ?? 0) + 1;
  const delayMs = RETRY_DELAYS_MS[Math.min(attempts - 1, RETRY_DELAYS_MS.length - 1)];
  const now = Date.now();
  const nextRetryAt = new Date(now + delayMs).toISOString();
  const updatedAt = new Date(now).toISOString();
  const nextEntry: PendingHibpRetry = {
    email: normalizedEmail,
    attempts,
    nextRetryAt,
    lastError: String(errorMessage || "").trim() || null,
    updatedAt,
  };

  const nextQueue = current.filter((item) => item.email !== normalizedEmail);
  nextQueue.push(nextEntry);
  await writeQueue(nextQueue);
  return nextEntry;
}

export async function clearHibpRetry(email: string): Promise<void> {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) return;
  const current = await readQueue();
  const nextQueue = current.filter((item) => item.email !== normalizedEmail);
  if (nextQueue.length === current.length) return;
  await writeQueue(nextQueue);
}

export async function getDueHibpRetries(now = Date.now()): Promise<PendingHibpRetry[]> {
  const current = await readQueue();
  return current
    .filter((item) => {
      const retryAt = new Date(item.nextRetryAt).getTime();
      return Number.isFinite(retryAt) && retryAt <= now;
    })
    .sort((a, b) => new Date(a.nextRetryAt).getTime() - new Date(b.nextRetryAt).getTime());
}
