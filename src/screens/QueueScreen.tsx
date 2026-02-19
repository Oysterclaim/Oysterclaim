import { useMemo, useState, useRef, useEffect } from "react";
import { Alert, FlatList, Pressable, SafeAreaView, Text, View, Animated, Dimensions, TouchableOpacity, Image } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/types";
import { TOP20_CLAIMS } from "../data/top20Claims";
import { colors } from "../theme";
import { useQueue } from "../state/QueueContext";

type Props = NativeStackScreenProps<RootStackParamList, "Queue">;

export function QueueScreen({ navigation }: Props) {
  const queue = useQueue();
  const [menuOpen, setMenuOpen] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(0);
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

  const claims = useMemo(() => {
    const byId = new Map(TOP20_CLAIMS.map((c) => [c.claim_id, c]));
    return queue.ids.map((id) => byId.get(id)).filter(Boolean);
  }, [queue.ids]);

  const counts = useMemo(() => {
    let guided = 0;
    let track = 0;
    for (const c of claims) {
      if (!c) continue;
      if (c.mode_default === "guided_webview") guided += 1;
      else track += 1;
    }
    return { guided, track, total: guided + track };
  }, [claims]);

  const remove = async (claimId: string) => {
    try {
      await queue.remove(claimId);
    } catch (err) {
      Alert.alert("Couldn’t remove", err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header} onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
        <View style={styles.headerLeftRow}>
          <Pressable onPress={toggleMenu} style={styles.menuButton} accessibilityLabel="Open menu">
            <Text style={styles.menuIcon}>☰</Text>
          </Pressable>
          <View style={styles.brandContainer}>
            <Text style={styles.logoText}>claimly</Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <Pressable onPress={() => {}} style={styles.bellButton} accessibilityLabel="Notifications">
            <Image source={require("../../pictures/bell_icon.png")} style={styles.bellImage} />
          </Pressable>
        </View>
      </View>

      {menuOpen ? (
        <TouchableOpacity activeOpacity={1} onPress={closeMenu} style={[styles.drawerOverlay, { top: headerHeight }]} />
      ) : null}
      <Animated.View style={[styles.drawer, { top: headerHeight, transform: [{ translateX: drawerAnim }] }]}>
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

      <View style={styles.container}>
        <View style={styles.hero}>
          <Text style={styles.h1}>Your queue</Text>
          <Text style={styles.sub}>One button. You run it. Claimly keeps you moving.</Text>
          <View style={styles.pills}>
            <Text style={styles.pill}>{counts.guided} guided</Text>
            <Text style={styles.pill}>{counts.track} track</Text>
          </View>
          <Pressable
            onPress={() => navigation.navigate("Run")}
            disabled={counts.total === 0}
            style={({ pressed }) => [
              styles.primaryButton,
              { opacity: counts.total === 0 ? 0.45 : pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={styles.primaryButtonText}>Run my queue</Text>
          </Pressable>
        </View>

        <FlatList
          data={claims}
          keyExtractor={(item) => item!.claim_id}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyText}>Your queue is empty. Go add a claim.</Text>
            </View>
          }
          renderItem={({ item }) => {
            if (!item) return null;
            const status = queue.statusById[item.claim_id] || "queued";
            return (
              <View style={styles.card}>
                <Text style={styles.brand}>{item.brand.toUpperCase()}</Text>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.meta}>
                  Mode: {item.mode_default === "guided_webview" ? "Guided" : "Track"} · Status:{" "}
                  {status === "submitted_user" ? "Submitted (you)" : status === "paid" ? "Paid" : "Queued"}
                </Text>
                <View style={styles.row}>
                  <Pressable onPress={() => void remove(item.claim_id)} style={styles.dangerButton}>
                    <Text style={styles.dangerButtonText}>Remove</Text>
                  </Pressable>
                </View>
              </View>
            );
          }}
          contentContainerStyle={{ paddingBottom: 24 }}
        />
      </View>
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
  container: { flex: 1, paddingHorizontal: 18, paddingTop: 14 },
  hero: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 16, marginBottom: 12 },
  h1: { fontSize: 22, fontWeight: "900" as const, color: colors.primary },
  sub: { marginTop: 6, fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  pills: { flexDirection: "row" as const, gap: 8, marginTop: 10 },
  pill: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, fontSize: 12, fontWeight: "800" as const, color: colors.primary },
  primaryButton: { marginTop: 12, backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 14, alignItems: "center" as const },
  primaryButtonText: { fontSize: 15, fontWeight: "900" as const, color: "#fff" },
  empty: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 16 },
  emptyText: { color: colors.textMuted, fontSize: 14 },
  card: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 16, marginBottom: 10 },
  brand: { fontSize: 11, fontWeight: "800" as const, letterSpacing: 1.4, color: "rgba(21,63,51,0.55)" },
  title: { marginTop: 6, fontSize: 16, fontWeight: "900" as const, color: colors.primary },
  meta: { marginTop: 8, fontSize: 13, color: colors.textMuted },
  row: { marginTop: 10, flexDirection: "row" as const, gap: 10 },
  dangerButton: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: "rgba(180,35,24,0.25)", backgroundColor: colors.dangerBg },
  dangerButtonText: { fontSize: 13, fontWeight: "900" as const, color: colors.danger },
  headerLeftRow: { flexDirection: "row" as const, alignItems: "center" as const },
  menuButton: { width: 40, height: 40, justifyContent: "center" as const, alignItems: "center" as const, marginRight: 8 },
  menuIcon: { fontSize: 20, color: colors.primary },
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
  brandContainer: { flexDirection: "row" as const, alignItems: "center" as const },
  logoText: { fontSize: 28, fontFamily: "FF Fago", color: colors.secondary, fontWeight: "900" as const },
  logo: { fontSize: 26, fontWeight: "700" as const, color: colors.primary },
  headerRight: { flexDirection: "row" as const, alignItems: "center" as const },
  bellButton: { width: 52, height: 52, alignItems: "center" as const, justifyContent: "center" as const, marginLeft: 8, borderRadius: 999, backgroundColor: "transparent" },
  bellIcon: { fontSize: 20, color: "#fff" },
  bellImage: { width: 30, height: 30, resizeMode: "contain" as const },
};

