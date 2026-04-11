import { Modal, Pressable, Text, View, type ViewStyle } from "react-native";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  claimId: string;
  onSuccess: (claimId: string) => void;
  onCancel: () => void;
};

export function PaymentGateModal({ visible, claimId, onSuccess, onCancel }: Props) {
  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <Text style={styles.title}>Web preview limitation</Text>
          <Text style={styles.body}>
            Card collection is only available in the native app build. You can keep testing on web for now and support
            Oyster later from the app if you want to.
          </Text>
          <View style={styles.actions}>
            <Pressable onPress={onCancel} style={styles.cancelButton}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </Pressable>
            <Pressable onPress={() => onSuccess(claimId)} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Continue</Text>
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
    maxWidth: 420,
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
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  primaryButtonText: {
    fontSize: 15,
    fontWeight: "900" as const,
    color: "#fff",
  },
};
