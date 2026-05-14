import { Linking, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { isFdroidBuild } from "../lib/buildChannel";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  onClose: () => void;
};

export function GmailDataUseModal({ visible, onClose }: Props) {
  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade">
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <View style={styles.content}>
            <Text style={styles.title}>How Oyster uses Gmail</Text>
            <Text style={styles.body}>
              We scan for settlement notices, payment emails, dates, claim IDs, and purchase evidence.
            </Text>
            <Text style={styles.body}>
              We use that to find claims and help fill forms.
            </Text>
            <Text style={styles.body}>
              Read-only. We never send, edit, or delete email.
            </Text>
            {isFdroidBuild ? (
              <Text style={styles.body}>
                If you connect Gmail in a future update, that flow would use Google sign-in in the browser and be
                subject to Google terms and policies in addition to ours.
              </Text>
            ) : null}
          </View>

          <View style={styles.actions}>
            <Pressable
              style={styles.linkButton}
              onPress={() => {
                Linking.openURL("https://oysterclaim.com/privacy").catch(() => {});
              }}
            >
              <Text style={styles.linkButtonText}>Open Privacy Policy</Text>
            </Pressable>
            <Pressable style={styles.closeButton} onPress={onClose}>
              <Text style={styles.closeButtonText}>Close</Text>
            </Pressable>
          </View>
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
    width: "100%",
    maxWidth: 400,
    borderRadius: 20,
    backgroundColor: "#fff",
    overflow: "hidden",
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.primary,
    marginBottom: 10,
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.textMuted,
    marginBottom: 12,
  },
  actions: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  linkButton: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: "rgba(21,63,51,0.08)",
  },
  linkButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.primary,
  },
  closeButton: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colors.primary,
  },
  closeButtonText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#fff",
  },
});
