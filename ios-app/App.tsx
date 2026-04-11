import { useCallback, useEffect, useRef, useState } from "react";
import { NavigationContainer, createNavigationContainerRef } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { View, Text } from "react-native";
import { enableScreens } from "react-native-screens";
import { SafeAreaProvider } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { StripeProviderCompat } from "./src/lib/StripeProviderCompat";
import { AuthProvider, useAuth } from "./src/contexts/AuthContext";
import { ENABLE_STRIPE } from "./src/lib/featureFlags";
import type { RootStackParamList } from "./src/navigation/types";
import { ClaimDetailsScreen } from "./src/screens/ClaimDetailsScreen";
import { ClaimsScreen } from "./src/screens/ClaimsScreen";
import { BrowseClaimsScreen } from "./src/screens/BrowseClaimsScreen";
import { MyClaimsScreen } from "./src/screens/MyClaimsScreen";
import { WatchedClaimsScreen } from "./src/screens/WatchedClaimsScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { FeedbackScreen } from "./src/screens/FeedbackScreen";
import { WebViewRunnerScreen } from "./src/screens/WebViewRunnerScreen";
import { ClaimPdfViewerScreen } from "./src/screens/ClaimPdfViewerScreen";
import { OnboardingFlow } from "./src/screens/OnboardingFlow";
import { hasCompletedOnboarding } from "./src/storage/onboarding";
import { subscribeOnboardingReset } from "./src/lib/onboardingResetSignal";
import { colors } from "./src/theme";
import { QueueProvider } from "./src/state/QueueContext";
import { maybeStartImmediatePlayUpdate } from "./src/lib/playInAppUpdates";
import { promptAndroidNotificationPermissionAfterOnboarding } from "./src/lib/newSettlementNotifications";
import { useAndroidNotificationSignals } from "./src/hooks/useAndroidNotificationSignals";
import { useGmailExtractedSecrets } from "./src/hooks/useGmailExtractedSecrets";
import { useHibpRateLimitRecovery } from "./src/hooks/useHibpRateLimitRecovery";
import { useNewSettlementNotificationSetup } from "./src/hooks/useNewSettlementNotificationSetup";
import { emitAppEvent } from "./src/lib/appEvents";

enableScreens();

// Required so OAuth redirect (claimly://auth/callback) completes the auth session and promptAsync receives the code.
WebBrowser.maybeCompleteAuthSession();

const extra = (Constants.expoConfig as { extra?: { stripePublishableKey?: string } } | undefined)?.extra ?? {};
const stripePublishableKey = extra.stripePublishableKey ?? process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";

if (__DEV__) {
  if (ENABLE_STRIPE && !stripePublishableKey) {
    console.warn("[Claimly] Stripe publishable key is missing. CardField will not work. Set EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY in .env");
  } else if (ENABLE_STRIPE) {
    console.log("[Claimly] Stripe publishable key loaded:", stripePublishableKey.substring(0, 20) + "...");
  }
}

// Set to true to skip all auth (no sign-in screen, no OAuth). Onboarding still runs.
const SKIP_AUTH = false;

const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

function MainStack({ initialRouteName }: { initialRouteName: keyof RootStackParamList }) {
  return (
    <Stack.Navigator
      initialRouteName={initialRouteName}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: "#F5F0E8" },
        animation: "none",
        gestureEnabled: false,
      }}
    >
      <Stack.Screen name="Claims" component={ClaimsScreen} />
      <Stack.Screen name="BrowseClaims" component={BrowseClaimsScreen} />
      <Stack.Screen name="WatchedClaims" component={WatchedClaimsScreen} />
      <Stack.Screen name="ClaimDetails" component={ClaimDetailsScreen} options={{ presentation: "modal" }} />
      <Stack.Screen name="MyClaims" component={MyClaimsScreen} />
      <Stack.Screen name="Profile" component={ProfileScreen} />
      <Stack.Screen name="Feedback" component={FeedbackScreen} />
      <Stack.Screen name="WebViewRunner" component={WebViewRunnerScreen} />
      <Stack.Screen name="ClaimPdfViewer" component={ClaimPdfViewerScreen} />
    </Stack.Navigator>
  );
}

function AppGate() {
  const { session, isLoading: authLoading } = useAuth();
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [showMain, setShowMain] = useState(false);
  const [initialRouteName, setInitialRouteName] = useState<keyof RootStackParamList>("Claims");
  const pendingNotificationClaimRef = useRef<string | null>(null);
  useAndroidNotificationSignals({ enabled: showMain && !authLoading && !!session?.user?.id, userId: session?.user?.id ?? null });
  useGmailExtractedSecrets({ enabled: showMain && !authLoading });
  useHibpRateLimitRecovery({ enabled: showMain && !authLoading && !!session?.user?.id });
  const handleNewSettlementNotificationOpen = useCallback((claimId: string) => {
    if (!claimId) return;
    if (!navigationRef.isReady()) {
      pendingNotificationClaimRef.current = claimId;
      return;
    }
    pendingNotificationClaimRef.current = null;
    navigationRef.navigate("WebViewRunner", { claimId });
    void emitAppEvent("new_settlement_notification_claim_open_routed", {
      properties: { claim_id: claimId },
    });
  }, []);
  const handleNavigationReady = useCallback(() => {
    if (!navigationRef.isReady()) return;
    const pendingClaimId = pendingNotificationClaimRef.current;
    if (!pendingClaimId) return;
    pendingNotificationClaimRef.current = null;
    navigationRef.navigate("WebViewRunner", { claimId: pendingClaimId });
    void emitAppEvent("new_settlement_notification_claim_open_routed", {
      properties: { claim_id: pendingClaimId, source: "navigation_ready" },
    });
  }, []);
  useNewSettlementNotificationSetup({
    enabled: showMain && !authLoading && !!session?.user?.id,
    onOpenClaimId: handleNewSettlementNotificationOpen,
  });

  useEffect(() => {
    let cancelled = false;
    hasCompletedOnboarding().then((completed) => {
      if (!cancelled) {
        setOnboardingChecked(true);
        setShowMain(completed);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [session]);

  useEffect(() => {
    return subscribeOnboardingReset(() => {
      setInitialRouteName("Claims");
      setOnboardingChecked(true);
      setShowMain(false);
    });
  }, []);

  useEffect(() => {
    void maybeStartImmediatePlayUpdate();
  }, []);

  const handleOnboardingComplete = useCallback(() => {
    setInitialRouteName("Claims");
    setShowMain(true);
    requestAnimationFrame(() => {
      void promptAndroidNotificationPermissionAfterOnboarding();
    });
  }, []);

  if (authLoading && !SKIP_AUTH) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: "center", alignItems: "center" }}>
        <Text style={{ color: colors.textMuted }}>Loading...</Text>
      </View>
    );
  }

  if (!onboardingChecked) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: "center", alignItems: "center" }}>
        <Text style={{ color: colors.textMuted }}>Loading...</Text>
      </View>
    );
  }

  if (!showMain) {
    return (
      <>
        <StatusBar style="dark" />
        <OnboardingFlow onComplete={handleOnboardingComplete} />
      </>
    );
  }

  return (
    <StripeProviderCompat publishableKey={stripePublishableKey}>
      <QueueProvider>
        <NavigationContainer ref={navigationRef} onReady={handleNavigationReady}>
          <StatusBar style="dark" />
          <MainStack initialRouteName={initialRouteName} />
        </NavigationContainer>
      </QueueProvider>
    </StripeProviderCompat>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AppGate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
