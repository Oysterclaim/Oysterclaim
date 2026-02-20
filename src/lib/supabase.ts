import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import Constants from "expo-constants";
import "react-native-url-polyfill/auto";

const extra = (Constants.expoConfig as { extra?: { supabaseUrl?: string; supabaseAnonKey?: string } } | undefined)?.extra ?? {};
const supabaseUrl = extra.supabaseUrl ?? process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = extra.supabaseAnonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const supabaseAnonKeyForEdgeFunctions = supabaseAnonKey;

if (__DEV__ && supabaseUrl) {
  const host = supabaseUrl.replace(/^https:\/\/([^/]+).*/, "$1");
  console.log("[Claimly] Supabase host:", host, "(config loaded from app.config.js/.env)");
}
if (!isSupabaseConfigured) {
  console.warn(
    "Supabase URL or anon key missing. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env and restart the app (expo start --clear)."
  );
}

/** Quick check if the device can reach Supabase (network/DNS). */
export async function isSupabaseReachable(): Promise<boolean> {
  if (!supabaseUrl) return false;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(supabaseUrl, { method: "HEAD", signal: ctrl.signal });
    clearTimeout(t);
    return res.ok || res.status === 404 || res.status >= 400; // we only care that we got a response
  } catch {
    return false;
  }
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: "pkce",
  },
});
