import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import * as WebBrowser from "expo-web-browser";
import { Alert, AppState, type AppStateStatus, Linking } from "react-native";
import {
  clearMergedOAuthVerifier,
  exchangeMergedCodeAsync,
  getMergedOAuthVerifier,
} from "../lib/gmailAuth";
import { supabase } from "../lib/supabase";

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
    let mounted = true;

    async function init() {
      const {
        data: { session: s },
        error,
      } = await supabase.auth.getSession();
      if (!mounted) return;
      if (error) console.warn("Auth getSession error:", error.message);
      setSession(s ?? null);
      setIsLoading(false);
    }

    init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, s) => {
      if (mounted) setSession(s ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (typeof AppState === "undefined") return;
    const sub = AppState.addEventListener("change", (state: AppStateStatus) => {
      if (state === "active") supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
    return () => sub.remove();
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const refreshSession = useCallback(async () => {
    const { data: { session: s }, error } = await supabase.auth.getSession();
    if (error) console.warn("Auth refreshSession error:", error.message);
    setSession(s ?? null);
  }, []);

  useEffect(() => {
    async function handleAuthUrl(url: string | null) {
      if (!url) return;
      try {
        const parsed = new URL(url);
        // Gmail OAuth: tryclaimly.app/auth/gmail redirects to claimly://auth/gmail?code=...&state=...
        // So the app opens with this URL; we must complete the auth session so startGmailOAuthAsync's promptAsync receives the code.
        const isGmailCallback = (parsed.hostname === "auth" && parsed.pathname === "/gmail") || parsed.pathname === "/auth/gmail";
        if (isGmailCallback) {
          WebBrowser.maybeCompleteAuthSession();
          return;
        }
        const isCallback = parsed.pathname === "/auth/callback" || parsed.pathname === "/callback";
        if (isCallback) {
          const hashParams = parsed.hash ? new URLSearchParams(parsed.hash.slice(1)) : null;
          const accessToken = hashParams?.get("access_token") ?? parsed.searchParams.get("access_token");
          const refreshToken = hashParams?.get("refresh_token") ?? parsed.searchParams.get("refresh_token");

          // Supabase OAuth: Google → https://tryclaimly.app/auth/gmail → redirect to claimly://auth/callback?code=...
          if (false) {
            // Dead branch: was merged flow (custom token exchange); now using Supabase OAuth only.
            WebBrowser.maybeCompleteAuthSession();
            const codeVerifier = await getMergedOAuthVerifier();
            if (!codeVerifier) {
              Alert.alert(
                "Sign-in incomplete",
                "The app didn’t have the required data when you returned. Tap \"Continue with Google\" again and complete the flow without closing the app first."
              );
              return;
            }
            const tokens = await exchangeMergedCodeAsync(code, codeVerifier);
            await clearMergedOAuthVerifier();
            if ("error" in tokens) {
              Alert.alert("Token exchange failed", tokens.error);
              return;
            }
            const { data: authData, error: authError } = await supabase.auth.signInWithIdToken({
              provider: "google",
              token: tokens.idToken,
            });
            if (authError) {
              Alert.alert("Sign-in failed", authError.message);
              return;
            }
            if (authData?.user?.id && tokens.refreshToken) {
              await supabase
                .from("gmail_tokens")
                .upsert(
                  { user_id: authData.user.id, refresh_token: tokens.refreshToken },
                  { onConflict: "user_id" }
                );
            }
            if (authData?.session) {
              setSession(authData.session);
            }
            return;
          }

          if (accessToken && refreshToken) {
            const { data, error } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            if (error) {
              console.warn("Auth callback setSession error:", error.message);
            } else if (data?.session) {
              setSession(data.session);
            }
          } else {
            WebBrowser.maybeCompleteAuthSession();
            const { data, error } = await supabase.auth.getSession();
            if (error) console.warn("Auth callback getSession error:", error.message);
            if (data?.session) {
              setSession(data.session);
            }
          }
        }
      } catch (e) {
        console.warn("Auth URL handler error:", e);
      }
    }

    Linking.getInitialURL().then(handleAuthUrl);
    const sub = Linking.addEventListener("url", ({ url }) => handleAuthUrl(url));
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
