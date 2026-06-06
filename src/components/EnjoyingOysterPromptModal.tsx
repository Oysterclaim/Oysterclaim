import { Modal, Pressable, Text, View } from "react-native";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  onYes: () => void;
  onNotReally: () => void;
  onDismiss?: () => void;
};

/**
 * Pre-request filter before any Play in-app review attempt.
 * Negative path stays in-app (Feedback) — never pushes unhappy users to the public store.
 */
export function EnjoyingOysterPromptModal({ visible, onYes, onNotReally, onDismiss }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <Pressable style={styles.overlay} onPress={onDismiss}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.title}>Enjoying Oyster?</Text>
          <Text style={styles.body}>
            Your answer helps us improve the app. We only ask for a public rating when you&apos;re
            having a good experience.
          </Text>
          <Pressable
            onPress={onYes}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryButtonPressed]}
            accessibilityRole="button"
            accessibilityLabel="Yes, I'm enjoying Oyster"
          >
            <Text style={styles.primaryButtonText}>Yes, it&apos;s great</Text>
          </Pressable>
          <Pressable
            onPress={onNotReally}
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && styles.secondaryButtonPressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Not really, send private feedback"
          >
            <Text style={styles.secondaryButtonText}>Not really — tell us privately</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = {
  overlay: {
    flex: 1,
    backgroundColor: "rgba(21,63,51,0.42)",
    justifyContent: "center" as const,
    alignItems: "center" as const,
    padding: 24,
  },
  card: {
    width: "100%" as const,
    maxWidth: 360,
    borderRadius: 20,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 20,
    gap: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: "800" as const,
    color: colors.primary,
    letterSpacing: -0.3,
    textAlign: "center" as const,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.textMuted,
    textAlign: "center" as const,
  },
  primaryButton: {
    marginTop: 4,
    borderRadius: 14,
    backgroundColor: colors.primary,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  primaryButtonPressed: {
    opacity: 0.92,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: "800" as const,
    color: "#fff",
  },
  secondaryButton: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
    paddingVertical: 13,
    alignItems: "center" as const,
  },
  secondaryButtonPressed: {
    backgroundColor: "rgba(21,63,51,0.04)",
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: "700" as const,
    color: colors.primary,
  },
};
