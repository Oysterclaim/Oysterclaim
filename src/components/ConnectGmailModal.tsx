import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Modal, Pressable, Text, View } from "react-native";
import { useAuth } from "../contexts/AuthContext";
import { startGmailOAuthAsync } from "../lib/gmailAuth";
import { supabase } from "../lib/supabase";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  /** "notification" = bell prompt; "afterCard" = after second-claim card collection */
  variant?: "notification" | "afterCard";
};

export function ConnectGmailModal({
  visible,
  onClose,
  onSuccess,
  variant = "notification",
}: Props) {
  const { session } = useAuth();
  const [loading, setLoading] = useState(false);

  const handleConnect = useCallback(async () => {
    if (!session?.user?.id) return;
    setLoading(true);
    try {
      const result = await startGmailOAuthAsync();
      if ("error" in result) {
        if (result.error !== "cancelled") {
          Alert.alert("Couldn't connect Gmail", result.error);
        }
        return;
      }
      const { error } = await supabase
        .from("gmail_tokens")
        .upsert(
          { user_id: session.user.id, refresh_token: result.refreshToken },
          { onConflict: "user_id" }
        );
      if (error) {
        Alert.alert("Error", "Gmail connected but saving failed. Try again from Profile.");
        return;
      }
      onSuccess?.();
      onClose();
    } finally {
      setLoading(false);
    }
  }, [session?.user?.id, onSuccess, onClose]);

  if (!visible) return null;

  const isAfterCard = variant === "afterCard";
  const title = isAfterCard ? "Connect Gmail to track payouts" : "Connect Gmail";
  const message = isAfterCard
    ? "Connect Gmail so we can track when you're paid and charge the fee. Just a few steps."
    : "Connect Gmail to track settlements and get notified when you get paid. Just a few steps.";

  return (
    <Modal visible={visible} transparent animationType="fade">
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <Pressable
            style={[styles.primaryButton, loading && styles.buttonDisabled]}
            onPress={() => void handleConnect()}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.primaryButtonText}>Connect Gmail</Text>
            )}
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={onClose} disabled={loading}>
            <Text style={styles.secondaryButtonText}>{isAfterCard ? "Not now" : "Skip for now"}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = {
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
    lineHeight: 22,
    marginBottom: 20,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center" as const,
    marginBottom: 10,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: "800" as const,
    color: "#fff",
  },
  secondaryButton: {
    paddingVertical: 12,
    alignItems: "center" as const,
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: "700" as const,
    color: colors.primary,
  },
  buttonDisabled: { opacity: 0.7 },
};
