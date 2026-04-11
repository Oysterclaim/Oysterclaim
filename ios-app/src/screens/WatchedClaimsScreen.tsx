import { useCallback, useRef, useState } from "react";
import { Alert, Image, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AppIcon } from "../components/AppIcon";
import { getBrandLogoForWatchDisplay, getClaimBrandLogo } from "../data/claimBrandLogos";
import { ONBOARDING_QUIZ_BRAND_ALIASES } from "../data/onboardingQuizBrands";
import { addDiscoveryEmail, listDiscoveryEmails, removeDiscoveryEmail, type DiscoveryEmailRecord } from "../lib/discoveryEmails";
import { triggerEmailDiscoveryScan } from "../lib/emailDiscovery";
import { syncOnboardingBrandPreferences, upsertCurrentPushSubscription } from "../lib/newSettlementNotifications";
import {
  curateWatchItems,
  formatWatchDiscoveryDate,
  getDomainLogoUri,
  normalizeWatchName,
} from "../lib/watchPresentation";
import { listUserWatchItemsForEmail } from "../lib/watchItems";
import type { RootStackParamList } from "../navigation/types";
import { readOnboardingBrandSelections, readOnboardingWatchItems, setOnboardingBrandSelections } from "../storage/onboarding";
import { readProfile } from "../storage/profile";
import { colors } from "../theme";
import type { UserWatchItem } from "../types";

type Props = NativeStackScreenProps<RootStackParamList, "WatchedClaims">;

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
    case "permissions_denied":
      return `You're following ${label}. Notifications are off on this device.`;
    case "web_platform":
      return `You're following ${label}.`;
    case "simulator":
      return `You're following ${label}.`;
    case "missing_project_id":
    case "token_unavailable":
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
  const [watchItems, setWatchItems] = useState<UserWatchItem[]>([]);
  const [discoveryEmails, setDiscoveryEmails] = useState<DiscoveryEmailRecord[]>([]);
  const [hiddenProfileDiscoveryEmails, setHiddenProfileDiscoveryEmails] = useState<string[]>([]);
  const [discoveryEmailInput, setDiscoveryEmailInput] = useState("");
  const [addingDiscoveryEmail, setAddingDiscoveryEmail] = useState(false);
  const [removingDiscoveryEmail, setRemovingDiscoveryEmail] = useState<string | null>(null);
  const [notificationPreferenceKeys, setNotificationPreferenceKeys] = useState<string[]>([]);
  const [syncingNotificationKey, setSyncingNotificationKey] = useState<string | null>(null);
  const atDiscoveryEmailLimit = discoveryEmails.length >= 3;
  const showDiscoveryEmailTrash = discoveryEmails.length === 3;
  const lastHibpRefreshAtRef = useRef(0);
  const hibpRefreshingRef = useRef(false);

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
    setWatchItems(curated);
    setDiscoveryEmails([...profileDiscoveryEmail, ...activeDiscoveryEmails]);
    setNotificationPreferenceKeys(nextNotificationPreferenceKeys);
  }, [hiddenProfileDiscoveryEmails]);

  useFocusEffect(
    useCallback(() => {
      const activeRef = { current: true };
      void (async () => {
        const now = Date.now();
        const minIntervalMs = 120_000;
        if (
          now - lastHibpRefreshAtRef.current >= minIntervalMs &&
          !hibpRefreshingRef.current &&
          activeRef.current
        ) {
          hibpRefreshingRef.current = true;
          try {
            const [profile, discoveryList] = await Promise.all([
              readProfile().catch(() => null),
              listDiscoveryEmails().catch(() => []),
            ]);
            if (!activeRef.current) return;
            const profileEmail = String(profile?.email ?? "").trim().toLowerCase();
            const activeList = discoveryList.filter((item) => item.status === "active");
            const emails = Array.from(
              new Set(
                [profileEmail, ...activeList.map((item) => item.email_normalized)]
                  .map((e) => e.trim().toLowerCase())
                  .filter(Boolean),
              ),
            );
            for (const email of emails) {
              if (!activeRef.current) break;
              await triggerEmailDiscoveryScan({ email, trigger: "manual" }).catch(() => null);
            }
            lastHibpRefreshAtRef.current = Date.now();
          } finally {
            hibpRefreshingRef.current = false;
          }
        }
        if (activeRef.current) await loadScreenData(activeRef);
      })();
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
        setDiscoveryEmails((prev) => prev.filter((existing) => existing.email_normalized !== email));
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

        Alert.alert("Alerts on", buildNotificationEnableMessage(label, pushResult));
      } catch (err) {
        setNotificationPreferenceKeys(notificationPreferenceKeys);
        void setOnboardingBrandSelections(notificationPreferenceKeys).catch(() => {});
        Alert.alert("Couldn't update alerts", err instanceof Error ? err.message : String(err));
      } finally {
        setSyncingNotificationKey(null);
      }
    },
    [notificationPreferenceKeys, syncingNotificationKey],
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={[styles.header, { paddingHorizontal: horizontalPad }]}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backButtonText}>{"<"}</Text>
        </Pressable>
        <Text style={styles.logoText}>oyster</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={[styles.container, { paddingHorizontal: horizontalPad }]}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Future settlements</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.futureRail}
          >
            {FEATURED_FUTURE_ITEMS.map((item) => {
              const logo = getClaimBrandLogo(item.brand);
              const notificationsEnabled = notificationPreferenceKeys.includes(item.notificationKey);
              const buttonBusy = syncingNotificationKey === item.notificationKey;
              return (
                <View key={item.id} style={styles.futureCard}>
                  <View style={styles.futureTopRow}>
                    <View style={styles.logoWrap}>
                      {logo ? <Image source={logo} style={styles.logo} /> : <View style={styles.logoFallback} />}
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
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Watched claims</Text>
          {watchItems.length === 0 ? (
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
                const logoSource = getBrandLogoForWatchDisplay(
                  normalizeWatchName(item.breach_name),
                  item.breach_domain,
                );
                const foundDate = formatWatchDiscoveryDate(item);
                const notificationKey = inferWatchNotificationKey(item);
                const notificationsEnabled = notificationKey ? notificationPreferenceKeys.includes(notificationKey) : false;
                const buttonBusy = notificationKey ? syncingNotificationKey === notificationKey : false;
                return (
                  <View key={`watch:${item.id}`} style={styles.futureCard}>
                    <View style={styles.futureTopRow}>
                      <View style={styles.logoWrap}>
                        <Image source={logoSource} style={styles.logo} />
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

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Discovery emails</Text>
          <View style={styles.discoveryEmailAddRow}>
            <TextInput
              value={discoveryEmailInput}
              onChangeText={setDiscoveryEmailInput}
              placeholder="Add discovery email"
              placeholderTextColor="rgba(21,63,51,0.42)"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              style={styles.discoveryEmailInput}
            />
            {discoveryEmails.length === 3 ? <Text style={styles.discoveryEmailLimitNote}>max 3</Text> : null}
            <Pressable
              onPress={() => {
                if (atDiscoveryEmailLimit) {
                  Alert.alert("Max emails reached", "You can only add up to 3 discovery emails.");
                  return;
                }
                void handleAddDiscoveryEmail();
              }}
              disabled={addingDiscoveryEmail}
              style={({ pressed }) => [
                styles.discoveryEmailAddButton,
                { opacity: pressed || addingDiscoveryEmail || atDiscoveryEmailLimit ? 0.7 : 1 },
              ]}
            >
              <AppIcon name={atDiscoveryEmailLimit ? "minus" : "plus"} size={16} color={colors.primary} />
            </Pressable>
          </View>
          {discoveryEmails.length === 0 ? (
            <Text style={styles.discoveryEmailsEmpty}>No added emails yet.</Text>
          ) : (
            <View style={styles.discoveryEmailsList}>
              {discoveryEmails.map((item) => (
                <View key={`email:${item.id}`} style={styles.discoveryEmailRow}>
                  <Text style={styles.discoveryEmailLine}>
                    {item.email_normalized}
                    {item.is_primary ? "  primary" : ""}
                  </Text>
                  {showDiscoveryEmailTrash ? (
                    <Pressable
                      onPress={() => handleRemoveDiscoveryEmail(item)}
                      disabled={Boolean(removingDiscoveryEmail)}
                      style={({ pressed }) => [styles.discoveryEmailDeleteButton, { opacity: pressed || removingDiscoveryEmail ? 0.65 : 1 }]}
                    >
                      <AppIcon name="trash-2" size={14} color={colors.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingVertical: 12,
    backgroundColor: colors.bg,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
  },
  backButton: {
    width: 32,
    height: 32,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  backButtonText: {
    fontSize: 18,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  headerSpacer: {
    width: 32,
  },
  logoText: { fontSize: 28, fontFamily: "FF Fago", color: colors.secondary, fontWeight: "900" as const },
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
