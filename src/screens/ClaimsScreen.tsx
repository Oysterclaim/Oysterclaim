import { useCallback, useMemo, useState } from "react";
import { Alert, InteractionManager, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppIcon } from "../components/AppIcon";
import { AppBottomNav, APP_BOTTOM_NAV_SPACE } from "../components/AppBottomNav";
import { BrandLogo } from "../components/BrandLogo";
import { SupportOysterHeaderAction } from "../components/SupportOysterHeaderAction";
import { claimMatchesOnboardingBrand } from "../data/onboardingQuizBrands";
import { useClaimCatalog } from "../lib/claimCatalog";
import { hydrateDiscoveryClaimsByIds } from "../lib/discoveryClaims";
import { recordDiscoveryFeedback } from "../lib/discoveryFeedback";
import { emitAppEvent } from "../lib/appEvents";
import {
  dedupeClaimsById,
  filterClaimsForDiscoveryCatalog,
  formatClaimTitleForDisplay,
  formatClaimUpTo,
  hasRunnableClaimForm,
  isClaimCatalogClosed,
  matchesClaimCountry,
  shouldShowClaimForProfileLocation,
  sortClaimsByBrandPriority,
} from "../lib/claims";
import { filterClaimsForInlineWebFiling } from "../lib/webClaimFilingSupport";
import type { RootStackParamList } from "../navigation/types";
import { useQueue } from "../state/QueueContext";
import { hideYourClaimId, readHiddenYourClaimIds } from "../storage/claimsUi";
import { readOnboardingBrandSelections } from "../storage/onboarding";
import { readProfile } from "../storage/profile";
import { readUserClaimCandidates, setUserClaimCandidateHiddenInYourClaims } from "../storage/userClaimCandidates";
import { colors } from "../theme";
import type { ClaimCard, UserClaimCandidate } from "../types";

type Props = NativeStackScreenProps<RootStackParamList, "Claims">;

const CLAIM_LOGO_WRAP_SIZE = 52;
const CLAIM_LOGO_SIZE = 38;
const CLAIM_CARD_RADIUS = 22;
const CLAIM_CARD_PADDING = 16;
const CLAIM_CARD_MIN_HEIGHT = 124;
const CLAIM_HEADER_GAP = 10;
const CLAIM_FOOTER_MIN_HEIGHT = 42;

const claimsScreenCache: {
  loaded: boolean;
  profileCountry: string;
  brandSelections: string[];
  profileRegion: string;
  profileCity: string;
  hiddenClaimIds: string[];
  candidateClaims: ClaimCard[];
  candidateRecords: UserClaimCandidate[];
  hydratedQueueClaims: ClaimCard[];
} = {
  loaded: false,
  profileCountry: "US",
  brandSelections: [],
  profileRegion: "",
  profileCity: "",
  hiddenClaimIds: [],
  candidateClaims: [],
  candidateRecords: [],
  hydratedQueueClaims: [],
};

export function ClaimsScreen({ navigation }: Props) {
  const { claims: claimCatalog } = useClaimCatalog();
  const queue = useQueue();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const roomy = width > 430;
  const horizontalPad = compact ? 14 : roomy ? 24 : 18;
  const [brandSelections, setBrandSelections] = useState<string[]>(claimsScreenCache.brandSelections);
  const [profileCountry, setProfileCountry] = useState(claimsScreenCache.profileCountry);
  const [profileRegion, setProfileRegion] = useState(claimsScreenCache.profileRegion);
  const [profileCity, setProfileCity] = useState(claimsScreenCache.profileCity);
  const [hiddenClaimIds, setHiddenClaimIds] = useState<string[]>(claimsScreenCache.hiddenClaimIds);
  const [candidateClaims, setCandidateClaims] = useState<ClaimCard[]>(claimsScreenCache.candidateClaims);
  const [candidateRecords, setCandidateRecords] = useState<UserClaimCandidate[]>(claimsScreenCache.candidateRecords);
  const [hydratedQueueClaims, setHydratedQueueClaims] = useState<ClaimCard[]>(claimsScreenCache.hydratedQueueClaims);
  const [removingClaimId, setRemovingClaimId] = useState<string | null>(null);
  const [hasLoadedScreenData, setHasLoadedScreenData] = useState(claimsScreenCache.loaded);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const task = InteractionManager.runAfterInteractions(() => {
        void Promise.all([
          readOnboardingBrandSelections(),
          readProfile(),
          readHiddenYourClaimIds(),
          readUserClaimCandidates(),
        ])
          .then(async ([values, profile, hiddenIds, candidates]) => {
            if (!active) return;
            setCandidateRecords(candidates);
            const hydratedQueuedClaims = await hydrateDiscoveryClaimsByIds(queue.ids);
            if (!active) return;
            const hydratedCandidateClaims = await hydrateDiscoveryClaimsByIds(
              candidates
                .filter(
                  (candidate) =>
                    candidate.confidence_tier === "confirmed" ||
                    candidate.confidence_tier === "likely" ||
                    candidate.confidence_tier === "watchlist",
                )
                .filter((candidate) => !candidate.is_hidden_in_your_claims)
                .map((candidate) => candidate.claim_id),
            );
            if (!active) return;
            setBrandSelections(values);
            setProfileCountry(String(profile.country || "US").trim().toUpperCase() === "CA" ? "CA" : "US");
            setProfileRegion(String(profile.region || "").trim());
            setProfileCity(String(profile.city || "").trim());
            setHiddenClaimIds(hiddenIds);
            setHydratedQueueClaims(hydratedQueuedClaims);
            setCandidateClaims(hydratedCandidateClaims);
            claimsScreenCache.loaded = true;
            claimsScreenCache.profileCountry = String(profile.country || "US").trim().toUpperCase() === "CA" ? "CA" : "US";
            claimsScreenCache.brandSelections = values;
            claimsScreenCache.profileRegion = String(profile.region || "").trim();
            claimsScreenCache.profileCity = String(profile.city || "").trim();
            claimsScreenCache.hiddenClaimIds = hiddenIds;
            claimsScreenCache.candidateClaims = hydratedCandidateClaims;
            claimsScreenCache.candidateRecords = candidates;
            claimsScreenCache.hydratedQueueClaims = hydratedQueuedClaims;
            setHasLoadedScreenData(true);
          })
          .catch(() => {
            if (!active) return;
            setBrandSelections([]);
            setProfileCountry("US");
            setProfileRegion("");
            setProfileCity("");
            setHiddenClaimIds([]);
            setHydratedQueueClaims([]);
            setCandidateClaims([]);
            setCandidateRecords([]);
            claimsScreenCache.loaded = true;
            claimsScreenCache.profileCountry = "US";
            claimsScreenCache.brandSelections = [];
            claimsScreenCache.profileRegion = "";
            claimsScreenCache.profileCity = "";
            claimsScreenCache.hiddenClaimIds = [];
            claimsScreenCache.candidateClaims = [];
            claimsScreenCache.candidateRecords = [];
            claimsScreenCache.hydratedQueueClaims = [];
            setHasLoadedScreenData(true);
          });
      });
      return () => {
        active = false;
        task.cancel();
      };
    }, [queue.ids]),
  );

  const openClaims = useMemo(() => {
    const claims = filterClaimsForDiscoveryCatalog(claimCatalog).filter((claim) =>
      matchesClaimCountry(claim, profileCountry) &&
      shouldShowClaimForProfileLocation(claim, profileRegion, profileCity),
    );
    return filterClaimsForInlineWebFiling(sortClaimsByBrandPriority(claims));
  }, [claimCatalog, profileCity, profileCountry, profileRegion]);

  const claimById = useMemo(() => {
    const out = new Map<string, ClaimCard>();
    for (const claim of openClaims) out.set(claim.claim_id, claim);
    for (const claim of hydratedQueueClaims) out.set(claim.claim_id, claim);
    return out;
  }, [hydratedQueueClaims, openClaims]);

  const queueClaims = useMemo(() => {
    const out: ClaimCard[] = [];
    for (const id of queue.ids) {
      const status = queue.statusById[id] ?? "queued";
      if (status !== "queued") continue;
      const claim = claimById.get(id);
      if (claim) out.push(claim);
    }
    return dedupeClaimsById(filterClaimsForInlineWebFiling(out));
  }, [claimById, queue.ids, queue.statusById]);

  const quizClaims = useMemo(() => {
    if (brandSelections.length === 0) return [] as ClaimCard[];
    return openClaims.filter((claim) => brandSelections.some((key) => claimMatchesOnboardingBrand(claim, key)));
  }, [brandSelections, openClaims]);

  const existingClaimIds = useMemo(() => new Set(queue.ids), [queue.ids]);
  const candidateById = useMemo(() => {
    const out = new Map<string, UserClaimCandidate>();
    for (const candidate of candidateRecords) out.set(candidate.claim_id, candidate);
    return out;
  }, [candidateRecords]);

  const formReadyClaims = useMemo(
    () => dedupeClaimsById(sortClaimsByBrandPriority(queueClaims.filter((claim) => hasRunnableClaimForm(claim)))),
    [queueClaims],
  );

  const trackedClaims = useMemo(
    () => dedupeClaimsById(sortClaimsByBrandPriority(queueClaims.filter((claim) => !hasRunnableClaimForm(claim)))),
    [queueClaims],
  );

  const suggestedClaims = useMemo(() => {
    const hidden = new Set(hiddenClaimIds);
    const out = new Map<string, ClaimCard>();
    for (const claim of quizClaims) {
      if (hidden.has(claim.claim_id)) continue;
      if (existingClaimIds.has(claim.claim_id)) continue;
      out.set(claim.claim_id, claim);
    }
    return dedupeClaimsById(sortClaimsByBrandPriority(Array.from(out.values())));
  }, [existingClaimIds, hiddenClaimIds, quizClaims]);

  const mappedCandidateClaims = useMemo(() => {
    if (candidateClaims.length === 0) return [] as ClaimCard[];
    const hidden = new Set(hiddenClaimIds);
    const out = new Map<string, ClaimCard>();
    for (const claim of candidateClaims) {
      if (isClaimCatalogClosed(claim)) continue;
      if (!matchesClaimCountry(claim, profileCountry)) continue;
      if (!shouldShowClaimForProfileLocation(claim, profileRegion, profileCity)) continue;
      if (hidden.has(claim.claim_id)) continue;
      if (existingClaimIds.has(claim.claim_id)) continue;
      out.set(claim.claim_id, claim);
    }
    return dedupeClaimsById(filterClaimsForInlineWebFiling(sortClaimsByBrandPriority(Array.from(out.values()))));
  }, [candidateClaims, existingClaimIds, hiddenClaimIds, profileCity, profileCountry, profileRegion]);

  const suggestedFormClaims = useMemo(
    () => dedupeClaimsById(sortClaimsByBrandPriority(suggestedClaims.filter((claim) => hasRunnableClaimForm(claim)))),
    [suggestedClaims],
  );

  const suggestedTrackedClaims = useMemo(
    () => dedupeClaimsById(sortClaimsByBrandPriority(suggestedClaims.filter((claim) => !hasRunnableClaimForm(claim)))),
    [suggestedClaims],
  );

  const yourClaims = useMemo(
    () => dedupeClaimsById(sortClaimsByBrandPriority([...formReadyClaims, ...mappedCandidateClaims, ...suggestedFormClaims])),
    [formReadyClaims, mappedCandidateClaims, suggestedFormClaims],
  );

  const allTrackedClaims = useMemo(
    () => dedupeClaimsById(filterClaimsForInlineWebFiling(sortClaimsByBrandPriority([...trackedClaims, ...suggestedTrackedClaims]))),
    [suggestedTrackedClaims, trackedClaims],
  );

  const totalUpTo = useMemo(
    () =>
      [...formReadyClaims, ...trackedClaims, ...mappedCandidateClaims, ...suggestedFormClaims, ...suggestedTrackedClaims].reduce(
        (sum, claim) => sum + (typeof claim.payout_up_to === "number" ? claim.payout_up_to : 0),
        0,
      ),
    [formReadyClaims, mappedCandidateClaims, suggestedFormClaims, suggestedTrackedClaims, trackedClaims],
  );
  const hasUpToValue = totalUpTo > 0;
  const summaryValue = hasUpToValue ? `Up to $${totalUpTo.toLocaleString()}` : "$0.00";
  const isInitialHydrating =
    !queue.ready ||
    (!hasLoadedScreenData &&
      brandSelections.length === 0 &&
      hiddenClaimIds.length === 0 &&
      candidateClaims.length === 0 &&
      candidateRecords.length === 0 &&
      hydratedQueueClaims.length === 0);
  const openClaimNow = useCallback(
    (claim: ClaimCard) => {
      void emitAppEvent("claim_cta_opened", {
        properties: {
          claim_id: claim.claim_id,
          source: "claims_screen",
          mode_default: claim.mode_default,
        },
      });
      if (claim.mode_default === "track_only" && !hasRunnableClaimForm(claim)) {
        navigation.navigate("ClaimDetails", { claim });
        return;
      }
      navigation.navigate("WebViewRunner", { claimId: claim.claim_id, claim });
    },
    [navigation],
  );

  const hideClaimFromYourClaims = useCallback(
    async (
      claim: ClaimCard,
      actionType: "removed_from_your_claims" | "marked_not_relevant" | "marked_already_filed",
    ) => {
      const claimId = String(claim.claim_id || "").trim();
      if (!claimId || removingClaimId) return;
      setRemovingClaimId(claimId);
      const candidate = candidateById.get(claim.claim_id);
      setHiddenClaimIds((prev) => (prev.includes(claim.claim_id) ? prev : [...prev, claim.claim_id]));
      setCandidateClaims((prev) => prev.filter((item) => item.claim_id !== claim.claim_id));
      try {
        await Promise.all([
          hideYourClaimId(claim.claim_id),
          setUserClaimCandidateHiddenInYourClaims(claim.claim_id, true),
        ]);
        void recordDiscoveryFeedback({
          claimId: claim.claim_id,
          actionType,
          candidateSourceType: candidate?.source_type,
          candidateReasonCode: candidate?.reason_code,
          actionContext: {
            surface: "your_claims",
            confidenceTier: candidate?.confidence_tier ?? null,
            evidenceTier: candidate?.evidence_tier ?? null,
          },
        });
        void emitAppEvent("claim_removed_from_queue", {
          properties: {
            claim_id: claim.claim_id,
            action_type: actionType,
            source: "your_claims",
          },
        });
        await queue.remove(claim.claim_id);
      } finally {
        setRemovingClaimId((current) => (current === claimId ? null : current));
      }
    },
    [candidateById, queue, removingClaimId],
  );

  const removeFromYourClaims = useCallback(
    (claim: ClaimCard) => {
      const candidate = candidateById.get(claim.claim_id);
      const isDiscoveryCandidate =
        candidate?.source_type === "hibp_mapped" ||
        candidate?.source_type === "courtlistener_inferred" ||
        candidate?.source_type === "gmail_notice";

      if (!isDiscoveryCandidate) {
        void hideClaimFromYourClaims(claim, "removed_from_your_claims");
        return;
      }

      Alert.alert(
        "Remove this claim?",
        "Tell Oyster why so discovery gets smarter for you.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Hide for now",
            onPress: () => {
              void hideClaimFromYourClaims(claim, "removed_from_your_claims");
            },
          },
          {
            text: "Not relevant",
            onPress: () => {
              void hideClaimFromYourClaims(claim, "marked_not_relevant");
            },
          },
          {
            text: "Already filed",
            onPress: () => {
              void hideClaimFromYourClaims(claim, "marked_already_filed");
            },
          },
        ],
      );
    },
    [candidateById, hideClaimFromYourClaims],
  );

  const renderYourClaimCard = useCallback(
    (claim: ClaimCard) => {
      return (
        <View key={`your:${claim.claim_id}`} style={styles.claimCard}>
          <View style={styles.claimHeader}>
            <View style={styles.claimLogoWrap}>
              <BrandLogo brand={claim.brand} size={CLAIM_LOGO_SIZE} borderRadius={10} imageStyle={styles.claimLogo} />
            </View>
            <View style={styles.claimMain}>
              <Text style={styles.claimTitle}>{formatClaimTitleForDisplay(claim, profileCountry)}</Text>
              <Text style={styles.claimAmount}>{formatClaimUpTo(claim.payout_up_to)}</Text>
            </View>
            <View style={styles.claimHeaderRight}>
              <Pressable
                style={[styles.deleteButton, removingClaimId === claim.claim_id ? { opacity: 0.65 } : null]}
                onPress={() => removeFromYourClaims(claim)}
                disabled={Boolean(removingClaimId)}
              >
                <AppIcon name="trash-2" size={14} color={colors.textMuted} />
              </Pressable>
            </View>
          </View>
          <View style={styles.actionsRow}>
            <Pressable style={styles.detailsButton} onPress={() => navigation.navigate("ClaimDetails", { claim })}>
              <Text style={styles.detailsButtonText}>Details</Text>
            </Pressable>
            <Pressable style={styles.openNowButton} onPress={() => openClaimNow(claim)}>
              <Text style={styles.openNowButtonText}>
                {claim.mode_default === "track_only" && !hasRunnableClaimForm(claim)
                  ? "Track updates"
                  : "Open form"}
              </Text>
            </Pressable>
          </View>
        </View>
      );
    },
    [navigation, openClaimNow, profileCountry, removeFromYourClaims],
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={[styles.header, { paddingHorizontal: horizontalPad }]}>
        <Text style={styles.logoText}>oyster</Text>
        <SupportOysterHeaderAction />
      </View>

      <ScrollView contentContainerStyle={[styles.listContent, { paddingHorizontal: horizontalPad }]}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Claim</Text>
          <Text style={styles.summaryValue}>{summaryValue}</Text>
        </View>

        {isInitialHydrating ? (
          <View style={styles.loadingCard}>
            <Text style={styles.loadingTitle}>Loading claims...</Text>
            <Text style={styles.loadingBody}>Pulling in your saved claims and matches.</Text>
          </View>
        ) : (
          <>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Claims</Text>
              {yourClaims.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>No claims found yet</Text>
                </View>
              ) : (
                yourClaims.map((claim) => renderYourClaimCard(claim))
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Tracked claims</Text>
              {allTrackedClaims.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>No tracked claims</Text>
                </View>
              ) : (
                allTrackedClaims.map((claim) => renderYourClaimCard(claim))
              )}
            </View>

            <Pressable style={styles.browseLink} onPress={() => navigation.navigate("BrowseClaims")}>
              <Text style={styles.browseLinkText}>Browse more claims</Text>
              <AppIcon name="arrow-up-right" size={16} color={colors.primary} />
            </Pressable>
          </>
        )}

      </ScrollView>

      <AppBottomNav activeRoute="Claims" navigation={navigation} />
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingVertical: 12,
    backgroundColor: colors.bg,
    position: "relative" as const,
    minHeight: 44,
  },
  logoText: { fontSize: 28, fontFamily: "FF Fago", color: colors.secondary, fontWeight: "900" as const },
  listContent: {
    paddingTop: 16,
    paddingBottom: APP_BOTTOM_NAV_SPACE,
  },
  summaryCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.14)",
    borderRadius: 24,
    padding: 18,
    minHeight: 146,
    marginBottom: 16,
    position: "relative" as const,
    justifyContent: "center" as const,
    alignItems: "center" as const,
    shadowColor: "#0C1C16",
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  summaryLabel: {
    position: "absolute" as const,
    top: 18,
    left: 18,
    fontSize: 12,
    fontWeight: "800" as const,
    color: colors.textMuted,
    textTransform: "uppercase" as const,
  },
  summaryValue: {
    marginTop: 0,
    fontSize: 38,
    lineHeight: 42,
    fontWeight: "900" as const,
    color: colors.primary,
    textAlign: "center" as const,
  },
  section: { marginBottom: 14 },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "900" as const,
    color: colors.primary,
    marginBottom: 10,
  },
  claimCard: {
    backgroundColor: "#fff",
    borderRadius: CLAIM_CARD_RADIUS,
    padding: CLAIM_CARD_PADDING,
    minHeight: CLAIM_CARD_MIN_HEIGHT,
    marginBottom: 10,
  },
  claimHeader: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: CLAIM_HEADER_GAP,
  },
  claimLogoWrap: {
    width: CLAIM_LOGO_WRAP_SIZE,
    height: CLAIM_LOGO_WRAP_SIZE,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  claimLogo: {
    width: CLAIM_LOGO_SIZE,
    height: CLAIM_LOGO_SIZE,
    resizeMode: "contain" as const,
    borderRadius: 8,
  },
  claimLogoFallback: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "rgba(21,63,51,0.22)",
  },
  claimMain: { flex: 1 },
  claimHeaderRight: {
    alignItems: "flex-end" as const,
    gap: 8,
  },
  claimTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  claimAmount: {
    marginTop: 6,
    fontSize: 12,
    color: colors.textMuted,
  },
  deleteButton: {
    paddingHorizontal: 2,
    paddingVertical: 2,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  claimMeta: {
    fontSize: 12,
    color: colors.textMuted,
  },
  claimMetaPill: {
    alignSelf: "flex-start" as const,
    borderRadius: 999,
    backgroundColor: "#F6F7F6",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.10)",
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  actionsRow: {
    marginTop: 10,
    minHeight: CLAIM_FOOTER_MIN_HEIGHT,
    flexDirection: "row" as const,
    gap: 8,
  },
  detailsButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center" as const,
    backgroundColor: "#F2F5F1",
  },
  detailsButtonText: {
    fontSize: 13,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  openNowButton: {
    flex: 1.25,
    borderRadius: 12,
    backgroundColor: colors.primary,
    paddingVertical: 11,
    alignItems: "center" as const,
  },
  openNowButtonText: {
    fontSize: 14,
    fontWeight: "900" as const,
    color: "#fff",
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
  emptyBody: {
    marginTop: 6,
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 18,
  },
  emptyCtaButton: {
    marginTop: 12,
    alignSelf: "flex-start" as const,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.primary,
  },
  emptyCtaButtonText: {
    fontSize: 13,
    fontWeight: "900" as const,
    color: "#fff",
  },
  browseLink: {
    marginTop: 8,
    marginBottom: 4,
    alignSelf: "flex-start" as const,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.14)",
    backgroundColor: "#FFFFFF",
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 8,
  },
  browseLinkText: {
    fontSize: 14,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  loadingCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
  },
  loadingTitle: {
    fontSize: 15,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  loadingBody: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted,
  },
};
