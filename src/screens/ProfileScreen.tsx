import { useCallback, useEffect, useState } from "react";
import { Alert, Linking, Pressable, SafeAreaView, ScrollView, Text, TextInput, View } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/types";
import { useAuth } from "../contexts/AuthContext";
import { colors } from "../theme";
import { readProfile, writeProfile, type ProfileData } from "../storage/profile";
import { listVaultItems, deleteSecret, type VaultItem, type SecretType } from "../storage/vault";
import { setOnboardingCompleted, resetOnboarding } from "../storage/onboarding";

type Props = NativeStackScreenProps<RootStackParamList, "Profile">;

function formatSecretType(type: SecretType): string {
  const map: Record<SecretType, string> = {
    claim_id: "Claim ID",
    pin: "PIN",
    account_number: "Account Number",
    ssn_last4: "SSN Last 4",
    vin: "VIN",
    vin_last7: "VIN (last 7)",
    other: "Other",
  };
  return map[type] || type;
}

export function ProfileScreen({ navigation }: Props) {
  const { signOut } = useAuth();
  const [profile, setProfile] = useState<ProfileData>({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    street: "",
    city: "",
    region: "",
    postalCode: "",
    country: "US",
  });
  const [vaultItems, setVaultItems] = useState<VaultItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [p, v] = await Promise.all([readProfile(), listVaultItems()]);
      if (cancelled) return;
      setProfile(p);
      setVaultItems(v);
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const saveProfile = useCallback(async () => {
    setSaving(true);
    try {
      await writeProfile(profile);
      Alert.alert("Saved", "Your profile has been updated.");
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }, [profile]);

  const handleDeleteSecret = useCallback(async (secretType: SecretType) => {
    Alert.alert("Delete secret?", `This will remove the stored ${formatSecretType(secretType)}.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteSecret(secretType);
            const updated = await listVaultItems();
            setVaultItems(updated);
            Alert.alert("Deleted", "Secret removed from vault.");
          } catch (err) {
            Alert.alert("Error", err instanceof Error ? err.message : "Could not delete secret.");
          }
        },
      },
    ]);
  }, []);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.container}>
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.headerBack}>
          <Text style={styles.headerBackText}>←</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Profile</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Basic Info</Text>
          <Text style={styles.sectionSubtitle}>Used to prefill claim forms</Text>

          <View style={styles.field}>
            <Text style={styles.label}>First Name</Text>
            <TextInput
              style={styles.input}
              value={profile.firstName}
              onChangeText={(text) => setProfile({ ...profile, firstName: text })}
              placeholder="John"
              placeholderTextColor="rgba(21,63,51,0.40)"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Last Name</Text>
            <TextInput
              style={styles.input}
              value={profile.lastName}
              onChangeText={(text) => setProfile({ ...profile, lastName: text })}
              placeholder="Doe"
              placeholderTextColor="rgba(21,63,51,0.40)"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              value={profile.email}
              onChangeText={(text) => setProfile({ ...profile, email: text })}
              placeholder="john@example.com"
              placeholderTextColor="rgba(21,63,51,0.40)"
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Phone</Text>
            <TextInput
              style={styles.input}
              value={profile.phone}
              onChangeText={(text) => setProfile({ ...profile, phone: text })}
              placeholder="(555) 123-4567"
              placeholderTextColor="rgba(21,63,51,0.40)"
              keyboardType="phone-pad"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Street Address</Text>
            <TextInput
              style={styles.input}
              value={profile.street}
              onChangeText={(text) => setProfile({ ...profile, street: text })}
              placeholder="123 Main St"
              placeholderTextColor="rgba(21,63,51,0.40)"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>City</Text>
            <TextInput
              style={styles.input}
              value={profile.city}
              onChangeText={(text) => setProfile({ ...profile, city: text })}
              placeholder="New York"
              placeholderTextColor="rgba(21,63,51,0.40)"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>State / Region</Text>
            <TextInput
              style={styles.input}
              value={profile.region}
              onChangeText={(text) => setProfile({ ...profile, region: text })}
              placeholder="NY"
              placeholderTextColor="rgba(21,63,51,0.40)"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Postal Code</Text>
            <TextInput
              style={styles.input}
              value={profile.postalCode}
              onChangeText={(text) => setProfile({ ...profile, postalCode: text })}
              placeholder="10001"
              placeholderTextColor="rgba(21,63,51,0.40)"
            />
          </View>

          <Pressable onPress={() => void saveProfile()} disabled={saving} style={styles.saveButton}>
            <Text style={styles.saveButtonText}>{saving ? "Saving..." : "Save Profile"}</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Encrypted Secrets</Text>
          <Text style={styles.sectionSubtitle}>
            Secrets collected from WebView forms. Encrypted on-device. Auto-updates as you file claims.
          </Text>

          {vaultItems.length === 0 ? (
            <View style={styles.emptyVault}>
              <Text style={styles.emptyVaultText}>No secrets stored yet.</Text>
              <Text style={styles.emptyVaultSubtext}>
                Secrets will appear here automatically as you enter them in claim forms.
              </Text>
            </View>
          ) : (
            vaultItems.map((item) => (
              <View key={item.secretType} style={styles.vaultItem}>
                <View style={styles.vaultItemContent}>
                  <Text style={styles.vaultItemType}>{formatSecretType(item.secretType)}</Text>
                  <Text style={styles.vaultItemHint}>{item.displayHint}</Text>
                  <Text style={styles.vaultItemMeta}>
                    Last used: {item.lastUsedAt ? new Date(item.lastUsedAt).toLocaleDateString() : "Never"}
                  </Text>
                </View>
                <Pressable
                  onPress={() => void handleDeleteSecret(item.secretType)}
                  style={styles.deleteButton}
                >
                  <Text style={styles.deleteButtonText}>Delete</Text>
                </Pressable>
              </View>
            ))
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Legal</Text>
          <Text style={styles.sectionSubtitle}>Privacy and terms</Text>
          <Pressable
            onPress={() => Linking.openURL("https://main.claimly-app.pages.dev/privacy")}
            style={styles.legalLink}
          >
            <Text style={styles.legalLinkText}>Privacy Policy</Text>
            <Text style={styles.legalLinkArrow}>→</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Developer</Text>
          <Text style={styles.sectionSubtitle}>Temporary options for testing. Remove before release.</Text>
          <Pressable
            onPress={async () => {
              await setOnboardingCompleted();
              Alert.alert("Done", "You're marked onboarded. Restart the app to skip onboarding.");
            }}
            style={styles.devButton}
          >
            <Text style={styles.devButtonText}>Mark me onboarded</Text>
          </Pressable>
          <Pressable
            onPress={async () => {
              await resetOnboarding();
              Alert.alert("Done", "Onboarding reset. Restart the app to see onboarding again.");
            }}
            style={styles.devButton}
          >
            <Text style={styles.devButtonText}>Reset onboarding</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              Alert.alert("Sign out?", "You'll need to sign in or sign up again.", [
                { text: "Cancel", style: "cancel" },
                { text: "Sign out", style: "destructive", onPress: () => void signOut() },
              ]);
            }}
            style={[styles.devButton, styles.devButtonDanger]}
          >
            <Text style={styles.devButtonText}>Sign out (temporary)</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingHorizontal: 18,
    paddingTop: 36,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    backgroundColor: colors.bg,
  },
  headerBack: { width: 44, height: 36, alignItems: "center" as const, justifyContent: "center" as const },
  headerBackText: { fontSize: 18, fontWeight: "900" as const, color: colors.primary },
  headerTitle: { fontSize: 20, fontWeight: "900" as const, color: colors.primary },
  container: { padding: 18, paddingBottom: 36 },
  loadingText: { textAlign: "center" as const, color: colors.textMuted, marginTop: 40 },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 20, fontWeight: "900" as const, color: colors.primary, marginBottom: 4 },
  sectionSubtitle: { fontSize: 13, color: colors.textMuted, marginBottom: 16 },
  field: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: "700" as const, color: colors.primary, marginBottom: 6 },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.primary,
  },
  saveButton: {
    marginTop: 8,
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  saveButtonText: { fontSize: 15, fontWeight: "900" as const, color: "#fff" },
  emptyVault: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 20,
    alignItems: "center" as const,
  },
  emptyVaultText: { fontSize: 14, fontWeight: "700" as const, color: colors.primary, marginBottom: 4 },
  emptyVaultSubtext: { fontSize: 13, color: colors.textMuted, textAlign: "center" as const },
  vaultItem: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
  },
  vaultItemContent: { flex: 1 },
  vaultItemType: { fontSize: 15, fontWeight: "800" as const, color: colors.primary, marginBottom: 4 },
  vaultItemHint: { fontSize: 14, color: colors.textMuted, marginBottom: 4, fontFamily: "monospace" },
  vaultItemMeta: { fontSize: 12, color: colors.textMuted },
  deleteButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(180,35,24,0.25)",
    backgroundColor: colors.dangerBg,
  },
  deleteButtonText: { fontSize: 13, fontWeight: "700" as const, color: colors.danger },
  legalLink: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  legalLinkText: { fontSize: 15, fontWeight: "700" as const, color: colors.primary },
  legalLinkArrow: { fontSize: 16, color: colors.textMuted },
  devButton: {
    marginBottom: 10,
    backgroundColor: colors.border,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center" as const,
  },
  devButtonDanger: { backgroundColor: colors.dangerBg, borderWidth: 1, borderColor: "rgba(180,35,24,0.25)" },
  devButtonText: { fontSize: 14, fontWeight: "700" as const, color: colors.primary },
};
