import { useMemo, useState, useRef, useEffect } from "react";
import { useCallback } from "react";
import { Alert,
  FlatList,
  Pressable,
  Text,
  View,
  Animated,
  Dimensions,
  TouchableOpacity,
  InteractionManager,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useFocusEffect } from "@react-navigation/native";
import { BrandLogo } from "../components/BrandLogo";
import { SupportOysterHeaderAction } from "../components/SupportOysterHeaderAction";
import type { RootStackParamList } from "../navigation/types";
import { colors } from "../theme";
import { useQueue } from "../state/QueueContext";
import { hydrateDiscoveryClaimsByIds } from "../lib/discoveryClaims";
import type { ClaimCard } from "../types";
import {
  formatClaimTitleForDisplay,
  sortClaimsByBrandPriority,
  formatClaimDeadline,
  formatClaimIdRequirement,
  formatClaimProofRequirement,
  formatClaimUpTo,
  isClaimClosed,
  matchesClaimCountry,
  shouldShowClaimForProfileLocation,
} from "../lib/claims";
import { filterClaimsForInlineWebFiling } from "../lib/webClaimFilingSupport";
import { readProfile } from "../storage/profile";

type Props = NativeStackScreenProps<RootStackParamList, "Queue">;

export function QueueScreen({ navigation }: Props) {
  const queue = useQueue();
  const [menuOpen, setMenuOpen] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [profileCountry, setProfileCountry] = useState("US");
  const [profileRegion, setProfileRegion] = useState("");
  const [profileCity, setProfileCity] = useState("");
  const [hydratedClaimCards, setHydratedClaimCards] = useState<ClaimCard[]>([]);
  const [removingClaimId, setRemovingClaimId] = useState<string | null>(null);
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

  const queuedIds = useMemo(
    () => queue.ids.filter((id) => (queue.statusById[id] ?? "queued") === "queued"),
    [queue.ids, queue.statusById],
  );
  const queuedIdsKey = useMemo(() => queuedIds.join("|"), [queuedIds]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const task = InteractionManager.runAfterInteractions(() => {
        void readProfile()
          .then((profile) => {
            if (!active) return;
            setProfileCountry(String(profile.country || "US").trim().toUpperCase() === "CA" ? "CA" : "US");
            setProfileRegion(String(profile.region || "").trim());
            setProfileCity(String(profile.city || "").trim());
          })
          .catch(() => {
            if (!active) return;
            setProfileCountry("US");
            setProfileRegion("");
            setProfileCity("");
          });

        void (async () => {
          try {
            const cards = await hydrateDiscoveryClaimsByIds(queuedIds);
            if (!active) return;
            setHydratedClaimCards(cards);
          } catch {
            if (!active) return;
            setHydratedClaimCards([]);
          }
        })();
      });
      return () => {
        active = false;
        task.cancel();
      };
    }, [queuedIds, queuedIdsKey]),
  );

  const claims = useMemo(() => {
    const byId = new Map(hydratedClaimCards.map((c) => [c.claim_id, c]));
    const filtered = queue.ids
      .filter((id) => (queue.statusById[id] ?? "queued") === "queued")
      .map((id) => byId.get(id))
      .filter((claim): claim is NonNullable<typeof claim> => Boolean(claim))
      .filter((claim) => matchesClaimCountry(claim, profileCountry))
      .filter((claim) => !isClaimClosed(claim))
      .filter((claim) => shouldShowClaimForProfileLocation(claim, profileRegion, profileCity));
    return filterClaimsForInlineWebFiling(sortClaimsByBrandPriority(filtered));
  }, [hydratedClaimCards, profileCity, profileCountry, profileRegion, queue.ids, queue.statusById]);

  const counts = useMemo(() => {
    let guided = 0;
    let track = 0;
    let totalUpTo = 0;
    for (const c of claims) {
      if (!c) continue;
      if (c.mode_default === "guided_webview") guided += 1;
      else track += 1;
      if (c.payout_up_to != null) totalUpTo += c.payout_up_to;
    }
    return { guided, track, total: guided + track, totalUpTo };
  }, [claims]);

  const remove = async (claimId: string) => {
    const id = String(claimId || "").trim();
    if (!id || removingClaimId) return;
    setRemovingClaimId(id);
    try {
      await queue.remove(id);
    } catch (err) {
      Alert.alert("Couldn't remove", err instanceof Error ? err.message : String(err));
    } finally {
      setRemovingClaimId((current) => (current === id ? null : current));
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header} onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
        <View style={styles.headerLeftRow}>
          <Pressable onPress={toggleMenu} style={styles.menuButton} accessibilityLabel="Open menu">
            <Text style={styles.menuIcon}>{"\u2630"}</Text>
          </Pressable>
          <View style={styles.brandContainer}>
            <Text style={styles.logoText}>oyster</Text>
          </View>
        </View>
        <View style={styles.headerRight} />
        <SupportOysterHeaderAction />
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
          <Text style={styles.drawerItemText}>Claims</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.drawerItem, styles.drawerItemActive]}
          onPress={() => {
            navigation.navigate("Queue");
            closeMenu();
          }}
        >
          <Text style={[styles.drawerItemText, styles.drawerItemTextActive]}>Queue</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.drawerItem}
          onPress={() => {
            navigation.navigate("MyClaims");
            closeMenu();
          }}
        >
          <Text style={styles.drawerItemText}>Your claims</Text>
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
          <Text style={styles.h1}>Queue</Text>
          <Text style={styles.sub}>Review claims before filing.</Text>
          {counts.totalUpTo > 0 ? (
            <Text style={styles.totalUpTo}> Up to ${counts.totalUpTo.toLocaleString()}</Text>
          ) : null}
          <View style={styles.pills}>
            <Text style={styles.pill}>{counts.guided} guided</Text>
            <Text style={styles.pill}>{counts.track} track</Text>
          </View>
          <Pressable
            onPress={() => navigation.navigate("Claims")}
            disabled={counts.total === 0}
            style={({ pressed }) => [
              styles.primaryButton,
              { opacity: counts.total === 0 ? 0.45 : pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={styles.primaryButtonText}>Open claims</Text>
          </Pressable>
          <Pressable onPress={() => navigation.navigate("MyClaims")} style={styles.secondaryHeroButton}>
            <Text style={styles.secondaryHeroButtonText}>Your claims</Text>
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
            return (
              <View style={styles.card}>
                <View style={styles.cardRow}>
                  <BrandLogo brand={item.brand} size={44} borderRadius={10} imageStyle={styles.cardLogo} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{formatClaimTitleForDisplay(item, profileCountry)}</Text>
                    <Text style={styles.meta}>
                      Mode: {item.mode_default === "guided_webview" ? "Guided" : "Track"}
                    </Text>
                    <Text style={styles.meta}>ID: {formatClaimIdRequirement(item)}</Text>
                    <Text style={styles.meta}>Proof: {formatClaimProofRequirement(item)}</Text>
                    <Text style={styles.meta}>Deadline: {formatClaimDeadline(item)}</Text>
                    <Text style={styles.meta}>{formatClaimUpTo(item.payout_up_to)}</Text>
                  </View>
                </View>
                <View style={styles.row}>
                  <Pressable
                    onPress={() => void remove(item.claim_id)}
                    style={[styles.dangerButton, removingClaimId === item.claim_id ? { opacity: 0.65 } : null]}
                    disabled={Boolean(removingClaimId)}
                  >
                    <Text style={styles.dangerButtonText}>
                      {removingClaimId === item.claim_id ? "Removing..." : "Remove"}
                    </Text>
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
  headerButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerButtonText: { fontSize: 14, fontWeight: "700" as const, color: colors.primary },
  container: { flex: 1, paddingHorizontal: 18, paddingTop: 14 },
  hero: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 16, marginBottom: 12 },
  h1: { fontSize: 22, fontWeight: "900" as const, color: colors.primary },
  sub: { marginTop: 6, fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  totalUpTo: { marginTop: 10, fontSize: 18, fontWeight: "900" as const, color: colors.secondary, textAlign: "center" as const },
  pills: { flexDirection: "row" as const, gap: 8, marginTop: 10 },
  pill: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, fontSize: 12, fontWeight: "800" as const, color: colors.primary },
  primaryButton: { marginTop: 12, backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 14, alignItems: "center" as const },
  primaryButtonText: { fontSize: 15, fontWeight: "900" as const, color: "#fff" },
  secondaryHeroButton: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: "center" as const,
  },
  secondaryHeroButtonText: { fontSize: 14, fontWeight: "900" as const, color: colors.primary },
  empty: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 16 },
  emptyText: { color: colors.textMuted, fontSize: 14 },
  card: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 16, marginBottom: 10 },
  cardRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 12 },
  cardLogo: { width: 44, height: 44, resizeMode: "contain" as const, borderRadius: 8 },
  brand: { fontSize: 11, fontWeight: "800" as const, letterSpacing: 1.4, color: "rgba(21,63,51,0.55)" },
  title: { marginTop: 6, fontSize: 16, fontWeight: "900" as const, color: colors.primary },
  meta: { marginTop: 8, fontSize: 13, color: colors.textMuted },
  row: { marginTop: 10, flexDirection: "row" as const, gap: 10, flexWrap: "wrap" as const },
  dangerButton: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: "rgba(180,35,24,0.25)", backgroundColor: colors.dangerBg },
  dangerButtonText: { fontSize: 13, fontWeight: "900" as const, color: colors.danger },
  headerLeftRow: { flexDirection: "row" as const, alignItems: "center" as const },
  menuButton: { width: 48, height: 40, justifyContent: "center" as const, alignItems: "center" as const, marginRight: 8 },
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
  drawerItemActive: {
    borderRadius: 12,
    paddingHorizontal: 10,
    backgroundColor: "rgba(33,122,85,0.10)",
    borderWidth: 1,
    borderColor: "rgba(33,122,85,0.25)",
  },
  drawerItemDisabled: { paddingVertical: 12, opacity: 0.6 },
  drawerItemText: { fontSize: 16, color: colors.primary, fontWeight: "700" as const },
  drawerItemTextActive: { color: colors.secondary },
  brandContainer: { flexDirection: "row" as const, alignItems: "center" as const },
  logoText: { fontSize: 28, fontFamily: "FF Fago", color: colors.secondary, fontWeight: "900" as const },
  headerRight: { flexDirection: "row" as const, alignItems: "center" as const },
};

