/**
 * OysterClaim — open-source class action settlement app.
 * Copyright (C) Oysterclaim contributors
 * SPDX-License-Identifier: GPL-3.0-only
 * @see LICENSE
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { NavigationContainer, createNavigationContainerRef } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, AppState, Image, View, Text } from "react-native";
import { enableScreens } from "react-native-screens";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "./src/contexts/AuthContext";
import * as WebBrowser from "./src/lib/browserSession";
import type { RootStackParamList } from "./src/navigation/types";
import { ClaimDetailsScreen } from "./src/screens/ClaimDetailsScreen";
import { ClaimsScreen } from "./src/screens/ClaimsScreen";
import { BrowseClaimsScreen } from "./src/screens/BrowseClaimsScreen";
import { MyClaimsScreen } from "./src/screens/MyClaimsScreen";
import { WatchedClaimsScreen } from "./src/screens/WatchedClaimsScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { FeedbackScreen } from "./src/screens/FeedbackScreen";
import { ClaimPdfViewerScreen } from "./src/screens/ClaimPdfViewerScreen";
import { ClaimSubmittedScreen } from "./src/screens/ClaimSubmittedScreen";
import { SupportScreen } from "./src/screens/SupportScreen";
import { WebViewRunnerScreen } from "./src/screens/WebViewRunnerScreen";
import { OnboardingFlow } from "./src/screens/OnboardingFlow";
import { DataBreachCheckScreen } from "./src/screens/DataBreachCheckScreen";
import { prewarmGmailConnectionState } from "./src/storage/gmailConnection";
import { hasCompletedOnboarding } from "./src/storage/onboarding";
import { prewarmQueueState } from "./src/storage/queue";
import { subscribeOnboardingReset } from "./src/lib/onboardingResetSignal";
import { colors } from "./src/theme";
import { QueueProvider, useQueue } from "./src/state/QueueContext";
import { maybeStartImmediatePlayUpdate } from "./src/lib/playInAppUpdates";
import { promptAndroidNotificationPermissionAfterOnboarding } from "./src/lib/newSettlementNotifications";
import { prewarmBrowseScreenData } from "./src/lib/browseScreenData";
import { prewarmClaimsScreenData } from "./src/lib/claimsScreenData";
import {
  getCachedClaimCatalog,
  restoreClaimCatalogFromStorage,
  syncClaimCatalogFromRemote,
} from "./src/lib/claimCatalog";
import { refreshLocalClaimsStore, restoreLocalClaimsStore } from "./src/lib/localClaimsStore";
import { useAndroidNotificationSignals } from "./src/hooks/useAndroidNotificationSignals";
import { useGmailExtractedSecrets } from "./src/hooks/useGmailExtractedSecrets";
import { useHibpRateLimitRecovery } from "./src/hooks/useHibpRateLimitRecovery";
import { useNewSettlementNotificationSetup } from "./src/hooks/useNewSettlementNotificationSetup";
import { emitAppEvent } from "./src/lib/appEvents";
import { isSupabaseConfigured } from "./src/lib/supabase";
import { logWarn } from "./src/lib/runtimeLogger";
import { restoreLocalMyClaimsSnapshot } from "./src/lib/localMyClaimsSnapshot";
import { restoreLocalClaimsSnapshot } from "./src/lib/localClaimsSnapshot";
import { FdroidNetworkDisclosureModal } from "./src/components/FdroidNetworkDisclosureModal";
import { isFdroidBuild } from "./src/lib/buildChannel";
import {
  acknowledgeFdroidNetworkDisclosure,
  hasAcknowledgedFdroidNetworkDisclosure,
} from "./src/storage/fdroidDisclosure";

enableScreens();

const BOOTSTRAP_TIMEOUT_MS = 12000;

function LoadingShell({ label = "Loading..." }: Readonly<{ label?: string }>) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.bg,
        justifyContent: "center",
        alignItems: "center",
        gap: 16,
      }}
      accessibilityLabel={label}
    >
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={{ color: colors.textMuted }}>{label}</Text>
    </View>
  );
}

// Completes any in-app browser auth session when returning via a trusted deep link (e.g. Supabase recovery).
WebBrowser.maybeCompleteAuthSession();

// Set to true to skip all auth (no sign-in screen, no OAuth). Onboarding still runs.
const SKIP_AUTH = false;

const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

function AppPrivacyCover({ visible }: Readonly<{ visible: boolean }>) {
  if (!visible) return null;
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
        backgroundColor: colors.bg,
        alignItems: "center",
        justifyContent: "center",
      }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Image
        source={require("./assets/oyster-app-icon.png")}
        resizeMode="contain"
        style={{ width: 128, height: 128, opacity: 0.95 }}
      />
    </View>
  );
}

function getActiveRouteName(): string | null {
  if (!navigationRef.isReady()) return null;
  const route = navigationRef.getCurrentRoute();
  return route?.name ?? null;
}

function MainStack({ initialRouteName }: Readonly<{ initialRouteName: keyof RootStackParamList }>) {
  return (
    <Stack.Navigator
      initialRouteName={initialRouteName}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        animation: "none",
        gestureEnabled: false,
      }}
    >
      <Stack.Screen name="Claims" component={ClaimsScreen} />
      <Stack.Screen name="BrowseClaims" component={BrowseClaimsScreen} />
      <Stack.Screen name="DataBreachCheck" component={DataBreachCheckScreen} />
      <Stack.Screen name="WatchedClaims" component={WatchedClaimsScreen} />
      <Stack.Screen
        name="ClaimDetails"
        component={ClaimDetailsScreen}
        options={{ presentation: "modal" }}
      />
      <Stack.Screen name="MyClaims" component={MyClaimsScreen} />
      <Stack.Screen name="WebViewRunner" component={WebViewRunnerScreen} />
      <Stack.Screen
        name="ClaimSubmitted"
        component={ClaimSubmittedScreen}
        options={{ animation: "fade", animationDuration: 280 }}
      />
      <Stack.Screen name="Profile" component={ProfileScreen} />
      <Stack.Screen name="Feedback" component={FeedbackScreen} />
      <Stack.Screen name="ClaimPdfViewer" component={ClaimPdfViewerScreen} />
      <Stack.Screen name="Support" component={SupportScreen} />
    </Stack.Navigator>
  );
}

function LocalClaimsStoreBridge() {
  const queue = useQueue();
  const queueSignature = JSON.stringify({
    ids: queue.ids,
    statusById: queue.statusById,
  });

  useEffect(() => {
    if (!queue.ready) return;
    refreshLocalClaimsStore({ queueIds: queue.ids, force: true }).catch(() => {});
  }, [queue.ready, queue.ids, queueSignature]);

  return null;
}

function AppGate() {
  const { session, isLoading: authLoading } = useAuth();
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [showMain, setShowMain] = useState(false);
  const [preparingMain, setPreparingMain] = useState(false);
  const [privacyCoverVisible, setPrivacyCoverVisible] = useState(false);
  const [initialRouteName, setInitialRouteName] = useState<keyof RootStackParamList>("MyClaims");
  const [fdroidDisclosureVisible, setFdroidDisclosureVisible] = useState(false);
  const pendingNotificationClaimRef = useRef<string | null>(null);
  const hasTrackedAppOpenRef = useRef(false);
  const previousRouteNameRef = useRef<string | null>(null);
  const onboardingStartedRef = useRef(false);
  useAndroidNotificationSignals({
    enabled: showMain && !authLoading && !!session?.user?.id,
    userId: session?.user?.id ?? null,
  });
  useGmailExtractedSecrets({ enabled: showMain && !authLoading });
  useHibpRateLimitRecovery({ enabled: showMain && !authLoading && !!session?.user?.id });
  const handleNewSettlementNotificationOpen = useCallback((claimId: string) => {
    if (!claimId) return;
    if (!navigationRef.isReady()) {
      pendingNotificationClaimRef.current = claimId;
      return;
    }
    pendingNotificationClaimRef.current = null;
    const claim = getCachedClaimCatalog().find((item) => item.claim_id === claimId) ?? null;
    if (claim) {
      navigationRef.navigate("WebViewRunner", { claimId: claim.claim_id, claim });
    }
    emitAppEvent("new_settlement_notification_claim_open_routed", {
      properties: { claim_id: claimId },
    }).catch(() => {});
  }, []);
  const handleNavigationReady = useCallback(() => {
    if (!navigationRef.isReady()) return;
    const pendingClaimId = pendingNotificationClaimRef.current;
    if (!pendingClaimId) return;
    pendingNotificationClaimRef.current = null;
    const claim = getCachedClaimCatalog().find((item) => item.claim_id === pendingClaimId) ?? null;
    if (claim) {
      navigationRef.navigate("WebViewRunner", { claimId: claim.claim_id, claim });
    }
    emitAppEvent("new_settlement_notification_claim_open_routed", {
      properties: { claim_id: pendingClaimId, source: "navigation_ready" },
    }).catch(() => {});
  }, []);
  useNewSettlementNotificationSetup({
    enabled: showMain && !authLoading && !!session?.user?.id,
    onOpenClaimId: handleNewSettlementNotificationOpen,
  });

  const prepareMainApp = useCallback(async () => {
    setPreparingMain(true);
    try {
      await Promise.allSettled([
        restoreLocalMyClaimsSnapshot(),
        restoreLocalClaimsSnapshot(),
        restoreLocalClaimsStore(),
        restoreClaimCatalogFromStorage(),
        prewarmQueueState(),
        prewarmGmailConnectionState(),
      ]);
      await Promise.allSettled([prewarmClaimsScreenData(), prewarmBrowseScreenData()]);
    } finally {
      setPreparingMain(false);
    }
  }, []);

  useEffect(() => {
    if (!showMain) return;
    syncClaimCatalogFromRemote({ applyLive: true })
      .then(() => refreshLocalClaimsStore({ force: true }))
      .catch(() => {});
  }, [showMain]);

  useEffect(() => {
    let cancelled = false;
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      if (cancelled) return;
      timedOut = true;
      logWarn("App bootstrap timed out; showing onboarding so the UI is usable");
      setPreparingMain(false);
      setOnboardingChecked(true);
      setShowMain(false);
    }, BOOTSTRAP_TIMEOUT_MS);

    (async () => {
      try {
        const completed = await hasCompletedOnboarding();
        if (cancelled || timedOut) return;
        if (!completed) {
          clearTimeout(timeoutId);
          setOnboardingChecked(true);
          setShowMain(false);
          return;
        }
        await prepareMainApp();
        if (cancelled || timedOut) return;
        clearTimeout(timeoutId);
        setOnboardingChecked(true);
        setShowMain(true);
      } catch (e) {
        clearTimeout(timeoutId);
        if (cancelled || timedOut) return;
        logWarn("App bootstrap failed", e);
        setPreparingMain(false);
        setOnboardingChecked(true);
        setShowMain(false);
      }
    })().catch(() => {});

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [prepareMainApp]);

  useEffect(() => {
    return subscribeOnboardingReset(() => {
      setInitialRouteName("MyClaims");
      setOnboardingChecked(true);
      setShowMain(false);
    });
  }, []);

  useEffect(() => {
    maybeStartImmediatePlayUpdate().catch(() => {});
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      setPrivacyCoverVisible(nextState !== "active");
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (hasTrackedAppOpenRef.current) return;
    if (!SKIP_AUTH && authLoading) return;
    if (!isSupabaseConfigured) {
      hasTrackedAppOpenRef.current = true;
      return;
    }
    // app_events RLS requires an authenticated JWT (incl. anonymous). Do not consume the
    // one-shot before AuthProvider finishes getSession / signInAnonymously or inserts fail silently.
    if (!SKIP_AUTH && !session?.user?.id) return;

    hasTrackedAppOpenRef.current = true;
    emitAppEvent("app_open", {
      properties: {
        authenticated: Boolean(session?.user?.id),
      },
    }).catch(() => {});
  }, [session?.user?.id, authLoading]);

  useEffect(() => {
    if (!onboardingChecked || showMain || onboardingStartedRef.current) return;
    if (!SKIP_AUTH && authLoading) return;
    if (!isSupabaseConfigured) {
      onboardingStartedRef.current = true;
      return;
    }
    if (!SKIP_AUTH && !session?.user?.id) return;
    onboardingStartedRef.current = true;
    emitAppEvent("onboarding_started", {
      properties: {
        authenticated: Boolean(session?.user?.id),
      },
    }).catch(() => {});
  }, [onboardingChecked, session?.user?.id, showMain, authLoading]);

  const handleOnboardingComplete = useCallback(() => {
    (async () => {
      emitAppEvent("onboarding_completed").catch(() => {});
      setInitialRouteName("MyClaims");
      await prepareMainApp();
      setShowMain(true);
      requestAnimationFrame(() => {
        promptAndroidNotificationPermissionAfterOnboarding().catch(() => {});
      });
    })().catch(() => {});
  }, [prepareMainApp]);

  const handleFdroidDisclosureAck = useCallback(() => {
    acknowledgeFdroidNetworkDisclosure()
      .then(() => setFdroidDisclosureVisible(false))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!showMain || !isFdroidBuild) return;
    let cancelled = false;
    (async () => {
      const ack = await hasAcknowledgedFdroidNetworkDisclosure();
      if (cancelled || ack) return;
      setFdroidDisclosureVisible(true);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showMain, isFdroidBuild]);

  if (authLoading && !SKIP_AUTH) {
    return (
      <View style={{ flex: 1 }}>
        <LoadingShell />
        <AppPrivacyCover visible={privacyCoverVisible} />
      </View>
    );
  }

  if (!onboardingChecked || preparingMain) {
    return (
      <View style={{ flex: 1 }}>
        <LoadingShell label={preparingMain ? "Preparing app..." : "Loading..."} />
        <AppPrivacyCover visible={privacyCoverVisible} />
      </View>
    );
  }

  if (!showMain) {
    return (
      <View style={{ flex: 1 }}>
        <StatusBar style="dark" />
        <OnboardingFlow onComplete={handleOnboardingComplete} />
        <AppPrivacyCover visible={privacyCoverVisible} />
      </View>
    );
  }

  return (
    <QueueProvider>
      <LocalClaimsStoreBridge />
      <NavigationContainer
        ref={navigationRef}
        onReady={() => {
          handleNavigationReady();
          const routeName = getActiveRouteName();
          previousRouteNameRef.current = routeName;
          if (routeName) {
            emitAppEvent("screen_view", {
              path: routeName,
              properties: { screen: routeName },
            }).catch(() => {});
          }
        }}
        onStateChange={() => {
          const routeName = getActiveRouteName();
          if (!routeName || routeName === previousRouteNameRef.current) return;
          previousRouteNameRef.current = routeName;
          emitAppEvent("screen_view", {
            path: routeName,
            properties: { screen: routeName },
          }).catch(() => {});
        }}
      >
        <StatusBar style="dark" />
        <MainStack initialRouteName={initialRouteName} />
      </NavigationContainer>
      <FdroidNetworkDisclosureModal
        visible={fdroidDisclosureVisible}
        onAcknowledge={handleFdroidDisclosureAck}
      />
      <AppPrivacyCover visible={privacyCoverVisible} />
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
