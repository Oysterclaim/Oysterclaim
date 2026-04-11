import { Alert, FlatList, Image, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useState } from "react";
import { OutcomeFeeModal } from "../components/OutcomeFeeModal";
import { SupportOysterHeaderAction } from "../components/SupportOysterHeaderAction";
import {
  calculateOutcomeFeeCents,
  formatDollars,
  resolveRecoveredCents,
  useClaimLifecycle,
  type ClaimLifecycleItem,
} from "../hooks/useClaimLifecycle";
import type { RootStackParamList } from "../navigation/types";
import { useQueue } from "../state/QueueContext";
import { colors } from "../theme";
import { ENABLE_STRIPE } from "../lib/featureFlags";
import { OUTCOME_FEE_COPY } from "../lib/monetizationPolicy";
import { getClaimBrandLogo } from "../data/claimBrandLogos";
import { formatClaimDeadline, formatClaimUpTo } from "../lib/claims";

type Props = NativeStackScreenProps<RootStackParamList, "PaidHistory">;

function formatDateTime(value: string | null): string {
  if (!value) return "Unknown";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString();
}

export function PaidHistoryScreen({ navigation }: Props) {
  const queue = useQueue();
  const { paidClaims, outcomeFeeSkippedIds, refreshOutcomeLocalState } = useClaimLifecycle();
  const [outcomeFeeModal, setOutcomeFeeModal] = useState<{ item: ClaimLifecycleItem; payoutCents: number } | null>(null);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.headerBack}>
          <Text style={styles.headerBackText}>Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Paid History</Text>
        <View style={styles.headerSpacer} />
        <SupportOysterHeaderAction />
      </View>

      <FlatList
        data={paidClaims}
        keyExtractor={(item) => item.claimId}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No paid claims yet.</Text>
            <Text style={styles.emptyBody}>
              Paid claims appear after Gmail detects a payout, or after you confirm a payout from My Claims.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const recovered = resolveRecoveredCents(item.payoutAmountCents, item.payoutUpTo);
          const feeCents = calculateOutcomeFeeCents(item);
          const canPayFee =
            ENABLE_STRIPE &&
            item.payoutDetected &&
            item.status !== "fee_paid" &&
            feeCents != null &&
            recovered.cents > 0 &&
            !outcomeFeeSkippedIds.has(item.claimId);
          const feeModalOpenForThis = outcomeFeeModal?.item.claimId === item.claimId;
          const brandLogo = getClaimBrandLogo(item.brand);
          return (
            <View style={styles.card}>
              <View style={styles.cardRow}>
                {brandLogo ? <Image source={brandLogo} style={styles.cardLogo} /> : null}
                <View style={{ flex: 1 }}>
                  <Text style={styles.brand}>{item.brand.toUpperCase()}</Text>
                  <Text style={styles.title}>{item.title}</Text>
                  <Text style={styles.meta}>
                    Recovered: {recovered.cents > 0 ? formatDollars(recovered.cents) : "Unknown"}
                    {recovered.estimated ? " (estimated)" : ""}
                  </Text>
                  <Text style={styles.meta}>Detected: {formatDateTime(item.payoutAt)}</Text>
                  <Text style={styles.meta}>Deadline: {formatClaimDeadline(item.deadlineDate)}</Text>
                  <Text style={styles.meta}>{formatClaimUpTo(item.payoutUpTo)}</Text>
                </View>
              </View>

              <View style={styles.row}>
                {item.status === "fee_paid" ? (
                  <View style={styles.paidPill}>
                    <Text style={styles.paidPillText}>Fee paid</Text>
                  </View>
                ) : !ENABLE_STRIPE ? (
                  <View style={styles.waitPill}>
                    <Text style={styles.waitPillText}>Payments paused for now</Text>
                  </View>
                ) : canPayFee ? (
                  feeModalOpenForThis ? null : (
                    <Pressable
                      onPress={() => setOutcomeFeeModal({ item, payoutCents: recovered.cents })}
                      style={styles.primaryButton}
                    >
                      <Text style={styles.primaryButtonText}>{OUTCOME_FEE_COPY.ctaPay}</Text>
                    </Pressable>
                  )
                ) : item.payoutDetected ? (
                  <View style={styles.waitPill}>
                    <Text style={styles.waitPillText}>Waiting for payout amount confirmation</Text>
                  </View>
                ) : (
                  <View style={styles.waitPill}>
                    <Text style={styles.waitPillText}>Waiting for Gmail payout confirmation</Text>
                  </View>
                )}
              </View>
            </View>
          );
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
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    backgroundColor: colors.bg,
  },
  headerBack: { minWidth: 58, height: 36, alignItems: "flex-start" as const, justifyContent: "center" as const },
  headerBackText: { fontSize: 15, fontWeight: "700" as const, color: colors.primary },
  headerTitle: { fontSize: 20, fontWeight: "900" as const, color: colors.primary },
  headerSpacer: { width: 58, height: 36 },
  listContent: { padding: 18, paddingBottom: 30 },
  emptyCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 16,
  },
  emptyTitle: { fontSize: 15, fontWeight: "800" as const, color: colors.primary },
  emptyBody: { marginTop: 6, fontSize: 13, color: colors.textMuted, lineHeight: 18 },
  card: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 14,
    marginBottom: 10,
  },
  cardRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 12 },
  cardLogo: { width: 44, height: 44, resizeMode: "contain" as const, borderRadius: 8 },
  brand: { fontSize: 11, fontWeight: "800" as const, letterSpacing: 1.2, color: "rgba(21,63,51,0.55)" },
  title: { marginTop: 5, fontSize: 15, fontWeight: "900" as const, color: colors.primary },
  meta: { marginTop: 6, fontSize: 13, color: colors.textMuted },
  row: { marginTop: 10, flexDirection: "row" as const, alignItems: "center" as const, gap: 8, flexWrap: "wrap" as const },
  primaryButton: {
    borderRadius: 999,
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  primaryButtonText: { color: "#fff", fontSize: 12, fontWeight: "800" as const },
  paidPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(33,122,85,0.35)",
    backgroundColor: "rgba(33,122,85,0.10)",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  paidPillText: { fontSize: 12, fontWeight: "700" as const, color: colors.secondary },
  waitPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  waitPillText: { fontSize: 12, fontWeight: "700" as const, color: colors.textMuted },
};

