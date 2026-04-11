import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { isSupabaseConfigured, supabase } from "./supabase";

const APP_EVENTS_SESSION_KEY = "claimly_app_events_session_v1";
const MAX_DEPTH = 4;
const MAX_KEYS = 48;
const MAX_STRING_LENGTH = 280;
const BLOCKED_KEY_PATTERN = /(passcode|password|pin|ssn|account|email_body|full_html|raw_html|full_body|token|secret)/i;

type JsonPrimitive = string | number | boolean | null;
type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

type EventOptions = {
  path?: string | null;
  properties?: Record<string, unknown>;
};

type ExpoExtra = {
  posthogHost?: string;
  posthogKey?: string;
};

function truncate(value: string): string {
  if (value.length <= MAX_STRING_LENGTH) return value;
  return value.slice(0, MAX_STRING_LENGTH);
}

function toJsonValue(value: unknown, depth = 0): JsonValue {
  if (value == null) return null;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") return truncate(value);
  if (depth >= MAX_DEPTH) return null;

  if (Array.isArray(value)) {
    const out: JsonValue[] = [];
    for (const item of value.slice(0, MAX_KEYS)) {
      out.push(toJsonValue(item, depth + 1));
    }
    return out;
  }

  if (typeof value === "object") {
    const out: Record<string, JsonValue> = {};
    const entries = Object.entries(value as Record<string, unknown>).slice(0, MAX_KEYS);
    for (const [key, child] of entries) {
      if (!key) continue;
      if (BLOCKED_KEY_PATTERN.test(key)) continue;
      if (key.toLowerCase() === "value") continue;
      out[key] = toJsonValue(child, depth + 1);
    }
    return out;
  }

  return null;
}

function toRecord(value: JsonValue): Record<string, JsonValue> {
  if (!value || Array.isArray(value) || typeof value !== "object") {
    return {};
  }
  return value as Record<string, JsonValue>;
}

function sanitizePath(path: string | null | undefined): string | null {
  const raw = String(path || "").trim();
  if (!raw) return null;
  if (raw.startsWith("/")) return raw.slice(0, 200);
  try {
    const parsed = new URL(raw);
    const value = `${parsed.pathname || "/"}`;
    return value.slice(0, 200);
  } catch {
    return null;
  }
}

function appVersion(): string | null {
  const fromExpo = String(Constants.expoConfig?.version || "").trim();
  if (fromExpo) return fromExpo;
  const fromManifest = String((Constants.manifest2 as { version?: string } | null)?.version || "").trim();
  return fromManifest || null;
}

function getPostHogConfig(): { host: string; key: string } | null {
  const extra = (Constants.expoConfig?.extra ?? {}) as ExpoExtra;
  const host = String(extra.posthogHost ?? process.env.EXPO_PUBLIC_POSTHOG_HOST ?? "").trim();
  const key = String(extra.posthogKey ?? process.env.EXPO_PUBLIC_POSTHOG_KEY ?? "").trim();
  if (!host || !key) return null;
  return {
    host: host.replace(/\/+$/, ""),
    key,
  };
}

async function getOrCreateSessionId(): Promise<string> {
  const existing = await AsyncStorage.getItem(APP_EVENTS_SESSION_KEY);
  const current = String(existing || "").trim();
  if (current) return current;
  const created = Crypto.randomUUID();
  await AsyncStorage.setItem(APP_EVENTS_SESSION_KEY, created);
  return created;
}

async function sendToPostHog(
  eventName: string,
  sessionId: string,
  path: string | null,
  properties: Record<string, JsonValue>,
): Promise<void> {
  const config = getPostHogConfig();
  if (!config) return;

  await fetch(`${config.host}/capture/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      api_key: config.key,
      event: eventName,
      distinct_id: sessionId,
      properties: {
        ...properties,
        $current_url: path ?? undefined,
        $pathname: path ?? undefined,
        distinct_id: sessionId,
        session_id: sessionId,
      },
    }),
  });
}

export async function emitAppEvent(eventName: string, options?: EventOptions): Promise<void> {
  const name = String(eventName || "").trim();
  if (!name) return;

  try {
    const sessionId = await getOrCreateSessionId();
    const path = sanitizePath(options?.path ?? null);
    const baseProperties: Record<string, unknown> = {
      ...(options?.properties ?? {}),
      platform: Platform.OS,
      app_version: appVersion(),
    };
    const sanitizedProperties = toRecord(toJsonValue(baseProperties));

    const jobs: Array<PromiseLike<unknown>> = [sendToPostHog(name, sessionId, path, sanitizedProperties)];

    if (isSupabaseConfigured) {
      jobs.push(
        supabase.from("app_events").insert({
          session_id: sessionId,
          event_name: name,
          path,
          properties: sanitizedProperties,
        }),
      );
    }

    await Promise.allSettled(jobs);
  } catch {
    // Best-effort only.
  }
}