import { useMemo, useState, useRef, useEffect } from "react";
import { Alert, FlatList, Pressable, SafeAreaView, Text, TextInput, View, Image, Animated, Dimensions, TouchableOpacity } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { TOP20_CLAIMS } from "../data/top20Claims";
import type { ClaimCard } from "../types";
import { colors } from "../theme";
import type { RootStackParamList } from "../navigation/types";
import { useQueue } from "../state/QueueContext";
import { hasPaymentMethod } from "../storage/payment";
import { PaymentGateModal } from "../components/PaymentGateModal";
import { ConnectGmailModal } from "../components/ConnectGmailModal";
import { useGmailConnected } from "../hooks/useGmailConnected";

type Props = NativeStackScreenProps<RootStackParamList, "Claims">;

function chip(label: string, tone: "muted" | "good" | "danger" = "muted") {
  const style =
    tone === "good"
      ? { borderColor: "rgba(33,122,85,0.35)", backgroundColor: "rgba(33,122,85,0.10)", color: colors.primary }
      : tone === "danger"
        ? { borderColor: "rgba(180,35,24,0.25)", backgroundColor: colors.dangerBg, color: colors.danger }
        : { borderColor: colors.border, backgroundColor: "#fff", color: colors.textMuted };

  return (
    <View style={[styles.chip, { borderColor: style.borderColor, backgroundColor: style.backgroundColor }]}>
      <Text style={[styles.chipText, { color: style.color }]}>{label}</Text>
    </View>
  );
}

function modeLabel(mode: ClaimCard["mode_default"]): string {
  if (mode === "guided_webview") return "Guided";
  return "Track";
}

function formatUpTo(amount: number | null | undefined): string {
  if (amount == null) return "";
  return "Up to $" + amount.toLocaleString();
}

export function ClaimsScreen({ navigation }: Props) {
  const queue = useQueue();
  const { connected: gmailConnected, loading: gmailLoading, refetch: refetchGmail } = useGmailConnected();
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [paymentGateClaimId, setPaymentGateClaimId] = useState<string | null>(null);
  const [connectGmailModal, setConnectGmailModal] = useState<false | "notification" | "afterCard">(false);
  const drawerWidth = Math.min(320, Math.round(Dimensions.get("window").width * 0.78));
  const drawerAnim = useRef(new Animated.Value(-drawerWidth)).current;

  useEffect(() => {
    Animated.timing(drawerAnim, {
      toValue: menuOpen ? 0 : -drawerWidth,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [menuOpen, drawerAnim, drawerWidth]);

  function toggleMenu() {
    setMenuOpen((s) => !s);
  }

  function closeMenu() {
    setMenuOpen(false);
  }

  const data = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return TOP20_CLAIMS;
    return TOP20_CLAIMS.filter((c) => `${c.brand} ${c.title}`.toLowerCase().includes(q));
  }, [query]);

  const LOGOS: Record<string, any> = {
    "Amazon": require("../../logos/download (3).png"),
    "Google Play": require("../../logos/download (4).png"),
    "Toyota": require("../../logos/download (5).png"),
    "Ford": require("../../logos/download (6).png"),
    "Wells Fargo": require("../../logos/download (7).png"),
    "Robinhood": require("../../logos/download (8).png"),
    "Kaiser Permanente": require("../../logos/download (9).png"),
    "New York Times": require("../../logos/download (10).png"),
    "Capital One": require("../../logos/images.png"),
    "Simpson Strong-Tie": require("../../logos/download (25).jpg"),
    "Ramsey / Lampo Group": require("../../logos/download (11).png"),
    "First Commonwealth FCU": require("../../logos/download (12).png"),
    "Word & Brown / WBIA": require("../../logos/download (14).png"),
    "USC": require("../../logos/download (13).png"),
    "ZOA Energy": require("../../logos/download (15).png"),
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <View style={styles.headerLeftStack}>
          <Pressable onPress={toggleMenu} style={styles.menuButton} accessibilityLabel="Open menu">
            <Text style={styles.menuIcon}>☰</Text>
          </Pressable>
          <View style={styles.brandContainerStack}>
            <Text style={styles.logoText}>claimly</Text>
          </View>
        </View>
        <View style={styles.headerRight}> 
          <Pressable onPress={() => navigation.navigate("Queue")} style={styles.headerButton}>
            <Text style={styles.headerButtonText}>Queue</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              if (!gmailLoading && !gmailConnected) setConnectGmailModal("notification");
            }}
            style={styles.bellButton}
            accessibilityLabel="Notifications"
          >
            <Image source={require("../../pictures/bell_icon.png")} style={styles.bellImage} />
            {!gmailLoading && !gmailConnected ? (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeText}>1</Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      </View>

      <View style={styles.container}>
        {/* Drawer overlay + drawer */}
        {menuOpen ? (
          <TouchableOpacity activeOpacity={1} onPress={closeMenu} style={styles.drawerOverlay} />
        ) : null}
        <Animated.View style={[styles.drawer, { transform: [{ translateX: drawerAnim }] }]}>
          {/* drawer title removed as requested */}
          <TouchableOpacity
            style={styles.drawerItem}
            onPress={() => {
              navigation.navigate("Claims");
              closeMenu();
            }}
          >
            <Text style={styles.drawerItemText}>Home</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.drawerItem}
            onPress={() => {
              navigation.navigate("Queue");
              closeMenu();
            }}
          >
            <Text style={styles.drawerItemText}>Queue</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.drawerItem}
            onPress={() => {
              navigation.navigate("Profile");
              closeMenu();
            }}
          >
            <Text style={styles.drawerItemText}>Profile</Text>
          </TouchableOpacity>
        </Animated.View>
        <View style={styles.hero}>
          <Text style={styles.h1}>Pick claims. Add to queue. Run it.</Text>
          <Text style={styles.sub}>
            We prefill what we can. You do the CAPTCHA, uploads, and final submit in the in-app WebView.
          </Text>
          <TextInput
            placeholder="Search: Toyota, Wells Fargo, Robinhood..."
            placeholderTextColor="rgba(21,63,51,0.40)"
            style={styles.search}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        <FlatList
          data={data}
          keyExtractor={(item) => item.claim_id}
          contentContainerStyle={{ paddingBottom: 28 }}
          renderItem={({ item }) => {
            const queued = queue.isQueued(item.claim_id);
            const closed = item.status === "closed";
            return (
              <Pressable
                onPress={() => navigation.navigate("ClaimDetails", { claim: item })}
                style={({ pressed }) => [
                  styles.card,
                  { opacity: pressed ? 0.85 : 1, borderColor: "rgba(21,63,51,0.18)" },
                ]}
              >
                <View style={styles.cardRow}>
                  {LOGOS[item.brand] ? (
                    <Image source={LOGOS[item.brand]} style={styles.cardLogo} />
                  ) : null}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.brand}>{item.brand.toUpperCase()}</Text>
                    <Text style={styles.title}>{item.title}</Text>
                    {item.payout_up_to != null ? (
                      <Text style={styles.payoutUpTo}>{formatUpTo(item.payout_up_to)}</Text>
                    ) : null}
                  </View>
                </View>
                <View style={{ marginTop: 12 }}>
                  <Pressable
                    onPress={async () => {
                      if (queued) return;
                      try {
                        const needsPayment = queue.ids.length >= 1 && !(await hasPaymentMethod());
                        if (needsPayment) {
                          setPaymentGateClaimId(item.claim_id);
                          return;
                        }
                        await queue.add(item.claim_id);
                      } catch (err) {
                        // ignore errors for now
                      }
                    }}
                    style={({ pressed }) => [
                      styles.bigButton,
                      { opacity: pressed ? 0.85 : 1, backgroundColor: queued ? "#F3F4F6" : colors.primary },
                    ]}
                    disabled={queued}
                  >
                    <Text style={[styles.bigButtonText, { color: queued ? colors.textMuted : "#fff" }]}>
                      {queued ? "In queue" : "Add to queue"}
                    </Text>
                  </Pressable>
                </View>
                <View style={styles.row}>
                  {chip(modeLabel(item.mode_default), item.mode_default === "guided_webview" ? "good" : "muted")}
                  {closed ? chip("Closed", "danger") : null}
                  {chip(item.proof_required ? "Proof" : "No proof")}
                </View>
              </Pressable>
            );
          }}
        />
      </View>
      <PaymentGateModal
        visible={paymentGateClaimId != null}
        claimId={paymentGateClaimId ?? ""}
        onSuccess={async (claimId) => {
          try {
            await queue.add(claimId);
            setPaymentGateClaimId(null);
            Alert.alert("Added", "It's in your queue.");
            if (!gmailConnected) setConnectGmailModal("afterCard");
          } catch (err) {
            Alert.alert("Couldn't add", err instanceof Error ? err.message : String(err));
          }
        }}
        onCancel={() => setPaymentGateClaimId(null)}
      />
      <ConnectGmailModal
        visible={connectGmailModal === "notification"}
        onClose={() => setConnectGmailModal(false)}
        onSuccess={refetchGmail}
        variant="notification"
      />
      <ConnectGmailModal
        visible={connectGmailModal === "afterCard"}
        onClose={() => setConnectGmailModal(false)}
        onSuccess={refetchGmail}
        variant="afterCard"
      />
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
  logo: { fontSize: 26, fontWeight: "700" as const, color: colors.primary },
  brandContainer: { flexDirection: "row" as const, alignItems: "center" as const },
  logoText: { fontSize: 28, fontFamily: "FF Fago", color: colors.secondary, fontWeight: "900" as const },
  headerLeft: { flexDirection: "row" as const, alignItems: "center" as const },
  menuButton: { width: 40, height: 40, justifyContent: "center" as const, alignItems: "center" as const, marginRight: 8 },
  menuIcon: { fontSize: 20, color: colors.primary },
  headerButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerButtonText: { fontSize: 14, fontWeight: "700" as const, color: colors.primary },
  headerRight: { flexDirection: "row" as const, alignItems: "center" as const },
  bellButton: { width: 52, height: 52, alignItems: "center" as const, justifyContent: "center" as const, marginLeft: 8, borderRadius: 999, backgroundColor: "transparent", position: "relative" as const },
  bellIcon: { fontSize: 20, color: "#fff" },
  bellImage: { width: 30, height: 30, resizeMode: "contain" as const },
  bellBadge: { position: "absolute" as const, top: 4, right: 4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.danger ?? "#B42318", alignItems: "center" as const, justifyContent: "center" as const, paddingHorizontal: 4 },
  bellBadgeText: { fontSize: 11, fontWeight: "800" as const, color: "#fff" },
  container: { flex: 1, paddingHorizontal: 18, paddingTop: 14 },
  hero: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 16, marginBottom: 12 },
  h1: { fontSize: 22, fontWeight: "800" as const, color: colors.primary },
  sub: { marginTop: 6, fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  search: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.primary,
  },
  card: { backgroundColor: "#fff", borderWidth: 1, borderRadius: 22, padding: 16, marginBottom: 10 },
  brand: { fontSize: 11, fontWeight: "800" as const, letterSpacing: 1.4, color: "rgba(21,63,51,0.55)" },
  title: { marginTop: 6, fontSize: 16, fontWeight: "800" as const, color: colors.primary },
  payoutUpTo: { marginTop: 4, fontSize: 14, fontWeight: "700" as const, color: colors.secondary },
  row: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8, marginTop: 10 },
  cardRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 12 },
  cardLogo: { width: 56, height: 56, resizeMode: "contain" as const, marginRight: 8, borderRadius: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipText: { fontSize: 12, fontWeight: "700" as const },
  bigButton: { borderRadius: 12, paddingVertical: 12, alignItems: "center" as const, justifyContent: "center" as const },
  bigButtonText: { fontSize: 15, fontWeight: "800" as const },
  drawerOverlay: { position: "absolute" as const, left: 0, top: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.25)" },
  drawer: {
    position: "absolute" as const,
    left: 0,
    top: 0,
    bottom: 0,
    width: Math.min(320, Math.round(Dimensions.get("window").width * 0.78)),
    backgroundColor: "#fff",
    paddingTop: 24,
    paddingHorizontal: 16,
    borderRightWidth: 1,
    borderRightColor: colors.border,
    zIndex: 1000,
  },
  drawerTitle: { fontSize: 18, fontWeight: "800" as const, marginBottom: 12, color: colors.primary },
  drawerItem: { paddingVertical: 12 },
  drawerItemDisabled: { paddingVertical: 12, opacity: 0.6 },
  drawerItemText: { fontSize: 16, color: colors.primary, fontWeight: "700" as const },
  headerLeftStack: { flexDirection: "column" as const, alignItems: "flex-start" as const },
  brandContainerStack: { flexDirection: "row" as const, alignItems: "center" as const, marginTop: 6 },
};

