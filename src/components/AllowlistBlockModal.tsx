import { Linking, Modal, Pressable, Text, View } from "react-native";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  blockedUrl: string;
  onOpenBrowser: () => void;
  onBackToQueue: () => void;
};

export function AllowlistBlockModal({ visible, blockedUrl, onOpenBrowser, onBackToQueue }: Props) {
  const hostname = blockedUrl.startsWith("http") ? new URL(blockedUrl).hostname : blockedUrl;

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <Text style={styles.title}>Page not supported</Text>
          <Text style={styles.message}>
            This page isn't supported in Claimly yet. You can open it in your browser instead.
          </Text>
          <Text style={styles.url}>{hostname}</Text>

          <View style={styles.buttons}>
            <Pressable onPress={onOpenBrowser} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Open in browser</Text>
            </Pressable>
            <Pressable onPress={onBackToQueue} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Back to queue</Text>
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
    borderRadius: 20,
    padding: 24,
    width: "100%" as const,
    maxWidth: 400,
  },
  title: {
    fontSize: 20,
    fontWeight: "900" as const,
    color: colors.primary,
    marginBottom: 12,
    textAlign: "center" as const,
  },
  message: {
    fontSize: 14,
    color: colors.textMuted,
    lineHeight: 20,
    marginBottom: 8,
    textAlign: "center" as const,
  },
  url: {
    fontSize: 12,
    color: colors.textMuted,
    fontFamily: "monospace",
    marginBottom: 20,
    textAlign: "center" as const,
  },
  buttons: {
    gap: 10,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "900" as const,
  },
  secondaryButton: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  secondaryButtonText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: "700" as const,
  },
};
