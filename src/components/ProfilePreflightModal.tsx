import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { type ProfileFieldKey } from "../storage/profile";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  missingFields: ProfileFieldKey[];
  onCancel: () => void;
  onOpenProfile?: () => void;
};

export function ProfilePreflightModal({
  visible,
  missingFields: _missingFields,
  onCancel,
  onOpenProfile,
}: Props) {
  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <Text style={styles.title}>Complete profile</Text>
          <Text style={styles.subtitle}>Open your profile to unlock more prefill. You can skip for now.</Text>

          <View style={styles.actions}>
            <Pressable onPress={onCancel} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Not now</Text>
            </Pressable>
            <Pressable onPress={onOpenProfile ?? onCancel} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Open profile</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modal: {
    width: "100%",
    maxWidth: 420,
    maxHeight: "86%",
    backgroundColor: "#fff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: "900",
    color: colors.primary,
  },
  subtitle: {
    marginTop: 6,
    fontSize: 13,
    color: colors.textMuted,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  secondaryButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: "#fff",
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.textMuted,
  },
  primaryButton: {
    flex: 2,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: colors.primary,
  },
  primaryButtonText: {
    fontSize: 14,
    fontWeight: "900",
    color: "#fff",
  },
});
