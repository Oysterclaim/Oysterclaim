import Constants from "expo-constants";
import {
  useCallback,
  useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../contexts/AuthContext";
import { getAuthErrorMessage } from "../lib/authErrors";
import * as WebBrowser from "../lib/browserSession";
import { beginLocalOAuthFlow, endLocalOAuthFlow } from "../lib/oauthFlow";
import { completeSecureSupabaseOAuthFromUrl, prepareSecureOAuthRedirect } from "../lib/secureOAuth";
import { getOAuthAppCallbackUrl } from "../lib/oauthAppBranding";
import { isSupabaseConfigured, isSupabaseReachable, supabase } from "../lib/supabase";
import { colors } from "../theme";

const NETWORK_HINT =
  "Check: 1) Phone has internet. 2) In Supabase Dashboard your project is active. 3) In the app folder, .env has EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY set. Restart the app after changing .env.";

const APP_CALLBACK_URL = getOAuthAppCallbackUrl();
const authExtra =
  (Constants.expoConfig as { extra?: { gmailRedirectUri?: string } } | undefined)?.extra ?? {};
const AUTH_REDIRECT_URL =
  (authExtra.gmailRedirectUri ?? process.env.EXPO_PUBLIC_GMAIL_REDIRECT_URI ?? APP_CALLBACK_URL).trim() ||
  APP_CALLBACK_URL;
const GOOGLE_SIGN_IN_ENABLED = true;

type Props = {
  onAuthenticated: () => void;
};

export function AuthScreen({ onAuthenticated }: Props) {
  const { refreshSession } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleEmailAuth = useCallback(async () => {
    const e = email.trim();
    const p = password;
    if (!e || !p) {
      Alert.alert("Missing fields", "Enter email and password.");
      return;
    }
    if (!isSupabaseConfigured) {
      Alert.alert("Not configured", NETWORK_HINT);
      return;
    }
    setLoading(true);
    try {
      const reachable = await isSupabaseReachable();
      if (!reachable) {
        Alert.alert(
          "Can't reach server",
          "Your device couldn't connect to the server. Try: 1) Switch between Wi-Fi and mobile data. 2) In Supabase Dashboard, make sure the project is not paused. 3) Restart the app (expo start --clear)."
        );
        setLoading(false);
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email: e, password: p });
      if (error) throw error;
      await refreshSession();
      onAuthenticated();
    } catch (err) {
      Alert.alert("Error", getAuthErrorMessage(err, "signin", NETWORK_HINT));
    } finally {
      setLoading(false);
    }
  }, [email, password, onAuthenticated, refreshSession]);

  const handleGoogleSignIn = useCallback(async () => {
    if (!isSupabaseConfigured) {
      Alert.alert("Not configured", NETWORK_HINT);
      return;
    }

    setGoogleLoading(true);
    try {
      const secureRedirectUrl = await prepareSecureOAuthRedirect("auth_google", AUTH_REDIRECT_URL);
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: secureRedirectUrl,
          skipBrowserRedirect: true,
        },
      });
      if (error) throw error;
      if (!data?.url) {
        Alert.alert("Error", "No sign-in URL returned.");
        return;
      }

      beginLocalOAuthFlow();
      const result = await WebBrowser.openAuthSessionAsync(data.url, APP_CALLBACK_URL);
      if (result.type !== "success" || !result.url) {
        // Some devices/providers can return cancel/dismiss while session is actually created.
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session) {
          await refreshSession();
          onAuthenticated();
          return;
        }
        if (result.type !== "cancel") {
          Alert.alert("Error", "Google sign-in did not complete.");
        }
        return;
      }

      const callbackResult = await completeSecureSupabaseOAuthFromUrl("auth_google", result.url);
      if (!callbackResult.ok) {
        Alert.alert("Error", callbackResult.message ?? "Google sign-in callback failed.");
        return;
      }

      await refreshSession();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) {
        onAuthenticated();
      } else {
        Alert.alert("Error", "Google sign-in completed but no session was created.");
      }
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "Google sign-in failed.");
    } finally {
      endLocalOAuthFlow();
      setGoogleLoading(false);
    }
  }, [onAuthenticated, refreshSession]);

  const handleGetSignInLink = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const secureRedirectUrl = await prepareSecureOAuthRedirect("auth_google", AUTH_REDIRECT_URL);
      const { data } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: secureRedirectUrl,
          skipBrowserRedirect: true,
        },
      });
      if (data?.url) {
        await Share.share({ message: data.url, url: data.url });
      }
    } catch {
      // no-op
    }
  }, []);

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 60 : 0}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.logo}>oyster</Text>
          <Text style={styles.title}>Sign in</Text>
          <Text style={styles.subtitle}>Use your email to continue.</Text>

          <View style={styles.field}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              editable={!loading && !googleLoading}
            />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="........"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              autoComplete="password"
              editable={!loading && !googleLoading}
            />
          </View>

          <Pressable
            style={[styles.primaryButton, (loading || !email.trim() || !password) && styles.buttonDisabled]}
            onPress={handleEmailAuth}
            disabled={loading || !email.trim() || !password || googleLoading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.primaryButtonText}>Sign in</Text>
            )}
          </Pressable>

          {GOOGLE_SIGN_IN_ENABLED ? (
            <>
              <View style={styles.divider}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or</Text>
                <View style={styles.dividerLine} />
              </View>
              <Pressable
                style={[styles.secondaryButton, googleLoading && styles.buttonDisabled]}
                onPress={handleGoogleSignIn}
                disabled={loading || googleLoading}
              >
                {googleLoading ? (
                  <ActivityIndicator color={colors.primary} size="small" />
                ) : (
                  <Text style={styles.secondaryButtonText}>Continue with Google</Text>
                )}
              </Pressable>
              <Pressable
                style={styles.getLinkTouchable}
                onPress={handleGetSignInLink}
                disabled={loading || googleLoading}
              >
                <Text style={styles.getLinkText}>Page blank? Get link to open in your browser</Text>
              </Pressable>
            </>
          ) : null}

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 48,
    paddingBottom: 32,
    maxWidth: 400,
    alignSelf: "center" as const,
    width: "100%" as const,
  },
  logo: {
    fontSize: 28,
    fontWeight: "800" as const,
    color: colors.primary,
    marginBottom: 32,
  },
  title: {
    fontSize: 24,
    fontWeight: "700" as const,
    color: colors.primary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    color: colors.textMuted,
    marginBottom: 24,
    lineHeight: 22,
  },
  field: { marginBottom: 16 },
  hint: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 4,
  },
  label: {
    fontSize: 14,
    fontWeight: "600" as const,
    color: colors.primary,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.primary,
    backgroundColor: colors.bg,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center" as const,
    marginTop: 8,
  },
  primaryButtonText: { color: "#fff", fontSize: 16, fontWeight: "600" as const },
  buttonDisabled: { opacity: 0.6 },
  divider: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    marginVertical: 24,
    gap: 12,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontSize: 14, color: colors.textMuted },
  secondaryButton: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  secondaryButtonText: { color: colors.primary, fontSize: 16, fontWeight: "600" as const },
  getLinkTouchable: { marginTop: 12, alignItems: "center" as const },
  getLinkText: { fontSize: 13, color: colors.textMuted, textDecorationLine: "underline" as const },
  switchMode: { marginTop: 24, alignItems: "center" as const },
  switchModeText: { fontSize: 14, color: colors.secondary },
};
