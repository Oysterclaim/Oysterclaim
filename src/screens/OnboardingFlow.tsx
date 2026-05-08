import { useCallback, useEffect, useState } from "react";
import {
  Animated,
  Alert,
  BackHandler,
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Asset } from "expo-asset";
import { BrandLogo } from "../components/BrandLogo";

const USE_PROBLEM_ART_WELCOME = true;
const USE_PROBLEM_ART_NO_PAYWALL = true;
import { useAuth } from "../contexts/AuthContext";
import {
  ONBOARDING_BRAND_LOGO_SOURCES,
  ONBOARDING_BRAND_QUIZ_SECTIONS,
} from "../data/onboardingQuizBrands";
import { hydrateDiscoveryClaimsByIds } from "../lib/discoveryClaims";
import { formatClaimTitleForDisplay, isClaimClosed, matchesClaimCountry, shouldShowClaimForProfileLocation } from "../lib/claims";
import { listUserWatchItemsForEmail } from "../lib/watchItems";
import {
  curateWatchItems,
  formatWatchDiscoveryDate,
  normalizeWatchName,
} from "../lib/watchPresentation";
import { colors } from "../theme";
import type { ClaimCard, UserWatchItem } from "../types";
import { writeProfile, type ProfileData } from "../storage/profile";
import {
  readOnboardingWatchItems,
  readOnboardingBrandSelections,
  setOnboardingBrandSelections,
  setOnboardingCompleted,
  setOnboardingWatchItems,
} from "../storage/onboarding";
import { loadHibpMappedClaimCandidates } from "../lib/hibpDiscovery";
import {
  isFailedEmailDiscoveryProviderStatus,
  triggerEmailDiscoveryScan,
  type EmailDiscoveryProviderStatus,
} from "../lib/emailDiscovery";
import { emitAppEvent } from "../lib/appEvents";
import { invalidateProfileDerivedScreenCaches } from "../lib/screenCacheInvalidation";
import { syncOnboardingBrandPreferences } from "../lib/newSettlementNotifications";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { resolveCanonicalClaimId } from "../lib/claimIdAliases";
import { readQueueState, writeQueueState } from "../storage/queue";

const DEFAULT_PROFILE: ProfileData = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  street: "",
  city: "",
  region: "",
  postalCode: "",
  country: "US",
};

const WELCOME_ART = require("../../problem-art/money.png");
const TRUST_ART = require("../../assets/cloud.png");

type Props = {
  onComplete: () => void;
};

type DiscoveryDebugState = {
  email: string;
  authLoadingAtSubmit: boolean;
  sessionUserIdAtSubmit?: string;
  waitedForUserMs: number;
  sessionUserIdAfterWait?: string;
  scanOk: boolean;
  scanSkippedReason?: string;
  scanError?: string;
  scanMappedCount: number;
  returnedMappedIds: string[];
  fallbackMappedIds: string[];
  hydratedClaimIds: string[];
  hydratedClaimTitles: string[];
  chosenStep: 4 | 5 | null;
};

type DiscoveryFallbackState = "none" | "no_useful_matches" | "source_unavailable";

const BRAND_QUIZ_SECTIONS = ONBOARDING_BRAND_QUIZ_SECTIONS;
const BRAND_LOGO_SOURCES = ONBOARDING_BRAND_LOGO_SOURCES;
const BRAND_PICKER_OPTIONS = Array.from(
  new Map(
    BRAND_QUIZ_SECTIONS.flatMap((section) => section.options).map((option) => [option.key, option]),
  ).values(),
);
const DISCOVERY_TRANSITION_MIN_MS = 2200;
const DISCOVERY_TOTAL_TIMEOUT_MS = 15000;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(
  label: string,
  promise: Promise<T>,
  timeoutMs: number,
): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  try {
    const value = await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error(`${label}_timeout`)), timeoutMs);
      }),
    ]);
    return { ok: true, value };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

async function waitForDiscoveryUser(maxWaitMs: number): Promise<{ userId: string; waitedMs: number }> {
  if (!isSupabaseConfigured) {
    return { userId: "", waitedMs: 0 };
  }
  const startedAt = Date.now();
  while (Date.now() - startedAt < maxWaitMs) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = String(session?.user?.id ?? "").trim();
    if (userId) {
      return { userId, waitedMs: Date.now() - startedAt };
    }
    await wait(200);
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();
  return {
    userId: String(session?.user?.id ?? "").trim(),
    waitedMs: Date.now() - startedAt,
  };
}

async function loadFreshHibpCandidatesWithRetry(): Promise<string[]> {
  const attempts = [0, 350, 800];
  for (const delayMs of attempts) {
    if (delayMs > 0) await wait(delayMs);
    const candidates = await loadHibpMappedClaimCandidates();
    const mappedClaimIds = candidates
      .filter(
        (candidate) =>
          candidate.confidence_tier === "confirmed" ||
          candidate.confidence_tier === "likely" ||
          candidate.confidence_tier === "watchlist",
      )
      .filter((candidate) => !candidate.is_hidden_in_your_claims)
      .map((candidate) => candidate.claim_id);
    if (mappedClaimIds.length > 0) return mappedClaimIds;
  }
  return [];
}

function extractRenderableMappedClaimIds(candidates: { claim_id: string; confidence_tier?: string; is_hidden_in_your_claims?: boolean }[]): string[] {
  return candidates
    .filter(
      (candidate) =>
        candidate.confidence_tier === "confirmed" ||
        candidate.confidence_tier === "likely" ||
        candidate.confidence_tier === "watchlist",
    )
    .filter((candidate) => !candidate.is_hidden_in_your_claims)
    .map((candidate) => candidate.claim_id);
}

function getHibpProviderFailure(
  statuses: EmailDiscoveryProviderStatus[],
): Extract<EmailDiscoveryProviderStatus, { ok: false }> | null {
  for (const status of statuses) {
    if (status.provider === "hibp" && isFailedEmailDiscoveryProviderStatus(status)) {
      return status;
    }
  }
  return null;
}

export function OnboardingFlow({ onComplete }: Props) {
  const { session, isLoading: authLoading, refreshSession } = useAuth();
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState<ProfileData>({ ...DEFAULT_PROFILE });
  const [saving, setSaving] = useState(false);
  const [brandSaving, setBrandSaving] = useState(false);
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [mappedClaims, setMappedClaims] = useState<ClaimCard[]>([]);
  const [watchItems, setWatchItems] = useState<UserWatchItem[]>([]);
  const [discoveryDebug, setDiscoveryDebug] = useState<DiscoveryDebugState | null>(null);
  const [discoveryFallbackState, setDiscoveryFallbackState] = useState<DiscoveryFallbackState>("none");
  const sandTimerTilt = useState(() => new Animated.Value(0))[0];

  // Preload local onboarding art so slides appear instantly (esp. in dev mode).
  useEffect(() => {
    void Asset.loadAsync([WELCOME_ART, TRUST_ART]).catch(() => {
      // Best-effort only.
    });
  }, []);

  // Prefill email from auth session when available.
  useEffect(() => {
    if (session?.user?.email) {
      if (!profile.email) setProfile((prev) => ({ ...prev, email: session.user.email ?? "" }));
    }
  }, [profile.email, session?.user?.email]);

  useEffect(() => {
    let active = true;
    void readOnboardingBrandSelections()
      .then((brands) => {
        if (active) setSelectedBrands(brands);
      })
      .catch(() => {
        // no-op: onboarding still works without persisted quiz answers
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void readOnboardingWatchItems<UserWatchItem>()
      .then((items) => {
        if (!active || items.length === 0) return;
        setWatchItems(curateWatchItems(items));
      })
      .catch(() => {
        // ignore onboarding watch cache issues
      });
    return () => {
      active = false;
    };
  }, []);

  const handleNext = useCallback(() => {
    void emitAppEvent("onboarding_welcome_continued");
    setStep(1);
  }, []);

  useEffect(() => {
    if (step !== 3) {
      sandTimerTilt.stopAnimation();
      sandTimerTilt.setValue(0);
      return;
    }

    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(sandTimerTilt, {
          toValue: -1,
          duration: 380,
          useNativeDriver: true,
        }),
        Animated.timing(sandTimerTilt, {
          toValue: 0,
          duration: 260,
          useNativeDriver: true,
        }),
        Animated.timing(sandTimerTilt, {
          toValue: 1,
          duration: 380,
          useNativeDriver: true,
        }),
        Animated.timing(sandTimerTilt, {
          toValue: 0,
          duration: 260,
          useNativeDriver: true,
        }),
      ]),
    );

    animation.start();

    return () => {
      animation.stop();
      sandTimerTilt.stopAnimation();
      sandTimerTilt.setValue(0);
    };
  }, [sandTimerTilt, step]);

  const handleNoPaywallContinue = useCallback(() => {
    void emitAppEvent("onboarding_value_prop_continued");
    setStep(2);
  }, []);

  const canAdvanceFromProfile =
    !!profile.firstName.trim() && !!profile.lastName.trim() && !!profile.email.trim();

  const handleProfileNext = useCallback(async () => {
    setSaving(true);
    try {
      void emitAppEvent("onboarding_profile_submitted", {
        properties: {
          has_email: Boolean(profile.email.trim()),
          has_phone: Boolean(profile.phone.trim()),
          has_address: Boolean(profile.street.trim() && profile.city.trim() && profile.region.trim()),
        },
      });
      const sessionUserIdAtSubmit = String(session?.user?.id ?? "").trim();
      await writeProfile(profile);
      invalidateProfileDerivedScreenCaches();
      setStep(3);
      const startedAt = Date.now();
      const deadlineAt = startedAt + DISCOVERY_TOTAL_TIMEOUT_MS;
      const remaining = () => Math.max(0, deadlineAt - Date.now());

      void refreshSession();
      const waitedForUserResult = await withTimeout(
        "onboarding_wait_for_user",
        waitForDiscoveryUser(Math.min(2500, remaining())),
        Math.min(2800, remaining()),
      );
      const waitedForUser = waitedForUserResult.ok ? waitedForUserResult.value : { userId: "", waitedMs: 0 };

      const scanResult =
        profile.email.trim() && remaining() > 0
          ? await withTimeout(
              "onboarding_discovery_scan",
              triggerEmailDiscoveryScan({
                email: profile.email,
                trigger: "onboarding",
              }),
              Math.min(9000, remaining()),
            )
          : { ok: false as const, error: "missing_email_or_deadline" as const };

      const normalizedScan =
        scanResult.ok
          ? scanResult.value
          : ({
              ok: false as const,
              mappedCandidates: [],
              watchItems: [],
              previewBreaches: [],
              providerStatuses: [
                {
                  provider: "hibp" as const,
                  ok: false as const,
                  skipped: true as const,
                  reason: scanResult.error,
                },
              ],
            } satisfies { ok: false; mappedCandidates: []; watchItems: []; previewBreaches: []; providerStatuses: EmailDiscoveryProviderStatus[] });

      const remainingDelay = DISCOVERY_TRANSITION_MIN_MS - (Date.now() - startedAt);
      if (remainingDelay > 0) {
        await wait(remainingDelay);
      }
      const successfulScan = normalizedScan.ok
        ? {
            ok: true as const,
            mappedCandidates: normalizedScan.mappedCandidates,
          }
        : null;
      const returnedMappedIds = successfulScan
        ? extractRenderableMappedClaimIds(successfulScan.mappedCandidates ?? [])
        : [];
      const fallbackCandidateAttempt =
        returnedMappedIds.length > 0 || remaining() <= 0
          ? { ok: true as const, value: [] as string[] }
          : await withTimeout(
              "onboarding_load_fresh_candidates",
              loadFreshHibpCandidatesWithRetry(),
              Math.min(3500, remaining()),
            );
      const fallbackMappedIds = fallbackCandidateAttempt.ok ? fallbackCandidateAttempt.value : [];
      const finalMappedClaimIds = returnedMappedIds.length > 0 ? returnedMappedIds : fallbackMappedIds;
      const hydrated =
        finalMappedClaimIds.length > 0 && remaining() > 0
          ? await withTimeout(
              "onboarding_hydrate_claims",
              hydrateDiscoveryClaimsByIds(finalMappedClaimIds),
              Math.min(4500, remaining()),
            )
          : { ok: true as const, value: [] as ClaimCard[] };
      const nextMappedClaims = (hydrated.ok ? hydrated.value : [])
        .filter((claim) => matchesClaimCountry(claim, profile.country))
        .filter((claim) => !isClaimClosed(claim))
        .filter((claim) => shouldShowClaimForProfileLocation(claim, profile.region, profile.city));

      const watchItemsResult =
        profile.email.trim() && remaining() > 0
          ? await withTimeout(
              "onboarding_watch_items",
              normalizedScan.watchItems.length > 0
                ? Promise.resolve(normalizedScan.watchItems)
                : listUserWatchItemsForEmail(profile.email),
              Math.min(3500, remaining()),
            )
          : { ok: true as const, value: [] as UserWatchItem[] };
      const nextWatchItems = watchItemsResult.ok ? watchItemsResult.value : [];
      const curatedWatchItems = curateWatchItems(nextWatchItems);
      await setOnboardingWatchItems(curatedWatchItems);

      const fallbackState: DiscoveryFallbackState =
        nextMappedClaims.length > 0 || curatedWatchItems.length > 0
          ? "none"
          : successfulScan
            ? "no_useful_matches"
            : "source_unavailable";
      const hibpFailure = getHibpProviderFailure(normalizedScan.providerStatuses);

      const chosenStep = nextMappedClaims.length > 0 || curatedWatchItems.length > 0 ? 4 : 5;
      const nextDebugState: DiscoveryDebugState = {
        email: profile.email,
        authLoadingAtSubmit: authLoading,
        sessionUserIdAtSubmit: sessionUserIdAtSubmit || undefined,
        waitedForUserMs: waitedForUser.waitedMs,
        sessionUserIdAfterWait: waitedForUser.userId || undefined,
        scanOk: Boolean(successfulScan),
        scanSkippedReason:
          successfulScan
            ? undefined
            : hibpFailure?.reason,
        scanError:
          successfulScan
            ? undefined
            : hibpFailure?.error,
        scanMappedCount: successfulScan ? (successfulScan.mappedCandidates?.length ?? 0) : 0,
        returnedMappedIds,
        fallbackMappedIds,
        hydratedClaimIds: nextMappedClaims.map((claim) => claim.claim_id),
        hydratedClaimTitles: nextMappedClaims.map((claim) => claim.title),
        chosenStep,
      };

      setDiscoveryDebug(nextDebugState);
      setDiscoveryFallbackState(fallbackState);

      setMappedClaims(nextMappedClaims);
      setWatchItems(curatedWatchItems);
      void emitAppEvent("onboarding_discovery_completed", {
        properties: {
          mapped_claim_count: nextMappedClaims.length,
          watch_item_count: curatedWatchItems.length,
          fallback_state: fallbackState,
          provider_ok: Boolean(successfulScan),
        },
      });
      setStep(chosenStep);
    } catch (err) {
      setDiscoveryFallbackState("source_unavailable");
      void emitAppEvent("onboarding_discovery_failed", {
        properties: {
          message: err instanceof Error ? err.message : String(err),
        },
      });
      Alert.alert("Error", err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }, [authLoading, profile, refreshSession, session?.user?.id]);

  const toggleBrandSelection = useCallback((brandKey: string) => {
    setSelectedBrands((prev) =>
      prev.includes(brandKey) ? prev.filter((key) => key !== brandKey) : [...prev, brandKey],
    );
  }, []);

  const continueAfterBrandQuiz = useCallback(async () => {
    void emitAppEvent("onboarding_brand_preferences_saved", {
      properties: {
        selected_brand_count: selectedBrands.length,
      },
    });
    await setOnboardingBrandSelections(selectedBrands);
    void syncOnboardingBrandPreferences({
      selectedBrands,
      source: "onboarding_quiz",
    });
    await setOnboardingCompleted();
    onComplete();
  }, [onComplete, selectedBrands]);

  const completeOnboardingIntoApp = useCallback(async () => {
    await setOnboardingCompleted();
    onComplete();
  }, [onComplete]);

  const handleDiscoveryResultsContinue = useCallback(() => {
    void emitAppEvent("onboarding_discovery_results_continued", {
      properties: {
        mapped_claim_count: mappedClaims.length,
        watch_item_count: watchItems.length,
      },
    });
    if (mappedClaims.length === 0 && watchItems.length > 0) {
      setStep(5);
      return;
    }
    void (async () => {
      // Ensure breach-matched claims appear on the Claims page after onboarding.
      if (mappedClaims.length > 0) {
        try {
          const state = await readQueueState();
          const ids = [...state.ids];
          const nextStatusById = { ...state.statusById };
          const nextSubmittedAtById = { ...state.submittedAtById };
          for (const claim of mappedClaims) {
            const id = resolveCanonicalClaimId(String(claim?.claim_id || "").trim());
            if (!id) continue;
            if (!ids.includes(id)) ids.push(id);
            // Never downgrade richer states; only default missing to queued.
            if (!nextStatusById[id]) nextStatusById[id] = "queued";
          }
          await writeQueueState({ ids, statusById: nextStatusById, submittedAtById: nextSubmittedAtById });
        } catch {
          // Best-effort: onboarding still completes even if queue persist fails.
        }
      }
      await completeOnboardingIntoApp();
    })();
  }, [completeOnboardingIntoApp, mappedClaims, watchItems.length]);

  const handleBrandQuizNext = useCallback(async () => {
    setBrandSaving(true);
    try {
      await continueAfterBrandQuiz();
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "Could not save quiz choices.");
    } finally {
      setBrandSaving(false);
    }
  }, [continueAfterBrandQuiz]);

  const handleBrandQuizBack = useCallback(() => {
    setStep(2);
  }, []);

  const handleBrandQuizSkip = useCallback(async () => {
    setBrandSaving(true);
    try {
      void emitAppEvent("onboarding_brand_quiz_skipped");
      await continueAfterBrandQuiz();
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "Could not continue.");
    } finally {
      setBrandSaving(false);
    }
  }, [continueAfterBrandQuiz]);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (saving || brandSaving) return true;
      if (step <= 0) return false;

      if (step === 5) {
        setStep(2);
        return true;
      }

      if (step === 3) return true;

      if (step === 4) {
        setStep(2);
        return true;
      }

      setStep((prev) => Math.max(0, prev - 1));
      return true;
    });

    return () => sub.remove();
  }, [brandSaving, saving, step]);

  const { width: screenWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const bottomSafePad = Math.max(insets.bottom, 16);

  // Step 0: Welcome
  if (step === 0) {
    const artWidth = Math.min(screenWidth - 48, 320);
    const artHeight = artWidth * 0.65;
    return (
      <SafeAreaView style={styles.safe}>
        <View style={[styles.welcomeSlide, { paddingBottom: bottomSafePad + 18 }]}>
          <View style={styles.logoContainer}>
            <Text style={styles.logo}>oyster</Text>
            <Text style={styles.welcomePunch}>Find claims tied to brands you've used.</Text>
            {USE_PROBLEM_ART_WELCOME ? (
              <Image
                source={WELCOME_ART}
                style={[styles.welcomeArt, { width: artWidth, height: artHeight }]}
                resizeMode="contain"
              />
            ) : (
              <View style={[styles.artPlaceholder, { width: artWidth, height: artHeight }]}>
                <Text style={styles.artPlaceholderText}>problem-art/ in project root</Text>
                <Text style={styles.artPlaceholderSub}>e.g. money.png</Text>
              </View>
            )}
            <Text style={styles.welcomeSub}>
              Oyster spots settlements, helps fill forms, and tracks payouts.
            </Text>
          </View>
          <View style={styles.welcomeBottom}>
            <Pressable style={styles.primaryButton} onPress={handleNext}>
              <Text style={styles.primaryButtonText}>Get started</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // Step 1: No-paywall trust page
  if (step === 1) {
    const artWidth = Math.min(screenWidth - 48, 320);
    const artHeight = artWidth * 0.78;
    return (
      <SafeAreaView style={styles.safe}>
        <View style={[styles.welcomeSlide, { paddingBottom: bottomSafePad + 18 }]}>
          <View style={styles.logoContainer}>
            <Text style={styles.logo}>oyster</Text>
            <Text style={styles.welcomePunch}>No subscription needed</Text>
            {USE_PROBLEM_ART_NO_PAYWALL ? (
              <Image
                source={TRUST_ART}
                style={[styles.welcomeArt, { width: artWidth, height: artHeight }]}
                resizeMode="contain"
              />
            ) : (
              <View style={[styles.artPlaceholder, { width: artWidth, height: artHeight }]}>
                <Text style={styles.artPlaceholderText}>problem-art/ in project root</Text>
                <Text style={styles.artPlaceholderSub}>e.g. handshake.png</Text>
              </View>
            )}
            <Text style={styles.welcomeSub}>
              We only succeed when you get paid.
            </Text>
          </View>
          <View style={styles.welcomeBottom}>
            <Pressable style={styles.primaryButton} onPress={handleNoPaywallContinue}>
              <Text style={styles.primaryButtonText}>Continue</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // Step 2: Profile + email
  if (step === 2) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView
          contentContainerStyle={[styles.profileScroll, { paddingBottom: bottomSafePad + 24 }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.formContent}>
            <View style={styles.logoContainer}>
              <Text style={styles.logo}>oyster</Text>
              <Text style={styles.profileTitle}>Fill once. Use across claims.</Text>
              <Text style={styles.profileSubtitle}>We'll use this to prefill forms and check for relevant matches.</Text>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>First name</Text>
              <TextInput
                style={styles.input}
                value={profile.firstName}
                onChangeText={(t) => setProfile({ ...profile, firstName: t })}
                placeholder="John"
                placeholderTextColor="rgba(21,63,51,0.4)"
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Last name</Text>
              <TextInput
                style={styles.input}
                value={profile.lastName}
                onChangeText={(t) => setProfile({ ...profile, lastName: t })}
                placeholder="Doe"
                placeholderTextColor="rgba(21,63,51,0.4)"
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                value={profile.email}
                onChangeText={(t) => setProfile({ ...profile, email: t })}
                placeholder="you@example.com"
                placeholderTextColor="rgba(21,63,51,0.4)"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
            <Pressable
              style={[styles.primaryButton, styles.profileButton, (!canAdvanceFromProfile || saving) && styles.buttonDisabled]}
              onPress={handleProfileNext}
              disabled={!canAdvanceFromProfile || saving}
            >
              <Text style={styles.primaryButtonText}>{saving ? "Saving..." : "Continue"}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (step === 3) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={[styles.discoveryTransitionPage, { paddingBottom: bottomSafePad + 18 }]}>
          <View style={styles.logoContainer}>
            <Text style={styles.logo}>oyster</Text>
          </View>
          <View style={styles.discoveryTransitionBody}>
            <Animated.Image
              source={require("../../assets/sandtimer.png")}
              style={[
                styles.discoveryTimerArt,
                {
                  transform: [
                    {
                      rotate: sandTimerTilt.interpolate({
                        inputRange: [-1, 0, 1],
                        outputRange: ["-14deg", "0deg", "14deg"],
                      }),
                    },
                  ],
                },
              ]}
              resizeMode="contain"
            />
            <Text style={styles.discoveryTransitionText}>Checking for matches</Text>
          </View>
          <View />
        </View>
      </SafeAreaView>
    );
  }

  if (step === 4) {
    const showingClaimsView = mappedClaims.length > 0;
    const showingWatchView = watchItems.length > 0;
    return (
      <SafeAreaView style={styles.safe}>
        <View style={[styles.resultsPage, { paddingBottom: bottomSafePad + 12 }]}>
          <View style={styles.logoContainer}>
            <Text style={styles.logo}>oyster</Text>
            <Text style={styles.resultsTitle}>
              {showingClaimsView ? "Here are a few things for you." : "We’re keeping an eye on these."}
            </Text>
          </View>

          <ScrollView
            style={styles.resultsScroll}
            contentContainerStyle={[styles.resultsScrollContent, { paddingBottom: bottomSafePad + 104 }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.resultsStack}>
              {showingClaimsView ? (
                <View style={styles.resultsSection}>
                  {mappedClaims.map((claim) => {
                    return (
                      <View key={claim.claim_id} style={styles.resultsCard}>
                        <View style={styles.resultsCardRow}>
                          <BrandLogo brand={claim.brand} size={48} borderRadius={12} imageStyle={styles.resultsCardLogo} />
                          <View style={styles.resultsCardMain}>
                            <Text style={styles.resultsCardBrand}>{claim.brand}</Text>
                            <Text style={styles.resultsCardTitle}>{formatClaimTitleForDisplay(claim, profile.country)}</Text>
                          </View>
                        </View>
                        <View style={styles.resultsReasonPill}>
                          <Text style={styles.resultsReasonText}>Matched from breach data</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              {showingWatchView ? (
                <View style={styles.resultsSection}>
                  <View style={styles.watchGrid}>
                    {watchItems.map((item) => {
                      return (
                        <View key={item.id} style={styles.watchSquareCard}>
                          <BrandLogo
                            brand={normalizeWatchName(item.breach_name)}
                            breachDomain={item.breach_domain}
                            size={52}
                            borderRadius={14}
                            imageStyle={styles.watchSquareLogo}
                          />
                          <Text style={styles.watchSquareTitle} numberOfLines={3}>
                            {normalizeWatchName(item.breach_name)}
                          </Text>
                          {formatWatchDiscoveryDate(item) ? (
                            <Text style={styles.watchSquareDate}>{formatWatchDiscoveryDate(item)}</Text>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </View>
          </ScrollView>

          <View style={[styles.resultsStickyActions, { paddingBottom: bottomSafePad }]}>
            <Pressable style={styles.primaryButton} onPress={handleDiscoveryResultsContinue}>
              <Text style={styles.primaryButtonText}>Continue</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // Step 5: Brand quiz fallback
  if (step === 5) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={[styles.quizPage, { paddingBottom: bottomSafePad + 12 }]}>
          <View style={[styles.logoContainer, styles.quizTopLogoContainer]}>
            <Text style={styles.logo}>oyster</Text>
            <Text style={[styles.quizPrompt, styles.quizPromptStandalone]}>Pick brands that you know</Text>
          </View>

          <ScrollView contentContainerStyle={styles.quizGridScroll} keyboardShouldPersistTaps="handled">
            <View style={styles.brandGrid}>
              {BRAND_PICKER_OPTIONS.map((brand) => {
                const selected = selectedBrands.includes(brand.key);
                const logoSource = BRAND_LOGO_SOURCES[brand.key];
                return (
                  <Pressable
                    key={brand.key}
                    style={[styles.brandTile, selected && styles.brandTileSelected]}
                    onPress={() => toggleBrandSelection(brand.key)}
                  >
                    <View style={styles.brandLogoArea}>
                      <Image source={logoSource} style={styles.brandLogo} resizeMode="contain" />
                      {selected ? (
                        <View style={styles.brandSelectedBadge}>
                          <Text style={styles.brandSelectedBadgeText}>v</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={[styles.brandTileLabel, selected && styles.brandTileLabelSelected]} numberOfLines={2}>
                      {brand.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.quizActions}>
            <Pressable
              style={[styles.quizBackButton, brandSaving && styles.buttonDisabled]}
              onPress={handleBrandQuizBack}
              disabled={brandSaving}
            >
              <Text style={styles.quizBackButtonText}>Back</Text>
            </Pressable>
            <Pressable
              style={[styles.primaryButton, styles.quizNextButton, brandSaving && styles.buttonDisabled]}
              onPress={handleBrandQuizNext}
              disabled={brandSaving}
            >
              <Text style={styles.primaryButtonText}>
                {brandSaving ? "Saving..." : "Find my claims"}
              </Text>
            </Pressable>
          </View>

          <Pressable style={styles.secondaryButton} onPress={handleBrandQuizSkip} disabled={brandSaving}>
            <Text style={styles.secondaryButtonText}>Skip for now</Text>
          </Pressable>

        </View>
      </SafeAreaView>
    );
  }

  return null;
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  welcomeSlide: {
    flex: 1,
    paddingHorizontal: 28,
    paddingTop: 48,
    paddingBottom: 24,
    justifyContent: "space-between" as const,
  },
  logoContainer: { alignItems: "center" as const, marginBottom: 8 },
  quizTopLogoContainer: {
    marginTop: 40,
  },
  logo: {
    fontSize: 42,
    fontWeight: "900" as const,
    color: colors.secondary,
    letterSpacing: 0.5,
  },
  welcomePunch: {
    fontSize: 24,
    fontWeight: "900" as const,
    color: colors.primary,
    marginTop: 48,
    marginBottom: 0,
    textAlign: "center" as const,
    paddingHorizontal: 8,
    lineHeight: 30,
  },
  welcomeArt: {
    marginTop: 4,
  },
  welcomeSub: {
    fontSize: 15,
    color: colors.textMuted,
    marginTop: 18,
    textAlign: "center" as const,
    paddingHorizontal: 18,
    lineHeight: 22,
  },
  welcomeBottom: {
    gap: 0,
  },
  artPlaceholder: {
    marginTop: 24,
    backgroundColor: "#F0EDE8",
    borderRadius: 16,
    borderWidth: 2,
    borderStyle: "dashed" as const,
    borderColor: colors.border,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  artPlaceholderText: {
    fontSize: 15,
    fontWeight: "700" as const,
    color: colors.textMuted,
  },
  artPlaceholderSub: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 4,
    opacity: 0.9,
  },
  slide: {
    flex: 1,
    justifyContent: "center" as const,
    paddingHorizontal: 24,
    paddingBottom: 48,
  },
  slideContent: { maxWidth: 360, alignSelf: "center" as const, width: "100%" as const },
  profileScroll: { paddingHorizontal: 24, paddingTop: 48, paddingBottom: 48 },
  formContent: { maxWidth: 360, alignSelf: "center" as const, width: "100%" as const },
  profileTitle: {
    fontSize: 24,
    fontWeight: "900" as const,
    color: colors.primary,
    marginTop: 48,
    marginBottom: 10,
    textAlign: "center" as const,
  },
  profileSubtitle: {
    fontSize: 15,
    color: colors.textMuted,
    marginBottom: 16,
    lineHeight: 22,
    textAlign: "center" as const,
    paddingHorizontal: 18,
  },
  fieldCompact: { marginBottom: 2 },
  profileButton: { marginTop: 4 },
  discoveryTransitionPage: {
    flex: 1,
    paddingHorizontal: 28,
    paddingTop: 48,
    justifyContent: "space-between" as const,
  },
  discoveryTransitionBody: {
    flex: 1,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    paddingBottom: 72,
  },
  discoveryTimerArt: {
    width: 112,
    height: 112,
    marginBottom: 24,
  },
  discoveryTransitionText: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "900" as const,
    color: colors.primary,
    textAlign: "center" as const,
  },
  resultsPage: {
    flex: 1,
    paddingHorizontal: 22,
    paddingTop: 48,
  },
  resultsScroll: {
    flex: 1,
    marginTop: 8,
  },
  resultsScrollContent: {
    paddingBottom: 24,
  },
  resultsTitle: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "900" as const,
    color: colors.primary,
    marginTop: 44,
    textAlign: "center" as const,
    paddingHorizontal: 12,
  },
  resultsStack: {
    gap: 12,
  },
  resultsSection: {
    gap: 10,
  },
  resultsCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.10)",
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  resultsCardRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 12,
  },
  resultsCardLogo: {
    width: 42,
    height: 42,
  },
  resultsCardMain: {
    flex: 1,
  },
  resultsCardBrand: {
    fontSize: 12,
    fontWeight: "800" as const,
    color: colors.textMuted,
  },
  resultsCardTitle: {
    marginTop: 4,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  resultsReasonPill: {
    alignSelf: "flex-start" as const,
    marginTop: 12,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: "rgba(33,122,85,0.10)",
  },
  resultsReasonText: {
    fontSize: 12,
    fontWeight: "800" as const,
    color: colors.secondary,
  },
  watchGrid: {
    flexDirection: "row" as const,
    flexWrap: "wrap" as const,
    justifyContent: "space-between" as const,
    gap: 12,
  },
  watchSquareCard: {
    width: "47.5%" as const,
    minHeight: 170,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.10)",
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  watchSquareLogo: {
    width: 34,
    height: 34,
    marginBottom: 12,
  },
  watchSquareTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  watchSquareDate: {
    marginTop: 6,
    fontSize: 11,
    lineHeight: 15,
    color: colors.textMuted,
    fontWeight: "700" as const,
  },
  resultsStickyActions: {
    position: "absolute" as const,
    left: 22,
    right: 22,
    bottom: 0,
    backgroundColor: colors.bg,
    paddingTop: 12,
  },
  quizPage: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16,
  },
  quizHeaderCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.12)",
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 18,
    marginBottom: 14,
    shadowColor: "#0C1C16",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  quizCounter: {
    fontSize: 12,
    fontWeight: "700" as const,
    color: colors.textMuted,
    marginBottom: 10,
  },
  quizProgressTrack: {
    width: "100%" as const,
    height: 7,
    borderRadius: 999,
    backgroundColor: "#E9E5DE",
    overflow: "hidden" as const,
    marginBottom: 14,
  },
  quizProgressFill: {
    height: "100%" as const,
    borderRadius: 999,
    backgroundColor: colors.secondary,
  },
  quizPrompt: {
    fontSize: 28,
    fontWeight: "800" as const,
    color: colors.primary,
    lineHeight: 34,
    marginBottom: 10,
  },
  quizPromptStandalone: {
    marginTop: 48,
    marginBottom: 14,
    textAlign: "center" as const,
    paddingHorizontal: 8,
  },
  quizHelper: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.textMuted,
  },
  quizCountPill: {
    alignSelf: "flex-start" as const,
    marginTop: 14,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: "#F3EEE6",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.08)",
  },
  quizCountPillText: {
    fontSize: 12,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  quizGridScroll: {
    paddingBottom: 8,
  },
  brandGrid: {
    flexDirection: "row" as const,
    flexWrap: "wrap" as const,
    gap: 12,
    justifyContent: "space-between" as const,
  },
  brandTile: {
    width: "47.5%" as const,
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.10)",
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 16,
    backgroundColor: "#FFFFFF",
    alignItems: "center" as const,
    justifyContent: "center" as const,
    minHeight: 134,
    shadowColor: "#0C1C16",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  brandTileSelected: {
    borderColor: colors.secondary,
    backgroundColor: "#F2FAF6",
    shadowOpacity: 0.12,
    elevation: 2,
  },
  brandLogoArea: {
    width: 64,
    height: 64,
    marginBottom: 12,
    justifyContent: "center" as const,
    alignItems: "center" as const,
    position: "relative" as const,
  },
  brandLogo: {
    width: 44,
    height: 44,
  },
  brandSelectedBadge: {
    position: "absolute" as const,
    bottom: -4,
    right: -4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.secondary,
    justifyContent: "center" as const,
    alignItems: "center" as const,
    borderWidth: 1,
    borderColor: "#fff",
  },
  brandSelectedBadgeText: {
    fontSize: 10,
    fontWeight: "900" as const,
    color: "#fff",
  },
  brandTileLabel: {
    fontSize: 13,
    lineHeight: 17,
    color: colors.textMuted,
    fontWeight: "800" as const,
    textAlign: "center" as const,
  },
  brandTileLabelSelected: {
    color: colors.primary,
  },
  quizActions: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 10,
    marginTop: 8,
  },
  quizBackButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center" as const,
    backgroundColor: "#FFFFFF",
  },
  quizBackButtonText: {
    fontSize: 15,
    fontWeight: "800" as const,
    color: colors.textMuted,
  },
  quizNextButton: {
    flex: 2,
    marginTop: 0,
  },
  title: { fontSize: 26, fontWeight: "900" as const, color: colors.primary, marginBottom: 12 },
  subtitle: { fontSize: 16, color: colors.textMuted, marginBottom: 24, lineHeight: 22 },
  field: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: "700" as const, color: colors.primary, marginBottom: 6 },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.primary,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center" as const,
    marginTop: 8,
  },
  primaryButtonText: { fontSize: 16, fontWeight: "900" as const, color: "#fff" },
  secondaryButton: {
    paddingVertical: 14,
    alignItems: "center" as const,
    marginTop: 8,
  },
  secondaryButtonText: { fontSize: 15, fontWeight: "700" as const, color: colors.textMuted },
  buttonDisabled: { opacity: 0.6 },
};
