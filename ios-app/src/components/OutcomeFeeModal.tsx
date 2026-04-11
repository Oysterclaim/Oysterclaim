import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, Text, View, type ViewStyle } from "react-native";
import { CardField, useStripe } from "@stripe/stripe-react-native";
import { chargeFee, verifyCard } from "../lib/paymentApi";
import {
  OUTCOME_FEE_COPY,
  OUTCOME_FEE_DEFAULT_PERCENT,
  formatOutcomeFeeCents,
} from "../lib/monetizationPolicy";
import { hasPaymentMethod, setPaymentMethodVerified } from "../storage/payment";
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

export function OutcomeFeeModal({ visible, claimId, payoutCents, onSuccess, onCancel }: Props) {
  const suggestedFee = useMemo(
    () => Math.max(50, formatOutcomeFeeCents(payoutCents, OUTCOME_FEE_DEFAULT_PERCENT)),
    [payoutCents],
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(`outcome_fee_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
  const [hasSavedCard, setHasSavedCard] = useState(false);
  const [showCardForm, setShowCardForm] = useState(false);
  const [cardComplete, setCardComplete] = useState(false);
  const stripe = useStripe();
  const { createPaymentMethod, createToken } = stripe || {};

  const feeCents = suggestedFee;

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setLoading(false);
    setError(null);
    setRequestId(`outcome_fee_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
    setShowCardForm(false);
    setCardComplete(false);
    void hasPaymentMethod().then((v) => {
      if (!active) return;
      setHasSavedCard(v);
      setShowCardForm(!v);
    });
    return () => {
      active = false;
    };
  }, [visible, payoutCents]);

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

  const handleVerifyCard = async (): Promise<boolean> => {
    if (!cardComplete || !createToken || !createPaymentMethod) {
      setError("Please complete your card details.");
      return false;
    }
    const { token, error: tokenError } = await createToken({ type: "Card" });
    if (tokenError?.message) {
      setError(tokenError.message);
      return false;
    }
    if (!token?.id) {
      setError("Card could not be verified. Try another card.");
      return false;
    }
    const { paymentMethod, error: paymentMethodError } = await createPaymentMethod({
      paymentMethodType: "Card",
      paymentMethodData: { token: token.id },
    });
    if (paymentMethodError?.message) {
      setError(paymentMethodError.message);
      return false;
    }
    if (!paymentMethod?.id) {
      setError("Card could not be verified. Try another card.");
      return false;
    }
    const result = await verifyCard(paymentMethod.id, claimId);
    if (!result.ok) {
      setError(result.message ?? "Card could not be verified.");
      return false;
    }
    await setPaymentMethodVerified(paymentMethod.id);
    setHasSavedCard(true);
    setShowCardForm(false);
    setCardComplete(false);
    return true;
  };

  const handlePay = async () => {
    setLoading(true);
    setError(null);
    try {
      if (showCardForm) {
        const ok = await handleVerifyCard();
        if (!ok) return;
      }
      const result = await chargeFee(claimId, feeCents, requestId);
      if (result.ok) {
        onSuccess();
      } else if (!showCardForm && result.message.toLowerCase().includes("no payment method")) {
        setHasSavedCard(false);
        setShowCardForm(true);
        setError("Add a card to pay the Oyster fee.");
      } else {
        setError(result.message ?? "Payment failed. Try again.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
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
            <Text style={styles.feeAmountValue}>{formatDollars(feeCents)}</Text>
          </View>

          {!showCardForm && hasSavedCard ? (
            <View style={styles.savedRow}>
              <Text style={styles.savedText}>Saved card</Text>
              <Pressable onPress={() => setShowCardForm(true)} disabled={loading}>
                <Text style={styles.savedLink}>Use different card</Text>
              </Pressable>
            </View>
          ) : stripe ? (
            <View style={styles.cardWrap}>
              <CardField
                postalCodeEnabled={false}
                onCardChange={(d) => setCardComplete(d.complete)}
                style={styles.cardField}
                cardStyle={{
                  textColor: "#153F33",
                  placeholderColor: "#999999",
                  backgroundColor: "#FFFFFF",
                  borderColor: "#E0E0E0",
                  borderWidth: 0,
                  borderRadius: 0,
                }}
              />
            </View>
          ) : (
            <Text style={styles.errorText}>Stripe is not initialized.</Text>
          )}

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <View style={styles.buttonRow}>
            <Pressable
              onPress={handlePay}
              style={[
                styles.payPrimary,
                loading || (showCardForm && !cardComplete) ? styles.payDisabled : null,
              ]}
              disabled={loading || (showCardForm && !cardComplete)}
            >
              <Text style={styles.payPrimaryText}>{loading ? "Processing…" : OUTCOME_FEE_COPY.ctaPay}</Text>
            </Pressable>
            <Pressable onPress={handleSkip} style={styles.skipSecondary} disabled={loading}>
              <Text style={styles.skipSecondaryText}>{OUTCOME_FEE_COPY.ctaSkip}</Text>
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
  /** Mirrors My Claims “Recovered” summary card */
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
    shadowColor: "#0C1C16",
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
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
    fontWeight: "800" as const,
    color: colors.textMuted,
  },
  feeAmountValue: {
    fontSize: 38,
    lineHeight: 42,
    fontWeight: "900" as const,
    color: colors.primary,
    textAlign: "center" as const,
  },
  savedRow: {
    flexDirection: "row" as const,
    justifyContent: "space-between" as const,
    alignItems: "center" as const,
    marginBottom: 12,
  },
  savedText: { fontSize: 13, color: colors.textMuted },
  savedLink: { fontSize: 13, fontWeight: "800" as const, color: colors.primary },
  cardWrap: {
    marginBottom: 12,
    minHeight: 50,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: 4,
  },
  cardField: { width: "100%", height: 50 } as ViewStyle,
  errorText: { fontSize: 13, color: colors.danger, marginBottom: 10 },
  /** Same row + fills as Active claim Yes / No */
  buttonRow: { flexDirection: "row" as const, gap: 10, marginTop: 4 },
  payPrimary: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center" as const,
  },
  payDisabled: { opacity: 0.6 },
  payPrimaryText: { fontSize: 13, fontWeight: "900" as const, color: "#fff" },
  skipSecondary: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 11,
    alignItems: "center" as const,
    backgroundColor: "#fff",
  },
  skipSecondaryText: { fontSize: 13, fontWeight: "800" as const, color: colors.textMuted },
};
