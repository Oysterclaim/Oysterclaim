import AsyncStorage from "@react-native-async-storage/async-storage";
import type { QueueStatus } from "../types";

type QueueState = {
  ids: string[];
  statusById: Record<string, QueueStatus | undefined>;
  submittedAtById: Record<string, string | undefined>;
};

const STORAGE_KEY = "claimly_queue_v1";
const EMPTY_QUEUE_STATE: QueueState = { ids: [], statusById: {}, submittedAtById: {} };

let cachedQueueState: QueueState = EMPTY_QUEUE_STATE;
let cachedQueueLoaded = false;

function normalizeIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const id = String(item || "").trim();
    if (!id) continue;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

function safeParse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function normalizeTimestampMap(value: unknown): Record<string, string | undefined> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string | undefined> = {};
  for (const [rawKey, rawValue] of Object.entries(value as Record<string, unknown>)) {
    const key = String(rawKey || "").trim();
    if (!key) continue;
    if (typeof rawValue !== "string") continue;
    const ts = rawValue.trim();
    if (!ts) continue;
    out[key] = ts;
  }
  return out;
}

export async function readQueueState(): Promise<QueueState> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  const parsed = safeParse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    cachedQueueState = EMPTY_QUEUE_STATE;
    cachedQueueLoaded = true;
    return cachedQueueState;
  }
  const obj = parsed as Partial<QueueState>;
  const ids = normalizeIds(obj.ids);
  const statusById = obj.statusById && typeof obj.statusById === "object" ? (obj.statusById as QueueState["statusById"]) : {};
  const submittedAtById = normalizeTimestampMap(obj.submittedAtById);
  cachedQueueState = { ids, statusById, submittedAtById };
  cachedQueueLoaded = true;
  return cachedQueueState;
}

export async function writeQueueState(next: QueueState): Promise<void> {
  cachedQueueState = next;
  cachedQueueLoaded = true;
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export function getCachedQueueState(): QueueState {
  return cachedQueueState;
}

export function hasCachedQueueState(): boolean {
  return cachedQueueLoaded;
}

export async function prewarmQueueState(): Promise<void> {
  await readQueueState();
}

export async function resetQueueState(): Promise<void> {
  await writeQueueState(EMPTY_QUEUE_STATE);
}
