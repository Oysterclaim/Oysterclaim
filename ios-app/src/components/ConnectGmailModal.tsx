import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  /** "notification" = bell prompt; "afterCard" = legacy payment follow-up; "claimUnlock" = post-claim volume gate */
  variant?: "notification" | "afterCard" | "claimUnlock";
};

export function ConnectGmailModal({
  visible,
  onClose,
  variant = "notification",
}: Props) {
  if (!visible) return null;

  const title = variant === "claimUnlock" ? "Gmail unlock soon" : "Gmail soon";

  return (
    <Modal visible={visible} transparent animationType="fade">
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>Coming soon. Keep going.</Text>
          <Pressable style={styles.primaryButton} onPress={onClose}>
            <Text style={styles.primaryButtonText}>Continue</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    width: "100%",
    maxWidth: 340,
  },
  title: {
    fontSize: 20,
    fontWeight: "800" as const,
    color: colors.primary,
    marginBottom: 10,
  },
  message: {
    fontSize: 15,
    color: colors.textMuted,
    lineHeight: 20,
    marginBottom: 16,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: "800" as const,
    color: "#fff",
  },
});
