import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from "react-native";
import { useAuth } from "../contexts/AuthContext";
import { isSupabaseConfigured, isSupabaseReachable, supabase } from "../lib/supabase";
import { colors } from "../theme";

const NETWORK_HINT =
  "Check: 1) Phone has internet. 2) In Supabase Dashboard your project is active. 3) In the app folder, .env has EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY set. Restart the app after changing .env.";

/** Map Supabase auth errors to user-friendly messages. */
function getAuthErrorMessage(err: unknown, mode: "signin" | "signup"): string {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (lower.includes("network request failed") || lower.includes("failed to fetch") || lower.includes("network error")) return "Can't reach the server. " + NETWORK_HINT;
  if (lower.includes("signup requires a valid password") || lower.includes("password should be at least")) return "Password must be at least 6 characters.";
  if (lower.includes("rate limit") || lower.includes("too many")) return "Too many attempts. Try again in a few minutes.";
  if (lower.includes("user already registered") || lower.includes("already been registered")) return "An account with this email already exists. Sign in instead.";
  if (lower.includes("email not confirmed")) return "Check your email and open the confirmation link, then sign in.";
  if (lower.includes("invalid login credentials") || lower.includes("invalid_credentials")) return "Wrong email or password. Try again.";
  if (msg) return (mode === "signup" ? "Sign up failed: " : "Sign in failed: ") + msg;
  return mode === "signup" ? "Sign up failed. Try again." : "Sign in failed. Try again.";
}

type Props = {
  onAuthenticated: () => void;
};

export function AuthScreen({ onAuthenticated }: Props) {
  const { refreshSession } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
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
          "Your device couldn't connect to the server. Try: 1) Switch between Wi‑Fi and mobile data. 2) In Supabase Dashboard, make sure the project is not paused. 3) Restart the app (expo start --clear)."
        );
        setLoading(false);
        return;
      }
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email: e, password: p });
        if (error) throw error;
        if (data?.user && !data.session) {
          Alert.alert(
            "Check your email",
            "We sent a confirmation link to " + e + ". Open it, then come back and sign in below.",
            [{ text: "OK", onPress: () => setMode("signin") }]
          );
          setLoading(false);
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: e, password: p });
        if (error) throw error;
      }
      await refreshSession();
      onAuthenticated();
    } catch (err) {
      Alert.alert("Error", getAuthErrorMessage(err, mode));
    } finally {
      setLoading(false);
    }
  }, [email, password, mode, onAuthenticated, refreshSession]);

  const SUPABASE_REDIRECT = "https://tryclaimly.app/auth/gmail";

  const handleGoogleSignIn = useCallback(async () => {
    if (!isSupabaseConfigured) {
      Alert.alert("Not configured", NETWORK_HINT);
      return;
    }
    setGoogleLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: SUPABASE_REDIRECT },
      });
      if (error) throw error;
      if (!data?.url) {
        Alert.alert("Error", "No sign-in URL returned.");
        setGoogleLoading(false);
        return;
      }
      const result = await WebBrowser.openAuthSessionAsync(data.url, SUPABASE_REDIRECT);
      if (result.type === "success" && result.url) {
        await refreshSession();
        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData?.session) {
          onAuthenticated();
        }
      }
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "Google sign-in failed.");
    } finally {
      setGoogleLoading(false);
    }
  }, [onAuthenticated, refreshSession]);

  const handleGetSignInLink = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const { data } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: SUPABASE_REDIRECT },
      });
      if (data?.url) {
        await Share.share({ message: data.url, url: data.url });
      }
    } catch (_) {}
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
          <Text style={styles.logo}>claimly</Text>
          <Text style={styles.title}>
            {mode === "signin" ? "Sign in" : "Create account"}
          </Text>
          <Text style={styles.subtitle}>
            {mode === "signin"
              ? "Use your email or Google to continue."
              : "One account for all your claims."}
          </Text>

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
              placeholder="••••••••"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              autoComplete={mode === "signin" ? "password" : "new-password"}
              editable={!loading && !googleLoading}
            />
            {mode === "signup" && (
              <Text style={styles.hint}>At least 6 characters</Text>
            )}
          </View>

          <Pressable
            style={[styles.primaryButton, (loading || !email.trim() || !password) && styles.buttonDisabled]}
            onPress={handleEmailAuth}
            disabled={loading || !email.trim() || !password || googleLoading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.primaryButtonText}>
                {mode === "signin" ? "Sign in" : "Sign up"}
              </Text>
            )}
          </Pressable>

          {/* Continue with Google hidden for now */}
          {false && (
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
            </>
          )}
          <Pressable
            style={styles.getLinkTouchable}
            onPress={handleGetSignInLink}
            disabled={loading || googleLoading}
          >
            <Text style={styles.getLinkText}>Page blank? Get link to open in your browser</Text>
          </Pressable>

          <Pressable
            style={styles.switchMode}
            onPress={() => setMode((m) => (m === "signin" ? "signup" : "signin"))}
            disabled={loading || googleLoading}
          >
            <Text style={styles.switchModeText}>
              {mode === "signin"
                ? "Don't have an account? Sign up"
                : "Already have an account? Sign in"}
            </Text>
          </Pressable>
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
