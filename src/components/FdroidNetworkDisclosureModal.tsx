import { useCallback } from "react";
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  onAcknowledge: () => void;
};

export function FdroidNetworkDisclosureModal({ visible, onAcknowledge }: Props) {
  const openPrivacy = useCallback(() => {
    Linking.openURL("https://oysterclaim.com/privacy").catch(() => {});
  }, []);

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Networks this build may use</Text>
          <Text style={styles.subtitle}>
            F-Droid expects clear disclosure. This screen lists destinations the app is designed to reach when you use
            it normally.
          </Text>
          <ScrollView style={styles.scroll} showsVerticalScrollIndicator>
            <Text style={styles.bullet}>• Official class-action and settlement sites you open in the system browser</Text>
            <Text style={styles.bullet}>• oysterclaim.com (legal pages, support, account flows)</Text>
            <Text style={styles.bullet}>
              • Optional Supabase project (only if EXPO_PUBLIC_SUPABASE_* is set at build time) for auth, catalog sync,
              and related features
            </Text>
            <Text style={styles.bullet}>
              • Optional Google Gmail API (read-only) only if Gmail connection is available and you use it; that flow
              would use Google's services and terms
            </Text>
            <Text style={styles.bullet}>• Optional payment / card verification endpoint if EXPO_PUBLIC_CLAIMLY_API_URL (or EXPO_PUBLIC_API_URL) is configured</Text>
            <Text style={styles.note}>
              Anti-feature labels you may see on F-Droid include NonFreeNetwork because the app contacts third-party
              services you choose to use. There is no hidden analytics SDK in the dependency manifest for this flavor.
            </Text>
          </ScrollView>
          <Pressable style={styles.linkButton} onPress={openPrivacy}>
            <Text style={styles.linkButtonText}>Open Privacy Policy</Text>
          </Pressable>
          <Pressable style={styles.primary} onPress={onAcknowledge}>
            <Text style={styles.primaryText}>Continue</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 18,
    maxHeight: "88%",
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.primary,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textMuted,
    marginBottom: 10,
    lineHeight: 20,
  },
  scroll: {
    maxHeight: 360,
    marginBottom: 12,
  },
  bullet: {
    fontSize: 14,
    color: colors.primary,
    marginBottom: 10,
    lineHeight: 20,
  },
  note: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 6,
    lineHeight: 18,
    fontStyle: "italic",
  },
  linkButton: {
    paddingVertical: 10,
    alignItems: "center",
    marginBottom: 4,
  },
  linkButtonText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.primary,
    textDecorationLine: "underline",
  },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
  },
});
