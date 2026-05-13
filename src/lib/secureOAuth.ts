import * as Crypto from "expo-crypto";
import { getSecureItem, setSecureItem } from "../storage/secureKeyValue";
import { OAUTH_FLOW_PARAM, OAUTH_NONCE_PARAM, OAUTH_STATE_PARAM } from "./oauthAppBranding";
import { isTrustedAuthRedirectUrl } from "./trustedAuthRedirect";
import { isSupabaseConfigured, supabase } from "./supabase";

export type OAuthFlow = "auth_google" | "gmail_connect";

type OAuthAttempt = {
  flow: OAuthFlow;
  state: string;
  nonce: string;
  createdAtMs: number;
};

type OAuthAttemptMap = Partial<Record<OAuthFlow, OAuthAttempt>>;

export type OAuthValidationReason =
  | "invalid_callback_url"
  | "untrusted_callback_origin"
  | "missing_attempt"
  | "attempt_expired"
  | "missing_markers"
  | "flow_mismatch"
  | "state_mismatch"
  | "nonce_mismatch";

const OAUTH_ATTEMPTS_KEY = "claimly_oauth_attempts_v1";
const OAUTH_SECURITY_SESSION_KEY = "claimly_oauth_security_session_v1";
const OAUTH_ATTEMPT_TTL_MS = 10 * 60 * 1000;

function safeParse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

function makeToken(): string {
  return `${Crypto.randomUUID().replace(/-/g, "")}${Crypto.randomUUID().replace(/-/g, "")}`;
}

function toRedactedErrorCode(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("code verifier")) return "code_verifier_error";
  if (m.includes("invalid grant")) return "invalid_grant";
  if (m.includes("expired")) return "expired_code";
  if (m.includes("network")) return "network_error";
  return "exchange_error";
}

async function readAttemptMap(): Promise<OAuthAttemptMap> {
  const raw = await getSecureItem(OAUTH_ATTEMPTS_KEY);
  const parsed = safeParse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  return parsed as OAuthAttemptMap;
}

async function writeAttemptMap(map: OAuthAttemptMap): Promise<void> {
  await setSecureItem(OAUTH_ATTEMPTS_KEY, JSON.stringify(map));
}

async function getOrCreateSecuritySessionId(): Promise<string> {
  const existing = await getSecureItem(OAUTH_SECURITY_SESSION_KEY);
  if (existing && existing.trim().length > 0) return existing;
  const created = Crypto.randomUUID();
  await setSecureItem(OAUTH_SECURITY_SESSION_KEY, created);
  return created;
}

async function emitOAuthEvent(
  eventName: string,
  properties: Record<string, unknown>,
  callbackUrl?: string | null,
): Promise<void> {
  if (!isSupabaseConfigured) return;

  let path: string | null = null;
  if (callbackUrl) {
    try {
      path = new URL(callbackUrl).pathname || null;
    } catch {
      path = null;
    }
  }

  try {
    await supabase.from("app_events").insert({
      session_id: await getOrCreateSecuritySessionId(),
      event_name: eventName,
      path,
      properties,
    });
  } catch {
    // Best-effort only. Do not break auth flow on telemetry failures.
  }
}

export async function prepareSecureOAuthRedirect(flow: OAuthFlow, baseRedirectUrl: string): Promise<string> {
  const state = makeToken();
  const nonce = makeToken();
  const createdAtMs = Date.now();

  const redirect = new URL(baseRedirectUrl);

  const attempt: OAuthAttempt = { flow, state, nonce, createdAtMs };
  const map = await readAttemptMap();
  map[flow] = attempt;
  await writeAttemptMap(map);

  redirect.searchParams.set(OAUTH_FLOW_PARAM, flow);
  redirect.searchParams.set(OAUTH_STATE_PARAM, state);
  redirect.searchParams.set(OAUTH_NONCE_PARAM, nonce);

  await emitOAuthEvent("oauth_attempt_started", {
    flow,
    attempt_age_ms: 0,
    has_markers: true,
  }, redirect.toString());

  return redirect.toString();
}

async function clearOAuthAttempt(flow: OAuthFlow): Promise<void> {
  const map = await readAttemptMap();
  if (!map[flow]) return;
  delete map[flow];
  await writeAttemptMap(map);
}

function reasonToMessage(reason: OAuthValidationReason): string {
  switch (reason) {
    case "invalid_callback_url":
      return "Google callback was invalid. Please try again.";
    case "untrusted_callback_origin":
      return "Google callback came from an untrusted redirect. Please try again.";
    case "missing_attempt":
      return "Security check failed. Please restart Google sign-in.";
    case "attempt_expired":
      return "Google sign-in timed out. Please try again.";
    case "missing_markers":
      return "Google callback security markers were missing.";
    case "flow_mismatch":
      return "Google callback flow check failed.";
    case "state_mismatch":
      return "Google callback state check failed.";
    case "nonce_mismatch":
      return "Google callback nonce check failed.";
    default:
      return "Google callback validation failed.";
  }
}

export async function validateSecureOAuthCallback(
  flow: OAuthFlow,
  callbackUrl: string,
): Promise<{ ok: true; parsed: URL } | { ok: false; reason: OAuthValidationReason }> {
  if (!isTrustedAuthRedirectUrl(callbackUrl)) {
    await emitOAuthEvent("oauth_callback_validation_failed", { flow, reason: "untrusted_callback_origin" }, callbackUrl);
    return { ok: false, reason: "untrusted_callback_origin" };
  }

  let parsed: URL;
  try {
    parsed = new URL(callbackUrl);
  } catch {
    await emitOAuthEvent("oauth_callback_validation_failed", { flow, reason: "invalid_callback_url" }, callbackUrl);
    return { ok: false, reason: "invalid_callback_url" };
  }

  const map = await readAttemptMap();
  const attempt = map[flow];
  if (!attempt) {
    await emitOAuthEvent("oauth_callback_validation_failed", { flow, reason: "missing_attempt" }, callbackUrl);
    return { ok: false, reason: "missing_attempt" };
  }

  const ageMs = Math.max(0, Date.now() - attempt.createdAtMs);
  if (ageMs > OAUTH_ATTEMPT_TTL_MS) {
    await clearOAuthAttempt(flow);
    await emitOAuthEvent("oauth_callback_validation_failed", { flow, reason: "attempt_expired", attempt_age_ms: ageMs }, callbackUrl);
    return { ok: false, reason: "attempt_expired" };
  }

  const callbackFlow = parsed.searchParams.get(OAUTH_FLOW_PARAM);
  const callbackState = parsed.searchParams.get(OAUTH_STATE_PARAM);
  const callbackNonce = parsed.searchParams.get(OAUTH_NONCE_PARAM);
  const hashParams = parsed.hash ? new URLSearchParams(parsed.hash.slice(1)) : null;
  const hasOAuthPayload =
    Boolean(parsed.searchParams.get("code")) ||
    (Boolean(hashParams?.get("access_token") ?? parsed.searchParams.get("access_token")) &&
      Boolean(hashParams?.get("refresh_token") ?? parsed.searchParams.get("refresh_token")));

  if (!callbackFlow || !callbackState || !callbackNonce) {
    if (!hasOAuthPayload) {
      await clearOAuthAttempt(flow);
      await emitOAuthEvent("oauth_callback_validation_failed", { flow, reason: "missing_markers", attempt_age_ms: ageMs }, callbackUrl);
      return { ok: false, reason: "missing_markers" };
    }
    await emitOAuthEvent("oauth_callback_validation_passed_without_markers", { flow, attempt_age_ms: ageMs }, callbackUrl);
    return { ok: true, parsed };
  }

  if (!constantTimeEqual(callbackFlow, attempt.flow)) {
    await clearOAuthAttempt(flow);
    await emitOAuthEvent("oauth_callback_validation_failed", { flow, reason: "flow_mismatch", attempt_age_ms: ageMs }, callbackUrl);
    return { ok: false, reason: "flow_mismatch" };
  }

  if (!constantTimeEqual(callbackState, attempt.state)) {
    await clearOAuthAttempt(flow);
    await emitOAuthEvent("oauth_callback_validation_failed", { flow, reason: "state_mismatch", attempt_age_ms: ageMs }, callbackUrl);
    return { ok: false, reason: "state_mismatch" };
  }

  if (!constantTimeEqual(callbackNonce, attempt.nonce)) {
    await clearOAuthAttempt(flow);
    await emitOAuthEvent("oauth_callback_validation_failed", { flow, reason: "nonce_mismatch", attempt_age_ms: ageMs }, callbackUrl);
    return { ok: false, reason: "nonce_mismatch" };
  }

  await emitOAuthEvent("oauth_callback_validation_passed", { flow, attempt_age_ms: ageMs }, callbackUrl);
  return { ok: true, parsed };
}

export async function completeSecureSupabaseOAuthFromUrl(
  flow: OAuthFlow,
  callbackUrl: string,
): Promise<{ ok: boolean; message?: string }> {
  const validation = await validateSecureOAuthCallback(flow, callbackUrl);
  if (!validation.ok) {
    return { ok: false, message: reasonToMessage(validation.reason) };
  }

  try {
    const { parsed } = validation;
    const code = parsed.searchParams.get("code");
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        const message = error.message || "OAuth code exchange failed.";
        const errorCode = toRedactedErrorCode(message);
        if (errorCode === "code_verifier_error") {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (session) {
            await emitOAuthEvent("oauth_exchange_success", { flow, method: "existing_session_after_code_verifier" }, callbackUrl);
            return { ok: true };
          }
        }

        await clearOAuthAttempt(flow);
        await emitOAuthEvent("oauth_exchange_failed", { flow, method: "code", error_code: errorCode }, callbackUrl);
        return { ok: false, message };
      }

      await clearOAuthAttempt(flow);
      await emitOAuthEvent("oauth_exchange_success", { flow, method: "code" }, callbackUrl);
      return { ok: true };
    }

    const hashParams = parsed.hash ? new URLSearchParams(parsed.hash.slice(1)) : null;
    const accessToken = hashParams?.get("access_token") ?? parsed.searchParams.get("access_token");
    const refreshToken = hashParams?.get("refresh_token") ?? parsed.searchParams.get("refresh_token");

    if (accessToken && refreshToken) {
      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) {
        await clearOAuthAttempt(flow);
        await emitOAuthEvent("oauth_exchange_failed", { flow, method: "token_pair", error_code: toRedactedErrorCode(error.message) }, callbackUrl);
        return { ok: false, message: error.message };
      }
      await clearOAuthAttempt(flow);
      await emitOAuthEvent("oauth_exchange_success", { flow, method: "token_pair" }, callbackUrl);
      return { ok: true };
    }

    const {
      data: { session },
      error,
    } = await supabase.auth.getSession();

    if (error) {
      await clearOAuthAttempt(flow);
      await emitOAuthEvent("oauth_exchange_failed", { flow, method: "session_fallback", error_code: toRedactedErrorCode(error.message) }, callbackUrl);
      return { ok: false, message: error.message };
    }

    if (!session) {
      await clearOAuthAttempt(flow);
      await emitOAuthEvent("oauth_exchange_failed", { flow, method: "session_fallback", error_code: "missing_session" }, callbackUrl);
      return { ok: false, message: "No session returned from Google callback." };
    }

    await clearOAuthAttempt(flow);
    await emitOAuthEvent("oauth_exchange_success", { flow, method: "session_fallback" }, callbackUrl);
    return { ok: true };
  } catch (err) {
    await clearOAuthAttempt(flow);
    await emitOAuthEvent("oauth_exchange_failed", { flow, method: "exception", error_code: "callback_exception" }, callbackUrl);
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Invalid callback URL.",
    };
  }
}
