import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppIcon } from "../components/AppIcon";
import { AppBottomNav, APP_BOTTOM_NAV_SPACE } from "../components/AppBottomNav";
import { AppScreenHeader } from "../components/AppScreenHeader";
import { BrandLogo } from "../components/BrandLogo";
import { ConnectGmailModal } from "../components/ConnectGmailModal";
import { useGmailConnected } from "../hooks/useGmailConnected";
import { emitAppEvent } from "../lib/appEvents";
import { useLocalClaimsStore } from "../lib/localClaimsStore";
import {
  claimMatchesSearchQuery,
  dedupeClaimsById,
  formatClaimTitleForDisplay,
  formatClaimUpTo,
  isClaimIdRequired,
} from "../lib/claims";
import type { RootStackParamList } from "../navigation/types";
import { useQueue } from "../state/QueueContext";
import { colors } from "../theme";
import type { ClaimCard } from "../types";

type Props = NativeStackScreenProps<RootStackParamList, "BrowseClaims">;

type BrowseSection = {
  key: string;
  title: string;
  claims: ClaimCard[];
  trackOnly?: boolean;
};

export function BrowseClaimsScreen({ navigation }: Props) {
  const claimsStore = useLocalClaimsStore();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const roomy = width > 430;
  const horizontalPad = compact ? 14 : roomy ? 24 : 18;
  const railCardWidth = compact ? 250 : roomy ? 312 : 278;
  const queue = useQueue();
  const { connected: gmailConnected, loading: gmailLoading } = useGmailConnected();
  const [showConnectGmailModal, setShowConnectGmailModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [noClaimIdFilter, setNoClaimIdFilter] = useState(false);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const profileCountry = claimsStore.profileCountry;
  const trackedClaimIds = useMemo(() => new Set(queue.ids), [queue.ids]);

  const normalizedSearchQuery = useMemo(() => searchQuery.trim().toLowerCase(), [searchQuery]);
  const displaySections = useMemo(() => {
    const sourceSections = claimsStore.browseSections;
    return sourceSections
      .map((section) => ({
        ...section,
        claims: section.claims
          .filter((claim) => (normalizedSearchQuery ? claimMatchesSearchQuery(claim, normalizedSearchQuery) : true))
          .filter((claim) => {
            if (!noClaimIdFilter) return true;
            // "No claim ID" filter must match the runner's notice/secret gate.
            // If the claim would show the "needs claim id" modal, it should NOT appear here.
            return !isClaimIdRequired(claim);
          }),
      }))
      .filter((section) => section.claims.length > 0);
  }, [claimsStore.browseSections, noClaimIdFilter, normalizedSearchQuery]);

  useEffect(() => {
    if (!normalizedSearchQuery) return;
    void emitAppEvent("claim_search_used", {
      properties: {
        query: normalizedSearchQuery,
        source: "browse_claims",
      },
    });
  }, [normalizedSearchQuery]);

  useEffect(() => {
    void emitAppEvent("browse_filter_toggled", {
      properties: {
        filter: "no_claim_id",
        enabled: noClaimIdFilter,
      },
    });
  }, [noClaimIdFilter]);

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
          key={`browse:${trackOnly ? "track" : "form"}:${item.claim_id}`}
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

  const renderBreachCheckCard = useCallback(() => {
    return (
      <Pressable
        key="browse:breach-check"
        onPress={() => navigation.navigate("DataBreachCheck")}
        style={[styles.claimCard, styles.breachCheckCard, { width: railCardWidth }]}
      >
        <View style={styles.claimTopRow}>
          <View style={styles.claimLogoWrap}>
            <View style={styles.breachCheckIcon}>
              <AppIcon name="search" size={18} color={colors.secondary} />
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.claimTitle}>Check breaches</Text>
            <Text style={styles.claimMeta}>Scan an email to surface data-breach settlements.</Text>
          </View>
        </View>
        <View style={styles.actionsRow}>
          <View style={styles.detailsButton}>
            <Text style={styles.detailsButtonText}>Open</Text>
          </View>
          <View style={styles.addButton}>
            <Text style={styles.addButtonText}>Scan</Text>
          </View>
        </View>
      </Pressable>
    );
  }, [navigation, railCardWidth]);

  return (
    <SafeAreaView style={styles.safe}>
      <AppScreenHeader horizontalPad={horizontalPad} showBack onBackPress={() => navigation.goBack()} />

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

        <View style={styles.filterRow}>
          <Pressable
            onPress={() => setFiltersExpanded((v) => !v)}
            hitSlop={10}
            style={[styles.filterButton, filtersExpanded && styles.filterButtonActive]}
          >
            <AppIcon name="filter" size={16} color={filtersExpanded ? colors.secondary : colors.textMuted} />
          </Pressable>
        </View>

        {filtersExpanded ? (
          <View style={styles.filtersExpandedRow}>
            <Pressable
              onPress={() => setNoClaimIdFilter((v) => !v)}
              style={[styles.filterChip, noClaimIdFilter && styles.filterChipActive]}
            >
              <Text style={[styles.filterChipText, noClaimIdFilter && styles.filterChipTextActive]}>No claim ID</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.gmailPromptSlot}>
          {claimsStore.loaded && !gmailLoading && !gmailConnected ? (
            <View style={styles.gmailPromptStack}>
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

              <Pressable style={styles.slimCtaCard} onPress={() => navigation.navigate("DataBreachCheck")}>
                <View style={styles.slimCtaTextWrap}>
                  <Text style={styles.slimCtaTitle}>Check data breaches</Text>
                </View>
                <View style={styles.slimCtaButton}>
                  <Text style={styles.slimCtaButtonText}>Check</Text>
                </View>
              </Pressable>
            </View>
          ) : null}
        </View>

        {displaySections.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              {normalizedSearchQuery
                ? "No claims match that search"
                : "No extra claims to browse"}
            </Text>
            <Text style={styles.emptyBody}>
              {normalizedSearchQuery
                ? "Try a different brand or claim keyword."
                : "You already added all current form-ready claims."}
            </Text>
          </View>
        ) : (
          <View style={styles.sectionsStack}>
            {displaySections.map((section) => (
              <View
                key={section.key}
                style={[styles.sectionBlock, section.key === displaySections[0]?.key ? styles.firstSectionBlock : null]}
              >
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>{section.title}</Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.railContent}
                >
                  {/* Keep "Check breaches" as the slim card under Gmail prompt (avoid flooding rails). */}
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
  filterRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "flex-end" as const,
    gap: 10,
    marginTop: -6,
    marginBottom: 14,
  },
  filterButton: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.10)",
  },
  filterButtonActive: {
    backgroundColor: "rgba(33,122,85,0.08)",
    borderColor: "rgba(33,122,85,0.22)",
  },
  filtersExpandedRow: {
    flexDirection: "row" as const,
    justifyContent: "flex-end" as const,
    marginTop: -6,
    marginBottom: 14,
  },
  filterChip: {
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  filterChipActive: {
    borderWidth: 1,
    borderColor: "rgba(33,122,85,0.30)",
    backgroundColor: "rgba(33,122,85,0.10)",
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "900" as const,
    color: colors.primary,
  },
  filterChipTextActive: {
    color: colors.secondary,
  },
  gmailPromptSlot: {
    minHeight: 90,
    marginBottom: 18,
  },
  gmailPromptStack: {
    gap: 10,
  },
  gmailPromptCard: {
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
  slimCtaCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.14)",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 11,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    gap: 12,
  },
  slimCtaTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  slimCtaTitle: {
    fontSize: 15,
    fontWeight: "900" as const,
    color: colors.primary,
  },
  slimCtaButton: {
    borderRadius: 999,
    backgroundColor: "#ECF4F0",
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  slimCtaButtonText: {
    fontSize: 12,
    fontWeight: "900" as const,
    color: colors.primary,
  },
  browsePlaceholderStack: {
    gap: 18,
  },
  browsePlaceholderSection: {
    minHeight: 170,
  },
  browsePlaceholderRail: {
    minHeight: 146,
    borderRadius: 22,
    backgroundColor: "#F3F5F2",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.08)",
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
  breachCheckCard: {
    borderWidth: 1,
    borderColor: "rgba(33,122,85,0.18)",
  },
  breachCheckIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "rgba(33,122,85,0.10)",
    alignItems: "center" as const,
    justifyContent: "center" as const,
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
