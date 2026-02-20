import Constants from "expo-constants";
import { supabase, supabaseAnonKeyForEdgeFunctions } from "./supabase";

const extra = (Constants.expoConfig as { extra?: { claimlyApiUrl?: string; supabaseAnonKey?: string } } | undefined)?.extra ?? {};
const baseUrl = (extra.claimlyApiUrl ?? process.env.EXPO_PUBLIC_CLAIMLY_API_URL ?? "").replace(/\/$/, "");
const anonKey = extra.supabaseAnonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? supabaseAnonKeyForEdgeFunctions ?? "";

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(anonKey ? { apikey: anonKey } : {}),
  };
  try {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (session?.access_token) {
      headers.Authorization = `Bearer ${session.access_token}`;
      return headers;
    }
    const { data: { session: refreshed } } = await supabase.auth.refreshSession();
    if (refreshed?.access_token) {
      headers.Authorization = `Bearer ${refreshed.access_token}`;
      return headers;
    }
    if (error || !session) {
      console.warn("[paymentApi] No session. Payment requires sign-in.");
    }
  } catch (err) {
    console.warn("[paymentApi] Failed to get session:", err);
  }
  return headers;
}

export type VerifyCardResult = { ok: true } | { ok: false; status: number; message: string };

export async function verifyCard(paymentMethodId: string, claimId?: string): Promise<VerifyCardResult> {
  if (!baseUrl) {
    return { ok: false, status: 0, message: "Payment server not configured. Set EXPO_PUBLIC_CLAIMLY_API_URL." };
  }
  try {
    const res = await fetch(`${baseUrl}/verify-card`, {
      method: "POST",
      headers: await getAuthHeaders(),
      body: JSON.stringify({ paymentMethodId, claimId }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      return { ok: true };
    }
    let message = data?.message ?? data?.error ?? (res.status === 402 ? "Card could not be verified. Try another card." : "Something went wrong. Try again.");
    if (res.status === 401) {
      if (message.includes("Authorization") || message.includes("JWT") || message.includes("session") || message.includes("token")) {
        message = "Your session expired. Please sign in again and try adding your card.";
      } else {
        message = "Authentication failed. Please sign in again.";
      }
    }
    return { ok: false, status: res.status, message };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Network error. Try again.";
    return { ok: false, status: 0, message };
  }
}

export type ChargeFeeResult = { ok: true; amountChargedCents?: number } | { ok: false; status: number; message: string };

export async function chargeFee(claimId: string, amountCents?: number): Promise<ChargeFeeResult> {
  if (!baseUrl) {
    return { ok: false, status: 0, message: "Payment server not configured. Set EXPO_PUBLIC_CLAIMLY_API_URL." };
  }
  try {
    const res = await fetch(`${baseUrl}/charge-fee`, {
      method: "POST",
      headers: await getAuthHeaders(),
      body: JSON.stringify({ claimId, amountCents }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      return { ok: true, amountChargedCents: data?.amountChargedCents };
    }
    let message = data?.message ?? data?.error ?? (res.status === 402 ? "Payment failed. Try again or update your card." : res.status === 409 ? "Fee already paid." : "Something went wrong. Try again.");
    if (res.status === 401) {
      if (message.includes("Authorization") || message.includes("JWT") || message.includes("session") || message.includes("token")) {
        message = "Your session expired. Please sign in again and try charging the fee.";
      } else {
        message = "Authentication failed. Please sign in again.";
      }
    }
    return { ok: false, status: res.status, message };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Network error. Try again.";
    return { ok: false, status: 0, message };
  }
}
