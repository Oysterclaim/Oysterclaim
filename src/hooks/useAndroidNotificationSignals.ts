import { useEffect, useRef } from "react";
import { DeviceEventEmitter, NativeModules, Platform } from "react-native";
import { emitAppEvent } from "../lib/appEvents";
import { ENABLE_ANDROID_NOTIFICATION_SIGNALS } from "../lib/featureFlags";
import { sendAndroidNotificationSignals, type AndroidNotificationSignal } from "../lib/notificationSignals";
import { getSecureItem, removeSecureItem, setSecureItem } from "../storage/secureKeyValue";

type UseAndroidNotificationSignalsArgs = {
  enabled: boolean;
  userId: string | null;
};

type ClaimlyNotificationListenerModule = {
  startListening?: () => Promise<void> | void;
  stopListening?: () => Promise<void> | void;
};

type NativeNotificationPayload = {
  id?: string | number;
  packageName?: string;
  appName?: string;
  title?: string;
  text?: string;
  postedAt?: string | number;
};

const EVENT_NAME = "ClaimlyNotificationEvent";
const QUEUE_STORAGE_KEY_PREFIX = "claimly_android_notification_signal_queue_v2";
const QUEUE_STORAGE_VERSION = 1;
const MAX_PERSISTED_QUEUE_SIZE = 500;
const FLUSH_BATCH_SIZE = 40;
const INITIAL_RETRY_DELAY_MS = 2_500;
const MAX_RETRY_DELAY_MS = 60_000;

type PersistedSignalQueue = {
  version: number;
  queue: AndroidNotificationSignal[];
  updatedAt: string;
};

function toIsoOrNow(value: string | number | undefined): string {
  if (typeof value === "number") {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : new Date().toISOString();
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : new Date().toISOString();
  }
  return new Date().toISOString();
}

function toSignal(payload: NativeNotificationPayload): AndroidNotificationSignal {
  const postedAt = toIsoOrNow(payload.postedAt);

  return {
    notificationId: payload.id != null ? String(payload.id) : undefined,
    packageName: payload.packageName ? String(payload.packageName) : undefined,
    appName: payload.appName ? String(payload.appName) : undefined,
    title: payload.title ? String(payload.title) : undefined,
    text: payload.text ? String(payload.text) : undefined,
    postedAt,
  };
}

function queueStorageKey(userId: string): string {
  return `${QUEUE_STORAGE_KEY_PREFIX}:${userId}`;
}

function normalizeSignalForQueue(signal: AndroidNotificationSignal): AndroidNotificationSignal {
  return {
    notificationId: signal.notificationId ? String(signal.notificationId).trim() : undefined,
    packageName: signal.packageName ? String(signal.packageName).trim() : undefined,
    appName: signal.appName ? String(signal.appName).trim() : undefined,
    title: signal.title ? String(signal.title).trim() : undefined,
    text: signal.text ? String(signal.text).trim() : undefined,
    postedAt: signal.postedAt ? String(signal.postedAt).trim() : undefined,
  };
}

function isUsefulSignal(signal: AndroidNotificationSignal): boolean {
  return Boolean(signal.packageName || signal.title || signal.text);
}

function parsePersistedQueue(raw: string | null): AndroidNotificationSignal[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as PersistedSignalQueue;
    if (parsed.version !== QUEUE_STORAGE_VERSION || !Array.isArray(parsed.queue)) return [];
    const normalized = parsed.queue
      .map(normalizeSignalForQueue)
      .filter(isUsefulSignal);
    if (normalized.length <= MAX_PERSISTED_QUEUE_SIZE) return normalized;
    return normalized.slice(-MAX_PERSISTED_QUEUE_SIZE);
  } catch {
    return [];
  }
}

async function writePersistedQueue(storageKey: string, queue: AndroidNotificationSignal[]): Promise<void> {
  const trimmed =
    queue.length > MAX_PERSISTED_QUEUE_SIZE
      ? queue.slice(-MAX_PERSISTED_QUEUE_SIZE)
      : queue;
  if (trimmed.length === 0) {
    await removeSecureItem(storageKey);
    return;
  }
  const payload: PersistedSignalQueue = {
    version: QUEUE_STORAGE_VERSION,
    queue: trimmed,
    updatedAt: new Date().toISOString(),
  };
  await setSecureItem(storageKey, JSON.stringify(payload));
}

export function useAndroidNotificationSignals({ enabled, userId }: UseAndroidNotificationSignalsArgs) {
  const queueRef = useRef<AndroidNotificationSignal[]>([]);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushingRef = useRef(false);
  const warnedRef = useRef(false);
  const retryDelayRef = useRef(INITIAL_RETRY_DELAY_MS);
  const loadedRef = useRef(false);

  useEffect(() => {
    if (!enabled || !ENABLE_ANDROID_NOTIFICATION_SIGNALS || Platform.OS !== "android" || !userId) return;

    const moduleRef = (NativeModules as Record<string, unknown> | undefined)
      ?.ClaimlyNotificationListener as ClaimlyNotificationListenerModule | undefined;
    const storageKey = queueStorageKey(userId);

    if (!moduleRef) {
      if (!warnedRef.current) {
        warnedRef.current = true;
        void emitAppEvent("android_notification_listener_unavailable", {
          properties: {
            reason: "native_module_missing",
          },
        });
      }
      return;
    }

    let cancelled = false;
    let persistChain: Promise<void> = Promise.resolve();

    function queuePersist(nextQueue: AndroidNotificationSignal[]): Promise<void> {
      const trimmed =
        nextQueue.length > MAX_PERSISTED_QUEUE_SIZE
          ? nextQueue.slice(-MAX_PERSISTED_QUEUE_SIZE)
          : nextQueue;
      queueRef.current = trimmed;
      persistChain = persistChain
        .then(() => writePersistedQueue(storageKey, trimmed))
        .catch(() => {});
      return persistChain;
    }

    function scheduleFlush(delayMs = retryDelayRef.current) {
      if (flushTimerRef.current) return;
      flushTimerRef.current = setTimeout(() => {
        flushTimerRef.current = null;
        void flushBatch();
      }, delayMs);
    }

    function enqueueSignal(signal: AndroidNotificationSignal) {
      const normalized = normalizeSignalForQueue(signal);
      if (!isUsefulSignal(normalized)) return;
      const nextQueue = [...queueRef.current, normalized];
      void queuePersist(nextQueue);
      scheduleFlush();
    }

    async function flushBatch() {
      if (cancelled || flushingRef.current) return;
      if (!loadedRef.current) return;
      if (queueRef.current.length === 0) return;

      flushingRef.current = true;
      const batchSize = Math.min(FLUSH_BATCH_SIZE, queueRef.current.length);
      const pending = queueRef.current.slice(0, batchSize);

      try {
        const result = await sendAndroidNotificationSignals({
          notifications: pending,
          trigger: "listener_v2_offline_queue",
        });

        if (result.ok) {
          const remaining = queueRef.current.slice(batchSize);
          await queuePersist(remaining);
          retryDelayRef.current = INITIAL_RETRY_DELAY_MS;
          void emitAppEvent("android_notification_signal_ingest_succeeded", {
            properties: {
              batch_size: pending.length,
              queued_remaining: remaining.length,
              offline_safe_queue: true,
            },
          });
          if (remaining.length > 0) {
            scheduleFlush(250);
          }
        } else if ("skipped" in result && result.skipped && result.reason === "empty_batch") {
          const remaining = queueRef.current.slice(batchSize);
          await queuePersist(remaining);
          retryDelayRef.current = INITIAL_RETRY_DELAY_MS;
          if (remaining.length > 0) {
            scheduleFlush(250);
          }
        } else if ("skipped" in result && result.skipped && result.reason === "missing_user") {
          retryDelayRef.current = Math.min(retryDelayRef.current * 2, MAX_RETRY_DELAY_MS);
          scheduleFlush(retryDelayRef.current);
          void emitAppEvent("android_notification_signal_ingest_failed", {
            properties: {
              error: "missing_user",
              batch_size: pending.length,
              queued_remaining: queueRef.current.length,
              offline_safe_queue: true,
            },
          });
        } else {
          retryDelayRef.current = Math.min(retryDelayRef.current * 2, MAX_RETRY_DELAY_MS);
          scheduleFlush(retryDelayRef.current);
          void emitAppEvent("android_notification_signal_ingest_failed", {
            properties: {
              error: "error" in result ? result.error : "unknown_error",
              batch_size: pending.length,
              queued_remaining: queueRef.current.length,
              retry_delay_ms: retryDelayRef.current,
              offline_safe_queue: true,
            },
          });
        }
      } catch (err) {
        retryDelayRef.current = Math.min(retryDelayRef.current * 2, MAX_RETRY_DELAY_MS);
        scheduleFlush(retryDelayRef.current);
        void emitAppEvent("android_notification_signal_ingest_failed", {
          properties: {
            error: err instanceof Error ? err.message : String(err),
            batch_size: pending.length,
            queued_remaining: queueRef.current.length,
            retry_delay_ms: retryDelayRef.current,
            offline_safe_queue: true,
          },
        });
      } finally {
        flushingRef.current = false;
      }
    }

    async function hydrateQueue() {
      const persistedRaw = await getSecureItem(storageKey);
      const persistedQueue = parsePersistedQueue(persistedRaw);
      queueRef.current = persistedQueue;
      loadedRef.current = true;

      if (persistedQueue.length > 0) {
        void emitAppEvent("android_notification_queue_restored", {
          properties: {
            restored_count: persistedQueue.length,
            offline_safe_queue: true,
          },
        });
        scheduleFlush(200);
      }
    }

    const subscription = DeviceEventEmitter.addListener(EVENT_NAME, (payload: NativeNotificationPayload) => {
      if (cancelled) return;
      const signal = toSignal(payload ?? {});
      enqueueSignal(signal);
    });

    void hydrateQueue().catch((err) => {
      loadedRef.current = true;
      void emitAppEvent("android_notification_queue_restore_failed", {
        properties: {
          error: err instanceof Error ? err.message : String(err),
          offline_safe_queue: true,
        },
      });
    });

    Promise.resolve(moduleRef.startListening?.())
      .then(() => {
        void emitAppEvent("android_notification_listener_started");
      })
      .catch((err) => {
        void emitAppEvent("android_notification_listener_start_failed", {
          properties: {
            error: err instanceof Error ? err.message : String(err),
          },
        });
      });

    return () => {
      cancelled = true;
      subscription.remove();
      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      Promise.resolve(moduleRef.stopListening?.()).catch(() => {});
    };
  }, [enabled, userId]);
}
