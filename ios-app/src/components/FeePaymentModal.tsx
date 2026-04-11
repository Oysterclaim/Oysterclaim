import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, Text, TextInput, View, type ViewStyle } from "react-native";
import { CardField, useStripe } from "@stripe/stripe-react-native";
import { chargeFee, verifyCard } from "../lib/paymentApi";
import { hasPaymentMethod, setPaymentMethodVerified } from "../storage/payment";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  claimId?: string | null;
  amountCents: number;
  onSuccess: () => void;
  onCancel: () => void;
};

const MIN_DONATION_CENTS = 100; // $1
const MAX_DONATION_CENTS = 500_000; // $5000

function formatDollars(cents: number): string {
  if (cents % 100 === 0) {
    return "$" + String(cents / 100);
  }
  return "$" + (cents / 100).toFixed(2);
}

/** Text for the custom field (no $). */
function centsToEditableString(cents: number): string {
  if (cents % 100 === 0) return String(cents / 100);
  return (cents / 100).toFixed(2);
}

function parseDollarsToCents(raw: string): number | null {
  const t = raw.trim().replace(/^\$/u, "").replace(/[^0-9.]/g, "");
  if (t === "" || t === ".") return null;
  const n = parseFloat(t);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

function normalizeAmountChoice(cents: number): number {
  return Math.max(500, Math.round(cents / 100) * 100);
}

function initialDonationCents(suggestedAmountCents: number): number {
  return Math.min(2000, normalizeAmountChoice(suggestedAmountCents));
}

/** $5–$20 in one row (horizontal); suggested merged if unique (capped at $20). */
function buildAmountChoices(suggestedAmountCents: number): number[] {
  const suggested = Math.min(2000, normalizeAmountChoice(suggestedAmountCents));
  const presets = [500, 1000, 1500, 2000];
  return Array.from(new Set([...presets, suggested])).sort((a, b) => a - b);
}

export function FeePaymentModal({ visible, claimId, amountCents, onSuccess, onCancel }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedAmountCents, setSelectedAmountCents] = useState(() => initialDonationCents(amountCents));
  const [customAmountText, setCustomAmountText] = useState(() =>
    centsToEditableString(initialDonationCents(amountCents)),
  );
  const [requestId, setRequestId] = useState(`support_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
  const [hasSavedCard, setHasSavedCard] = useState(false);
  const [showCardForm, setShowCardForm] = useState(false);
  const [cardComplete, setCardComplete] = useState(false);
  const stripe = useStripe();
  const { createPaymentMethod, createToken } = stripe || {};
  const amountChoices = useMemo(() => buildAmountChoices(amountCents), [amountCents]);

  useEffect(() => {
    if (!visible) return;

    let active = true;

    setLoading(false);
    setError(null);
    const initial = initialDonationCents(amountCents);
    setSelectedAmountCents(initial);
    setCustomAmountText(centsToEditableString(initial));
    setRequestId(`support_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
    setShowCardForm(false);
    setCardComplete(false);

    void hasPaymentMethod().then((value) => {
      if (!active) return;
      setHasSavedCard(value);
      setShowCardForm(!value);
    });

    return () => {
      active = false;
    };
  }, [amountCents, visible]);

  if (!visible) return null;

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
      paymentMethodData: {
        token: token.id,
      },
    });

    if (paymentMethodError?.message) {
      setError(paymentMethodError.message);
      return false;
    }

    if (!paymentMethod?.id) {
      setError("Card could not be verified. Try another card.");
      return false;
    }

    const result = await verifyCard(paymentMethod.id, claimId ?? undefined);
    if (!result.ok) {
      setError(result.message ?? "Card could not be verified. Try another card.");
      return false;
    }

    await setPaymentMethodVerified(paymentMethod.id);
    setHasSavedCard(true);
    setShowCardForm(false);
    setCardComplete(false);
    return true;
  };

  const handleCustomChange = (text: string) => {
    setCustomAmountText(text);
    const parsed = parseDollarsToCents(text);
    if (parsed !== null) {
      const clamped = Math.max(MIN_DONATION_CENTS, Math.min(MAX_DONATION_CENTS, parsed));
      setSelectedAmountCents(clamped);
    }
  };

  const handleCustomBlur = () => {
    const parsed = parseDollarsToCents(customAmountText);
    if (parsed === null) {
      setCustomAmountText(centsToEditableString(selectedAmountCents));
      return;
    }
    const clamped = Math.max(MIN_DONATION_CENTS, Math.min(MAX_DONATION_CENTS, parsed));
    setSelectedAmountCents(clamped);
    setCustomAmountText(centsToEditableString(clamped));
  };

  const handlePayFee = async () => {
    setLoading(true);
    setError(null);
    try {
      const parsed = parseDollarsToCents(customAmountText.trim());
      if (parsed === null) {
        setError(`Enter an amount between $${MIN_DONATION_CENTS / 100} and $${MAX_DONATION_CENTS / 100}.`);
        setLoading(false);
        return;
      }
      const amountToCharge = Math.max(MIN_DONATION_CENTS, Math.min(MAX_DONATION_CENTS, parsed));

      if (showCardForm) {
        const verified = await handleVerifyCard();
        if (!verified) return;
      }

      const result = await chargeFee(claimId, amountToCharge, requestId);
      if (result.ok) {
        onSuccess();
      } else if (!showCardForm && result.message.toLowerCase().includes("no payment method")) {
        setHasSavedCard(false);
        setShowCardForm(true);
        setError("Add a card to complete your donation.");
      } else {
        setError(result.message ?? "Payment failed. Try again.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <Text style={styles.title}>Love Oyster?</Text>
          <Text style={styles.body}>Help keep it free and improving for everyone.</Text>

          <View style={styles.amountRow}>
            {amountChoices.map((choice) => {
              const selected = choice === selectedAmountCents;
              return (
                <Pressable
                  key={choice}
                  onPress={() => {
                    setSelectedAmountCents(choice);
                    setCustomAmountText(centsToEditableString(choice));
                  }}
                  style={({ pressed }) => [
                    styles.amountChip,
                    selected ? styles.amountChipSelected : null,
                    pressed ? styles.amountChipPressed : null,
                  ]}
                  disabled={loading}
                >
                  <Text style={[styles.amountChipText, selected && styles.amountChipTextSelected]} numberOfLines={1}>
                    {formatDollars(choice)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.customSection}>
            <View style={styles.customInputRow}>
              <Text style={styles.customPrefix}>$</Text>
              <TextInput
                value={customAmountText}
                onChangeText={handleCustomChange}
                onBlur={handleCustomBlur}
                placeholder="0"
                placeholderTextColor="rgba(21,63,51,0.35)"
                keyboardType="decimal-pad"
                editable={!loading}
                style={styles.customInput}
              />
            </View>
          </View>

          {!showCardForm && hasSavedCard ? (
            <View style={styles.savedCardRow}>
              <Text style={styles.savedCardText}>Saved Stripe card</Text>
              <Pressable onPress={() => setShowCardForm(true)} disabled={loading}>
                <Text style={styles.savedCardLink}>Use a different card</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {!stripe ? (
                <View style={styles.cardFieldWrap}>
                  <Text style={styles.errorText}>Stripe is not initialized. Check your publishable key.</Text>
                </View>
              ) : (
                <View style={styles.cardFieldWrap}>
                  <CardField
                    postalCodeEnabled={false}
                    onCardChange={(details) => {
                      setCardComplete(details.complete);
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
            </>
          )}

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          <View style={styles.actions}>
            <Pressable onPress={onCancel} style={styles.cancelButton} disabled={loading}>
              <Text style={styles.cancelButtonText}>Not now</Text>
            </Pressable>
            <Pressable
              onPress={handlePayFee}
              style={[
                styles.primaryButton,
                loading || (showCardForm && !cardComplete) ? styles.primaryButtonDisabled : null,
              ]}
              disabled={loading || (showCardForm && !cardComplete)}
            >
              <Text style={styles.primaryButtonText}>
                {loading ? "Processing..." : `Donate ${formatDollars(selectedAmountCents)}`}
              </Text>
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
    padding: 28,
  },
  modal: {
    backgroundColor: "#fff",
    borderRadius: 26,
    paddingHorizontal: 28,
    paddingTop: 32,
    paddingBottom: 28,
    width: "100%",
    maxWidth: 420,
  } as ViewStyle,
  title: {
    fontSize: 24,
    fontWeight: "900" as const,
    color: colors.primary,
    marginBottom: 12,
  },
  body: {
    fontSize: 15,
    color: colors.textMuted,
    lineHeight: 24,
    marginBottom: 28,
  },
  /** One row: $5 $10 $15 $20 beside each other (no wrap to a second row). */
  amountRow: {
    flexDirection: "row" as const,
    alignItems: "stretch" as const,
    gap: 10,
    marginBottom: 16,
  },
  customSection: {
    marginBottom: 24,
  },
  customInputRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    minHeight: 52,
  },
  customPrefix: {
    fontSize: 18,
    fontWeight: "800" as const,
    color: colors.primary,
    marginRight: 4,
  },
  customInput: {
    flex: 1,
    fontSize: 18,
    fontWeight: "800" as const,
    color: colors.primary,
    paddingVertical: 12,
    minHeight: 48,
  },
  amountChip: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
    paddingHorizontal: 6,
    paddingVertical: 16,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  amountChipSelected: {
    borderColor: "rgba(21,63,51,0.35)",
    backgroundColor: "#F3F6F4",
  },
  amountChipPressed: {
    opacity: 0.92,
  },
  amountChipText: {
    fontSize: 18,
    fontWeight: "900" as const,
    color: colors.primary,
  },
  amountChipTextSelected: {
    color: colors.primary,
  },
  savedCardRow: {
    marginBottom: 24,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
  },
  savedCardText: {
    fontSize: 13,
    color: colors.textMuted,
  },
  savedCardLink: {
    fontSize: 13,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  cardFieldWrap: {
    marginBottom: 24,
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
    gap: 12,
    marginTop: 8,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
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
    borderRadius: 14,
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
