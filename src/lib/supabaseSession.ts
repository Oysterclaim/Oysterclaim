import { supabase } from "./supabase";

export async function getCurrentSupabaseUserId(): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return String(session?.user?.id ?? "").trim();
}

export async function ensureSupabaseUserSession(): Promise<string> {
  const existingUserId = await getCurrentSupabaseUserId();
  if (existingUserId) return existingUserId;

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) {
    throw new Error(error.message || "Could not start a Supabase session.");
  }

  const nextUserId = String(data.session?.user?.id ?? data.user?.id ?? "").trim();
  if (!nextUserId) {
    throw new Error("Could not start a Supabase session.");
  }
  return nextUserId;
}

export function humanizeSupabaseSessionError(error: unknown, fallback = "Please try again."): string {
  const message = error instanceof Error ? error.message : String(error || "");
  const normalized = message.trim().toLowerCase();
  if (!normalized) return fallback;
  if (normalized.includes("anonymous") || normalized.includes("session")) {
    return "Couldn't start a secure app session. Please try again.";
  }
  return message;
}
