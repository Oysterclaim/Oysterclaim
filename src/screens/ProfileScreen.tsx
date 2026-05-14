import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/types";
import { colors } from "../theme";
import { AppScreenHeader } from "../components/AppScreenHeader";
import { ConnectGmailModal } from "../components/ConnectGmailModal";
import { DonationSuccessModal } from "../components/DonationSuccessModal";
import { FeePaymentModal } from "../components/FeePaymentModal";
import { GmailDataUseModal } from "../components/GmailDataUseModal";
import { useAuth } from "../contexts/AuthContext";
import { useGmailConnected } from "../hooks/useGmailConnected";
import { getCachedClaimCatalog } from "../lib/claimCatalog";
import { ENABLE_STRIPE } from "../lib/featureFlags";
import { isFdroidBuild } from "../lib/buildChannel";
import { disconnectGmailAsync } from "../lib/gmailConnection";
import { invalidateProfileDerivedScreenCaches } from "../lib/screenCacheInvalidation";
import {
  getCachedProfile,
  hasCachedProfile,
  readProfile,
  validateProfileAddress,
  writeProfile,
  type ProfileData,
} from "../storage/profile";
import { deleteSecret, listVaultItems, type SecretType, type VaultItem } from "../storage/vault";
import { resetLocalAppExperience } from "../storage/appReset";
import { OptionPickerField } from "../components/OptionPickerField";
import { formatPostalForCountry, getCountryOptions, getRegionOptions } from "../lib/geo";
import { triggerEmailDiscoveryScan } from "../lib/emailDiscovery";
import { emitAppEvent } from "../lib/appEvents";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { AppBottomNav, APP_BOTTOM_NAV_SPACE } from "../components/AppBottomNav";
import { requestOnboardingReset } from "../lib/onboardingResetSignal";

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

function formatSecretScope(claimId: string | null): string {
  if (!claimId) return "Scope: Global";
  const claim = getCachedClaimCatalog().find((item) => item.claim_id === claimId);
  if (!claim) return `Scope: ${claimId}`;
  return `Scope: ${claim.title}`;
}

const DEFAULT_PROFILE: ProfileData = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  street: "",
  city: "",
  region: "",
  postalCode: "",
  country: "US",
};

export function ProfileScreen({ navigation }: Props) {
  const { session, signOut } = useAuth();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const roomy = width > 430;
  const horizontalPad = compact ? 14 : roomy ? 24 : 18;
  const [profile, setProfile] = useState<ProfileData>({ ...DEFAULT_PROFILE, ...getCachedProfile() });
  const [vaultItems, setVaultItems] = useState<VaultItem[]>([]);
  const [loading, setLoading] = useState(!hasCachedProfile());
  const [saving, setSaving] = useState(false);
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [showDataUseModal, setShowDataUseModal] = useState(false);
  const [disconnectingGmail, setDisconnectingGmail] = useState(false);
  const [resettingApp, setResettingApp] = useState(false);
  const [feeModal, setFeeModal] = useState<{ claimId?: string | null; amountCents: number } | null>(null);
  const [successVisible, setSuccessVisible] = useState(false);
  const lastSavedEmailRef = useRef("");
  const { connected: gmailConnected, loading: gmailLoading, refetch: refetchGmailConnection } = useGmailConnected();

  const countryOptions = useMemo(
    () => getCountryOptions().map((item) => ({ value: item.code, label: item.label })),
    [],
  );
  const regionOptions = useMemo(
    () => getRegionOptions(profile.country).map((item) => ({ value: item.code, label: item.label })),
    [profile.country],
  );

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [p, v] = await Promise.all([readProfile(), listVaultItems()]);
        if (!active) return;
        setProfile({ ...DEFAULT_PROFILE, ...p });
        lastSavedEmailRef.current = String(p.email ?? "").trim().toLowerCase();
        setVaultItems(v);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const saveProfile = useCallback(async () => {
    const addressError = validateProfileAddress(profile);
    if (addressError) {
      Alert.alert("Check address", addressError);
      return;
    }

    setSaving(true);
    try {
      await writeProfile(profile);
      invalidateProfileDerivedScreenCaches();
      const nextEmail = String(profile.email ?? "").trim().toLowerCase();
      const prevEmail = lastSavedEmailRef.current;
      if (nextEmail && nextEmail !== prevEmail) {
        void triggerEmailDiscoveryScan({ email: nextEmail, trigger: "profile_email_change" });
      }
      lastSavedEmailRef.current = nextEmail;
      void emitAppEvent("profile_saved", {
        properties: {
          has_email: Boolean(nextEmail),
          has_phone: Boolean(String(profile.phone || "").trim()),
          country: profile.country,
          region: profile.region,
        },
      });
      Alert.alert("Saved", "Profile updated.");
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }, [profile]);

  const handleDeleteSecret = useCallback(async (item: VaultItem) => {
    const scopeSuffix = item.claimId ? ` for ${item.claimId}` : "";
    Alert.alert("Delete secret?", `Remove stored ${formatSecretType(item.secretType)}${scopeSuffix}.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteSecret(item.secretType, { claimId: item.claimId });
            const updated = await listVaultItems();
            setVaultItems(updated);
          } catch (err) {
            Alert.alert("Error", err instanceof Error ? err.message : "Could not delete secret.");
          }
        },
      },
    ]);
  }, []);

  const handleDisconnectGmail = useCallback(() => {
    if (!session?.user?.id || disconnectingGmail) return;
    Alert.alert(
      "Disconnect Gmail?",
      "Oyster will stop Gmail scans and delete your stored Gmail token.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Disconnect",
          style: "destructive",
          onPress: async () => {
            setDisconnectingGmail(true);
            try {
              const result = await disconnectGmailAsync(session.user.id);
              if (!result.ok) {
                Alert.alert("Couldn't disconnect Gmail", result.error ?? "Unknown error.");
                return;
              }
              await refetchGmailConnection({ force: true });
              if (result.alreadyDisconnected) {
                Alert.alert("Already disconnected", "No Gmail connection was found for this account.");
                return;
              }
              Alert.alert("Disconnected", "Gmail access removed.");
            } finally {
              setDisconnectingGmail(false);
            }
          },
        },
      ],
    );
  }, [disconnectingGmail, refetchGmailConnection, session?.user?.id]);

  const handleRestartOnboarding = useCallback(() => {
    if (resettingApp) return;
    Alert.alert(
      "Restart onboarding?",
      "This will erase your local app history on this device (profile, queued claims, saved IDs, and progress) and restart the app like a new user.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Restart",
          style: "destructive",
          onPress: async () => {
            setResettingApp(true);
            try {
              await signOut();
              await resetLocalAppExperience();
              requestOnboardingReset();
            } finally {
              setResettingApp(false);
            }
          },
        },
      ],
    );
  }, [resettingApp, signOut]);

  return (
    <SafeAreaView style={styles.safe}>
      <AppScreenHeader horizontalPad={horizontalPad} />

      <ScrollView contentContainerStyle={[styles.container, { paddingHorizontal: horizontalPad, paddingBottom: APP_BOTTOM_NAV_SPACE }]}>
        {loading ? <View style={styles.loadingSpacer} /> : null}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Profile</Text>
          <Text style={[styles.sectionSubtitle, styles.profileSectionSubtitle]}>Details used to auto-fill your claims</Text>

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
            <OptionPickerField
              label="Country"
              value={profile.country}
              onChange={(value) => setProfile({ ...profile, country: value, region: "" })}
              options={countryOptions}
              placeholder="Select country"
            />
          </View>

          <View style={styles.field}>
            <OptionPickerField
              label={profile.country === "CA" ? "Province" : "State / Region"}
              value={profile.region}
              onChange={(value) => setProfile({ ...profile, region: value })}
              options={regionOptions}
              placeholder={profile.country === "CA" ? "Select province" : "Select state"}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Postal Code</Text>
            <TextInput
              style={styles.input}
              value={profile.postalCode}
              onChangeText={(text) =>
                setProfile({
                  ...profile,
                  postalCode: formatPostalForCountry(profile.country, text),
                })
              }
              placeholder={profile.country === "CA" ? "A1A 1A1" : "10001"}
              placeholderTextColor="rgba(21,63,51,0.40)"
              autoCapitalize={profile.country === "CA" ? "characters" : "none"}
            />
          </View>

          <Pressable onPress={() => void saveProfile()} disabled={saving} style={styles.saveButton}>
            <Text style={styles.saveButtonText}>{saving ? "Saving..." : "Save"}</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Secrets</Text>
          <Text style={styles.sectionSubtitle}>100% local storage (encrypted on-device)</Text>

          {vaultItems.length === 0 ? (
            <View style={styles.emptyVault}>
              <Text style={styles.emptyVaultSubtext}>Saved from claim forms when needed. Stored only on this device.</Text>
            </View>
          ) : (
            vaultItems.map((item) => (
              <View key={`${item.secretType}:${item.claimId ?? "global"}`} style={styles.vaultItem}>
                <View style={styles.vaultItemContent}>
                  <Text style={styles.vaultItemType}>{formatSecretType(item.secretType)}</Text>
                  <Text style={styles.vaultItemHint}>{item.displayHint}</Text>
                  <Text style={styles.vaultItemMeta}>{formatSecretScope(item.claimId)}</Text>
                </View>
                <Pressable onPress={() => void handleDeleteSecret(item)} style={styles.deleteButton}>
                  <Text style={styles.deleteButtonText}>Delete</Text>
                </Pressable>
              </View>
            ))
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Gmail</Text>
          <Text style={styles.sectionSubtitle}>
            {gmailLoading
              ? "Checking Gmail..."
              : gmailConnected
                ? "Connected for hidden-settlement discovery."
                : "Connect Gmail to find hidden settlements."}
          </Text>
          {isFdroidBuild ? (
            <Text style={styles.fdroidOAuthHint}>
              If Gmail connection is offered later, it would use Google services in the browser and be subject to
              Google terms as well as ours.
            </Text>
          ) : null}
          {gmailConnected ? (
            <>
              <Pressable
                onPress={() => setShowDataUseModal(true)}
                style={[styles.accountSubtleButton, styles.accountSubtleButtonSpacing]}
                disabled={disconnectingGmail}
              >
                <Text style={styles.accountSubtleButtonText}>How data is used</Text>
              </Pressable>
              <Pressable
                onPress={handleDisconnectGmail}
                style={styles.accountSubtleButton}
                disabled={disconnectingGmail}
              >
                <Text style={styles.accountSubtleButtonText}>
                  {disconnectingGmail ? "Disconnecting..." : "Disconnect Gmail"}
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Pressable
                onPress={() => {
                  void emitAppEvent("gmail_connect_prompted", {
                    properties: {
                      source: "profile",
                    },
                  });
                  setShowConnectModal(true);
                }}
                style={[styles.accountSubtleButton, styles.accountSubtleButtonSpacing]}
              >
                <Text style={styles.accountSubtleButtonText}>Connect Gmail</Text>
              </Pressable>
              <Pressable onPress={() => setShowDataUseModal(true)} style={styles.accountSubtleButton}>
                <Text style={styles.accountSubtleButtonText}>How data is used</Text>
              </Pressable>
            </>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Legal</Text>
          <Pressable
            onPress={() => Linking.openURL("https://oysterclaim.com/privacy")}
            style={[styles.legalLink, styles.legalLinkSpacing]}
          >
            <Text style={styles.legalLinkText}>Privacy Policy</Text>
            <Text style={styles.legalLinkArrow}>{">"}</Text>
          </Pressable>
          <Pressable onPress={() => Linking.openURL("https://oysterclaim.com/terms")} style={styles.legalLink}>
            <Text style={styles.legalLinkText}>Terms of Service</Text>
            <Text style={styles.legalLinkArrow}>{">"}</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Feedback</Text>
          <Pressable
            onPress={() => {
              void emitAppEvent("feedback_opened", {
                properties: {
                  source: "profile",
                },
              });
              navigation.navigate("Feedback");
            }}
            style={[styles.accountSubtleButton, styles.accountSubtleButtonSpacing]}
          >
            <Text style={styles.accountSubtleButtonText}>Feedback</Text>
          </Pressable>
          {ENABLE_STRIPE ? (
            <Pressable
              onPress={() => {
                void emitAppEvent("donation_modal_opened", {
                  properties: {
                    source: "profile",
                  },
                });
                setFeeModal({ claimId: null, amountCents: 1000 });
              }}
              style={[styles.accountSubtleButton, styles.accountSubtleButtonSpacing]}
            >
              <Text style={styles.accountSubtleButtonText}>Donate</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => {
              const params = new URLSearchParams({ source: "app" });
              const accountEmail = String(profile.email ?? "").trim();
              if (accountEmail) params.set("email", accountEmail);
              void emitAppEvent("delete_account_requested", {
                properties: {
                  source: "profile",
                  has_email: Boolean(accountEmail),
                },
              });
              if (session?.user?.id && isSupabaseConfigured) {
                void supabase.from("user_account_deletion_requests").insert({
                  user_id: session.user.id,
                  email: accountEmail || (session.user.email ?? null),
                  source: "app",
                  external_url: `https://oysterclaim.com/delete-account?${params.toString()}`,
                  status: "opened_external_flow",
                });
              }
              void Linking.openURL(`https://oysterclaim.com/delete-account?${params.toString()}`);
            }}
            style={[styles.accountSubtleButton, styles.accountSubtleButtonSpacing]}
          >
            <Text style={styles.accountSubtleButtonText}>Request Delete Account</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Reset</Text>
          <Text style={styles.sectionSubtitle}>Start over on this device</Text>
          <Pressable
            onPress={handleRestartOnboarding}
            style={[styles.accountSubtleButton, resettingApp && styles.buttonDisabled]}
            disabled={resettingApp}
          >
            <Text style={styles.accountSubtleButtonText}>{resettingApp ? "Restarting..." : "Restart onboarding"}</Text>
          </Pressable>
        </View>
      </ScrollView>
      <ConnectGmailModal
        visible={showConnectModal}
        onClose={() => setShowConnectModal(false)}
        onSuccess={() => {
          void refetchGmailConnection({ force: true });
        }}
        variant="notification"
      />
      <GmailDataUseModal visible={showDataUseModal} onClose={() => setShowDataUseModal(false)} />
      {ENABLE_STRIPE && feeModal ? (
        <FeePaymentModal
          visible={true}
          claimId={feeModal.claimId}
          amountCents={feeModal.amountCents}
          onSuccess={() => {
            setFeeModal(null);
            setSuccessVisible(true);
          }}
          onCancel={() => setFeeModal(null)}
        />
      ) : null}
      <DonationSuccessModal visible={successVisible} onClose={() => setSuccessVisible(false)} />
      <AppBottomNav activeRoute="Profile" navigation={navigation} />
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { paddingTop: 16, paddingBottom: 36 },
  loadingSpacer: { minHeight: 8 },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 19, fontWeight: "900" as const, color: colors.primary, marginBottom: 4 },
  sectionSubtitle: { fontSize: 13, color: colors.textMuted, marginBottom: 12 },
  fdroidOAuthHint: {
    fontSize: 12,
    color: colors.textMuted,
    marginBottom: 12,
    lineHeight: 17,
    fontStyle: "italic" as const,
  },
  profileSectionSubtitle: { marginBottom: 20 },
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
  emptyVaultText: { fontSize: 14, fontWeight: "700" as const, color: colors.primary },
  emptyVaultSubtext: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 17,
    color: colors.textMuted,
    textAlign: "center" as const,
  },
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
  legalLinkSpacing: { marginBottom: 10 },
  legalLinkText: { fontSize: 15, fontWeight: "700" as const, color: colors.primary },
  legalLinkArrow: { fontSize: 16, color: colors.textMuted },
  accountSubtleButton: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center" as const,
  },
  accountSubtleButtonText: { fontSize: 14, fontWeight: "700" as const, color: colors.primary },
  accountSubtleButtonSpacing: {
    marginBottom: 10,
  },
  buttonDisabled: { opacity: 0.6 },
};
