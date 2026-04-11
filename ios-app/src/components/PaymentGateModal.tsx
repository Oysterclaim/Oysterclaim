import { useState } from "react";
import { Modal, Pressable, Text, View, type ViewStyle } from "react-native";
import { CardField, useStripe } from "@stripe/stripe-react-native";
import { setPaymentMethodVerified } from "../storage/payment";
import { verifyCard } from "../lib/paymentApi";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  claimId: string;
  onSuccess: (claimId: string) => void;
  onCancel: () => void;
};

const VERIFY_ERROR = "Card could not be verified. Try another card.";

export function PaymentGateModal({ visible, claimId, onSuccess, onCancel }: Props) {
  const [step, setStep] = useState<"explain" | "card">("explain");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cardComplete, setCardComplete] = useState(false);
  const stripe = useStripe();
  const { createToken, createPaymentMethod } = stripe || {};

  if (__DEV__ && step === "card" && (!stripe || !createToken || !createPaymentMethod)) {
    console.warn("[PaymentGateModal] Stripe not initialized. Check StripeProvider publishableKey.");
  }

  if (!visible) return null;

  const handleAddCard = () => {
    setError(null);
    setStep("card");
  };

  const handleVerifyAndAdd = async () => {
    if (!cardComplete || !createToken || !createPaymentMethod) {
      setError("Please complete your card details.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { token, error: tokenError } = await createToken({ type: "Card" });
      if (tokenError?.message) {
        setError(tokenError.message ?? VERIFY_ERROR);
        setLoading(false);
        return;
      }
      if (!token?.id) {
        setError(VERIFY_ERROR);
        setLoading(false);
        return;
      }
      const { paymentMethod, error: pmError } = await createPaymentMethod({
        paymentMethodType: "Card",
        paymentMethodData: {
          token: token.id,
        },
      });
      if (pmError?.message) {
        setError(pmError.message ?? VERIFY_ERROR);
        setLoading(false);
        return;
      }
      if (!paymentMethod?.id) {
        setError(VERIFY_ERROR);
        setLoading(false);
        return;
      }
      const result = await verifyCard(paymentMethod.id, claimId);
      if (!result.ok) {
        setError(result.message ?? VERIFY_ERROR);
        setLoading(false);
        return;
      }
      await setPaymentMethodVerified(paymentMethod.id);
      onSuccess(claimId);
      setStep("explain");
      setError(null);
      setCardComplete(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : VERIFY_ERROR);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setStep("explain");
    setError(null);
    setCardComplete(false);
    onCancel();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleCancel}>
      <View style={styles.overlay}>
        <View style={styles.modal}>
          {step === "explain" ? (
            <>
              <Text style={styles.title}>Add payment method</Text>
              <Text style={styles.body}>
                Save a card if you want to support Oyster later after a successful payout. You can always skip this for
                now.
              </Text>
              <View style={styles.actions}>
                <Pressable onPress={handleCancel} style={styles.cancelButton} disabled={loading}>
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </Pressable>
                <Pressable onPress={handleAddCard} style={styles.primaryButton} disabled={loading}>
                  <Text style={styles.primaryButtonText}>Add card</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Text style={styles.title}>Card details</Text>
              {!stripe ? (
                <View style={styles.cardFieldWrap}>
                  <Text style={styles.errorText}>Stripe not initialized. Check your publishable key.</Text>
                </View>
              ) : (
                <View style={styles.cardFieldWrap}>
                  <CardField
                    postalCodeEnabled={false}
                    onCardChange={(details) => {
                      setCardComplete(details.complete);
                      if (__DEV__) console.log("[CardField] Card details:", details);
                    }}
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
              )}
              {error ? <Text style={styles.errorText}>{error}</Text> : null}
              <View style={styles.actions}>
                <Pressable onPress={handleCancel} style={styles.cancelButton} disabled={loading}>
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={handleVerifyAndAdd}
                  style={[styles.primaryButton, (!cardComplete || loading) && styles.primaryButtonDisabled]}
                  disabled={!cardComplete || loading}
                >
                  <Text style={styles.primaryButtonText}>{loading ? "Verifying…" : "Verify & add to queue"}</Text>
                </Pressable>
              </View>
            </>
          )}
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
    padding: 20,
  },
  modal: {
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 20,
    width: "100%",
    maxWidth: 400,
  } as ViewStyle,
  title: {
    fontSize: 20,
    fontWeight: "900" as const,
    color: colors.primary,
    marginBottom: 8,
  },
  body: {
    fontSize: 14,
    color: colors.textMuted,
    lineHeight: 20,
    marginBottom: 20,
  },
  cardFieldWrap: {
    marginBottom: 16,
    minHeight: 50,
    backgroundColor: "#fff",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  cardField: {
    width: "100%",
    height: 50,
  } as ViewStyle,
  errorText: {
    fontSize: 13,
    color: colors.danger,
    marginBottom: 12,
  },
  actions: {
    flexDirection: "row" as const,
    gap: 10,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: "900" as const,
    color: colors.textMuted,
  },
  primaryButton: {
    flex: 2,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  primaryButtonDisabled: {
    opacity: 0.6,
  },
  primaryButtonText: {
    fontSize: 15,
    fontWeight: "900" as const,
    color: "#fff",
  },
};
