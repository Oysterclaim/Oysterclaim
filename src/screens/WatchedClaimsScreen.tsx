import { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AppIcon } from "../components/AppIcon";
import { AppScreenHeader } from "../components/AppScreenHeader";
import { BrandLogo } from "../components/BrandLogo";
import { ONBOARDING_QUIZ_BRAND_ALIASES } from "../data/onboardingQuizBrands";
import { addDiscoveryEmail, listDiscoveryEmails, removeDiscoveryEmail, type DiscoveryEmailRecord } from "../lib/discoveryEmails";
import { emitAppEvent } from "../lib/appEvents";
import { syncOnboardingBrandPreferences, upsertCurrentPushSubscription } from "../lib/newSettlementNotifications";
import {
  curateWatchItems,
  formatWatchDiscoveryDate,
  normalizeWatchName,
} from "../lib/watchPresentation";
import { listUserWatchItemsForEmail } from "../lib/watchItems";
import type { RootStackParamList } from "../navigation/types";
import { readOnboardingBrandSelections, readOnboardingWatchItems, setOnboardingBrandSelections } from "../storage/onboarding";
import { readProfile } from "../storage/profile";
import { colors } from "../theme";
import type { UserWatchItem } from "../types";

type Props = NativeStackScreenProps<RootStackParamList, "WatchedClaims">;

type WatchedClaimsScreenCache = {
  loaded: boolean;
  watchItems: UserWatchItem[];
  discoveryEmails: DiscoveryEmailRecord[];
  notificationPreferenceKeys: string[];
};

const watchedClaimsScreenCache: WatchedClaimsScreenCache = {
  loaded: false,
  watchItems: [],
  discoveryEmails: [],
  notificationPreferenceKeys: [],
};

const FEATURED_FUTURE_ITEMS = [
  {
    id: "future:att",
    brand: "AT&T",
    title: "AT&T",
    notificationKey: "att",
  },
  {
    id: "future:comcast",
    brand: "Comcast",
    title: "Comcast",
    notificationKey: "comcast",
  },
  {
    id: "future:amazon",
    brand: "Amazon",
    title: "Amazon",
    notificationKey: "amazon",
  },
  {
    id: "future:flo",
    brand: "Flo",
    title: "Flo",
    notificationKey: "flo",
  },
  {
    id: "future:crunchyroll",
    brand: "Crunchyroll",
    title: "Crunchyroll",
    notificationKey: "crunchyroll",
  },
  {
    id: "future:starbucks",
    brand: "Starbucks",
    title: "Starbucks",
    notificationKey: "starbucks",
  },
] as const;

function normalizeNotificationText(value: string): string {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizeNotificationKey(value: string): string {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function inferWatchNotificationKey(item: UserWatchItem): string | null {
  const name = normalizeWatchName(item.breach_name);
  const domain = String(item.breach_domain ?? "").trim().toLowerCase();
  const haystack = normalizeNotificationText(`${name} ${domain}`);
  if (!haystack) return null;

  for (const [brandKey, aliases] of Object.entries(ONBOARDING_QUIZ_BRAND_ALIASES)) {
    if (aliases.some((alias) => haystack.includes(normalizeNotificationText(alias)))) {
      return brandKey;
    }
  }

  const domainRoot = domain.split(".").filter(Boolean)[0] ?? "";
  const fallbackKey = normalizeNotificationKey(domainRoot || name);
  return fallbackKey || null;
}

function buildNotificationEnableMessage(
  label: string,
  pushResult: Awaited<ReturnType<typeof upsertCurrentPushSubscription>>,
): string {
  if (pushResult.ok) {
    return `You're following ${label}.`;
  }

  switch (pushResult.reason) {
    case "notifications_disabled":
      return `You're following ${label}.`;
    default:
      return `You're following ${label}.`;
  }
}

export function WatchedClaimsScreen({ navigation }: Props) {
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const roomy = width > 430;
  const horizontalPad = compact ? 14 : roomy ? 24 : 18;
  const [watchItems, setWatchItems] = useState<UserWatchItem[]>(() => watchedClaimsScreenCache.watchItems);
  const [discoveryEmails, setDiscoveryEmails] = useState<DiscoveryEmailRecord[]>(() => watchedClaimsScreenCache.discoveryEmails);
  const [hiddenProfileDiscoveryEmails, setHiddenProfileDiscoveryEmails] = useState<string[]>([]);
  const [discoveryEmailInput, setDiscoveryEmailInput] = useState("");
  const [addingDiscoveryEmail, setAddingDiscoveryEmail] = useState(false);
  const [removingDiscoveryEmail, setRemovingDiscoveryEmail] = useState<string | null>(null);
  const [notificationPreferenceKeys, setNotificationPreferenceKeys] = useState<string[]>(() => watchedClaimsScreenCache.notificationPreferenceKeys);
  const [syncingNotificationKey, setSyncingNotificationKey] = useState<string | null>(null);
  const atDiscoveryEmailLimit = discoveryEmails.length >= 3;
  const showDiscoveryEmailTrash = discoveryEmails.length === 3;
  const watchedReady =
    watchedClaimsScreenCache.loaded ||
    watchItems.length > 0 ||
    discoveryEmails.length > 0 ||
    notificationPreferenceKeys.length > 0;

  const loadScreenData = useCallback(async (activeRef?: { current: boolean }) => {
    const [profile, nextDiscoveryEmails, nextNotificationPreferenceKeys] = await Promise.all([
      readProfile().catch(() => null),
      listDiscoveryEmails().catch(() => []),
      readOnboardingBrandSelections().catch(() => []),
    ]);
    if (activeRef && !activeRef.current) return;

    const activeDiscoveryEmails = nextDiscoveryEmails.filter((item) => item.status === "active");
    const profileEmail = String(profile?.email ?? "").trim().toLowerCase();
    const allEmails = Array.from(
      new Set(
        [profileEmail, ...activeDiscoveryEmails.map((item) => item.email_normalized)]
          .map((email) => email.trim().toLowerCase())
          .filter(Boolean),
      ),
    );

    const watchGroups = await Promise.all(
      allEmails.map((email) => listUserWatchItemsForEmail(email).catch(() => [])),
    );

    const dedupedWatchItems = Array.from(
      new Map(
        watchGroups
          .flat()
          .map((item) => [item.watch_key || item.id, item]),
      ).values(),
    );
    const cachedOnboardingWatchItems = await readOnboardingWatchItems<UserWatchItem>().catch(() => []);
    const mergedWatchItems = Array.from(
      new Map(
        [...cachedOnboardingWatchItems, ...dedupedWatchItems].map((item) => [item.watch_key || item.id, item]),
      ).values(),
    );

    const profileDiscoveryEmail =
      profileEmail &&
      !hiddenProfileDiscoveryEmails.includes(profileEmail) &&
      !activeDiscoveryEmails.some((item) => item.email_normalized === profileEmail)
        ? [{
            id: `profile:${profileEmail}`,
            email_normalized: profileEmail,
            // Primary is enforced by discovery email records; the profile email line is informational.
            is_primary: false,
            is_verified: false,
            status: "active" as const,
            source: "manual" as const,
            first_seen_at: "",
            last_scanned_at: null,
            created_at: "",
            updated_at: "",
          }]
        : [];

    if (activeRef && !activeRef.current) return;
    const curated = curateWatchItems(mergedWatchItems);
    watchedClaimsScreenCache.loaded = true;
    watchedClaimsScreenCache.watchItems = curated;
    watchedClaimsScreenCache.discoveryEmails = [...profileDiscoveryEmail, ...activeDiscoveryEmails];
    watchedClaimsScreenCache.notificationPreferenceKeys = nextNotificationPreferenceKeys;
    setWatchItems(curated);
    setDiscoveryEmails([...profileDiscoveryEmail, ...activeDiscoveryEmails]);
    setNotificationPreferenceKeys(nextNotificationPreferenceKeys);
  }, [hiddenProfileDiscoveryEmails]);

  useFocusEffect(
    useCallback(() => {
      if (watchedClaimsScreenCache.loaded) return undefined;
      const activeRef = { current: true };
      void loadScreenData(activeRef);
      return () => {
        activeRef.current = false;
      };
    }, [loadScreenData]),
  );

  const handleAddDiscoveryEmail = useCallback(async () => {
    const nextEmail = discoveryEmailInput.trim();
    if (!nextEmail || addingDiscoveryEmail || atDiscoveryEmailLimit) return;
    setAddingDiscoveryEmail(true);
    setDiscoveryEmailInput("");
    try {
      // Optimistic UI: show the new email immediately (avoids feeling "stuck" while sync/scan runs).
      const normalized = nextEmail.trim().toLowerCase();
      setDiscoveryEmails((prev) => {
        if (prev.some((item) => item.email_normalized === normalized)) return prev;
        const nowIso = new Date().toISOString();
        return [
          ...prev,
          {
            id: `pending:${normalized}`,
            email_normalized: normalized,
            is_primary: prev.filter((item) => item.status === "active").every((item) => !item.is_primary),
            is_verified: false,
            status: "active",
            source: "manual",
            first_seen_at: nowIso,
            last_scanned_at: null,
            created_at: nowIso,
            updated_at: nowIso,
          },
        ];
      });

      await addDiscoveryEmail(nextEmail);
      await loadScreenData();
    } catch (err) {
      Alert.alert("Couldn't add email", err instanceof Error ? err.message : String(err));
      // Restore input so user can retry quickly.
      setDiscoveryEmailInput(nextEmail);
    } finally {
      setAddingDiscoveryEmail(false);
    }
  }, [addingDiscoveryEmail, atDiscoveryEmailLimit, discoveryEmailInput, loadScreenData]);

  const handleRemoveDiscoveryEmail = useCallback(
    (item: DiscoveryEmailRecord) => {
      const email = String(item.email_normalized || "").trim().toLowerCase();
      if (!email || removingDiscoveryEmail) return;
      if (item.id.startsWith("profile:")) {
        setHiddenProfileDiscoveryEmails((prev) => (prev.includes(email) ? prev : [...prev, email]));
        setDiscoveryEmails((prev) => {
          const next = prev.filter((existing) => existing.email_normalized !== email);
          watchedClaimsScreenCache.discoveryEmails = next;
          return next;
        });
        return;
      }

      setRemovingDiscoveryEmail(email);
      void (async () => {
        try {
          await removeDiscoveryEmail(email);
          await loadScreenData();
        } catch (err) {
          Alert.alert("Couldn't remove email", err instanceof Error ? err.message : String(err));
        } finally {
          setRemovingDiscoveryEmail(null);
        }
      })();
    },
    [loadScreenData, removingDiscoveryEmail],
  );

  const handleToggleNotification = useCallback(
    async (preferenceKey: string | null, label: string) => {
      const normalizedKey = normalizeNotificationKey(String(preferenceKey ?? ""));
      if (!normalizedKey || syncingNotificationKey) return;

      const alreadyEnabled = notificationPreferenceKeys.includes(normalizedKey);
      const nextPreferenceKeys = alreadyEnabled
        ? notificationPreferenceKeys.filter((item) => item !== normalizedKey)
        : [...notificationPreferenceKeys, normalizedKey];

      setSyncingNotificationKey(normalizedKey);
      setNotificationPreferenceKeys(nextPreferenceKeys);
      watchedClaimsScreenCache.notificationPreferenceKeys = nextPreferenceKeys;

      try {
        await setOnboardingBrandSelections(nextPreferenceKeys);

        const brandResult = await syncOnboardingBrandPreferences({
          selectedBrands: nextPreferenceKeys,
          source: "onboarding_quiz",
        });

        if (!brandResult.ok && !brandResult.skipped) {
          throw new Error(brandResult.error || "Could not save notification preferences.");
        }

        if (alreadyEnabled) {
          Alert.alert("Following removed", `You're no longer following ${label}.`);
          return;
        }

        const pushResult = await upsertCurrentPushSubscription();
        if (!pushResult.ok && !pushResult.skipped) {
          throw new Error(pushResult.error || "Could not enable push notifications.");
        }

        Alert.alert("Following saved", buildNotificationEnableMessage(label, pushResult));
      } catch (err) {
        setNotificationPreferenceKeys(notificationPreferenceKeys);
        watchedClaimsScreenCache.notificationPreferenceKeys = notificationPreferenceKeys;
        void setOnboardingBrandSelections(notificationPreferenceKeys).catch(() => {});
        Alert.alert("Couldn't save follow", err instanceof Error ? err.message : String(err));
      } finally {
        setSyncingNotificationKey(null);
      }
    },
    [notificationPreferenceKeys, syncingNotificationKey],
  );

  return (
    <SafeAreaView style={styles.safe}>
      <AppScreenHeader horizontalPad={horizontalPad} showBack onBackPress={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={[styles.container, { paddingHorizontal: horizontalPad }]}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Future settlements</Text>
          <View style={styles.sectionBodyRail}>
            {!watchedReady ? (
              <View style={styles.railPlaceholder} />
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.futureRail}
              >
                {FEATURED_FUTURE_ITEMS.map((item) => {
                  const notificationsEnabled = notificationPreferenceKeys.includes(item.notificationKey);
                  const buttonBusy = syncingNotificationKey === item.notificationKey;
                  return (
                    <View key={item.id} style={styles.futureCard}>
                      <View style={styles.futureTopRow}>
                        <View style={styles.logoWrap}>
                          <BrandLogo brand={item.brand} size={44} borderRadius={12} imageStyle={styles.logo} />
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${notificationsEnabled ? "Turn off" : "Turn on"} alerts for ${item.title}`}
                          disabled={Boolean(syncingNotificationKey)}
                          hitSlop={8}
                          onPress={() => void handleToggleNotification(item.notificationKey, item.title)}
                          style={({ pressed }) => [
                            styles.bellButton,
                            notificationsEnabled && styles.bellButtonActive,
                            (pressed || buttonBusy) && styles.bellButtonPressed,
                            syncingNotificationKey && styles.bellButtonDisabled,
                          ]}
                        >
                          {notificationsEnabled ? (
                            <AppIcon name="notifications" size={18} color={colors.secondary} />
                          ) : (
                            <AppIcon name="bell" size={17} color={colors.textMuted} />
                          )}
                        </Pressable>
                      </View>
                      <Text style={styles.cardTitle}>{item.title}</Text>
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Watched claims</Text>
          <View style={styles.sectionBodyRail}>
            {!watchedReady ? (
              <View style={styles.railPlaceholder} />
            ) : watchItems.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No watched claims yet.</Text>
              </View>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.watchRail}
              >
                {watchItems.map((item) => {
                  const foundDate = formatWatchDiscoveryDate(item);
                  const notificationKey = inferWatchNotificationKey(item);
                  const notificationsEnabled = notificationKey ? notificationPreferenceKeys.includes(notificationKey) : false;
                  const buttonBusy = notificationKey ? syncingNotificationKey === notificationKey : false;
                  return (
                    <View key={`watch:${item.id}`} style={styles.futureCard}>
                      <View style={styles.futureTopRow}>
                        <View style={styles.logoWrap}>
                          <BrandLogo
                            brand={normalizeWatchName(item.breach_name)}
                            breachDomain={item.breach_domain}
                            size={44}
                            borderRadius={12}
                            imageStyle={styles.logo}
                          />
                        </View>
                        {notificationKey ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${notificationsEnabled ? "Turn off" : "Turn on"} alerts for ${normalizeWatchName(item.breach_name)}`}
                            disabled={Boolean(syncingNotificationKey)}
                            hitSlop={8}
                            onPress={() => void handleToggleNotification(notificationKey, normalizeWatchName(item.breach_name))}
                            style={({ pressed }) => [
                              styles.bellButton,
                              notificationsEnabled && styles.bellButtonActive,
                              (pressed || buttonBusy) && styles.bellButtonPressed,
                              syncingNotificationKey && styles.bellButtonDisabled,
                            ]}
                          >
                            {notificationsEnabled ? (
                              <AppIcon name="notifications" size={18} color={colors.secondary} />
                            ) : (
                              <AppIcon name="bell" size={17} color={colors.textMuted} />
                            )}
                          </Pressable>
                        ) : (
                          <View style={[styles.bellButton, styles.bellButtonDisabled]}>
                            <AppIcon name="bell" size={17} color={colors.textMuted} />
                          </View>
                        )}
                      </View>
                      <Text style={styles.cardTitle} numberOfLines={3}>
                        {normalizeWatchName(item.breach_name)}
                      </Text>
                      {foundDate ? <Text style={styles.cardMeta}>{foundDate}</Text> : null}
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Check</Text>
          <View style={styles.discoverySectionBody}>
            {!watchedReady ? <View style={styles.discoveryPlaceholder} /> : null}
            {watchedReady ? (
              <Pressable
                style={styles.gmailThinCard}
                onPress={() => {
                  void emitAppEvent("data_breach_check_opened", { properties: { source: "watched_claims" } });
                  navigation.navigate("DataBreachCheck");
                }}
              >
                <View style={styles.gmailThinTextWrap}>
                  <Text style={styles.gmailThinTitle}>Check data breaches</Text>
                </View>
                <View style={styles.gmailThinButton}>
                  <Text style={styles.gmailThinButtonText}>Check</Text>
                </View>
              </Pressable>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  container: {
    paddingTop: 16,
    paddingBottom: 40,
  },
  section: {
    marginBottom: 28,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "900" as const,
    color: colors.primary,
    marginBottom: 10,
  },
  sectionBodyRail: {
    minHeight: 148,
  },
  gmailThinCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.12)",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    gap: 12,
  },
  gmailThinTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  gmailThinTitle: {
    fontSize: 14,
    fontWeight: "900" as const,
    color: colors.primary,
  },
  gmailThinBody: {
    marginTop: 3,
    fontSize: 12,
    lineHeight: 16,
    color: colors.textMuted,
  },
  gmailThinButton: {
    borderRadius: 999,
    backgroundColor: "#ECF4F0",
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  gmailThinButtonText: {
    fontSize: 12,
    fontWeight: "900" as const,
    color: colors.primary,
  },
  emptyCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 14,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  futureRail: {
    paddingRight: 8,
    gap: 10,
  },
  futureCard: {
    width: 210,
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 16,
  },
  futureTopRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    marginBottom: 12,
  },
  logoWrap: {
    width: 52,
    height: 52,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  logo: {
    width: 38,
    height: 38,
    borderRadius: 8,
    resizeMode: "contain" as const,
  },
  logoFallback: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "rgba(21,63,51,0.22)",
  },
  cardMain: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  cardMeta: {
    marginTop: 6,
    fontSize: 12,
    color: colors.textMuted,
  },
  watchRail: {
    paddingRight: 8,
    gap: 12,
  },
  watchSquareCard: {
    width: 132,
    minHeight: 136,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.10)",
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  watchCardTopRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    marginBottom: 12,
  },
  watchSquareLogo: {
    width: 34,
    height: 34,
  },
  watchBellBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#ECF4F0",
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  watchSquareTitle: {
    fontSize: 15,
    lineHeight: 19,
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
  bellButton: {
    width: 28,
    height: 28,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  bellButtonActive: {
    opacity: 1,
  },
  bellButtonPressed: {
    opacity: 0.6,
  },
  bellButtonDisabled: {
    opacity: 0.45,
  },
  railPlaceholder: {
    minHeight: 136,
    borderRadius: 22,
    backgroundColor: "#F3F5F2",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.08)",
  },
  discoverySectionBody: {
    minHeight: 84,
  },
  discoveryPlaceholder: {
    minHeight: 72,
    borderRadius: 18,
    backgroundColor: "#F3F5F2",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.08)",
  },
  discoveryEmailAddRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 10,
    marginBottom: 12,
  },
  discoveryEmailInput: {
    flex: 1,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(21,63,51,0.12)",
    paddingVertical: 8,
    fontSize: 14,
    color: colors.primary,
  },
  discoveryEmailLimitNote: {
    fontSize: 12,
    fontWeight: "800" as const,
    color: colors.textMuted,
    textTransform: "uppercase" as const,
  },
  discoveryEmailAddButton: {
    width: 28,
    height: 28,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  discoveryEmailsList: {
    gap: 8,
    paddingHorizontal: 2,
  },
  discoveryEmailRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
  },
  discoveryEmailLine: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted,
  },
  discoveryEmailDeleteButton: {
    width: 28,
    height: 28,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  discoveryEmailsEmpty: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted,
  },
};
