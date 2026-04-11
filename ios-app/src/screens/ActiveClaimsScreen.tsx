import { FlatList, Image, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SupportOysterHeaderAction } from "../components/SupportOysterHeaderAction";
import { useClaimLifecycle } from "../hooks/useClaimLifecycle";
import type { RootStackParamList } from "../navigation/types";
import { colors } from "../theme";
import { getClaimBrandLogo } from "../data/claimBrandLogos";
import { formatClaimDeadline, formatClaimUpTo } from "../lib/claims";

type Props = NativeStackScreenProps<RootStackParamList, "ActiveClaims">;

function formatMaybeDate(value: string | null): string {
  if (!value) return "Unknown";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleDateString();
}

export function ActiveClaimsScreen({ navigation }: Props) {
  const { activeClaims } = useClaimLifecycle();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.headerBack}>
          <Text style={styles.headerBackText}>Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Active Claims</Text>
        <View style={styles.headerSpacer} />
        <SupportOysterHeaderAction />
      </View>

      <FlatList
        data={activeClaims}
        keyExtractor={(item) => item.claimId}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No active claims yet.</Text>
            <Text style={styles.emptyBody}>After you tap "I submitted" in a claim form, claims move here.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const brandLogo = getClaimBrandLogo(item.brand);
          return (
            <Pressable
              onPress={() => navigation.navigate("ActiveClaimDetails", { claimId: item.claimId })}
              style={styles.card}
            >
              <View style={styles.cardRow}>
                {brandLogo ? <Image source={brandLogo} style={styles.cardLogo} /> : null}
                <View style={{ flex: 1 }}>
                  <Text style={styles.brand}>{item.brand.toUpperCase()}</Text>
                  <Text style={styles.title}>{item.title}</Text>
                  <Text style={styles.meta}>Submitted: {formatMaybeDate(item.submittedAt)}</Text>
                  <Text style={styles.meta}>Deadline: {formatClaimDeadline(item.deadlineDate)}</Text>
                  <Text style={styles.meta}>{formatClaimUpTo(item.payoutUpTo)}</Text>
                  <Text style={styles.meta}>Updates linked: {item.events.length}</Text>
                </View>
              </View>
            </Pressable>
          );
        }}
      />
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
  listContent: { padding: 18, paddingBottom: 30 },
  emptyCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 16,
  },
  emptyTitle: { fontSize: 15, fontWeight: "800" as const, color: colors.primary },
  emptyBody: { marginTop: 6, fontSize: 13, color: colors.textMuted, lineHeight: 18 },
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
};

