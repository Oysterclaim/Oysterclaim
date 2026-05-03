import {
  useCallback,
  useState } from "react";
import { Pressable,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/types";
import { getCachedProfile, hasCachedProfile, readProfile } from "../storage/profile";
import { colors } from "../theme";
import { needsProfilePrefill } from "../lib/profileReminder";
import { ENABLE_GMAIL_OAUTH } from "../lib/featureFlags";
import { useGmailConnected } from "../hooks/useGmailConnected";
import { ConnectGmailModal } from "../components/ConnectGmailModal";
import { SupportOysterHeaderAction } from "../components/SupportOysterHeaderAction";

type Props = NativeStackScreenProps<RootStackParamList, "Updates">;

export function UpdatesScreen({ navigation }: Props) {
  const [profileLoading, setProfileLoading] = useState(!hasCachedProfile());
  const [profileReminderVisible, setProfileReminderVisible] = useState(needsProfilePrefill(getCachedProfile()));
  const [connectGmailModalVisible, setConnectGmailModalVisible] = useState(false);
  const { connected: gmailConnected, loading: gmailLoading, refetch: refetchGmailConnection } = useGmailConnected();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setProfileLoading(!hasCachedProfile());
      if (ENABLE_GMAIL_OAUTH) {
        void refetchGmailConnection();
      }
      readProfile()
        .then((profile) => {
          if (!active) return;
          setProfileReminderVisible(needsProfilePrefill(profile));
        })
        .catch(() => {
          if (!active) return;
          setProfileReminderVisible(true);
        })
        .finally(() => {
          if (!active) return;
          setProfileLoading(false);
        });

      return () => {
        active = false;
      };
    }, [refetchGmailConnection]),
  );

  const gmailReminderVisible =
    ENABLE_GMAIL_OAUTH && !gmailLoading && !gmailConnected;
  const showStatusRefreshing = profileLoading || (ENABLE_GMAIL_OAUTH && gmailLoading);
  const hasAnyReminder = profileReminderVisible || gmailReminderVisible;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.headerBack}>
          <Text style={styles.headerBackText}>Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Updates</Text>
        <View style={styles.headerSpacer} />
        <SupportOysterHeaderAction />
      </View>

      <View style={styles.container}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryStep}>Support setup</Text>
          <Text style={styles.summaryTitle}>Updates and reminders</Text>
          <Text style={styles.summarySubtitle}>
            Keep profile and Gmail connected so filing and tracking stay accurate.
          </Text>
        </View>

        {showStatusRefreshing ? (
          <View style={styles.statusCard}>
            <Text style={styles.statusText}>Refreshing reminders...</Text>
          </View>
        ) : null}

        {!showStatusRefreshing ? (
          <>
            {gmailReminderVisible ? (
              <View style={styles.statusCard}>
                <Text style={styles.statusTitle}>Connect Gmail</Text>
                <Text style={styles.statusText}>
                  Add Google OAuth to track payout emails and unlock payout updates.
                </Text>
                <Pressable
                  style={styles.connectButton}
                  onPress={() => setConnectGmailModalVisible(true)}
                >
                  <Text style={styles.connectButtonText}>Connect Gmail</Text>
                </Pressable>
              </View>
            ) : null}

            {profileReminderVisible ? (
              <View style={styles.statusCard}>
                <Text style={styles.statusTitle}>Go to Profile and prefill more</Text>
                <Text style={styles.statusText}>
                  Add phone and address details so Oyster can prefill more fields automatically.
                </Text>
                <Pressable style={styles.connectButton} onPress={() => navigation.navigate("Profile")}>
                  <Text style={styles.connectButtonText}>Open Profile</Text>
                </Pressable>
              </View>
            ) : null}

            {!hasAnyReminder ? (
              <View style={styles.statusCardConnected}>
                <Text style={styles.statusTitleConnected}>All set</Text>
                <Text style={styles.statusTextConnected}>No setup reminders right now.</Text>
              </View>
            ) : null}
          </>
        ) : null}
      </View>

      {ENABLE_GMAIL_OAUTH ? (
        <ConnectGmailModal
          visible={connectGmailModalVisible}
          onClose={() => setConnectGmailModalVisible(false)}
          onSuccess={() => {
            void refetchGmailConnection({ force: true });
          }}
          variant="notification"
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    backgroundColor: colors.bg,
  },
  headerBack: { minWidth: 58, height: 36, alignItems: "flex-start" as const, justifyContent: "center" as const },
  headerBackText: { fontSize: 15, fontWeight: "700" as const, color: colors.primary },
  headerTitle: { fontSize: 20, fontWeight: "900" as const, color: colors.primary },
  headerSpacer: { width: 58, height: 36 },
  container: { flex: 1, paddingHorizontal: 18, paddingTop: 12 },
  summaryCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 14,
    marginBottom: 10,
  },
  summaryStep: { fontSize: 12, fontWeight: "800" as const, color: colors.secondary, marginBottom: 2, letterSpacing: 0.4 },
  summaryTitle: { fontSize: 16, fontWeight: "800" as const, color: colors.primary },
  summarySubtitle: { marginTop: 4, fontSize: 13, color: colors.textMuted, lineHeight: 18 },
  statusCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 14,
  },
  statusCardConnected: {
    backgroundColor: "rgba(33,122,85,0.08)",
    borderWidth: 1,
    borderColor: "rgba(33,122,85,0.35)",
    borderRadius: 18,
    padding: 14,
  },
  statusTitle: { fontSize: 15, fontWeight: "800" as const, color: colors.primary, marginBottom: 4 },
  statusText: { fontSize: 13, color: colors.textMuted, lineHeight: 18 },
  statusTitleConnected: { fontSize: 15, fontWeight: "900" as const, color: colors.secondary, marginBottom: 4 },
  statusTextConnected: { fontSize: 13, color: colors.primary, lineHeight: 18 },
  connectButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center" as const,
    marginTop: 10,
  },
  connectButtonText: { color: "#fff", fontSize: 14, fontWeight: "800" as const },
};

