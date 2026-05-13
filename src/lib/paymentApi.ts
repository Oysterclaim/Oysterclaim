import Constants from "expo-constants";
import { logWarn } from "./runtimeLogger";
import { isSupabaseConfigured, supabase, supabaseAnonKeyForEdgeFunctions } from "./supabase";

const extra = (Constants.expoConfig as { extra?: { claimlyApiUrl?: string; supabaseAnonKey?: string } } | undefined)?.extra ?? {};
const baseUrl = (extra.claimlyApiUrl ?? process.env.EXPO_PUBLIC_CLAIMLY_API_URL ?? "").replace(/\/$/, "");
const anonKey = extra.supabaseAnonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? supabaseAnonKeyForEdgeFunctions ?? "";

async function getAuthHeaders(options?: { forceRefresh?: boolean }): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(anonKey ? { apikey: anonKey } : {}),
  };
  if (!isSupabaseConfigured) {
    return headers;
  }
  try {
    if (options?.forceRefresh) {
      const { data: { session: refreshed }, error: refreshError } = await supabase.auth.refreshSession();
      if (refreshed?.access_token) {
        headers.Authorization = `Bearer ${refreshed.access_token}`;
        return headers;
      }
      if (refreshError) {
        logWarn("[paymentApi] Failed to refresh session", refreshError.message);
      }
    }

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
      logWarn("[paymentApi] No session. Payment requires sign-in");
    }
  } catch (err) {
    logWarn("[paymentApi] Failed to get session", err);
  }
  return headers;
}

async function postWithAuthRetry(path: string, body: Record<string, unknown>): Promise<Response> {
  let res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: await getAuthHeaders(),
    body: JSON.stringify(body),
  });

  if (res.status !== 401) return res;

  // Retry once with forced refresh for stale/expired access tokens.
  res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: await getAuthHeaders({ forceRefresh: true }),
    body: JSON.stringify(body),
  });

  return res;
}

export type VerifyCardResult = { ok: true } | { ok: false; status: number; message: string };

export async function verifyCard(paymentMethodId: string, claimId?: string): Promise<VerifyCardResult> {
  if (!baseUrl) {
    return { ok: false, status: 0, message: "Payment server not configured. Set EXPO_PUBLIC_CLAIMLY_API_URL." };
  }
  try {
    const res = await postWithAuthRetry("/verify-card", { paymentMethodId, claimId });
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

export async function chargeFee(
  claimId: string | null | undefined,
  amountCents: number,
  requestId?: string,
): Promise<ChargeFeeResult> {
  if (!baseUrl) {
    return { ok: false, status: 0, message: "Payment server not configured. Set EXPO_PUBLIC_CLAIMLY_API_URL." };
  }
  try {
    const res = await postWithAuthRetry("/charge-fee", {
      ...(claimId ? { claimId } : {}),
      amountCents,
      ...(requestId ? { requestId } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      return { ok: true, amountChargedCents: data?.amountChargedCents };
    }
    let message =
      data?.message ??
      data?.error ??
      (res.status === 402
        ? "Payment failed. Try again or update your card."
        : res.status === 409
          ? "Support already received."
          : "Something went wrong. Try again.");
    if (res.status === 401) {
      if (message.includes("Authorization") || message.includes("JWT") || message.includes("session") || message.includes("token")) {
        message = "Your session expired. Please sign in again and try again.";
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
