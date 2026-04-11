import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, Text, View } from "react-native";
import { colors } from "../theme";

export type PickerOption = {
  value: string;
  label: string;
};

type Props = {
  label: string;
  placeholder?: string;
  value: string;
  options: PickerOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
};

export function OptionPickerField({
  label,
  placeholder = "Select",
  value,
  options,
  onChange,
  disabled = false,
}: Props) {
  const [open, setOpen] = useState(false);

  const selected = useMemo(() => {
    return options.find((item) => item.value === value) || null;
  }, [options, value]);

  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={() => {
          if (!disabled) setOpen(true);
        }}
        style={[styles.input, disabled && styles.inputDisabled]}
      >
        <Text style={[styles.inputText, !selected && styles.placeholderText]}>
          {selected ? selected.label : placeholder}
        </Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.overlay} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>{label}</Text>
            <FlatList
              data={options}
              keyExtractor={(item) => item.value}
              renderItem={({ item }) => {
                const active = item.value === value;
                return (
                  <Pressable
                    style={[styles.optionRow, active && styles.optionRowActive]}
                    onPress={() => {
                      onChange(item.value);
                      setOpen(false);
                    }}
                  >
                    <Text style={[styles.optionText, active && styles.optionTextActive]}>{item.label}</Text>
                    <Text style={[styles.optionCheck, active && styles.optionCheckActive]}>{active ? "[x]" : "[ ]"}</Text>
                  </Pressable>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = {
  label: { fontSize: 13, fontWeight: "700" as const, color: colors.primary, marginBottom: 6 },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  inputDisabled: { opacity: 0.55 },
  inputText: { fontSize: 15, color: colors.primary },
  placeholderText: { color: "rgba(21,63,51,0.45)" },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center" as const,
    paddingHorizontal: 20,
  },
  sheet: {
    maxHeight: "72%" as const,
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 8,
  },
  sheetTitle: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    fontWeight: "800" as const,
    color: colors.primary,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  optionRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(21,63,51,0.08)",
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
  },
  optionRowActive: { backgroundColor: "rgba(33,122,85,0.08)" },
  optionText: { fontSize: 15, color: colors.primary },
  optionTextActive: { fontWeight: "800" as const },
  optionCheck: { fontSize: 14, color: "rgba(21,63,51,0.45)" },
  optionCheckActive: { color: colors.secondary },
};
