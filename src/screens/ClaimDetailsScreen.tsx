import { useState } from "react";
import { Alert, Linking, Pressable, SafeAreaView, ScrollView, Text, View } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/types";
import { colors } from "../theme";
import { useQueue } from "../state/QueueContext";
import { hasPaymentMethod } from "../storage/payment";
import { PaymentGateModal } from "../components/PaymentGateModal";
import { ConnectGmailModal } from "../components/ConnectGmailModal";
import { useGmailConnected } from "../hooks/useGmailConnected";

type Props = NativeStackScreenProps<RootStackParamList, "ClaimDetails">;

export function ClaimDetailsScreen({ navigation, route }: Props) {
  const { claim } = route.params;
  const queue = useQueue();
  const { connected: gmailConnected } = useGmailConnected();
  const [showPaymentGate, setShowPaymentGate] = useState(false);
  const [showConnectGmailAfterCard, setShowConnectGmailAfterCard] = useState(false);

  const closed = claim.status === "closed";
  const queued = queue.isQueued(claim.claim_id);

  const add = async () => {
    if (closed) return;
    try {
      const needsPayment = queue.ids.length >= 1 && !(await hasPaymentMethod());
      if (needsPayment) {
        setShowPaymentGate(true);
        return;
      }
      await queue.add(claim.claim_id);
      Alert.alert("Added", "It’s in your queue.");
    } catch (err) {
      Alert.alert("Couldn’t add", err instanceof Error ? err.message : String(err));
    }
  };

  const onPaymentGateSuccess = async (claimId: string) => {
    try {
      await queue.add(claimId);
      setShowPaymentGate(false);
      Alert.alert("Added", "It's in your queue.");
      if (!gmailConnected) setShowConnectGmailAfterCard(true);
    } catch (err) {
      Alert.alert("Couldn't add", err instanceof Error ? err.message : String(err));
    }
  };

  const payoutLabel =
    claim.payout_up_to != null ? `Up to $${claim.payout_up_to.toLocaleString()}` : null;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.brand}>{claim.brand.toUpperCase()}</Text>
        <Text style={styles.title}>{claim.title}</Text>
        {payoutLabel ? <Text style={styles.payoutUpTo}>{payoutLabel}</Text> : null}

        <View style={styles.block}>
          <Text style={styles.blockTitle}>How it works</Text>
          <Text style={styles.blockBody}>
            Claimly pre-fills your basics. You do the final steps in the WebView (CAPTCHA / uploads / submit).
          </Text>
        </View>

        <View style={styles.block}>
          <Text style={styles.blockTitle}>Mode</Text>
          <Text style={styles.blockBody}>{claim.mode_default === "guided_webview" ? "Guided in-app WebView" : "Track-only (mostly automatic / no form)"}.</Text>
        </View>

        <View style={styles.row}>
          <Pressable
            onPress={() => void Linking.openURL(claim.official_info_url)}
            style={({ pressed }) => [styles.secondaryButton, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Text style={styles.secondaryButtonText}>Official info</Text>
          </Pressable>
          <Pressable
            onPress={() => void Linking.openURL(claim.official_claim_url)}
            style={({ pressed }) => [styles.secondaryButton, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Text style={styles.secondaryButtonText}>Official form</Text>
          </Pressable>
        </View>

        <View style={{ height: 10 }} />

        <Pressable
          disabled={closed || queued}
          onPress={() => void add()}
          style={({ pressed }) => [
            styles.primaryButton,
            { opacity: closed || queued ? 0.45 : pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={styles.primaryButtonText}>{closed ? "Closed" : queued ? "Already in queue" : "Add to queue"}</Text>
        </Pressable>

        <Pressable onPress={() => navigation.navigate("Queue")} style={styles.linkButton}>
          <Text style={styles.linkButtonText}>View queue</Text>
        </Pressable>
      </ScrollView>
      <PaymentGateModal
        visible={showPaymentGate}
        claimId={claim.claim_id}
        onSuccess={onPaymentGateSuccess}
        onCancel={() => setShowPaymentGate(false)}
      />
      <ConnectGmailModal
        visible={showConnectGmailAfterCard}
        onClose={() => setShowConnectGmailAfterCard(false)}
        variant="afterCard"
      />
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: 18, paddingBottom: 32 },
  brand: { fontSize: 11, fontWeight: "800" as const, letterSpacing: 1.5, color: "rgba(21,63,51,0.55)" },
  title: { marginTop: 6, fontSize: 22, fontWeight: "900" as const, color: colors.primary },
  payoutUpTo: { marginTop: 8, fontSize: 16, fontWeight: "800" as const, color: colors.secondary },
  block: { marginTop: 12, backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 14 },
  blockTitle: { fontSize: 13, fontWeight: "800" as const, color: colors.primary },
  blockBody: { marginTop: 6, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  row: { flexDirection: "row" as const, gap: 10, marginTop: 12 },
  secondaryButton: { flex: 1, backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingVertical: 12, alignItems: "center" as const },
  secondaryButtonText: { fontSize: 14, fontWeight: "800" as const, color: colors.primary },
  primaryButton: { backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 14, alignItems: "center" as const },
  primaryButtonText: { fontSize: 15, fontWeight: "900" as const, color: "#fff" },
  linkButton: { marginTop: 10, paddingVertical: 10, alignItems: "center" as const },
  linkButtonText: { fontSize: 14, fontWeight: "800" as const, color: colors.primary, textDecorationLine: "underline" as const },
};

