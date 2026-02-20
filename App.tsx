import { useEffect, useState } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { View, Text } from "react-native";
import { enableScreens } from "react-native-screens";
import { StripeProvider } from "@stripe/stripe-react-native";
import Constants from "expo-constants";
import { AuthProvider, useAuth } from "./src/contexts/AuthContext";
import type { RootStackParamList } from "./src/navigation/types";
import { ClaimDetailsScreen } from "./src/screens/ClaimDetailsScreen";
import { ClaimsScreen } from "./src/screens/ClaimsScreen";
import { QueueScreen } from "./src/screens/QueueScreen";
import { RunScreen } from "./src/screens/RunScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { WebViewRunnerScreen } from "./src/screens/WebViewRunnerScreen";
import { AuthScreen } from "./src/screens/AuthScreen";
import { OnboardingFlow } from "./src/screens/OnboardingFlow";
import { hasCompletedOnboarding } from "./src/storage/onboarding";
import { colors } from "./src/theme";
import { QueueProvider } from "./src/state/QueueContext";

enableScreens();

// Required so OAuth redirect (claimly://auth/callback) completes the auth session and promptAsync receives the code.
WebBrowser.maybeCompleteAuthSession();

const extra = (Constants.expoConfig as { extra?: { stripePublishableKey?: string } } | undefined)?.extra ?? {};
const stripePublishableKey = extra.stripePublishableKey ?? process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";

if (__DEV__) {
  if (!stripePublishableKey) {
    console.warn("[Claimly] Stripe publishable key is missing. CardField will not work. Set EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY in .env");
  } else {
    console.log("[Claimly] Stripe publishable key loaded:", stripePublishableKey.substring(0, 20) + "...");
  }
}

// Set to true to skip all auth (no sign-in screen, no OAuth). Onboarding still runs.
const SKIP_AUTH = false;

const Stack = createNativeStackNavigator<RootStackParamList>();

function MainStack() {
  return (
    <Stack.Navigator
      initialRouteName="Claims"
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: "#F5F0E8" },
      }}
    >
      <Stack.Screen name="Claims" component={ClaimsScreen} />
      <Stack.Screen name="ClaimDetails" component={ClaimDetailsScreen} options={{ presentation: "modal" }} />
      <Stack.Screen name="Queue" component={QueueScreen} />
      <Stack.Screen name="Run" component={RunScreen} />
      <Stack.Screen name="Profile" component={ProfileScreen} />
      <Stack.Screen name="WebViewRunner" component={WebViewRunnerScreen} />
    </Stack.Navigator>
  );
}

function AppGate() {
  const { session, isLoading: authLoading } = useAuth();
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [showMain, setShowMain] = useState(false);

  useEffect(() => {
    if (!session && !SKIP_AUTH) return;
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

  const handleOnboardingComplete = () => setShowMain(true);

  const handleAuthenticated = () => {
    // After auth, re-check onboarding status
    hasCompletedOnboarding().then((completed) => {
      setOnboardingChecked(true);
      setShowMain(completed);
    });
  };

  if (authLoading && !SKIP_AUTH) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: "center", alignItems: "center" }}>
        <Text style={{ color: colors.textMuted }}>Loading…</Text>
      </View>
    );
  }

  if (!session && !SKIP_AUTH) {
    return (
      <>
        <StatusBar style="dark" />
        <AuthScreen onAuthenticated={handleAuthenticated} />
      </>
    );
  }

  if (!onboardingChecked) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: "center", alignItems: "center" }}>
        <Text style={{ color: colors.textMuted }}>Loading…</Text>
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
    <StripeProvider publishableKey={stripePublishableKey}>
      <QueueProvider>
        <NavigationContainer>
          <StatusBar style="dark" />
          <MainStack />
        </NavigationContainer>
      </QueueProvider>
    </StripeProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppGate />
    </AuthProvider>
  );
}
