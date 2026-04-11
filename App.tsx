import { useCallback, useEffect, useRef, useState } from "react";
import { NavigationContainer, createNavigationContainerRef } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { View, Text } from "react-native";
import { enableScreens } from "react-native-screens";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "./src/contexts/AuthContext";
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

// Set to true to skip all auth (no sign-in screen, no OAuth). Onboarding still runs.
const SKIP_AUTH = false;

const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

function getActiveRouteName(): string | null {
  if (!navigationRef.isReady()) return null;
  const route = navigationRef.getCurrentRoute();
  return route?.name ?? null;
}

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
  const hasTrackedAppOpenRef = useRef(false);
  const previousRouteNameRef = useRef<string | null>(null);
  const onboardingStartedRef = useRef(false);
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

  useEffect(() => {
    if (hasTrackedAppOpenRef.current) return;
    hasTrackedAppOpenRef.current = true;
    void emitAppEvent("app_open", {
      properties: {
        authenticated: Boolean(session?.user?.id),
      },
    });
  }, [session?.user?.id]);

  useEffect(() => {
    if (!onboardingChecked || showMain || onboardingStartedRef.current) return;
    onboardingStartedRef.current = true;
    void emitAppEvent("onboarding_started", {
      properties: {
        authenticated: Boolean(session?.user?.id),
      },
    });
  }, [onboardingChecked, session?.user?.id, showMain]);

  const handleOnboardingComplete = useCallback(() => {
    void emitAppEvent("onboarding_completed");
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
    <QueueProvider>
      <NavigationContainer
        ref={navigationRef}
        onReady={() => {
          handleNavigationReady();
          const routeName = getActiveRouteName();
          previousRouteNameRef.current = routeName;
          if (routeName) {
            void emitAppEvent("screen_view", {
              path: routeName,
              properties: { screen: routeName },
            });
          }
        }}
        onStateChange={() => {
          const routeName = getActiveRouteName();
          if (!routeName || routeName === previousRouteNameRef.current) return;
          previousRouteNameRef.current = routeName;
          void emitAppEvent("screen_view", {
            path: routeName,
            properties: { screen: routeName },
          });
        }}
      >
        <StatusBar style="dark" />
        <MainStack initialRouteName={initialRouteName} />
      </NavigationContainer>
    </QueueProvider>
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
