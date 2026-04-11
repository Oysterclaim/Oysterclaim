import { useEffect, useState } from "react";
import { Modal, Pressable, Text, TextInput, View, type ViewStyle } from "react-native";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  onConfirm: (amountCents: number) => void;
  onCancel: () => void;
};

function parseDollarsToCents(raw: string): number | null {
  const cleaned = raw.replace(/[$,\s]/g, "").trim();
  if (!cleaned) return null;
  const n = Number.parseFloat(cleaned);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}

export function ManualPayoutAmountModal({ visible, onConfirm, onCancel }: Props) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setValue("");
    setError(null);
  }, [visible]);

  if (!visible) return null;

  const handleConfirm = () => {
    const cents = parseDollarsToCents(value);
    if (cents == null || cents < 100) {
      setError("At least $1.");
      return;
    }
    onConfirm(cents);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <View style={styles.amountSummaryCard}>
            <Text style={styles.amountLabel}>How much?</Text>
            <View style={styles.amountValueRow}>
              <Text style={styles.dollarPrefix}>$</Text>
              <TextInput
                value={value}
                onChangeText={(t) => {
                  let next = t.replace(/[^0-9.]/g, "");
                  const dot = next.indexOf(".");
                  if (dot !== -1) {
                    next = next.slice(0, dot + 1) + next.slice(dot + 1).replace(/\./g, "");
                  }
                  setValue(next);
                  setError(null);
                }}
                placeholder=""
                keyboardType="decimal-pad"
                style={styles.amountInput}
                placeholderTextColor={colors.textMuted}
                autoFocus
              />
            </View>
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.buttonRow}>
            <Pressable onPress={handleConfirm} style={styles.primary}>
              <Text style={styles.primaryText}>Continue</Text>
            </Pressable>
            <Pressable onPress={onCancel} style={styles.secondary}>
              <Text style={styles.secondaryText}>Cancel</Text>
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
  /** Same shell as My Claims “Recovered” summary */
  amountSummaryCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.14)",
    borderRadius: 24,
    padding: 18,
    minHeight: 120,
    marginBottom: 8,
    position: "relative" as const,
    justifyContent: "center" as const,
    shadowColor: "#0C1C16",
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  amountLabel: {
    position: "absolute" as const,
    top: 18,
    left: 18,
    fontSize: 12,
    fontWeight: "800" as const,
    color: colors.textMuted,
    textTransform: "uppercase" as const,
    letterSpacing: 0.7,
  },
  amountValueRow: {
    marginTop: 28,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    paddingHorizontal: 12,
    minHeight: 52,
  },
  dollarPrefix: {
    fontSize: 38,
    lineHeight: 44,
    fontWeight: "900" as const,
    color: colors.primary,
    marginRight: 6,
  },
  amountInput: {
    flexShrink: 1,
    minWidth: 72,
    fontSize: 38,
    lineHeight: 44,
    fontWeight: "900" as const,
    color: colors.primary,
    paddingVertical: 8,
  },
  error: { fontSize: 13, color: colors.danger, marginBottom: 8 },
  /** Same as Active claim Yes / No */
  buttonRow: { flexDirection: "row" as const, gap: 10, marginTop: 8 },
  primary: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center" as const,
  },
  primaryText: { fontSize: 13, fontWeight: "900" as const, color: "#fff" },
  secondary: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 11,
    alignItems: "center" as const,
    backgroundColor: "#fff",
  },
  secondaryText: { fontSize: 13, fontWeight: "800" as const, color: colors.textMuted },
};
