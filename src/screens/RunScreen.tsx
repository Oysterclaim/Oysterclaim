import { useMemo } from "react";
import { Alert, Linking, Pressable, SafeAreaView, ScrollView, Text, View } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/types";
import { TOP20_CLAIMS } from "../data/top20Claims";
import { colors } from "../theme";
import { useQueue } from "../state/QueueContext";

type Props = NativeStackScreenProps<RootStackParamList, "Run">;

export function RunScreen({ navigation }: Props) {
  const queue = useQueue();

  const claims = useMemo(() => {
    const byId = new Map(TOP20_CLAIMS.map((c) => [c.claim_id, c]));
    return queue.ids.map((id) => byId.get(id)).filter(Boolean);
  }, [queue.ids]);

  const guided = claims.filter((c) => c?.mode_default === "guided_webview");
  const track = claims.filter((c) => c?.mode_default === "track_only");

  const markSubmitted = async (claimId: string) => {
    try {
      await queue.setStatus(claimId, "submitted_user");
      Alert.alert("Marked submitted", "Nice. On to the next one.");
    } catch (err) {
      Alert.alert("Couldn’t update", err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.navigate("Queue")} style={styles.headerBack}>
          <Text style={styles.headerBackText}>←</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Run</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.hero}>
          <Text style={styles.h1}>Run your queue</Text>
          <Text style={styles.sub}>
            For now we open the official form in your browser. WebView comes last (and then it’s chef’s kiss).
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Guided</Text>
          {guided.length === 0 ? (
            <Text style={styles.muted}>No guided claims in your queue.</Text>
          ) : (
            guided.map((c) => {
              if (!c) return null;
              const status = queue.statusById[c.claim_id] || "queued";
              return (
                <View key={c.claim_id} style={styles.card}>
                  <Text style={styles.brand}>{c.brand.toUpperCase()}</Text>
                  <Text style={styles.title}>{c.title}</Text>
                  <Text style={styles.meta}>
                    Status: {status === "submitted_user" ? "Submitted (you)" : status === "paid" ? "Paid" : "Queued"}
                  </Text>
                  <View style={styles.block}>
                    <Text style={styles.blockTitle}>You do</Text>
                    <Text style={styles.blockBody}>CAPTCHA, uploads, final submit on the official page.</Text>
                  </View>
                  <View style={styles.row}>
                    <Pressable
                      onPress={() => navigation.navigate("WebViewRunner", { claimId: c.claim_id })}
                      style={styles.primaryButton}
                    >
                      <Text style={styles.primaryButtonText}>Open form</Text>
                    </Pressable>
                    <Pressable onPress={() => void markSubmitted(c.claim_id)} style={styles.secondaryButton}>
                      <Text style={styles.secondaryButtonText}>I submitted</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Track-only</Text>
          {track.length === 0 ? (
            <Text style={styles.muted}>No track-only claims in your queue.</Text>
          ) : (
            track.map((c) => {
              if (!c) return null;
              const status = queue.statusById[c.claim_id] || "queued";
              return (
                <View key={c.claim_id} style={styles.card}>
                  <Text style={styles.brand}>{c.brand.toUpperCase()}</Text>
                  <Text style={styles.title}>{c.title}</Text>
                  <Text style={styles.meta}>
                    Status: {status === "submitted_user" ? "Filed (you)" : status === "paid" ? "Paid" : "Queued"}
                  </Text>
                  <View style={styles.block}>
                    <Text style={styles.blockTitle}>What this means</Text>
                    <Text style={styles.blockBody}>This one is mostly automatic or not a clean guided flow yet. We track it.</Text>
                  </View>
                  <View style={styles.row}>
                    <Pressable onPress={() => void Linking.openURL(c.official_claim_url)} style={styles.secondaryButton}>
                      <Text style={styles.secondaryButtonText}>Open site</Text>
                    </Pressable>
                    <Pressable onPress={() => void markSubmitted(c.claim_id)} style={styles.primaryButton}>
                      <Text style={styles.primaryButtonText}>Mark filed</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </View>

        <Pressable onPress={() => navigation.navigate("Queue")} style={styles.linkButton}>
          <Text style={styles.linkButtonText}>Back to queue</Text>
        </Pressable>
      </ScrollView>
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
  headerBack: { width: 44, height: 36, alignItems: "center" as const, justifyContent: "center" as const },
  headerBackText: { fontSize: 18, fontWeight: "900" as const, color: colors.primary },
  headerTitle: { fontSize: 20, fontWeight: "900" as const, color: colors.primary },
  container: { padding: 18, paddingBottom: 36 },
  hero: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 16, marginBottom: 12 },
  h1: { fontSize: 22, fontWeight: "900" as const, color: colors.primary },
  sub: { marginTop: 6, fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  section: { marginTop: 8 },
  sectionTitle: { fontSize: 16, fontWeight: "900" as const, color: colors.primary, marginBottom: 8 },
  muted: { color: colors.textMuted, fontSize: 14, marginBottom: 10 },
  card: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 16, marginBottom: 10 },
  brand: { fontSize: 11, fontWeight: "800" as const, letterSpacing: 1.4, color: "rgba(21,63,51,0.55)" },
  title: { marginTop: 6, fontSize: 16, fontWeight: "900" as const, color: colors.primary },
  meta: { marginTop: 8, fontSize: 13, color: colors.textMuted },
  block: { marginTop: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, borderRadius: 16, padding: 12 },
  blockTitle: { fontSize: 12, fontWeight: "900" as const, color: colors.primary },
  blockBody: { marginTop: 4, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  row: { marginTop: 10, flexDirection: "row" as const, gap: 10 },
  secondaryButton: { flex: 1, backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingVertical: 12, alignItems: "center" as const },
  secondaryButtonText: { fontSize: 14, fontWeight: "900" as const, color: colors.primary },
  primaryButton: { flex: 1, backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 12, alignItems: "center" as const },
  primaryButtonText: { fontSize: 14, fontWeight: "900" as const, color: "#fff" },
  linkButton: { marginTop: 10, paddingVertical: 14, alignItems: "center" as const },
  linkButtonText: { fontSize: 14, fontWeight: "900" as const, color: colors.primary, textDecorationLine: "underline" as const },
};

