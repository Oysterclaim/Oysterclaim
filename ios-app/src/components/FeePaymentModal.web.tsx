import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, Text, TextInput, View, type ViewStyle } from "react-native";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  claimId?: string | null;
  amountCents: number;
  onSuccess: () => void;
  onCancel: () => void;
};

function formatDollars(cents: number): string {
  if (cents % 100 === 0) {
    return "$" + String(cents / 100);
  }
  return "$" + (cents / 100).toFixed(2);
}

function normalizeAmountChoice(cents: number): number {
  return Math.max(500, Math.round(cents / 100) * 100);
}

function initialDonationCents(suggestedAmountCents: number): number {
  return Math.min(2000, normalizeAmountChoice(suggestedAmountCents));
}

function buildAmountChoices(suggestedAmountCents: number): number[] {
  const suggested = Math.min(2000, normalizeAmountChoice(suggestedAmountCents));
  const presets = [500, 1000, 1500, 2000];
  return Array.from(new Set([...presets, suggested])).sort((a, b) => a - b);
}

const MIN_DONATION_CENTS = 100;
const MAX_DONATION_CENTS = 500_000;

function centsToEditableString(cents: number): string {
  if (cents % 100 === 0) return String(cents / 100);
  return (cents / 100).toFixed(2);
}

function parseDollarsToCents(raw: string): number | null {
  const t = raw.trim().replace(/^\$/u, "").replace(/[^0-9.]/g, "");
  if (t === "" || t === ".") return null;
  const n = parseFloat(t);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

export function FeePaymentModal({ visible, claimId: _claimId, amountCents, onSuccess: _onSuccess, onCancel }: Props) {
  const amountChoices = useMemo(() => buildAmountChoices(amountCents), [amountCents]);
  const [selectedAmountCents, setSelectedAmountCents] = useState(() => initialDonationCents(amountCents));
  const [customAmountText, setCustomAmountText] = useState(() =>
    centsToEditableString(initialDonationCents(amountCents)),
  );

  useEffect(() => {
    const initial = initialDonationCents(amountCents);
    setSelectedAmountCents(initial);
    setCustomAmountText(centsToEditableString(initial));
  }, [amountCents, visible]);

  const handleCustomChange = (text: string) => {
    setCustomAmountText(text);
    const parsed = parseDollarsToCents(text);
    if (parsed !== null) {
      const clamped = Math.max(MIN_DONATION_CENTS, Math.min(MAX_DONATION_CENTS, parsed));
      setSelectedAmountCents(clamped);
    }
  };

  const handleCustomBlur = () => {
    const parsed = parseDollarsToCents(customAmountText);
    if (parsed === null) {
      setCustomAmountText(centsToEditableString(selectedAmountCents));
      return;
    }
    const clamped = Math.max(MIN_DONATION_CENTS, Math.min(MAX_DONATION_CENTS, parsed));
    setSelectedAmountCents(clamped);
    setCustomAmountText(centsToEditableString(clamped));
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <Text style={styles.title}>Love Oyster?</Text>
          <Text style={styles.body}>
            Stripe card collection is only available in the native app build. Amount choices are shown here for preview.
          </Text>

          <View style={styles.amountRow}>
            {amountChoices.map((choice) => {
              const selected = choice === selectedAmountCents;
              return (
                <Pressable
                  key={choice}
                  onPress={() => {
                    setSelectedAmountCents(choice);
                    setCustomAmountText(centsToEditableString(choice));
                  }}
                  style={({ pressed }) => [
                    styles.amountChip,
                    selected ? styles.amountChipSelected : null,
                    pressed ? styles.amountChipPressed : null,
                  ]}
                >
                  <Text style={[styles.amountChipText, selected && styles.amountChipTextSelected]} numberOfLines={1}>
                    {formatDollars(choice)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.customSection}>
            <View style={styles.customInputRow}>
              <Text style={styles.customPrefix}>$</Text>
              <TextInput
                value={customAmountText}
                onChangeText={handleCustomChange}
                onBlur={handleCustomBlur}
                placeholder="0"
                placeholderTextColor="rgba(21,63,51,0.35)"
                keyboardType="decimal-pad"
                style={styles.customInput}
              />
            </View>
          </View>

          <View style={styles.actions}>
            <Pressable onPress={onCancel} style={styles.cancelButton}>
              <Text style={styles.cancelButtonText}>Not now</Text>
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
    padding: 28,
  },
  modal: {
    backgroundColor: "#fff",
    borderRadius: 26,
    paddingHorizontal: 28,
    paddingTop: 32,
    paddingBottom: 28,
    width: "100%",
    maxWidth: 420,
  } as ViewStyle,
  title: {
    fontSize: 24,
    fontWeight: "900" as const,
    color: colors.primary,
    marginBottom: 12,
  },
  body: {
    fontSize: 15,
    color: colors.textMuted,
    lineHeight: 24,
    marginBottom: 28,
  },
  amountRow: {
    flexDirection: "row" as const,
    alignItems: "stretch" as const,
    gap: 10,
    marginBottom: 16,
  },
  customSection: {
    marginBottom: 24,
  },
  customInputRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    minHeight: 52,
  },
  customPrefix: {
    fontSize: 18,
    fontWeight: "800" as const,
    color: colors.primary,
    marginRight: 4,
  },
  customInput: {
    flex: 1,
    fontSize: 18,
    fontWeight: "800" as const,
    color: colors.primary,
    paddingVertical: 12,
    minHeight: 48,
  },
  amountChip: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
    paddingHorizontal: 6,
    paddingVertical: 16,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  amountChipSelected: {
    borderColor: "rgba(21,63,51,0.35)",
    backgroundColor: "#F3F6F4",
  },
  amountChipPressed: {
    opacity: 0.92,
  },
  amountChipText: {
    fontSize: 18,
    fontWeight: "900" as const,
    color: colors.primary,
  },
  amountChipTextSelected: {
    color: colors.primary,
  },
  actions: {
    flexDirection: "row" as const,
    gap: 12,
    marginTop: 8,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: "900" as const,
    color: colors.textMuted,
  },
};
