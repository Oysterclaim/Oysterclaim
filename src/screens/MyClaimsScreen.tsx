import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AppIcon } from "../components/AppIcon";
import { AppBottomNav, APP_BOTTOM_NAV_SPACE } from "../components/AppBottomNav";
import { AppScreenHeader } from "../components/AppScreenHeader";
import { BrandLogo } from "../components/BrandLogo";
import { ManualPayoutAmountModal } from "../components/ManualPayoutAmountModal";
import { OutcomeFeeModal } from "../components/OutcomeFeeModal";
import { ENABLE_STRIPE } from "../lib/featureFlags";
import { isWithinManualPayoutPromptWindow } from "../lib/payoutPromptGate";
import { OUTCOME_FEE_COPY } from "../lib/monetizationPolicy";
import {
  calculateOutcomeFeeCents,
  formatDollars,
  resolveRecoveredCents,
  useClaimLifecycle,
  type ClaimLifecycleItem,
} from "../hooks/useClaimLifecycle";
import { resolveCanonicalClaimId } from "../lib/claimIdAliases";
import { getCachedLocalMyClaimsSnapshot, updateLocalMyClaimsSnapshot } from "../lib/localMyClaimsSnapshot";
import { dismissClaimFromMyClaims } from "../storage/myClaimsDismissed";
import { deleteManualPayoutReport, setManualPayoutReport } from "../storage/outcomeManualPayout";
import type { RootStackParamList } from "../navigation/types";
import { useQueue } from "../state/QueueContext";
import { colors } from "../theme";

type Props = NativeStackScreenProps<RootStackParamList, "MyClaims">;

const CLAIM_LOGO_WRAP_SIZE = 52;
const CLAIM_LOGO_SIZE = 38;
const CLAIM_CARD_RADIUS = 22;
const CLAIM_CARD_PADDING = 16;
const CLAIM_CARD_MIN_HEIGHT = 124;
const CLAIM_HEADER_GAP = 10;
const CLAIM_FOOTER_MIN_HEIGHT = 42;

/** "Filed Jan 2, 2025" when we have a date; plain "Filed" when submittedAt was never recorded. */
function formatFiledLine(submittedAt: string | null): string {
  if (!submittedAt) return "Filed";
  const date = new Date(submittedAt);
  if (Number.isNaN(date.getTime())) return "Filed";
  return `Filed ${date.toLocaleDateString()}`;
}

function resolveActiveStatus(item: ClaimLifecycleItem): string {
  const eventTypes = new Set(item.events.map((event) => event.event_type));
  if (eventTypes.has("claim_approved")) return "Approved";
  if (eventTypes.has("claim_received")) return "Received";
  return "";
}

export function MyClaimsScreen({ navigation }: Props) {
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const roomy = width > 430;
  const horizontalPad = compact ? 14 : roomy ? 24 : 18;
  const queue = useQueue();
  const { activeClaims, paidClaims, totalRecoveredCents, outcomeFeeSkippedIds, localStateLoaded, refreshOutcomeLocalState } =
    useClaimLifecycle();
  const cachedSnapshot = getCachedLocalMyClaimsSnapshot();
  const [payoutAmountModalItem, setPayoutAmountModalItem] = useState<ClaimLifecycleItem | null>(null);
  const [outcomeFeeModal, setOutcomeFeeModal] = useState<{ item: ClaimLifecycleItem; payoutCents: number } | null>(
    null,
  );

  const displayActiveClaims = useMemo(
    () => (localStateLoaded ? activeClaims : cachedSnapshot.activeClaims),
    [activeClaims, cachedSnapshot.activeClaims, localStateLoaded],
  );
  const displayPaidClaims = useMemo(
    () => (localStateLoaded ? paidClaims : cachedSnapshot.paidClaims),
    [cachedSnapshot.paidClaims, localStateLoaded, paidClaims],
  );
  const displayRecoveredCents = localStateLoaded ? totalRecoveredCents : cachedSnapshot.totalRecoveredCents;

  useEffect(() => {
    if (!localStateLoaded) return;
    void updateLocalMyClaimsSnapshot({
      totalRecoveredCents,
      activeClaims,
      paidClaims,
    });
  }, [activeClaims, localStateLoaded, paidClaims, totalRecoveredCents]);

  const removeClaim = useCallback(
    (item: ClaimLifecycleItem) => {
      Alert.alert(
        "Remove this claim?",
        "This only removes it from your list in Oyster.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Remove",
            style: "destructive",
            onPress: () => {
              void (async () => {
                const id = resolveCanonicalClaimId(item.claimId);
                await queue.remove(id);
                await deleteManualPayoutReport(id);
                await dismissClaimFromMyClaims(id);
                await refreshOutcomeLocalState();
              })();
            },
          },
        ],
      );
    },
    [queue, refreshOutcomeLocalState],
  );

  const renderActiveCard = (item: ClaimLifecycleItem) => {
    const activeStatus = resolveActiveStatus(item);
    const upToText =
      item.payoutUpTo != null && item.payoutUpTo > 0
        ? `Up to ${formatDollars(Math.round(item.payoutUpTo * 100))}`
        : "Amount varies";

    return (
      <View key={`active:${item.claimId}`} style={styles.claimCard}>
        <View style={styles.claimHeader}>
          <View style={styles.claimLogoWrap}>
            <BrandLogo brand={item.brand} size={CLAIM_LOGO_SIZE} borderRadius={10} imageStyle={styles.claimLogo} />
          </View>
          <View style={styles.claimMain}>
            <Text style={styles.claimTitle}>{item.title}</Text>
            <Text style={styles.claimAmount}>{upToText}</Text>
          </View>
          <View style={styles.claimHeaderRight}>
            <Pressable style={styles.deleteButton} onPress={() => removeClaim(item)}>
              <AppIcon name="trash-2" size={14} color={colors.textMuted} />
            </Pressable>
          </View>
        </View>
        <View style={styles.claimFooter}>
          <View style={styles.claimMetaPill}>
            <Text style={styles.claimMeta}>{formatFiledLine(item.submittedAt)}</Text>
          </View>
          {activeStatus ? (
            <View style={styles.statusPill}>
              <Text style={styles.statusPillText}>{activeStatus}</Text>
            </View>
          ) : (
            <View />
          )}
        </View>
        {isWithinManualPayoutPromptWindow(item) ? (
          <View style={styles.payoutPromptBox}>
            <Text style={styles.payoutPromptQuestion}>{OUTCOME_FEE_COPY.manualPayoutClaimQuestion}</Text>
            <View style={styles.payoutPromptRow}>
              <Pressable style={styles.payoutPromptYes} onPress={() => setPayoutAmountModalItem(item)}>
                <Text style={styles.payoutPromptYesText}>{OUTCOME_FEE_COPY.manualPayoutYesNoYes}</Text>
              </Pressable>
              <Pressable style={styles.payoutPromptLater} onPress={() => {}}>
                <Text style={styles.payoutPromptLaterText}>{OUTCOME_FEE_COPY.manualPayoutYesNoNo}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    );
  };

  const renderPaidCard = (item: ClaimLifecycleItem) => {
    const recovered = resolveRecoveredCents(item.payoutAmountCents, item.payoutUpTo);
    const amountText = recovered.cents > 0 ? formatDollars(recovered.cents) : "Amount pending";
    const feeAmountCents = calculateOutcomeFeeCents(item);
    const feeModalOpenForThis = outcomeFeeModal?.item.claimId === item.claimId;
    const canCollect =
      ENABLE_STRIPE &&
      item.payoutDetected &&
      item.status !== "fee_paid" &&
      feeAmountCents != null &&
      recovered.cents > 0 &&
      !outcomeFeeSkippedIds.has(item.claimId);

    return (
      <View key={`paid:${item.claimId}`} style={styles.claimCard}>
        <View style={styles.claimHeader}>
          <View style={styles.claimLogoWrap}>
            <BrandLogo brand={item.brand} size={CLAIM_LOGO_SIZE} borderRadius={10} imageStyle={styles.claimLogo} />
          </View>
          <View style={styles.claimMain}>
            <Text style={styles.claimTitle}>{item.title}</Text>
            <Text style={styles.claimAmount}>
              {amountText}
              {recovered.estimated ? " (est.)" : ""}
            </Text>
          </View>
          <View style={styles.claimHeaderRight}>
            <Pressable style={styles.deleteButton} onPress={() => removeClaim(item)}>
              <AppIcon name="trash-2" size={14} color={colors.textMuted} />
            </Pressable>
          </View>
        </View>
        <View style={styles.claimFooter}>
          <View style={styles.claimMetaPill}>
            <Text style={styles.claimMeta}>{formatFiledLine(item.submittedAt)}</Text>
          </View>
          <View style={[styles.statusPill, item.status === "fee_paid" ? styles.statusPillGood : null]}>
            <Text style={[styles.statusPillText, item.status === "fee_paid" ? styles.statusPillGoodText : null]}>
              {item.status === "fee_paid" ? "Fee paid" : "Paid"}
            </Text>
          </View>
        </View>

        {canCollect && !feeModalOpenForThis ? (
          <Pressable
            style={styles.collectButton}
            onPress={() => setOutcomeFeeModal({ item, payoutCents: recovered.cents })}
          >
            <Text style={styles.collectButtonText}>{OUTCOME_FEE_COPY.ctaPay}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <AppScreenHeader horizontalPad={horizontalPad} />

      <ScrollView contentContainerStyle={[styles.container, { paddingHorizontal: horizontalPad, paddingBottom: APP_BOTTOM_NAV_SPACE }]}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Recovered</Text>
          <Text style={styles.moneyValue}>{formatDollars(displayRecoveredCents)}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Active</Text>
          <View style={styles.sectionBody}>
            {displayActiveClaims.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No active claims.</Text>
              </View>
            ) : (
              displayActiveClaims.map((item) => renderActiveCard(item))
            )}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Paid</Text>
          <View style={styles.sectionBody}>
            {displayPaidClaims.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No paid claims.</Text>
              </View>
            ) : (
              displayPaidClaims.map((item) => renderPaidCard(item))
            )}
          </View>
        </View>

        <Pressable
          style={styles.browseLink}
          onPress={() => navigation.navigate("WatchedClaims")}
        >
          <Text style={styles.browseLinkText}>See future settlements</Text>
          <AppIcon name="arrow-up-right" size={16} color={colors.primary} />
        </Pressable>
      </ScrollView>

      <ManualPayoutAmountModal
        visible={payoutAmountModalItem != null}
        onCancel={() => setPayoutAmountModalItem(null)}
        onConfirm={async (cents) => {
          const it = payoutAmountModalItem;
          if (!it) return;
          await setManualPayoutReport(it.claimId, cents);
          try {
            await queue.setStatus(it.claimId, "paid");
          } catch {
            // Still recorded locally; Paid list uses manual payout signal.
          }
          setPayoutAmountModalItem(null);
          await refreshOutcomeLocalState();

          const merged: ClaimLifecycleItem = {
            ...it,
            payoutAmountCents: cents,
            payoutDetected: true,
            status: "paid",
          };
          if (
            ENABLE_STRIPE &&
            calculateOutcomeFeeCents(merged) != null &&
            !outcomeFeeSkippedIds.has(it.claimId)
          ) {
            setOutcomeFeeModal({ item: merged, payoutCents: cents });
          }
        }}
      />

      {ENABLE_STRIPE && outcomeFeeModal ? (
        <OutcomeFeeModal
          visible
          claimId={outcomeFeeModal.item.claimId}
          payoutCents={outcomeFeeModal.payoutCents}
          onSuccess={() => {
            void queue.setStatus(outcomeFeeModal.item.claimId, "fee_paid");
            setOutcomeFeeModal(null);
            void refreshOutcomeLocalState();
            Alert.alert("Thank you", "Oyster success fee payment recorded.");
          }}
          onCancel={() => {
            setOutcomeFeeModal(null);
            void refreshOutcomeLocalState();
          }}
        />
      ) : null}

      <AppBottomNav activeRoute="MyClaims" navigation={navigation} />
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { paddingTop: 16, paddingBottom: 32 },
  summaryCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.14)",
    borderRadius: 24,
    padding: 18,
    minHeight: 146,
    marginBottom: 14,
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
    letterSpacing: 0.7,
  },
  moneyValue: {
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
  sectionBody: {
    minHeight: 110,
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
    borderRadius: 8,
    resizeMode: "contain" as const,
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
  statusPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.18)",
    backgroundColor: "#F6F7F6",
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusPillGood: {
    backgroundColor: "rgba(33,122,85,0.10)",
    borderColor: "rgba(33,122,85,0.30)",
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "800" as const,
    color: colors.textMuted,
  },
  statusPillGoodText: {
    color: colors.secondary,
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
  claimFooter: {
    marginTop: 10,
    minHeight: CLAIM_FOOTER_MIN_HEIGHT,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    gap: 10,
  },
  payoutPromptBox: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "rgba(21,63,51,0.10)",
  },
  payoutPromptQuestion: { fontSize: 15, fontWeight: "800" as const, color: colors.primary, lineHeight: 22 },
  payoutPromptRow: { marginTop: 12, flexDirection: "row" as const, gap: 10 },
  payoutPromptYes: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center" as const,
  },
  payoutPromptYesText: { fontSize: 13, fontWeight: "900" as const, color: "#fff" },
  payoutPromptLater: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 11,
    alignItems: "center" as const,
    backgroundColor: "#fff",
  },
  payoutPromptLaterText: { fontSize: 13, fontWeight: "800" as const, color: colors.textMuted },
  collectButton: {
    marginTop: 12,
    borderRadius: 12,
    backgroundColor: colors.primary,
    paddingVertical: 11,
    alignItems: "center" as const,
  },
  collectButtonText: {
    fontSize: 14,
    fontWeight: "900" as const,
    color: "#fff",
  },
  emptyCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
  },
  placeholderStack: {
    gap: 10,
  },
  placeholderCard: {
    minHeight: CLAIM_CARD_MIN_HEIGHT,
    borderRadius: CLAIM_CARD_RADIUS,
    backgroundColor: "#F3F5F2",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.08)",
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  browseLink: {
    marginTop: 8,
    marginBottom: 4,
    alignSelf: "flex-start" as const,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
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
};
