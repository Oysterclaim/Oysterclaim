import Constants from "expo-constants";
import * as WebBrowser from "./browserSession";
import { beginLocalOAuthFlow, endLocalOAuthFlow } from "./oauthFlow";
import { logWarn } from "./runtimeLogger";
import { completeSecureSupabaseOAuthFromUrl, prepareSecureOAuthRedirect } from "./secureOAuth";
import { getOAuthAppCallbackUrl } from "./oauthAppBranding";
import { supabase } from "./supabase";

const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const APP_CALLBACK_URL = getOAuthAppCallbackUrl();
const authExtra =
  (Constants.expoConfig as { extra?: { gmailRedirectUri?: string } } | undefined)?.extra ?? {};
const OAUTH_REDIRECT_URL =
  (authExtra.gmailRedirectUri ?? process.env.EXPO_PUBLIC_GMAIL_REDIRECT_URI ?? APP_CALLBACK_URL).trim() ||
  APP_CALLBACK_URL;
const EXPECTED_HOSTED_REDIRECT = "https://oysterclaim.com/auth/gmail";

function isHostedRedirectConfigured(): boolean {
  try {
    const parsed = new URL(OAUTH_REDIRECT_URL);
    return parsed.protocol === "https:" && parsed.hostname === "oysterclaim.com" && parsed.pathname === "/auth/gmail";
  } catch {
    return false;
  }
}

export type GmailAuthResult = { refreshToken: string } | { error: string };

/**
 * Gmail OAuth connection for onboarding or signed-in users.
 * Uses Supabase OAuth + Google provider scopes, then reads provider_refresh_token from the resulting session.
 */
export async function startGmailOAuthAsync(): Promise<GmailAuthResult> {
  if (!isHostedRedirectConfigured()) {
    const msg = `Gmail OAuth redirect is misconfigured. Set EXPO_PUBLIC_GMAIL_REDIRECT_URI=${EXPECTED_HOSTED_REDIRECT}`;
    if (__DEV__) {
      logWarn(msg);
    } else {
      return { error: msg };
    }
  }

  try {
    const secureRedirectUrl = await prepareSecureOAuthRedirect("gmail_connect", OAUTH_REDIRECT_URL);
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: secureRedirectUrl,
        skipBrowserRedirect: true,
        scopes: `openid email profile ${GMAIL_SCOPE}`,
        queryParams: {
          access_type: "offline",
          prompt: "consent",
          include_granted_scopes: "true",
        },
      },
    });

    if (error) return { error: error.message };
    if (!data?.url) return { error: "No authorization URL returned." };

    beginLocalOAuthFlow();
    const result = await WebBrowser.openAuthSessionAsync(data.url, APP_CALLBACK_URL);
    if (result.type !== "success" || !result.url) {
      if (result.type === "cancel") return { error: "cancelled" };
      return { error: "No authorization code returned." };
    }

    const callbackResult = await completeSecureSupabaseOAuthFromUrl("gmail_connect", result.url);
    if (!callbackResult.ok) {
      return { error: callbackResult.message ?? "OAuth callback failed." };
    }

    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();
    if (sessionError) return { error: sessionError.message };

    const refreshToken = session?.provider_refresh_token ?? null;
    if (!refreshToken) {
      return {
        error:
          "No Gmail refresh token returned. Try again and approve access on the Google consent screen.",
      };
    }

    return { refreshToken };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Token exchange failed." };
  } finally {
    endLocalOAuthFlow();
  }
}
