import AsyncStorage from "@react-native-async-storage/async-storage";
import { randomUUID } from "./cryptoUuid";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { isSupabaseConfigured, supabase } from "./supabase";
import { logWarn } from "./runtimeLogger";

const APP_EVENTS_SESSION_KEY = "claimly_app_events_session_v1";
const MAX_DEPTH = 4;
const MAX_KEYS = 48;
const MAX_STRING_LENGTH = 280;
const BLOCKED_KEY_PATTERN =
  /(passcode|password|pin|ssn|account|email_body|full_html|raw_html|full_body|token|secret)/i;

type JsonPrimitive = string | number | boolean | null;
type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

type EventOptions = {
  path?: string | null;
  properties?: Record<string, unknown>;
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
  const fromManifest = String(
    (Constants.manifest2 as { version?: string } | null)?.version || "",
  ).trim();
  return fromManifest || null;
}

async function getOrCreateSessionId(): Promise<string> {
  const existing = await AsyncStorage.getItem(APP_EVENTS_SESSION_KEY);
  const current = String(existing || "").trim();
  if (current) return current;
  const created = randomUUID();
  await AsyncStorage.setItem(APP_EVENTS_SESSION_KEY, created);
  return created;
}

export async function emitAppEvent(eventName: string, options?: EventOptions): Promise<void> {
  const name = String(eventName || "").trim();
  if (!name) return;

  try {
    if (!isSupabaseConfigured) return;

    const sessionId = await getOrCreateSessionId();
    const path = sanitizePath(options?.path ?? null);
    const baseProperties: Record<string, unknown> = {
      ...(options?.properties ?? {}),
      platform: Platform.OS,
      app_version: appVersion(),
    };
    const sanitizedProperties = toRecord(toJsonValue(baseProperties));
    const { error } = await supabase.from("app_events").insert({
      session_id: sessionId,
      event_name: name,
      path,
      properties: sanitizedProperties,
    });
    if (error) {
      logWarn("emitAppEvent insert failed", `${name}: ${error.message}`);
    }
  } catch (err) {
    logWarn("emitAppEvent", err instanceof Error ? err.message : String(err));
  }
}
