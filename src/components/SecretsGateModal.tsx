import { useState } from "react";
import { Alert, Modal, Pressable, Text, TextInput, View } from "react-native";
import type { Adapter } from "../lib/adapters/types";
import { getSecret, storeSecret, type SecretType } from "../storage/vault";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  adapter: Adapter | null;
  onComplete: () => void;
  onCancel: () => void;
};

function formatSecretType(type: string): string {
  const map: Record<string, string> = {
    claim_id: "Claim ID",
    pin: "PIN",
    account_number: "Account Number",
    ssn_last4: "SSN Last 4",
    vin: "VIN",
    vin_last7: "VIN (last 7)",
    unique_id: "Unique ID",
    passcode: "Passcode",
    class_member_id: "Class Member ID",
    notice_id: "Notice ID",
    claim_number: "Claim Number",
    other: "Other",
  };
  return map[type] || type.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
}

function getPlaceholder(type: string): string {
  if (type === "vin") return "17 characters";
  if (type === "vin_last7") return "Last 7 characters";
  if (type === "ssn_last4") return "Last 4 digits";
  if (type === "pin") return "4-8 digits";
  return "Enter value";
}

export function SecretsGateModal({ visible, adapter, onComplete, onCancel }: Props) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  if (!adapter || !visible) return null;

  const requiredSecrets = adapter.requirements.required_secrets || [];
  if (requiredSecrets.length === 0) {
    onComplete();
    return null;
  }

  const handleSave = async () => {
    setSaving(true);
    try {
      // Validate all fields are filled
      for (const secretType of requiredSecrets) {
        const value = values[secretType]?.trim();
        if (!value) {
          Alert.alert("Missing field", `Please enter ${formatSecretType(secretType)}.`);
          setSaving(false);
          return;
        }
      }

      // Save all secrets to vault
      for (const secretType of requiredSecrets) {
        const value = values[secretType].trim();
        const displayHint = secretType.includes("last") || secretType === "ssn_last4" 
          ? `•••• ${value.slice(-4)}`
          : secretType === "pin" || secretType === "passcode"
          ? `•••• ${value.slice(-4)}`
          : `•••• ${value.slice(-4)}`;
        
        // Map non-standard types to closest standard type for storage
        // Most ID-like types map to "claim_id", PIN-like to "pin"
        let mappedType: SecretType;
        if (secretType === "claim_id" || secretType === "pin" || secretType === "account_number" ||
            secretType === "ssn_last4" || secretType === "vin" || secretType === "vin_last7") {
          mappedType = secretType as SecretType;
        } else if (secretType === "unique_id" || secretType === "class_member_id" || 
                   secretType === "notice_id" || secretType === "claim_number") {
          mappedType = "claim_id"; // Store as claim_id
        } else if (secretType === "passcode") {
          mappedType = "pin"; // Store as pin
        } else {
          mappedType = "other";
        }
        
        await storeSecret(mappedType, value, displayHint);
      }

      setValues({});
      onComplete();
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "Could not save secrets.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <Text style={styles.title}>Required Information</Text>
          <Text style={styles.subtitle}>
            This claim requires some information before you can file. We'll store it securely in your vault.
          </Text>

          <View style={styles.fields}>
            {requiredSecrets.map((secretType) => (
              <View key={secretType} style={styles.field}>
                <Text style={styles.label}>{formatSecretType(secretType)}</Text>
                <TextInput
                  style={styles.input}
                  value={values[secretType] || ""}
                  onChangeText={(text) => setValues({ ...values, [secretType]: text })}
                  placeholder={getPlaceholder(secretType)}
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry={secretType.includes("pin") || secretType === "passcode"}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            ))}
          </View>

          <Pressable onPress={onComplete} style={styles.skipButton} disabled={saving}>
            <Text style={styles.skipButtonText}>Skip — I'll enter on the form</Text>
          </Pressable>

          <View style={styles.actions}>
            <Pressable onPress={onCancel} style={styles.cancelButton} disabled={saving}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </Pressable>
            <Pressable onPress={handleSave} style={styles.saveButton} disabled={saving}>
              <Text style={styles.saveButtonText}>{saving ? "Saving..." : "Save & Continue"}</Text>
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
    maxHeight: "80%",
  },
  title: {
    fontSize: 20,
    fontWeight: "900" as const,
    color: colors.primary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textMuted,
    lineHeight: 20,
    marginBottom: 20,
  },
  fields: {
    gap: 16,
    marginBottom: 24,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: "700" as const,
    color: colors.primary,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.bg,
  },
  skipButton: {
    marginBottom: 12,
    paddingVertical: 10,
    alignItems: "center" as const,
  },
  skipButtonText: {
    fontSize: 13,
    fontWeight: "600" as const,
    color: colors.textMuted,
    textDecorationLine: "underline" as const,
  },
  actions: {
    flexDirection: "row" as const,
    gap: 10,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: "900" as const,
    color: colors.textMuted,
  },
  saveButton: {
    flex: 2,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  saveButtonText: {
    fontSize: 15,
    fontWeight: "900" as const,
    color: "#fff",
  },
};
