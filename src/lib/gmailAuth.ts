import AsyncStorage from "@react-native-async-storage/async-storage";
import * as AuthSession from "expo-auth-session";

const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";

const MERGED_OAUTH_VERIFIER_KEY = "claimly_merged_oauth_code_verifier";

/** Google redirects to this (https); your page then redirects to claimly://auth/callback?code=... */
const MERGED_REDIRECT_URI =
  process.env.EXPO_PUBLIC_GMAIL_REDIRECT_URI ?? "https://tryclaimly.app/auth/gmail";

/** Scopes for merged flow: sign in (Supabase) + Gmail read. One consent screen. */
const MERGED_SCOPES = [
  "openid",
  "email",
  "profile",
  GMAIL_SCOPE,
];

export const discovery = {
  authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
  tokenEndpoint: "https://oauth2.googleapis.com/token",
};

export type GmailAuthResult = { refreshToken: string } | { error: string };

export type MergedGoogleAuthResult =
  | { idToken: string; refreshToken: string }
  | { error: string };

export async function setMergedOAuthVerifier(verifier: string): Promise<void> {
  await AsyncStorage.setItem(MERGED_OAUTH_VERIFIER_KEY, verifier);
}

export async function getMergedOAuthVerifier(): Promise<string | null> {
  return await AsyncStorage.getItem(MERGED_OAUTH_VERIFIER_KEY);
}

export async function clearMergedOAuthVerifier(): Promise<void> {
  await AsyncStorage.removeItem(MERGED_OAUTH_VERIFIER_KEY);
}

import Constants from "expo-constants";
import { supabaseAnonKeyForEdgeFunctions } from "./supabase";

const extra = (Constants.expoConfig as { extra?: { claimlyApiUrl?: string; supabaseAnonKey?: string } } | undefined)?.extra ?? {};
const apiBaseUrl = (extra.claimlyApiUrl ?? process.env.EXPO_PUBLIC_CLAIMLY_API_URL ?? "").replace(/\/$/, "");

function getAnonKey(): string {
  return (
    supabaseAnonKeyForEdgeFunctions ||
    extra.supabaseAnonKey ||
    (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "")
  );
}

/**
 * Exchange authorization code for tokens via backend (backend uses client_secret).
 * redirect_uri must match exactly what was used in the auth request (https://tryclaimly.app/auth/gmail).
 */
export async function exchangeMergedCodeAsync(
  code: string,
  codeVerifier: string
): Promise<MergedGoogleAuthResult> {
  if (!apiBaseUrl) {
    return { error: "API URL not configured. Set EXPO_PUBLIC_CLAIMLY_API_URL." };
  }
  const anonKey = getAnonKey();
  if (!anonKey) {
    return { error: "Supabase anon key missing. Add EXPO_PUBLIC_SUPABASE_ANON_KEY to .env and rebuild." };
  }
  const redirectUri = MERGED_REDIRECT_URI;
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${anonKey}`,
      apikey: anonKey,
    };
    const res = await fetch(`${apiBaseUrl}/exchange-google-token`, {
      method: "POST",
      headers,
      body: JSON.stringify({ code, codeVerifier, redirectUri }),
    });
    const data = (await res.json()) as {
      idToken?: string;
      refreshToken?: string;
      error?: string;
    };
    if (!res.ok) {
      return { error: data.error ?? `HTTP ${res.status}` };
    }
    const { idToken, refreshToken } = data;
    if (!idToken || !refreshToken) {
      return { error: "Missing idToken or refreshToken from exchange." };
    }
    return { idToken, refreshToken };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Token exchange failed." };
  }
}

/**
 * Single Google OAuth flow: sign-in (openid, email, profile) + Gmail read.
 * Google redirects to https://tryclaimly.app/auth/gmail; that page must redirect to
 * claimly://auth/callback?code=...&state=... so the app receives the code.
 */
export async function startMergedGoogleSignInAsync(): Promise<MergedGoogleAuthResult> {
  const clientId = process.env.EXPO_PUBLIC_GOOGLE_GMAIL_CLIENT_ID;
  if (!clientId) {
    return { error: "Google client ID not configured. Set EXPO_PUBLIC_GOOGLE_GMAIL_CLIENT_ID." };
  }

  const redirectUri = MERGED_REDIRECT_URI;
  const request = await AuthSession.loadAsync(
    {
      clientId,
      redirectUri,
      scopes: MERGED_SCOPES,
      usePKCE: true,
      extraParams: { access_type: "offline", prompt: "consent" },
    },
    discovery
  );

  if (!request) return { error: "Failed to build auth request." };

  const verifier = request.codeVerifier ?? "";
  await setMergedOAuthVerifier(verifier);

  const result = await request.promptAsync(discovery);
  if (__DEV__) {
    console.log("[gmailAuth] merged promptAsync result:", result.type, result.params ? "has params" : "no params", "redirectUri:", redirectUri);
  }

  if (result.type === "success" && result.params?.code) {
    try {
      const tokenResult = await AuthSession.exchangeCodeAsync(
        {
          clientId,
          code: result.params.code,
          redirectUri,
          extraParams: { code_verifier: verifier },
        },
        discovery
      ) as { idToken?: string; refreshToken?: string; refresh_token?: string };
      await clearMergedOAuthVerifier();
      const idToken = tokenResult.idToken;
      const refreshToken = tokenResult.refreshToken ?? tokenResult.refresh_token;
      if (!idToken) return { error: "No ID token returned. Try again." };
      if (!refreshToken) return { error: "No refresh token. Try again and accept all permissions." };
      return { idToken, refreshToken };
    } catch (e) {
      await clearMergedOAuthVerifier();
      return { error: e instanceof Error ? e.message : "Token exchange failed." };
    }
  }

  if (result.type === "cancel") return { error: "cancelled" };
  return {
    error:
      "No authorization code returned. Ensure https://tryclaimly.app/auth/gmail redirects to claimly://auth/callback with the same query string (code, state).",
  };
}

/**
 * Gmail-only OAuth (e.g. if user signed in with email and later connects Gmail).
 * Returns refresh token or error.
 */
export async function startGmailOAuthAsync(): Promise<GmailAuthResult> {
  const clientId = process.env.EXPO_PUBLIC_GOOGLE_GMAIL_CLIENT_ID;
  if (!clientId) {
    return { error: "Gmail client ID not configured. Set EXPO_PUBLIC_GOOGLE_GMAIL_CLIENT_ID." };
  }

  const redirectUri =
    process.env.EXPO_PUBLIC_GMAIL_REDIRECT_URI ??
    AuthSession.makeRedirectUri({ scheme: "claimly", path: "auth/gmail" });
  const request = await AuthSession.loadAsync(
    {
      clientId,
      redirectUri,
      scopes: [GMAIL_SCOPE],
      usePKCE: true,
      extraParams: { access_type: "offline", prompt: "consent" },
    },
    discovery
  );

  if (!request) return { error: "Failed to build auth request." };

  const result = await request.promptAsync(discovery);
  if (result.type !== "success" || !result.params?.code) {
    if (result.type === "cancel") return { error: "cancelled" };
    return { error: "No authorization code returned." };
  }

  try {
    const tokenResult = await AuthSession.exchangeCodeAsync(
      {
        clientId,
        code: result.params.code,
        redirectUri,
        extraParams: {
          code_verifier: request.codeVerifier ?? "",
        },
      },
      discovery
    );

    const refreshToken = tokenResult.refreshToken ?? (tokenResult as { refresh_token?: string }).refresh_token;
    if (!refreshToken) return { error: "No refresh token returned. Try again and accept all permissions." };
    return { refreshToken };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Token exchange failed." };
  }
}
