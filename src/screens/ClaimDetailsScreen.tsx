import { useEffect, useState } from "react";
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AppScreenHeader } from "../components/AppScreenHeader";
import { BrandLogo } from "../components/BrandLogo";
import type { RootStackParamList } from "../navigation/types";
import { colors } from "../theme";
import { useQueue } from "../state/QueueContext";
import {
  formatClaimTitleForDisplay,
  getClaimDetailGuidance,
  formatClaimIdRequirement,
  formatClaimProofRequirement,
  formatClaimDeadline,
  formatClaimUpTo,
  hasRunnableClaimForm,
  isClaimClosed,
} from "../lib/claims";
import { emitAppEvent } from "../lib/appEvents";
import { openClaimFiling } from "../lib/openClaimFiling";
import { isClaimInlineFilingSupportedOnWeb } from "../lib/webClaimFilingSupport";
import { getCachedProfile, hasCachedProfile, readProfile } from "../storage/profile";

type Props = NativeStackScreenProps<RootStackParamList, "ClaimDetails">;

function formatEligibilityCopy(value: string): string {
  const text = String(value || "").trim();
  if (!text) return "";
  return text;
}

export function ClaimDetailsScreen({ navigation, route }: Props) {
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const roomy = width > 430;
  const horizontalPad = compact ? 14 : roomy ? 24 : 18;
  const { claim } = route.params;
  const [profileCountry, setProfileCountry] = useState(() =>
    hasCachedProfile() &&
    String(getCachedProfile().country || "US")
      .trim()
      .toUpperCase() === "CA"
      ? "CA"
      : "US",
  );
  const queue = useQueue();

  const closed = isClaimClosed(claim);
  const inClaims = queue.ids.includes(claim.claim_id);
  const claimStatus = queue.statusById[claim.claim_id] ?? null;
  const queued = inClaims && claimStatus === "queued";
  const submittedOrLater =
    claimStatus === "submitted_user" || claimStatus === "paid" || claimStatus === "fee_paid";
  const trackQueued = claim.mode_default === "track_only" && queued;
  const claimNoticeUrl = String(claim.official_info_url || claim.official_claim_url || "").trim();

  const openClaimNotice = () => {
    if (!claimNoticeUrl) return;
    void Linking.openURL(claimNoticeUrl).catch(() => {
      Alert.alert("Can't open link", "Try opening the settlement site in your browser.");
    });
  };

  const add = async () => {
    if (closed || inClaims || submittedOrLater) return;
    try {
      await queue.add(claim.claim_id, { source: "claim_details" });
      navigation.navigate("MyClaims");
    } catch (err) {
      Alert.alert("Can't add", err instanceof Error ? err.message : String(err));
    }
  };

  const payoutLabel = formatClaimUpTo(claim.payout_up_to);
  const deadlineLabel = formatClaimDeadline(claim);
  const guidance = getClaimDetailGuidance(claim);
  const eligibilityCopy = formatEligibilityCopy(guidance.eligibility);
  const canFileInsideWebApp = isClaimInlineFilingSupportedOnWeb(claim);
  const filingBlockedOnWeb = Platform.OS === "web" && !canFileInsideWebApp;

  useEffect(() => {
    let active = true;
    void readProfile()
      .then((profile) => {
        if (!active) return;
        setProfileCountry(
          String(profile.country || "US")
            .trim()
            .toUpperCase() === "CA"
            ? "CA"
            : "US",
        );
      })
      .catch(() => {
        if (!active) return;
        setProfileCountry("US");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    void emitAppEvent("claim_opened", {
      properties: {
        claim_id: claim.claim_id,
        source: route.params.claim ? "claim_details" : "unknown",
        mode_default: claim.mode_default,
      },
    });
  }, [claim.claim_id, claim.mode_default, route.params.claim]);

  return (
    <SafeAreaView style={styles.safe}>
      <AppScreenHeader
        title="Claim details"
        showBack
        onBackPress={() => navigation.goBack()}
        horizontalPad={horizontalPad}
      />
      <ScrollView contentContainerStyle={[styles.container, { paddingHorizontal: horizontalPad }]}>
        <BrandLogo brand={claim.brand} size={64} borderRadius={14} imageStyle={styles.logo} />
        <Text style={styles.title}>{formatClaimTitleForDisplay(claim, profileCountry)}</Text>
        <Text style={styles.payoutUpTo}>{payoutLabel}</Text>
        <Text style={styles.deadlineLine}>Deadline: {deadlineLabel}</Text>

        <View style={styles.block}>
          <Text style={styles.blockTitle}>Who is eligible</Text>
          <Text style={styles.blockBody}>{eligibilityCopy}</Text>
        </View>

        {filingBlockedOnWeb ? (
          <View style={styles.block}>
            <Text style={styles.blockTitle}>Web filing</Text>
            <Text style={styles.blockBody}>
              This claim is hidden from the web filing flow because the official site does not
              reliably stay embedded inside the browser app yet.
            </Text>
          </View>
        ) : null}

        <View style={styles.metaRow}>
          <View style={styles.metaPill}>
            <Text style={styles.metaPillLabel}>ID</Text>
            <Text style={styles.metaPillText}>{formatClaimIdRequirement(claim)}</Text>
          </View>
          <View style={styles.metaPill}>
            <Text style={styles.metaPillLabel}>Proof</Text>
            <Text style={styles.metaPillText}>{formatClaimProofRequirement(claim)}</Text>
          </View>
        </View>

        <View style={{ height: 12 }} />

        <View style={styles.centerButtonWrap} />

        <View style={{ height: 10 }} />

        {trackQueued && hasRunnableClaimForm(claim) && !filingBlockedOnWeb ? (
          <Pressable
            onPress={() => openClaimFiling(navigation, claim, "claim_details")}
            style={({ pressed }) => [styles.primaryButton, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Text style={styles.primaryButtonText}>Open form</Text>
          </Pressable>
        ) : trackQueued && claimNoticeUrl ? (
          <Pressable
            onPress={openClaimNotice}
            style={({ pressed }) => [styles.primaryButton, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Text style={styles.primaryButtonText}>Claim notice</Text>
          </Pressable>
        ) : (
          <Pressable
            disabled={closed || inClaims || submittedOrLater || filingBlockedOnWeb}
            onPress={() => void add()}
            style={({ pressed }) => [
              styles.primaryButton,
              {
                opacity:
                  closed || inClaims || submittedOrLater || filingBlockedOnWeb
                    ? 0.45
                    : pressed
                      ? 0.85
                      : 1,
              },
            ]}
          >
            <Text style={styles.primaryButtonText}>
              {closed
                ? "Closed"
                : filingBlockedOnWeb
                  ? "Web filing unavailable"
                  : submittedOrLater
                    ? "In your claims"
                    : queued
                      ? "Ready"
                      : inClaims
                        ? "In claims"
                        : "Add to claims"}
            </Text>
          </Pressable>
        )}

        <Pressable onPress={() => navigation.navigate("MyClaims")} style={styles.linkButton}>
          <Text style={styles.linkButtonText}>Open claims</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { paddingTop: 16, paddingBottom: 32 },
  logo: { width: 64, height: 64, resizeMode: "contain" as const, marginBottom: 8 },
  title: { marginTop: 6, fontSize: 22, fontWeight: "900" as const, color: colors.primary },
  payoutUpTo: { marginTop: 8, fontSize: 16, fontWeight: "800" as const, color: colors.secondary },
  deadlineLine: { marginTop: 4, fontSize: 13, fontWeight: "700" as const, color: colors.textMuted },
  block: {
    marginTop: 12,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 14,
  },
  blockTitle: { fontSize: 13, fontWeight: "800" as const, color: colors.primary },
  blockBody: { marginTop: 6, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  metaRow: { flexDirection: "row" as const, gap: 10, marginTop: 12 },
  metaPill: {
    flex: 1,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  metaPillLabel: {
    fontSize: 11,
    fontWeight: "800" as const,
    color: colors.textMuted,
    textTransform: "uppercase" as const,
  },
  metaPillText: {
    marginTop: 5,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primary,
    fontWeight: "700" as const,
  },
  centerButtonWrap: { alignItems: "center" as const },
  formButton: {
    minWidth: 220,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 22,
    alignItems: "center" as const,
  },
  formButtonText: { fontSize: 14, fontWeight: "900" as const, color: colors.primary },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  primaryButtonText: { fontSize: 15, fontWeight: "900" as const, color: "#fff" },
  linkButton: { marginTop: 10, paddingVertical: 10, alignItems: "center" as const },
  linkButtonText: {
    fontSize: 14,
    fontWeight: "800" as const,
    color: colors.primary,
    textDecorationLine: "underline" as const,
  },
};
