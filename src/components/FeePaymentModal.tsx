import { Modal, Pressable, Text, View, type ViewStyle } from "react-native";
import { emitAppEvent } from "../lib/appEvents";
import { isDonationEnabled } from "../lib/donations";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  claimId?: string | null;
  amountCents: number;
  onSuccess: () => void;
  onCancel: () => void;
};

export function FeePaymentModal({ visible, claimId, amountCents, onCancel }: Props) {
  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <Text style={styles.title}>Support Oyster</Text>
          <Text style={styles.body}>
            {isDonationEnabled()
              ? "Opening the secure donation page failed. Try again from the heart button."
              : "Add EXPO_PUBLIC_OYSTER_DONATION_URL to enable one-tap donations without adding card collection to the app."}
          </Text>
          <Pressable
            onPress={() => {
              void emitAppEvent("donation_unavailable_dismissed", {
                properties: {
                  claim_id: claimId ?? null,
                  suggested_amount_cents: amountCents,
                },
              });
              onCancel();
            }}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>Got it</Text>
          </Pressable>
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
    padding: 22,
  },
  modal: {
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 22,
    width: "100%",
    maxWidth: 360,
  } as ViewStyle,
  title: {
    fontSize: 22,
    fontWeight: "900" as const,
    color: colors.primary,
    marginBottom: 10,
  },
  body: {
    fontSize: 15,
    color: colors.textMuted,
    lineHeight: 22,
    marginBottom: 20,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "900" as const,
  },
};
