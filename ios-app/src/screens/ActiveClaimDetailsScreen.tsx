import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SupportOysterHeaderAction } from "../components/SupportOysterHeaderAction";
import { estimatePayoutWindowText, summarizeClaimEvents } from "../lib/claimInsights";
import { useClaimLifecycle } from "../hooks/useClaimLifecycle";
import type { RootStackParamList } from "../navigation/types";
import { colors } from "../theme";
import { getClaimBrandLogo } from "../data/claimBrandLogos";
import { formatClaimUpTo } from "../lib/claims";

type Props = NativeStackScreenProps<RootStackParamList, "ActiveClaimDetails">;

function formatDateTime(value: string | null): string {
  if (!value) return "Unknown";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString();
}

function formatDate(value: string | null): string {
  if (!value) return "Not listed";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not listed";
  return date.toLocaleDateString();
}

export function ActiveClaimDetailsScreen({ navigation, route }: Props) {
  const { claimId } = route.params;
  const { byClaimId } = useClaimLifecycle();
  const item = byClaimId[claimId];

  if (!item) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} style={styles.headerBack}>
            <Text style={styles.headerBackText}>Back</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Claim Details</Text>
          <View style={styles.headerSpacer} />
          <SupportOysterHeaderAction />
        </View>
        <View style={styles.missingWrap}>
          <Text style={styles.missingText}>Claim not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const insightLines = summarizeClaimEvents(item.events, 3);
  const payoutEstimate = estimatePayoutWindowText({ deadline_date: item.deadlineDate }, item.submittedAt, item.events);
  const brandLogo = getClaimBrandLogo(item.brand);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.headerBack}>
          <Text style={styles.headerBackText}>Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Claim Details</Text>
        <View style={styles.headerSpacer} />
        <SupportOysterHeaderAction />
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.card}>
          <View style={styles.cardRow}>
            {brandLogo ? <Image source={brandLogo} style={styles.cardLogo} /> : null}
            <View style={{ flex: 1 }}>
              <Text style={styles.brand}>{item.brand.toUpperCase()}</Text>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.meta}>Submitted: {formatDateTime(item.submittedAt)}</Text>
              <Text style={styles.meta}>Deadline: {formatDate(item.deadlineDate)}</Text>
              <Text style={styles.meta}>{formatClaimUpTo(item.payoutUpTo)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Expected payout timeline</Text>
          <Text style={styles.body}>{payoutEstimate}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>What admin emails mean</Text>
          {insightLines.map((line, index) => (
            <Text key={`${item.claimId}-insight-${index}`} style={styles.body}>
              {index + 1}. {line}
            </Text>
          ))}
        </View>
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
  headerBack: { minWidth: 58, height: 36, alignItems: "flex-start" as const, justifyContent: "center" as const },
  headerBackText: { fontSize: 15, fontWeight: "700" as const, color: colors.primary },
  headerTitle: { fontSize: 20, fontWeight: "900" as const, color: colors.primary },
  headerSpacer: { width: 58, height: 36 },
  container: { padding: 18, paddingBottom: 30 },
  missingWrap: { flex: 1, alignItems: "center" as const, justifyContent: "center" as const },
  missingText: { fontSize: 15, color: colors.textMuted },
  card: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 14,
    marginBottom: 10,
  },
  cardRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 12 },
  cardLogo: { width: 44, height: 44, resizeMode: "contain" as const, borderRadius: 8 },
  brand: { fontSize: 11, fontWeight: "800" as const, letterSpacing: 1.2, color: "rgba(21,63,51,0.55)" },
  title: { marginTop: 5, fontSize: 15, fontWeight: "900" as const, color: colors.primary },
  meta: { marginTop: 6, fontSize: 13, color: colors.textMuted },
  sectionTitle: { fontSize: 15, fontWeight: "900" as const, color: colors.primary, marginBottom: 8 },
  body: { fontSize: 13, color: colors.textMuted, lineHeight: 19, marginBottom: 6 },
};

