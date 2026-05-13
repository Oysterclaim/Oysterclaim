import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { AppState, type AppStateStatus, Linking, Platform } from "react-native";
import * as WebBrowser from "../lib/browserSession";
import { isLocalOAuthFlowActive } from "../lib/oauthFlow";
import { logWarn } from "../lib/runtimeLogger";
import { getTrustedAuthRedirectKind } from "../lib/trustedAuthRedirect";
import { completeSecureSupabaseOAuthFromUrl, type OAuthFlow } from "../lib/secureOAuth";
import { OAUTH_FLOW_PARAM } from "../lib/oauthAppBranding";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

type AuthContextValue = {
  session: Session | null;
  isLoading: boolean;
  isLoggedIn: boolean;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue>({
  session: null,
  isLoading: true,
  isLoggedIn: false,
  signOut: async () => {},
  refreshSession: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      // Allow app to boot (e.g. onboarding) even when env is missing in a Play build.
      setIsLoading(false);
      setSession(null);
      return;
    }
    let mounted = true;
    let bootCompleted = false;
    const BOOT_TIMEOUT_MS = 1800;

    // Fail-open: avoid blocking app boot forever on a slow auth/session read.
    const bootTimeout = setTimeout(() => {
      if (!mounted || bootCompleted) return;
      setIsLoading(false);
    }, BOOT_TIMEOUT_MS);

    async function init() {
      const {
        data: { session: s },
        error,
      } = await supabase.auth.getSession();
      if (!mounted) return;
      bootCompleted = true;
      clearTimeout(bootTimeout);
      if (error) logWarn("Auth getSession error", error.message);
      let resolvedSession = s ?? null;
      if (!resolvedSession && Platform.OS !== "web") {
        try {
          const { data: anonData, error: anonError } = await supabase.auth.signInAnonymously();
          if (anonError) {
            const message = String(anonError.message ?? "");
            if (message.toLowerCase().includes("anonymous sign-ins are disabled")) {
              // Explicit sign-in flows still work when anonymous sign-in is disabled.
            } else {
              logWarn("Auth anonymous sign-in error", message);
            }
          } else {
            resolvedSession = anonData.session ?? null;
          }
        } catch (anonErr) {
          logWarn("Auth anonymous sign-in failure", anonErr);
        }
      }
      setSession(resolvedSession);
      setIsLoading(false);
    }

    void init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, s) => {
      if (!mounted) return;
      setSession(s ?? null);
      setIsLoading(false);
    });

    return () => {
      mounted = false;
      clearTimeout(bootTimeout);
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (typeof AppState === "undefined") return;
    if (!isSupabaseConfigured) return;
    const sub = AppState.addEventListener("change", (state: AppStateStatus) => {
      if (state === "active") supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
    return () => sub.remove();
  }, []);

  const signOut = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    await supabase.auth.signOut();
  }, []);

  const refreshSession = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const {
      data: { session: s },
      error,
    } = await supabase.auth.getSession();
    if (error) logWarn("Auth refreshSession error", error.message);
    setSession(s ?? null);
  }, []);

  useEffect(() => {
    async function handleAuthUrl(url: string | null) {
      if (!url) return;
      try {
        const redirectKind = getTrustedAuthRedirectKind(url);
        if (!redirectKind) return;

        const parsed = new URL(url);

        // Used by AuthSession / WebBrowser flows so promptAsync/openAuthSessionAsync completes.
        if (redirectKind === "gmail_callback") {
          WebBrowser.maybeCompleteAuthSession();
          return;
        }

        WebBrowser.maybeCompleteAuthSession();

        // Without a real Supabase client, deep-link auth exchange would crash (null supabase).
        if (!isSupabaseConfigured) return;

        const flowParam = parsed.searchParams.get(OAUTH_FLOW_PARAM);
        const flow: OAuthFlow | null =
          flowParam === "auth_google" || flowParam === "gmail_connect" ? flowParam : null;

        if (flow && !isLocalOAuthFlowActive()) {
          const callbackResult = await completeSecureSupabaseOAuthFromUrl(flow, url);
          if (!callbackResult.ok) {
            logWarn("Auth callback secure exchange failed", callbackResult.message ?? "unknown_error");
          } else {
            const {
              data: { session: s },
            } = await supabase.auth.getSession();
            if (s) setSession(s);
          }
          return;
        }

        const code = parsed.searchParams.get("code");
        if (code && !flow && !isLocalOAuthFlowActive()) {
          logWarn("Auth callback rejected: missing secure OAuth flow marker");
          return;
        }
        if (code) {
          // For in-app openAuthSessionAsync flows, caller will exchange this code.
          if (isLocalOAuthFlowActive()) {
            return;
          }
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            logWarn("Auth callback exchangeCodeForSession error", error.message);
          } else if (data?.session) {
            setSession(data.session);
            return;
          }
        }

        const hashParams = parsed.hash ? new URLSearchParams(parsed.hash.slice(1)) : null;
        const accessToken =
          hashParams?.get("access_token") ?? parsed.searchParams.get("access_token");
        const refreshToken =
          hashParams?.get("refresh_token") ?? parsed.searchParams.get("refresh_token");

        if (accessToken && refreshToken) {
          const { data, error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) {
            logWarn("Auth callback setSession error", error.message);
          } else if (data?.session) {
            setSession(data.session);
          }
          return;
        }

        const {
          data: { session: s },
          error,
        } = await supabase.auth.getSession();
        if (error) logWarn("Auth callback getSession error", error.message);
        if (s) setSession(s);
      } catch (e) {
        logWarn("Auth URL handler error", e);
      }
    }

    Linking.getInitialURL().then(handleAuthUrl);
    const sub = Linking.addEventListener("url", ({ url }) => {
      void handleAuthUrl(url);
    });
    return () => {
      sub.remove();
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        isLoading,
        isLoggedIn: !!session,
        signOut,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
