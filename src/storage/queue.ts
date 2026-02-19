import AsyncStorage from "@react-native-async-storage/async-storage";
import type { QueueStatus } from "../types";

type QueueState = {
  ids: string[];
  statusById: Record<string, QueueStatus | undefined>;
};

const STORAGE_KEY = "claimly_queue_v1";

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

export async function readQueueState(): Promise<QueueState> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  const parsed = safeParse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ids: [], statusById: {} };
  const obj = parsed as Partial<QueueState>;
  const ids = normalizeIds(obj.ids);
  const statusById = obj.statusById && typeof obj.statusById === "object" ? (obj.statusById as QueueState["statusById"]) : {};
  return { ids, statusById };
}

export async function writeQueueState(next: QueueState): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

