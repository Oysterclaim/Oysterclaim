import { useState } from "react";
import { Modal, Pressable, Text, View, type ViewStyle } from "react-native";
import { chargeFee } from "../lib/paymentApi";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  claimId: string;
  amountCents: number;
  onSuccess: () => void;
  onCancel: () => void;
};

function formatDollars(cents: number): string {
  return "$" + (cents / 100).toFixed(2);
}

export function FeePaymentModal({ visible, claimId, amountCents, onSuccess, onCancel }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!visible) return null;

  const handlePayFee = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await chargeFee(claimId, amountCents);
      if (result.ok) {
        onSuccess();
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
          <Text style={styles.title}>You got paid</Text>
          <Text style={styles.body}>
            Pay your 20% fee: {formatDollars(amountCents)}
          </Text>
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          <View style={styles.actions}>
            <Pressable onPress={onCancel} style={styles.cancelButton} disabled={loading}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handlePayFee}
              style={[styles.primaryButton, loading && styles.primaryButtonDisabled]}
              disabled={loading}
            >
              <Text style={styles.primaryButtonText}>{loading ? "Processing…" : "Pay fee"}</Text>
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
    fontSize: 16,
    color: colors.textMuted,
    lineHeight: 22,
    marginBottom: 20,
  },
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
