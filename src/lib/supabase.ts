import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import Constants from "expo-constants";
import { logWarn } from "./runtimeLogger";
import { secureStorageAdapter } from "../storage/secureKeyValue";
import "react-native-url-polyfill/auto";

const extra = (Constants.expoConfig as { extra?: { supabaseUrl?: string; supabaseAnonKey?: string } } | undefined)?.extra ?? {};

function normalizeEnv(value: unknown): string {
  return String(value ?? "").trim();
}

const rawUrl = normalizeEnv(extra.supabaseUrl ?? process.env.EXPO_PUBLIC_SUPABASE_URL);
const rawKey = normalizeEnv(extra.supabaseAnonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

function isValidHttpUrl(url: string): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

const envLooksConfigured = Boolean(rawUrl && rawKey && isValidHttpUrl(rawUrl));

let supabaseClient: SupabaseClient | null = null;

if (envLooksConfigured) {
  try {
    supabaseClient = createClient(rawUrl, rawKey, {
      auth: {
        storage: secureStorageAdapter,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: "pkce",
      },
    });
  } catch (e) {
    logWarn(
      "Supabase createClient failed",
      e instanceof Error ? e.message : String(e),
    );
    supabaseClient = null;
  }
}

/** True only when a working client was created (catches bad URLs / thrown createClient). */
export const isSupabaseConfigured = supabaseClient != null;

export const supabaseAnonKeyForEdgeFunctions = isSupabaseConfigured ? rawKey : "";
/** Project REST/Functions base URL (no trailing slash). */
export const supabaseProjectUrl = isSupabaseConfigured ? rawUrl : "";

if (!isSupabaseConfigured && (rawUrl || rawKey)) {
  logWarn(
    "Supabase is not usable: check EXPO_PUBLIC_SUPABASE_URL (https URL, no stray newlines) and EXPO_PUBLIC_SUPABASE_ANON_KEY in EAS secrets / .env.",
  );
} else if (!rawUrl && !rawKey) {
  logWarn(
    "Supabase URL or anon key missing. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env and restart the app (expo start --clear).",
  );
}

/** Quick check if the device can reach Supabase (network/DNS). */
export async function isSupabaseReachable(): Promise<boolean> {
  if (!supabaseProjectUrl) return false;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(supabaseProjectUrl, { method: "HEAD", signal: ctrl.signal });
    clearTimeout(t);
    return res.ok || res.status === 404 || res.status >= 400; // we only care that we got a response
  } catch {
    return false;
  }
}

/** Live client when env is valid; otherwise `null`. Prefer `isSupabaseConfigured` before use. */
export function getSupabaseClient(): SupabaseClient | null {
  return supabaseClient;
}

export const supabase = (supabaseClient ?? (null as unknown as SupabaseClient));
