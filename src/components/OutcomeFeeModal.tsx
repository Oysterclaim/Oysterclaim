import { useState } from "react";
import { Modal, Pressable, Text, View, type ViewStyle } from "react-native";
import {
  OUTCOME_FEE_COPY,
  OUTCOME_FEE_DEFAULT_PERCENT,
  formatOutcomeFeeCents,
} from "../lib/monetizationPolicy";
import { skipOutcomeFeeForClaim } from "../storage/outcomeManualPayout";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  claimId: string;
  payoutCents: number;
  onSuccess: () => void;
  onCancel: () => void;
};

function formatDollars(cents: number): string {
  return "$" + (cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function OutcomeFeeModal({ visible, claimId, payoutCents, onSuccess: _onSuccess, onCancel }: Props) {
  const suggestedFee = Math.max(50, formatOutcomeFeeCents(payoutCents, OUTCOME_FEE_DEFAULT_PERCENT));
  const [loading, setLoading] = useState(false);

  if (!visible) return null;

  const handleSkip = async () => {
    setLoading(true);
    try {
      await skipOutcomeFeeForClaim(claimId);
      onCancel();
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <View style={styles.feeSummaryCard}>
            <Text style={styles.feeSummaryLabel}>{OUTCOME_FEE_COPY.feeCardLabel}</Text>
            <Text style={styles.feePercentMark}>{OUTCOME_FEE_DEFAULT_PERCENT}%</Text>
            <Text style={styles.feeAmountValue}>{formatDollars(suggestedFee)}</Text>
          </View>

          <Text style={styles.body}>
            Oyster is not collecting cards in the app right now. You can skip this and keep tracking your claims.
          </Text>

          <View style={styles.buttonRow}>
            <Pressable onPress={handleSkip} style={styles.skipSecondary} disabled={loading}>
              <Text style={styles.skipSecondaryText}>{OUTCOME_FEE_COPY.ctaSkip}</Text>
            </Pressable>
            <Pressable onPress={onCancel} style={styles.payPrimary} disabled={loading}>
              <Text style={styles.payPrimaryText}>{loading ? "..." : "Close"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = {
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center" as const,
    alignItems: "center" as const,
    padding: 16,
  },
  modal: {
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 20,
    width: "100%",
    maxWidth: 420,
  } as ViewStyle,
  feeSummaryCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.14)",
    borderRadius: 24,
    padding: 18,
    minHeight: 120,
    marginBottom: 14,
    position: "relative" as const,
    justifyContent: "center" as const,
    alignItems: "center" as const,
  },
  feeSummaryLabel: {
    position: "absolute" as const,
    top: 18,
    left: 18,
    fontSize: 12,
    fontWeight: "800" as const,
    color: colors.textMuted,
    textTransform: "uppercase" as const,
    letterSpacing: 0.7,
  },
  feePercentMark: {
    position: "absolute" as const,
    top: 18,
    right: 18,
    fontSize: 12,
    fontWeight: "900" as const,
    color: colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: "rgba(21,63,51,0.06)",
    borderRadius: 999,
  },
  feeAmountValue: {
    fontSize: 34,
    fontWeight: "900" as const,
    color: colors.primary,
  },
  body: {
    fontSize: 14,
    color: colors.textMuted,
    lineHeight: 20,
    marginBottom: 16,
  },
  buttonRow: {
    flexDirection: "row" as const,
    gap: 10,
  },
  payPrimary: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  payPrimaryText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "900" as const,
  },
  skipSecondary: {
    flex: 1,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  skipSecondaryText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "900" as const,
  },
};
