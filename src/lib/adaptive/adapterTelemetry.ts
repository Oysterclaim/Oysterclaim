import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { randomUUID } from "../cryptoUuid";
import { Platform } from "react-native";
import { logWarn } from "../runtimeLogger";
import { isSupabaseConfigured, supabase } from "../supabase";

export type CanonicalAdapterEventName =
  | "session_started"
  | "session_ended"
  | "step_detected"
  | "step_not_detected"
  | "prefill_target_found"
  | "prefill_target_missing"
  | "prefill_value_applied"
  | "prefill_value_rejected"
  | "prefill_fallback_applied"
  | "prefill_already_present"
  | "prefill_debug_event"
  | "allowlist_blocked"
  | "captcha_page_detected"
  | "cloudflare_loop_detected"
  | "opened_in_external_browser"
  | "submit_attested"
  | "run_error";

type JsonPrimitive = string | number | boolean | null;
type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

type AdapterRuntimeEventRow = {
  user_id: string;
  session_id: string;
  claim_id: string;
  adapter_version: string;
  event_name: string;
  step_id: string | null;
  url: string | null;
  host: string | null;
  payload: JsonValue;
  app_version: string | null;
  platform: string;
  market_country: string | null;
};

type SessionContext = {
  claimId: string;
  adapterVersion: string;
  marketCountry?: string | null;
};

type EmitEventInput = {
  eventName: CanonicalAdapterEventName;
  stepId?: string | null;
  url?: string | null;
  payload?: Record<string, unknown>;
};

export type AdapterTelemetrySession = {
  readonly sessionId: string;
  emit: (event: EmitEventInput) => void;
  flush: () => Promise<void>;
  end: (reason?: string) => Promise<void>;
};

const STORAGE_KEY = "claimly_adapter_runtime_events_buffer_v1";
const PENDING_USER_ID = "__pending__";
const FLUSH_INTERVAL_MS = 4000;
const MAX_BUFFER_EVENTS = 240;
const MAX_PAYLOAD_DEPTH = 4;
const MAX_OBJECT_KEYS = 48;
const MAX_STRING_LENGTH = 280;

const BLOCKED_PAYLOAD_KEY_PATTERN =
  /(passcode|password|pin|ssn|account|email_body|full_html|raw_html|full_body|token|secret)/i;

const PREFILL_DEBUG_EVENT_MAP: Record<string, CanonicalAdapterEventName> = {
  query_pick: "prefill_target_found",
  target_not_found: "prefill_target_missing",
  select_match: "prefill_value_applied",
  custom_match: "prefill_value_applied",
  select_no_match: "prefill_value_rejected",
  custom_no_match: "prefill_value_rejected",
  select_hidden_skip: "prefill_value_rejected",
  select_weak_match: "prefill_value_rejected",
  geo_fallback_pick: "prefill_fallback_applied",
  select_hidden_relaxed_accept: "prefill_fallback_applied",
  skip_keep_existing: "prefill_already_present",
  region_values_to_try: "prefill_debug_event",
};

function nowIso(): string {
  return new Date().toISOString();
}

function toUpperCountry(value: string | null | undefined): string | null {
  if (!value) return null;
  const out = String(value).trim().toUpperCase();
  return out || null;
}

function generateSessionId(claimId: string): string {
  const safeClaimId = String(claimId || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .slice(0, 48);
  const rand = randomUUID().replace(/-/g, "").slice(0, 12);
  return `${safeClaimId || "claim"}_${Date.now()}_${rand}`;
}

function truncateString(value: string): string {
  if (value.length <= MAX_STRING_LENGTH) return value;
  return value.slice(0, MAX_STRING_LENGTH);
}

function sanitizeUrl(rawUrl: string | null | undefined): {
  url: string | null;
  host: string | null;
} {
  const value = String(rawUrl || "").trim();
  if (!value) return { url: null, host: null };
  try {
    const parsed = new URL(value);
    const host = parsed.hostname ? parsed.hostname.toLowerCase() : null;
    const cleaned = `${parsed.origin}${parsed.pathname}`;
    return { url: cleaned, host };
  } catch {
    return { url: null, host: null };
  }
}

function toJsonValue(value: unknown, depth: number = 0): JsonValue {
  if (value == null) return null;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") return truncateString(value);
  if (depth >= MAX_PAYLOAD_DEPTH) return null;

  if (Array.isArray(value)) {
    const out: JsonValue[] = [];
    for (const item of value.slice(0, MAX_OBJECT_KEYS)) {
      out.push(toJsonValue(item, depth + 1));
    }
    return out;
  }

  if (typeof value === "object") {
    const out: Record<string, JsonValue> = {};
    const entries = Object.entries(value as Record<string, unknown>).slice(0, MAX_OBJECT_KEYS);
    for (const [key, child] of entries) {
      if (!key) continue;
      if (BLOCKED_PAYLOAD_KEY_PATTERN.test(key)) continue;
      if (key.toLowerCase() === "value") continue;
      out[key] = toJsonValue(child, depth + 1);
    }
    return out;
  }

  return null;
}

function safePayload(payload: Record<string, unknown> | undefined): JsonValue {
  if (!payload) return {};
  return toJsonValue(payload);
}

function chunkRows(rows: AdapterRuntimeEventRow[], chunkSize: number): AdapterRuntimeEventRow[][] {
  const out: AdapterRuntimeEventRow[][] = [];
  for (let i = 0; i < rows.length; i += chunkSize) {
    out.push(rows.slice(i, i + chunkSize));
  }
  return out;
}

async function readPersistedRows(): Promise<AdapterRuntimeEventRow[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: AdapterRuntimeEventRow[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const row = item as Partial<AdapterRuntimeEventRow>;
      if (
        !row.session_id ||
        !row.claim_id ||
        !row.adapter_version ||
        !row.event_name ||
        !row.user_id
      )
        continue;
      out.push({
        user_id: row.user_id,
        session_id: row.session_id,
        claim_id: row.claim_id,
        adapter_version: row.adapter_version,
        event_name: row.event_name,
        step_id: row.step_id ?? null,
        url: row.url ?? null,
        host: row.host ?? null,
        payload: row.payload ?? {},
        app_version: row.app_version ?? null,
        platform: row.platform ?? Platform.OS,
        market_country: row.market_country ?? null,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function persistRows(rows: AdapterRuntimeEventRow[]): Promise<void> {
  try {
    if (!rows.length) {
      await AsyncStorage.removeItem(STORAGE_KEY);
      return;
    }
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(rows.slice(-MAX_BUFFER_EVENTS)));
  } catch {
    // Ignore persistence failures.
  }
}

class AdapterTelemetrySessionImpl implements AdapterTelemetrySession {
  readonly sessionId: string;

  private readonly claimId: string;
  private readonly adapterVersion: string;
  private readonly appVersion: string | null;
  private readonly marketCountry: string | null;
  private readonly platform: string;
  private userId: string | null = null;
  private readonly initPromise: Promise<void>;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private buffer: AdapterRuntimeEventRow[] = [];
  private flushing = false;
  private ended = false;

  constructor(ctx: SessionContext) {
    this.claimId = String(ctx.claimId || "").trim();
    this.adapterVersion = String(ctx.adapterVersion || "").trim();
    this.marketCountry = toUpperCountry(ctx.marketCountry);
    this.platform = Platform.OS;
    this.appVersion =
      (Constants.expoConfig as { version?: string } | undefined)?.version ??
      process.env.EXPO_PUBLIC_APP_VERSION ??
      null;
    this.sessionId = generateSessionId(this.claimId);
    this.initPromise = this.init();
  }

  private async init(): Promise<void> {
    if (!isSupabaseConfigured) return;
    try {
      const [{ data: authData }, persisted] = await Promise.all([
        supabase.auth.getUser(),
        readPersistedRows(),
      ]);
      this.userId = authData.user?.id ?? null;
      if (this.userId && persisted.length > 0) {
        // Recover rows belonging to this user + pending rows captured before auth lookup completed.
        this.buffer.push(
          ...persisted.filter(
            (row) => row.user_id === this.userId || row.user_id === PENDING_USER_ID,
          ),
        );
      }
      if (this.buffer.length > MAX_BUFFER_EVENTS) {
        this.buffer = this.buffer.slice(-MAX_BUFFER_EVENTS);
      }
      await persistRows(this.buffer);
    } catch {
      // Keep running even if init fails.
    }
  }

  emit(event: EmitEventInput): void {
    if (this.ended) return;
    if (!this.claimId || !this.adapterVersion) return;

    const { url, host } = sanitizeUrl(event.url ?? null);

    const payload: Record<string, unknown> = {
      ...(event.payload ?? {}),
      emitted_at: nowIso(),
    };

    const row: AdapterRuntimeEventRow = {
      user_id: this.userId ?? PENDING_USER_ID,
      session_id: this.sessionId,
      claim_id: this.claimId,
      adapter_version: this.adapterVersion,
      event_name: event.eventName,
      step_id: event.stepId ?? null,
      url,
      host,
      payload: safePayload(payload),
      app_version: this.appVersion,
      platform: this.platform,
      market_country: this.marketCountry,
    };

    this.buffer.push(row);
    if (this.buffer.length > MAX_BUFFER_EVENTS) {
      this.buffer = this.buffer.slice(-MAX_BUFFER_EVENTS);
    }
    this.scheduleFlush();
  }

  private scheduleFlush(): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, FLUSH_INTERVAL_MS);
  }

  async flush(): Promise<void> {
    await this.initPromise;
    if (!isSupabaseConfigured) return;
    if (this.flushing) return;
    if (!this.buffer.length) return;
    if (!this.userId) return;

    this.flushing = true;
    try {
      const rows = this.buffer.map((row) => ({ ...row, user_id: this.userId as string }));
      const chunks = chunkRows(rows, 80);
      for (const chunk of chunks) {
        const { error } = await supabase.from("adapter_runtime_events").insert(chunk);
        if (error) throw error;
      }
      this.buffer = [];
      await persistRows(this.buffer);
    } catch (err) {
      // Keep buffer for retry.
      await persistRows(this.buffer);
      logWarn("[adaptive-telemetry] flush failed", err);
    } finally {
      this.flushing = false;
    }
  }

  async end(reason: string = "session_closed"): Promise<void> {
    if (this.ended) return;
    this.emit({
      eventName: "session_ended",
      payload: { reason },
    });
    this.ended = true;
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    await this.flush();
    await persistRows(this.buffer);
  }
}

export function createAdapterTelemetrySession(ctx: SessionContext): AdapterTelemetrySession {
  return new AdapterTelemetrySessionImpl(ctx);
}

export function mapPrefillDebugEventToCanonical(debugEventName: string): CanonicalAdapterEventName {
  const key = String(debugEventName || "").trim();
  return PREFILL_DEBUG_EVENT_MAP[key] ?? "prefill_debug_event";
}
