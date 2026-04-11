import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Image, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppIcon } from "../components/AppIcon";
import { AppBottomNav, APP_BOTTOM_NAV_SPACE } from "../components/AppBottomNav";
import { BrandLogo } from "../components/BrandLogo";
import { ConnectGmailModal } from "../components/ConnectGmailModal";
import { useGmailConnected } from "../hooks/useGmailConnected";
import { useClaimCatalog } from "../lib/claimCatalog";
import { hydrateDiscoveryClaimsByIds } from "../lib/discoveryClaims";
import { emitAppEvent } from "../lib/appEvents";
import {
  claimMatchesSearchQuery,
  dedupeClaimsById,
  filterClaimsForDiscoveryCatalog,
  formatClaimTitleForDisplay,
  formatClaimUpTo,
  hasRunnableClaimForm,
  matchesClaimCountry,
  shouldShowClaimForProfileLocation,
  sortClaimsByBrandPriority,
} from "../lib/claims";
import { filterClaimsForInlineWebFiling } from "../lib/webClaimFilingSupport";
import type { RootStackParamList } from "../navigation/types";
import { useQueue } from "../state/QueueContext";
import { readProfile } from "../storage/profile";
import { colors } from "../theme";
import type { ClaimCard } from "../types";

type Props = NativeStackScreenProps<RootStackParamList, "BrowseClaims">;

type BrowseSection = {
  key: string;
  title: string;
  claims: ClaimCard[];
  trackOnly?: boolean;
};

const browseClaimsScreenCache: {
  loaded: boolean;
  profileCountry: string;
  profileRegion: string;
  profileCity: string;
} = {
  loaded: false,
  profileCountry: "US",
  profileRegion: "",
  profileCity: "",
};

function getBrowseCategory(claim: ClaimCard): string {
  const brand = claim.brand.toLowerCase();
  const title = claim.title.toLowerCase();

  if (
    brand.includes("canadian armed forces") ||
    title.includes("federal indian hospitals") ||
    title.includes("deaf schools") ||
    title.includes("nadon")
  ) {
    return "institutions";
  }

  if (
    brand.includes("amazon") ||
    brand.includes("apple") ||
    brand.includes("google") ||
    brand.includes("facebook") ||
    brand.includes("robinhood") ||
    brand.includes("new york times") ||
    brand.includes("doordash") ||
    brand.includes("siriusxm") ||
    brand.includes("tinder") ||
    brand.includes("los angeles times") ||
    brand.includes("target") ||
    brand.includes("grubhub")
  ) {
    return "big-brands";
  }

  if (
    brand.includes("toyota") ||
    brand.includes("ford") ||
    brand.includes("hyundai") ||
    brand.includes("kia") ||
    title.includes("vehicle") ||
    title.includes("transmission") ||
    title.includes("airbag")
  ) {
    return "auto";
  }

  if (
    brand.includes("wells fargo") ||
    brand.includes("capital one") ||
    brand.includes("westlake") ||
    brand.includes("pacific life") ||
    brand.includes("visa") ||
    brand.includes("mastercard") ||
    title.includes("securities") ||
    title.includes("billing") ||
    title.includes("credit") ||
    title.includes("insurance") ||
    title.includes("fees")
  ) {
    return "money";
  }

  if (
    brand.includes("kaiser") ||
    brand.includes("aetna") ||
    brand.includes("gryphon healthcare") ||
    brand.includes("pharmerica") ||
    brand.includes("mclaren health care") ||
    brand.includes("legacy health") ||
    brand.includes("northwell health") ||
    title.includes("health") ||
    title.includes("medical") ||
    title.includes("coverage") ||
    title.includes("infertility")
  ) {
    return "health";
  }

  if (
    brand.includes("23andme") ||
    brand.includes("justplay") ||
    brand.includes("ideal image") ||
    title.includes("privacy") ||
    title.includes("tracking") ||
    title.includes("pixel") ||
    title.includes("biometric")
  ) {
    return "privacy";
  }

  if (
    brand.includes("granite") ||
    brand.includes("panda express") ||
    brand.includes("norton") ||
    brand.includes("hopskipdrive") ||
    brand.includes("lockton") ||
    brand.includes("lee enterprises") ||
    brand.includes("capital health") ||
    brand.includes("geisinger") ||
    brand.includes("hackerone") ||
    brand.includes("everest") ||
    brand.includes("cathay bank") ||
    brand.includes("uprise") ||
    title.includes("data breach") ||
    title.includes("data incident")
  ) {
    return "breaches";
  }

  if (
    brand.includes("keurig") ||
    brand.includes("black diamond") ||
    brand.includes("pieps") ||
    brand.includes("balance of nature") ||
    brand.includes("joint juice") ||
    brand.includes("revitalash") ||
    brand.includes("belkin") ||
    brand.includes("michael kors") ||
    brand.includes("dollar general") ||
    brand.includes("hefty") ||
    brand.includes("kittles") ||
    brand.includes("g.skill") ||
    title.includes("supplement") ||
    title.includes("pricing") ||
    title.includes("false advertising") ||
    title.includes("furnishings")
  ) {
    return "shopping";
  }

  if (
    title.includes("wage") ||
    title.includes("worker") ||
    title.includes("driver") ||
    title.includes("restaurant") ||
    title.includes("consumer") ||
    title.includes("title insurance") ||
    title.includes("casino") ||
    title.includes("match access")
  ) {
    return "services";
  }

  return "more";
}

function buildBrowseSections(browseClaims: ClaimCard[], trackedSectionClaims: ClaimCard[]): BrowseSection[] {
  const grouped = new Map<string, ClaimCard[]>();
  for (const claim of browseClaims) {
    const key = getBrowseCategory(claim);
    const existing = grouped.get(key) ?? [];
    existing.push(claim);
    grouped.set(key, existing);
  }

  const sections: BrowseSection[] = [];
  const orderedDefinitions: Array<Pick<BrowseSection, "key" | "title">> = [
    {
      key: "big-brands",
      title: "Big brands",
    },
    {
      key: "money",
      title: "Money & subscriptions",
    },
    {
      key: "auto",
      title: "Auto & travel",
    },
    {
      key: "health",
      title: "Health & insurance",
    },
    {
      key: "privacy",
      title: "Privacy & tracking",
    },
    {
      key: "breaches",
      title: "Data breaches",
    },
    {
      key: "shopping",
      title: "Shopping & products",
    },
    {
      key: "services",
      title: "Services & fees",
    },
    {
      key: "institutions",
      title: "Institutions & redress",
    },
    {
      key: "more",
      title: "More claims",
    },
  ];

  for (const definition of orderedDefinitions) {
    const claims = grouped.get(definition.key) ?? [];
    if (claims.length === 0) continue;
    sections.push({ ...definition, claims });
  }

  if (trackedSectionClaims.length > 0) {
    sections.push({
      key: "tracked",
      title: "Track only",
      claims: trackedSectionClaims,
      trackOnly: true,
    });
  }

  return sections;
}

export function BrowseClaimsScreen({ navigation }: Props) {
  const { claims: claimCatalog } = useClaimCatalog();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const roomy = width > 430;
  const horizontalPad = compact ? 14 : roomy ? 24 : 18;
  const railCardWidth = compact ? 250 : roomy ? 312 : 278;
  const queue = useQueue();
  const { connected: gmailConnected, loading: gmailLoading } = useGmailConnected();
  const [profileCountry, setProfileCountry] = useState(browseClaimsScreenCache.profileCountry);
  const [profileRegion, setProfileRegion] = useState(browseClaimsScreenCache.profileRegion);
  const [profileCity, setProfileCity] = useState(browseClaimsScreenCache.profileCity);
  const [showConnectGmailModal, setShowConnectGmailModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [hasLoadedProfile, setHasLoadedProfile] = useState(browseClaimsScreenCache.loaded);
  const [hydratedQueueClaims, setHydratedQueueClaims] = useState<ClaimCard[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void Promise.all([readProfile(), hydrateDiscoveryClaimsByIds(queue.ids)])
        .then(([profile, hydratedQueuedClaims]) => {
          if (!active) return;
          const nextProfileRegion = String(profile.region || "").trim();
          const nextProfileCountry = String(profile.country || "US").trim().toUpperCase() === "CA" ? "CA" : "US";
          const nextProfileCity = String(profile.city || "").trim();
          setProfileCountry(nextProfileCountry);
          setProfileRegion(nextProfileRegion);
          setProfileCity(nextProfileCity);
          setHydratedQueueClaims(hydratedQueuedClaims);
          browseClaimsScreenCache.loaded = true;
          browseClaimsScreenCache.profileCountry = nextProfileCountry;
          browseClaimsScreenCache.profileRegion = nextProfileRegion;
          browseClaimsScreenCache.profileCity = nextProfileCity;
          setHasLoadedProfile(true);
        })
        .catch(() => {
          if (!active) return;
          setProfileCountry("US");
          setProfileRegion("");
          setProfileCity("");
          setHydratedQueueClaims([]);
          browseClaimsScreenCache.loaded = true;
          browseClaimsScreenCache.profileCountry = "US";
          browseClaimsScreenCache.profileRegion = "";
          browseClaimsScreenCache.profileCity = "";
          setHasLoadedProfile(true);
        });
      return () => {
        active = false;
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

  const allSearchableOpenClaims = useMemo(() => {
    return filterClaimsForInlineWebFiling(
      sortClaimsByBrandPriority(filterClaimsForDiscoveryCatalog(claimCatalog).filter((claim) => matchesClaimCountry(claim, profileCountry))),
    );
  }, [claimCatalog, profileCountry]);

  const claimById = useMemo(() => {
    const out = new Map<string, ClaimCard>();
    for (const claim of openClaims) out.set(claim.claim_id, claim);
    for (const claim of hydratedQueueClaims) out.set(claim.claim_id, claim);
    return out;
  }, [hydratedQueueClaims, openClaims]);

  const queueClaims = useMemo(() => {
    const out: ClaimCard[] = [];
    for (const id of queue.ids) {
      const claim = claimById.get(id);
      if (claim) out.push(claim);
    }
    return sortClaimsByBrandPriority(out);
  }, [claimById, queue.ids]);

  const trackedClaimIds = useMemo(() => {
    const out = new Set<string>();
    for (const claim of queueClaims) out.add(claim.claim_id);
    return out;
  }, [queueClaims]);

  const formReadyClaims = useMemo(
    () => dedupeClaimsById(sortClaimsByBrandPriority(openClaims.filter((claim) => hasRunnableClaimForm(claim)))),
    [openClaims],
  );

  const trackedOnlyClaims = useMemo(
    () => dedupeClaimsById(sortClaimsByBrandPriority(openClaims.filter((claim) => !hasRunnableClaimForm(claim)))),
    [openClaims],
  );

  const searchScopedFormReadyClaims = useMemo(
    () => sortClaimsByBrandPriority(allSearchableOpenClaims.filter((claim) => hasRunnableClaimForm(claim))),
    [allSearchableOpenClaims],
  );

  const searchScopedTrackedOnlyClaims = useMemo(
    () => sortClaimsByBrandPriority(allSearchableOpenClaims.filter((claim) => !hasRunnableClaimForm(claim))),
    [allSearchableOpenClaims],
  );

  const browseClaims = useMemo(
    () => dedupeClaimsById(formReadyClaims.filter((claim) => !trackedClaimIds.has(claim.claim_id))),
    [formReadyClaims, trackedClaimIds],
  );

  const normalizedSearchQuery = useMemo(() => searchQuery.trim().toLowerCase(), [searchQuery]);

  const filteredBrowseClaims = useMemo(() => {
    const sourceClaims = normalizedSearchQuery
      ? searchScopedFormReadyClaims.filter((claim) => !trackedClaimIds.has(claim.claim_id))
      : browseClaims;
    return dedupeClaimsById(sourceClaims.filter((claim) => claimMatchesSearchQuery(claim, normalizedSearchQuery)));
  }, [browseClaims, normalizedSearchQuery, searchScopedFormReadyClaims, trackedClaimIds]);

  const trackedSectionClaims = useMemo(() => {
    const queuedTracked = trackedOnlyClaims.filter((claim) => trackedClaimIds.has(claim.claim_id));
    const availableTracked = trackedOnlyClaims.filter((claim) => !trackedClaimIds.has(claim.claim_id));
    return dedupeClaimsById([...queuedTracked, ...availableTracked]);
  }, [trackedClaimIds, trackedOnlyClaims]);

  const filteredTrackedSectionClaims = useMemo(() => {
    const sourceClaims = normalizedSearchQuery
      ? [
          ...searchScopedTrackedOnlyClaims.filter((claim) => trackedClaimIds.has(claim.claim_id)),
          ...searchScopedTrackedOnlyClaims.filter((claim) => !trackedClaimIds.has(claim.claim_id)),
        ]
      : trackedSectionClaims;
    return dedupeClaimsById(sourceClaims.filter((claim) => claimMatchesSearchQuery(claim, normalizedSearchQuery)));
  }, [normalizedSearchQuery, searchScopedTrackedOnlyClaims, trackedClaimIds, trackedSectionClaims]);

  const sections = useMemo(() => {
    return buildBrowseSections(dedupeClaimsById(filteredBrowseClaims), filteredTrackedSectionClaims);
  }, [filteredBrowseClaims, filteredTrackedSectionClaims, normalizedSearchQuery]);
  const isInitialHydrating = !queue.ready || (!hasLoadedProfile && !profileRegion && !profileCity);

  useEffect(() => {
    if (!normalizedSearchQuery) return;
    void emitAppEvent("claim_search_used", {
      properties: {
        query: normalizedSearchQuery,
        source: "browse_claims",
      },
    });
  }, [normalizedSearchQuery]);

  const addToYourClaims = useCallback(
    async (claim: ClaimCard) => {
      const claimId = String(claim.claim_id || "").trim();
      if (!claimId) return;
      if (queue.isQueued(claimId)) return;
      try {
        await queue.add(claimId, { source: "browse_claims_card" });
      } catch (err) {
        Alert.alert("Can't add", err instanceof Error ? err.message : String(err));
      }
    },
    [queue],
  );

  const renderClaimCard = useCallback(
    (item: ClaimCard, queued: boolean, trackOnly: boolean) => {
      return (
        <View
          style={[styles.claimCard, { width: railCardWidth }]}
        >
          <View style={styles.claimTopRow}>
            <View style={styles.claimLogoWrap}>
              <BrandLogo brand={item.brand} size={44} borderRadius={12} imageStyle={styles.claimLogo} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.claimTitle}>{formatClaimTitleForDisplay(item, profileCountry)}</Text>
              <Text style={styles.claimMeta}>{formatClaimUpTo(item.payout_up_to)}</Text>
            </View>
          </View>
          <View style={styles.actionsRow}>
            <Pressable style={styles.detailsButton} onPress={() => navigation.navigate("ClaimDetails", { claim: item })}>
              <Text style={styles.detailsButtonText}>Details</Text>
            </Pressable>
            {queued ? (
              <View style={styles.trackedButton}>
                <Text style={styles.trackedButtonText}>{trackOnly ? "Tracking" : "Added"}</Text>
              </View>
            ) : (
              <Pressable style={styles.addButton} onPress={() => void addToYourClaims(item)}>
                <Text style={styles.addButtonText}>{trackOnly ? "Track claim" : "Add"}</Text>
              </Pressable>
            )}
          </View>
        </View>
      );
    },
    [addToYourClaims, navigation, profileCountry, railCardWidth],
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={[styles.header, { paddingHorizontal: horizontalPad - 2 }]}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backButtonText}>{"<- Back"}</Text>
        </Pressable>
        <Text style={styles.logoText}>oyster</Text>
        <View style={{ width: 64 }} />
      </View>

      <ScrollView contentContainerStyle={[styles.listContent, { paddingHorizontal: horizontalPad }]}>
        <View style={styles.heroHeader}>
          <Text style={styles.heroTitle}>Browse</Text>
          <View style={styles.searchWrap}>
            <AppIcon name="search" size={14} color={colors.textMuted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search"
              placeholderTextColor={colors.textMuted}
              style={styles.searchInput}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            {searchQuery ? (
              <Pressable onPress={() => setSearchQuery("")} hitSlop={8} style={styles.searchClearButton}>
                <AppIcon name="x" size={14} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {!isInitialHydrating && !gmailLoading && !gmailConnected ? (
          <Pressable
            style={styles.gmailPromptCard}
            onPress={() => {
              void emitAppEvent("gmail_connect_prompted", {
                properties: {
                  source: "browse_claims",
                },
              });
              setShowConnectGmailModal(true);
            }}
          >
            <View style={styles.gmailPromptTextWrap}>
              <Text style={styles.gmailPromptTitle}>Connect Gmail to find more claims</Text>
              <Text style={styles.gmailPromptBody}>Use receipts and notices to surface stronger matches.</Text>
            </View>
            <View style={styles.gmailPromptButton}>
              <Text style={styles.gmailPromptButtonText}>Connect</Text>
            </View>
          </Pressable>
        ) : null}

        {isInitialHydrating ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Loading claims...</Text>
            <Text style={styles.emptyBody}>Pulling in claim availability for your profile.</Text>
          </View>
        ) : sections.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>{normalizedSearchQuery ? "No claims match that search" : "No extra claims to browse"}</Text>
            <Text style={styles.emptyBody}>
              {normalizedSearchQuery ? "Try a different brand or claim keyword." : "You already added all current form-ready claims."}
            </Text>
          </View>
        ) : (
          <View style={styles.sectionsStack}>
            {sections.map((section) => (
              <View
                key={section.key}
                style={[styles.sectionBlock, section.key === sections[0]?.key ? styles.firstSectionBlock : null]}
              >
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>{section.title}</Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.railContent}
                >
                  {dedupeClaimsById(section.claims).map((item) =>
                    renderClaimCard(
                      item,
                      trackedClaimIds.has(item.claim_id),
                      Boolean(section.trackOnly),
                    ),
                  )}
                </ScrollView>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <ConnectGmailModal visible={showConnectGmailModal} onClose={() => setShowConnectGmailModal(false)} />
      <AppBottomNav activeRoute="Claims" navigation={navigation} />
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.bg,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
  },
  backButton: {
    width: 64,
    paddingVertical: 8,
  },
  backButtonText: {
    fontSize: 14,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  logoText: { fontSize: 28, fontFamily: "FF Fago", color: colors.secondary, fontWeight: "900" as const },
  listContent: {
    paddingTop: 16,
    paddingBottom: APP_BOTTOM_NAV_SPACE,
  },
  heroHeader: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    gap: 12,
    marginBottom: 16,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: "900" as const,
    color: colors.primary,
  },
  searchWrap: {
    minWidth: 126,
    flex: 1,
    maxWidth: 188,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.12)",
    backgroundColor: "#FFFFFF",
    paddingLeft: 10,
    paddingRight: 7,
    paddingVertical: 7,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 5,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
    fontSize: 13,
    color: colors.primary,
  },
  searchClearButton: {
    width: 18,
    height: 18,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  gmailPromptCard: {
    marginBottom: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.14)",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    gap: 12,
  },
  gmailPromptTextWrap: {
    flex: 1,
  },
  gmailPromptTitle: {
    fontSize: 15,
    fontWeight: "900" as const,
    color: colors.primary,
  },
  gmailPromptBody: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 17,
    color: colors.textMuted,
  },
  gmailPromptButton: {
    borderRadius: 999,
    backgroundColor: "#ECF4F0",
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  gmailPromptButtonText: {
    fontSize: 12,
    fontWeight: "900" as const,
    color: colors.primary,
  },
  sectionsStack: {
    gap: 16,
  },
  sectionBlock: {
    marginBottom: 4,
  },
  firstSectionBlock: {
    marginTop: 10,
  },
  sectionHeader: {
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "900" as const,
    color: colors.primary,
  },
  railContent: {
    paddingRight: 4,
    gap: 10,
  },
  claimCard: {
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 16,
  },
  claimTopRow: {
    flexDirection: "row" as const,
    alignItems: "flex-start" as const,
    gap: 10,
  },
  claimLogoWrap: {
    width: 52,
    height: 52,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  claimLogo: {
    width: 38,
    height: 38,
    resizeMode: "contain" as const,
    borderRadius: 8,
  },
  claimLogoFallback: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "rgba(21,63,51,0.22)",
  },
  claimTitle: {
    fontSize: 16,
    fontWeight: "800" as const,
    color: colors.primary,
    lineHeight: 22,
  },
  claimMeta: {
    marginTop: 6,
    fontSize: 12,
    color: colors.textMuted,
  },
  actionsRow: {
    marginTop: 12,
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
  addButton: {
    flex: 1.25,
    borderRadius: 12,
    backgroundColor: colors.primary,
    paddingVertical: 11,
    alignItems: "center" as const,
  },
  addButtonText: {
    fontSize: 14,
    fontWeight: "900" as const,
    color: "#fff",
  },
  trackedButton: {
    flex: 1.25,
    borderRadius: 12,
    backgroundColor: "#EAF5F0",
    paddingVertical: 11,
    alignItems: "center" as const,
  },
  trackedButtonText: {
    fontSize: 13,
    fontWeight: "900" as const,
    color: colors.secondary,
  },
  emptyCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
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
};
