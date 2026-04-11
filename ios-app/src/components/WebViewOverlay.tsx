import { Pressable, Text, View } from "react-native";
import type { Step } from "../lib/adapters/types";
import { colors } from "../theme";

type Props = {
  step: Step | null;
  isCaptchaPage?: boolean;
  onSubmit: () => void;
  onExit: () => void;
};

export function WebViewOverlay({ step: _step, isCaptchaPage: _isCaptchaPage = false, onSubmit, onExit }: Props) {
  return (
    <View style={styles.overlay}>
      <View style={styles.content}>
        <View style={styles.actions}>
          <Pressable onPress={onExit} style={styles.exitButton}>
            <Text style={styles.exitButtonText}>Not now</Text>
          </Pressable>
          <Pressable onPress={onSubmit} style={styles.submitButton}>
            <Text style={styles.submitButtonText}>I submitted</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = {
  overlay: {
    backgroundColor: "rgba(255,255,255,0.98)",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 8,
  },
  content: {
    alignItems: "center" as const,
  },
  actions: {
    flexDirection: "row" as const,
    gap: 10,
    width: "100%" as const,
  },
  exitButton: {
    flex: 1,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center" as const,
  },
  exitButtonText: {
    fontSize: 14,
    fontWeight: "700" as const,
    color: colors.textMuted,
  },
  submitButton: {
    flex: 2,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center" as const,
  },
  submitButtonText: {
    fontSize: 15,
    fontWeight: "900" as const,
    color: "#fff",
  },
};
