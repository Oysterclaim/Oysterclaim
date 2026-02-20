import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView, WebViewNavigation } from "react-native-webview";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/types";
import { colors } from "../theme";
import { getAdapter } from "../lib/adapters";
import type { Adapter, Step } from "../lib/adapters/types";
import { isUrlAllowed } from "../lib/webview/allowlist-enforcer";
import { detectStep } from "../lib/webview/step-detector";
import { generatePrefillScript, generateCaptureScript } from "../lib/webview/prefill-injector";
import { readProfile } from "../storage/profile";
import { getSecret, storeSecret } from "../storage/vault";
import type { SecretType } from "../storage/vault";
import type { ProfileData } from "../storage/profile";
import { AllowlistBlockModal } from "../components/AllowlistBlockModal";
import { WebViewOverlay } from "../components/WebViewOverlay";
import { useQueue } from "../state/QueueContext";

type Props = NativeStackScreenProps<RootStackParamList, "WebViewRunner">;

export function WebViewRunnerScreen({ navigation, route }: Props) {
  const { claimId } = route.params;
  const queue = useQueue();
  const [adapter, setAdapter] = useState<Adapter | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [webViewUrl, setWebViewUrl] = useState<string | null>(null);
  const [blockedUrl, setBlockedUrl] = useState<string | null>(null);
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [cloudflareLoopCount, setCloudflareLoopCount] = useState(0);
  const [showCloudflareModal, setShowCloudflareModal] = useState(false);
  const [currentStep, setCurrentStep] = useState<Step | null>(null);
  const [currentUrl, setCurrentUrl] = useState<string | null>(null);
  const [isCaptchaPage, setIsCaptchaPage] = useState(false);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const webViewRef = useRef<WebView>(null);
  const prefillTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (prefillTimeoutRef.current) clearTimeout(prefillTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (profile && currentStep?.prefill_actions?.length) {
      runPrefill(currentStep);
    }
  }, [profile, currentStep?.id, runPrefill]);

  useEffect(() => {
    // Load adapter
    const loadedAdapter = getAdapter(claimId, false); // Allow draft/qa for now

    if (!loadedAdapter) {
      setError(`No adapter found for claim: ${claimId}`);
      setLoading(false);
      return;
    }

    if (loadedAdapter.mode !== "guided_webview") {
      setError(`Claim ${claimId} is not a guided_webview claim`);
      setLoading(false);
      return;
    }

    setAdapter(loadedAdapter);
    setWebViewUrl(loadedAdapter.urls.start_url);
    setCurrentUrl(loadedAdapter.urls.start_url);

    const initialStep = detectStep(loadedAdapter.urls.start_url, loadedAdapter);
    setCurrentStep(initialStep);

    readProfile().then(setProfile);

    setLoading(false);
  }, [claimId]);

  const handleBack = () => {
    Alert.alert("Exit WebView?", "Your progress will be saved. You can return later.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Exit",
        style: "destructive",
        onPress: () => navigation.goBack(),
      },
    ]);
  };

  const handleSubmit = () => {
    Alert.alert("Mark as submitted?", "This will update your queue status.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Yes, I submitted",
        onPress: async () => {
          await queue.setStatus(claimId, "submitted_user");
          navigation.goBack();
        },
      },
    ]);
  };

  const handleNavigationRequest = (request: { url: string }): boolean => {
    if (!adapter) return true;

    const allowed = isUrlAllowed(request.url, adapter);

    if (!allowed) {
      setBlockedUrl(request.url);
      setShowBlockModal(true);
      return false; // Block navigation
    }

    return true; // Allow navigation
  };

  const handleNavigationStateChange = (navState: WebViewNavigation) => {
    // This fires after navigation, so we can't block here
    // But we can log for monitoring/debugging
    if (!adapter) return;

    const url = navState.url;
    setCurrentUrl(url);

    const detectedStep = detectStep(url, adapter);
    setCurrentStep(detectedStep);

    if (detectedStep?.prefill_actions?.length && profile) {
      runPrefill(detectedStep);
    }

    const allowed = isUrlAllowed(url, adapter);
    if (!allowed && url !== webViewUrl) {
      // Log blocked navigation attempt (already blocked by onShouldStartLoadWithRequest)
      console.warn("Blocked navigation detected:", url);
    }

    // Detect CAPTCHA / Cloudflare challenge page (show minimal overlay)
    const captchaPage =
      url.includes("challenges.cloudflare.com") ||
      url.includes("/cdn-cgi/challenge-platform") ||
      url.includes("recaptcha") ||
      url.includes("challenge-platform");
    setIsCaptchaPage(captchaPage);

    // Detect Cloudflare challenge loop
    if (captchaPage) {
      const newCount = cloudflareLoopCount + 1;
      setCloudflareLoopCount(newCount);
      if (newCount >= 3) {
        setShowCloudflareModal(true);
      }
    } else {
      if (cloudflareLoopCount > 0) setCloudflareLoopCount(0);
    }
  };

  const handleOpenInBrowser = () => {
    if (blockedUrl) {
      Linking.openURL(blockedUrl);
    }
    setShowBlockModal(false);
    setBlockedUrl(null);
  };

  const handleBackToQueue = () => {
    setShowBlockModal(false);
    setBlockedUrl(null);
    navigation.goBack();
  };

  const handleOpenCloudflareInBrowser = () => {
    if (webViewUrl) {
      Linking.openURL(webViewUrl);
    }
    setShowCloudflareModal(false);
  };

  const handleDismissCloudflareModal = () => {
    setShowCloudflareModal(false);
    setCloudflareLoopCount(0);
  };

  const runPrefill = useCallback(
    async (step: Step | null) => {
      if (!adapter || !step?.prefill_actions?.length) return;
      if (!profile) return;

      const secretTypes = new Set<string>();
      for (const a of step.prefill_actions) {
        if (a.value.source === "secret") {
          const k = a.value.key || a.value.type;
          if (k) secretTypes.add(k);
        }
      }

      const secrets: Record<string, string> = {};
      for (const t of secretTypes) {
        const v = await getSecret(t as Parameters<typeof getSecret>[0]);
        if (v) secrets[t] = v;
      }

      const script = generatePrefillScript(step, profile, secrets);
      const captureScript = generateCaptureScript(step);
      const fullScript = script + (captureScript ? captureScript : "");

      if (!fullScript.trim()) return;

      const inject = () => {
        try {
          webViewRef.current?.injectJavaScript(fullScript);
        } catch (e) {
          console.warn("Prefill/capture inject failed:", e);
        }
      };

      if (prefillTimeoutRef.current) clearTimeout(prefillTimeoutRef.current);
      prefillTimeoutRef.current = setTimeout(() => {
        prefillTimeoutRef.current = null;
        inject();
        // Retry once after 2.5s for slow-rendering forms (SPAs)
        setTimeout(inject, 2500);
      }, 1200);
    },
    [adapter, profile],
  );

  const handleWebViewMessage = useCallback((event: { nativeEvent: { data: string } }) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data?.type !== "CLAIMLY_CAPTURE_SECRET" || !data.secretType || !data.value) return;

      const rawType = String(data.secretType).trim();
      const value = String(data.value).trim();
      if (!value) return;

      const displayHint =
        rawType.includes("last") || rawType === "ssn_last4" || rawType === "pin" || rawType === "passcode"
          ? `•••• ${value.slice(-4)}`
          : `•••• ${value.slice(-4)}`;

      const mappedType: SecretType =
        rawType === "claim_id" ||
        rawType === "pin" ||
        rawType === "account_number" ||
        rawType === "ssn_last4" ||
        rawType === "vin" ||
        rawType === "vin_last7"
          ? (rawType as SecretType)
          : rawType === "unique_id" ||
              rawType === "class_member_id" ||
              rawType === "notice_id" ||
              rawType === "claim_number"
            ? "claim_id"
            : rawType === "passcode"
              ? "pin"
              : "other";

      storeSecret(mappedType, value, displayHint).catch((err) => {
        console.warn("Failed to store captured secret:", err);
      });
    } catch (_) {
      // Ignore non-JSON or other messages
    }
  }, []);

  const handleLoadEnd = useCallback(() => {
    runPrefill(currentStep);
  }, [currentStep, runPrefill]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading claim form...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Error</Text>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={() => navigation.goBack()} style={styles.errorButton}>
            <Text style={styles.errorButtonText}>Back to Queue</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (!adapter || !webViewUrl) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Error</Text>
          <Text style={styles.errorText}>Failed to load adapter</Text>
          <Pressable onPress={() => navigation.goBack()} style={styles.errorButton}>
            <Text style={styles.errorButtonText}>Back to Queue</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={handleBack} style={styles.headerButton}>
          <Text style={styles.headerButtonText}>← Back</Text>
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {adapter.claim_id}
        </Text>
        <View style={{ width: 60 }} />
      </View>

      {/* WebView */}
      <WebView
        ref={webViewRef}
        source={{
          uri: webViewUrl,
          headers: {
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
          },
        }}
        style={styles.webview}
        startInLoadingState={true}
        renderLoading={() => (
          <View style={styles.webviewLoading}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        )}
        originWhitelist={["https://*", "http://*", "about:blank", "*"]}
        userAgent="Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
        applicationNameForUserAgent=""
        sharedCookiesEnabled={true}
        thirdPartyCookiesEnabled={true}
        domStorageEnabled={true}
        javaScriptEnabled={true}
        cacheEnabled={false}
        incognito={false}
        onLoadEnd={handleLoadEnd}
        onMessage={handleWebViewMessage}
        onShouldStartLoadWithRequest={handleNavigationRequest}
        onNavigationStateChange={handleNavigationStateChange}
        onError={(syntheticEvent) => {
          const { nativeEvent } = syntheticEvent;
          // Don't show full-page error for transient/network or Cloudflare - user can retry or solve in WebView
          const desc = nativeEvent.description || "";
          if (desc.includes("net::ERR") || desc.includes("403") || desc.includes("challenge")) {
            console.warn("WebView load issue (often Cloudflare):", desc);
            return;
          }
          if (desc) {
            console.error("WebView error:", nativeEvent);
            setError(`Failed to load page: ${desc}`);
          }
        }}
        onHttpError={(syntheticEvent) => {
          const { nativeEvent } = syntheticEvent;
          // Never show error UI for 403 (Cloudflare) or 4xx - user can often proceed in WebView
          if (nativeEvent.statusCode >= 500) {
            console.error("WebView HTTP error:", nativeEvent.statusCode);
            setError(`Server error: ${nativeEvent.statusCode}`);
          } else {
            // 403, 404, etc. - log only, no error screen
            console.warn("WebView HTTP", nativeEvent.statusCode, "- continuing (e.g. Cloudflare)");
          }
        }}
      />

      {/* Allowlist Block Modal */}
      <AllowlistBlockModal
        visible={showBlockModal}
        blockedUrl={blockedUrl || ""}
        onOpenBrowser={handleOpenInBrowser}
        onBackToQueue={handleBackToQueue}
      />

      {/* Cloudflare Loop Modal */}
      {showCloudflareModal && (
        <View style={styles.cloudflareModalOverlay}>
          <View style={styles.cloudflareModal}>
            <Text style={styles.cloudflareModalTitle}>Cloudflare Challenge</Text>
            <Text style={styles.cloudflareModalMessage}>
              The security check keeps reloading. Try opening this page in your browser instead.
            </Text>
            <View style={styles.cloudflareModalButtons}>
              <Pressable onPress={handleOpenCloudflareInBrowser} style={styles.cloudflareModalPrimaryButton}>
                <Text style={styles.cloudflareModalPrimaryText}>Open in browser</Text>
              </Pressable>
              <Pressable onPress={handleDismissCloudflareModal} style={styles.cloudflareModalSecondaryButton}>
                <Text style={styles.cloudflareModalSecondaryText}>Keep trying</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      {/* Step Instruction Overlay */}
      <WebViewOverlay
        step={currentStep}
        isCaptchaPage={isCaptchaPage}
        onSubmit={handleSubmit}
        onExit={handleBack}
      />
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  loadingContainer: {
    flex: 1,
    justifyContent: "center" as const,
    alignItems: "center" as const,
    padding: 20,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: colors.textMuted,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center" as const,
    alignItems: "center" as const,
    padding: 20,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: "900" as const,
    color: colors.danger,
    marginBottom: 8,
  },
  errorText: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: "center" as const,
    marginBottom: 20,
  },
  errorButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  errorButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700" as const,
  },
  header: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.bg,
  },
  headerButton: {
    paddingVertical: 8,
  },
  headerButtonText: {
    fontSize: 16,
    fontWeight: "700" as const,
    color: colors.primary,
  },
  headerTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: "800" as const,
    color: colors.primary,
    textAlign: "center" as const,
    marginHorizontal: 12,
  },
  webview: {
    flex: 1,
  },
  webviewLoading: {
    position: "absolute" as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center" as const,
    alignItems: "center" as const,
    backgroundColor: colors.bg,
  },
  cloudflareModalOverlay: {
    position: "absolute" as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center" as const,
    alignItems: "center" as const,
    padding: 20,
    zIndex: 1000,
  },
  cloudflareModal: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    width: "100%" as const,
    maxWidth: 400,
  },
  cloudflareModalTitle: {
    fontSize: 20,
    fontWeight: "900" as const,
    color: colors.primary,
    marginBottom: 12,
    textAlign: "center" as const,
  },
  cloudflareModalMessage: {
    fontSize: 14,
    color: colors.textMuted,
    lineHeight: 20,
    marginBottom: 20,
    textAlign: "center" as const,
  },
  cloudflareModalButtons: {
    gap: 10,
  },
  cloudflareModalPrimaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  cloudflareModalPrimaryText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "900" as const,
  },
  cloudflareModalSecondaryButton: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  cloudflareModalSecondaryText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: "700" as const,
  },
};
