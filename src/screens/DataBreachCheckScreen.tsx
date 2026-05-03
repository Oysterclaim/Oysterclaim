import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Image, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppIcon } from "../components/AppIcon";
import { AppScreenHeader } from "../components/AppScreenHeader";
import { BrandLogo } from "../components/BrandLogo";
import { emitAppEvent } from "../lib/appEvents";
import {
  buildLiveClaimDisplayRows,
  buildLogoCandidates,
  cleanWatchNote,
  dedupeBreachesForDisplay,
  formatMonthYear,
  watchLogoCandidates,
} from "../lib/emailBreachCheckDisplay";
import {
  triggerEmailDiscoveryScan,
  isFailedEmailDiscoveryProviderStatus,
  type EmailDiscoveryProviderStatus,
} from "../lib/emailDiscovery";
import {
  getCachedClaimCatalog,
  restoreClaimCatalogFromStorage,
  syncClaimCatalogFromRemote,
} from "../lib/claimCatalog";
import { formatClaimTitleForDisplay } from "../lib/claims";
import { refreshLocalClaimsStore } from "../lib/localClaimsStore";
import { useQueue } from "../state/QueueContext";
import { useLocalClaimsStore } from "../lib/localClaimsStore";
import type { HibpPreviewBreach } from "../lib/hibpDiscovery";
import { colors } from "../theme";
import type { UserWatchItem } from "../types";

type ResultState =
  | { status: "idle" }
  | { status: "running"; email: string }
  | {
      status: "done";
      email: string;
      providerStatuses: EmailDiscoveryProviderStatus[];
      mappedCount: number;
      watchCount: number;
      displayBreaches: HibpPreviewBreach[];
      liveRows: ReturnType<typeof buildLiveClaimDisplayRows>;
      watchItems: UserWatchItem[];
    };

function normalizeEmail(value: string): string {
  return String(value || "").trim().toLowerCase();
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

function getPrimaryStatusMessage(statuses: EmailDiscoveryProviderStatus[]): string | null {
  const hibp = statuses.find((s) => s.provider === "hibp") ?? null;
  if (!hibp) return null;
  if (hibp.ok) return null;
  if (hibp.skipped && hibp.reason === "missing_email") return "Add an email to scan.";
  if (hibp.skipped && hibp.reason === "rate_limited") return "Rate limited. Try again later.";
  if (isFailedEmailDiscoveryProviderStatus(hibp) && hibp.error) return hibp.error;
  return "Could not run scan.";
}

function RemoteLogo({ candidates }: { candidates: string[] }) {
  const [idx, setIdx] = useState(0);
  const uri = candidates[idx] ?? null;
  if (!uri) {
    return (
      <View style={logoStyles.placeholder}>
        <AppIcon name="search" size={16} color={colors.textMuted} />
      </View>
    );
  }
  return (
    <View style={logoStyles.frame}>
      <Image
        accessibilityIgnoresInvertColors
        source={{ uri }}
        style={logoStyles.image}
        onError={() => setIdx((i) => (i + 1 < candidates.length ? i + 1 : i))}
      />
    </View>
  );
}

const logoStyles = {
  frame: {
    width: 40,
    height: 40,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.10)",
    backgroundColor: "#fff",
    overflow: "hidden" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  image: { width: 26, height: 26, resizeMode: "contain" as const },
  placeholder: {
    width: 40,
    height: 40,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.10)",
    backgroundColor: "#fff",
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
};

export function DataBreachCheckScreen({ navigation }: { navigation: any }) {
  const { profileCountry } = useLocalClaimsStore();
  const queue = useQueue();

  const [email, setEmail] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [result, setResult] = useState<ResultState>({ status: "idle" });
  const [busy, setBusy] = useState(false);
  const [addingClaimId, setAddingClaimId] = useState<string | null>(null);

  useEffect(() => {
    void restoreClaimCatalogFromStorage();
    // Pull latest `claim_catalog` so breach matches show new ingested settlements.
    void syncClaimCatalogFromRemote({ applyLive: true }).catch(() => {});
  }, []);

  const normalizedEmail = useMemo(() => normalizeEmail(email), [email]);
  const canRun = Boolean(normalizedEmail) && !busy;

  const runScan = useCallback(async () => {
    const nextEmail = normalizeEmail(email);
    if (!nextEmail || busy) return;
    if (!isValidEmail(nextEmail)) {
      setSubmitError("Enter a valid email.");
      return;
    }
    setSubmitError("");

    setBusy(true);
    setResult({ status: "running", email: nextEmail });
    try {
      await restoreClaimCatalogFromStorage();
      void emitAppEvent("data_breach_check_started", { properties: { email: nextEmail } });

      // Run scan + refresh remote catalog in parallel so new ingests can render immediately.
      const [scan] = await Promise.all([
        triggerEmailDiscoveryScan({ email: nextEmail, trigger: "manual" }),
        syncClaimCatalogFromRemote({ applyLive: true }).catch(() => null),
      ]);

      const catalog = getCachedClaimCatalog();
      const liveRows = buildLiveClaimDisplayRows(scan.mappedCandidates, catalog);
      const displayBreaches = dedupeBreachesForDisplay(scan.previewBreaches ?? []);
      const mappedCount = liveRows.length;
      const watchCount = scan.watchItems.length + displayBreaches.length;
      setResult({
        status: "done",
        email: nextEmail,
        providerStatuses: scan.providerStatuses,
        mappedCount,
        watchCount,
        displayBreaches,
        liveRows,
        watchItems: [...scan.watchItems],
      });
      void emitAppEvent("data_breach_check_completed", {
        properties: { email: nextEmail, mapped_count: mappedCount, watch_count: watchCount, ok: scan.ok },
      });
    } catch (err) {
      Alert.alert("Scan failed", err instanceof Error ? err.message : String(err));
      setResult({ status: "idle" });
    } finally {
      setBusy(false);
    }
  }, [busy, email]);

  const primaryMessage =
    result.status === "done" ? getPrimaryStatusMessage(result.providerStatuses) : null;

  const clearResults = useCallback(() => {
    setResult({ status: "idle" });
    setSubmitError("");
  }, []);

  const addMatchedClaim = useCallback(
    async (claimId: string) => {
      const id = String(claimId || "").trim();
      if (!id || addingClaimId) return;
      setAddingClaimId(id);
      try {
        await queue.add(id, { source: "data_breach_check" });
        await refreshLocalClaimsStore({ force: true });
        Alert.alert("Added", "This claim is now in your Claims.");
      } catch (err) {
        Alert.alert("Can't add", err instanceof Error ? err.message : String(err));
      } finally {
        setAddingClaimId((cur) => (cur === id ? null : cur));
      }
    },
    [addingClaimId, queue],
  );

  const showEmptyHint =
    result.status === "done" &&
    !primaryMessage &&
    result.mappedCount === 0 &&
    result.watchCount === 0 &&
    result.displayBreaches.length === 0;

  return (
    <SafeAreaView style={styles.safe}>
      <AppScreenHeader showBack onBackPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.title}>Data breach check</Text>
          <Text style={styles.subtitle}>
            We’ll scan breach signals and surface relevant settlements and watch items.
          </Text>
        </View>

        <View style={styles.formBlock}>
          <View style={styles.emailBox}>
            <AppIcon name="search" size={14} color={colors.textMuted} />
            <TextInput
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                if (submitError) setSubmitError("");
              }}
              placeholder="you@example.com"
              placeholderTextColor={colors.textMuted}
              style={styles.emailInput}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              returnKeyType="go"
              editable={!busy}
              onSubmitEditing={() => void runScan()}
            />
            {email ? (
              <Pressable onPress={() => setEmail("")} hitSlop={8} style={styles.clearButton} disabled={busy}>
                <AppIcon name="x" size={14} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          {submitError ? <Text style={styles.errorText}>{submitError}</Text> : null}

          <Pressable
            style={[styles.primaryButton, (!canRun || busy) && styles.buttonDisabled]}
            onPress={() => void runScan()}
            disabled={!canRun || busy}
          >
            <Text style={styles.primaryButtonText}>{busy ? "Scanning..." : "Scan"}</Text>
          </Pressable>

          <Text style={styles.helper}>
            We don’t send email. This locally uses your email only to check breach signals.
          </Text>
        </View>

        {result.status === "running" ? (
          <View style={styles.inlineStatus}>
            <Text style={styles.inlineStatusTitle}>Checking…</Text>
            <Text style={styles.inlineStatusBody}>{result.email}</Text>
            <Text style={styles.inlineStatusMuted}>This usually takes a few seconds.</Text>
          </View>
        ) : null}

        {result.status === "done" ? (
          <>
            <View style={styles.resultCard}>
              <Text style={styles.resultTitle}>Results</Text>
              {primaryMessage ? <Text style={styles.resultBody}>{primaryMessage}</Text> : null}
              <View style={styles.resultRow}>
                <View style={styles.resultPill}>
                  <Text style={styles.resultPillText}>{result.mappedCount} matched settlements</Text>
                </View>
                <View style={styles.resultPill}>
                  <Text style={styles.resultPillText}>{result.watchCount} watching</Text>
                </View>
              </View>
              {showEmptyHint ? (
                <Text style={styles.emptyHint}>
                  No breaches or matches came back. Deploy the latest hibp-breach-scan edge function and set
                  HIBP_API_KEY in Supabase project secrets if this persists.
                </Text>
              ) : null}
            </View>

            {result.liveRows.length > 0 ? (
              <View style={styles.breachSection}>
                <Text style={styles.breachSectionTitle}>Matched settlements</Text>
                {result.liveRows.map((row) => (
                  <Pressable
                    key={row.claimId}
                    style={styles.breachRow}
                    disabled={!row.claim}
                    onPress={() => row.claim && navigation.navigate("ClaimDetails", { claim: row.claim })}
                  >
                    {row.claim ? (
                      <View style={styles.brandWrap}>
                        <RemoteLogo
                          candidates={buildLogoCandidates(
                            row.claim.official_info_url || row.claim.official_claim_url || null,
                          )}
                        />
                      </View>
                    ) : (
                      <RemoteLogo candidates={[]} />
                    )}
                    <View style={styles.breachRowText}>
                      <Text style={styles.breachTitle}>
                        {row.claim ? formatClaimTitleForDisplay(row.claim, profileCountry) : row.title}
                      </Text>
                      {row.valueLabel ? <Text style={styles.breachMeta}>{row.valueLabel}</Text> : null}
                    </View>
                    {row.claim ? (
                      queue.isQueued(row.claimId) ? (
                        <View style={styles.addPillDisabled}>
                          <Text style={styles.addPillTextDisabled}>Added</Text>
                        </View>
                      ) : (
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            void addMatchedClaim(row.claimId);
                          }}
                          disabled={Boolean(addingClaimId)}
                          style={({ pressed }) => [
                            styles.addPill,
                            (pressed || addingClaimId === row.claimId) && { opacity: 0.7 },
                          ]}
                        >
                          <Text style={styles.addPillText}>{addingClaimId === row.claimId ? "Adding…" : "Add"}</Text>
                        </Pressable>
                      )
                    ) : null}
                  </Pressable>
                ))}
              </View>
            ) : null}

            {result.displayBreaches.length > 0 ? (
              <View style={styles.breachSection}>
                <Text style={styles.breachSectionTitle}>Breaches on record</Text>
                {result.displayBreaches.map((b) => (
                  <View key={`${b.name}-${b.breachDate ?? ""}-${b.domain ?? ""}`} style={styles.breachRow}>
                    <RemoteLogo candidates={buildLogoCandidates(b.domain)} />
                    <View style={styles.breachRowText}>
                      <Text style={styles.breachTitle}>{b.title || b.name}</Text>
                      {b.breachDate ? (
                        <Text style={styles.breachMeta}>{formatMonthYear(b.breachDate) ?? b.breachDate}</Text>
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            {result.watchItems.length > 0 ? (
              <View style={styles.breachSection}>
                <Text style={styles.breachSectionTitle}>Watch items</Text>
                {result.watchItems.map((item) => (
                  <View key={item.watch_key} style={styles.breachRow}>
                    <RemoteLogo candidates={watchLogoCandidates(item)} />
                    <View style={styles.breachRowText}>
                      <Text style={styles.breachTitle}>{item.breach_name}</Text>
                      {item.breach_date ? (
                        <Text style={styles.breachMeta}>{formatMonthYear(item.breach_date) ?? item.breach_date}</Text>
                      ) : null}
                      {item.note ? <Text style={styles.watchNote}>{cleanWatchNote(item.note)}</Text> : null}
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            <Pressable style={styles.textLink} onPress={clearResults}>
              <Text style={styles.textLinkLabel}>Clear results</Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  container: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 36,
  },
  header: { maxWidth: 520, alignSelf: "center" as const, width: "100%" as const },
  title: {
    fontSize: 26,
    fontWeight: "900" as const,
    color: colors.primary,
    textAlign: "center" as const,
  },
  subtitle: {
    marginTop: 10,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textMuted,
    textAlign: "center" as const,
    paddingHorizontal: 8,
  },
  formBlock: {
    marginTop: 22,
    maxWidth: 520,
    alignSelf: "center" as const,
    width: "100%" as const,
  },
  emailBox: {
    width: "100%" as const,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.12)",
    backgroundColor: "#FFFFFF",
    paddingLeft: 12,
    paddingRight: 10,
    paddingVertical: 12,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 8,
  },
  emailInput: {
    flex: 1,
    paddingVertical: 0,
    fontSize: 14,
    color: colors.primary,
  },
  clearButton: { width: 22, height: 22, alignItems: "center" as const, justifyContent: "center" as const },
  errorText: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: "600" as const,
    color: "#b6503a",
  },
  primaryButton: {
    width: "100%" as const,
    marginTop: 12,
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center" as const,
  },
  primaryButtonText: { fontSize: 16, fontWeight: "900" as const, color: "#fff" },
  buttonDisabled: { opacity: 0.6 },
  helper: {
    marginTop: 10,
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center" as const,
  },
  inlineStatus: {
    marginTop: 16,
    maxWidth: 520,
    alignSelf: "center" as const,
    width: "100%" as const,
    paddingVertical: 12,
  },
  inlineStatusTitle: { fontSize: 16, fontWeight: "800" as const, color: colors.primary },
  inlineStatusBody: { marginTop: 4, fontSize: 14, color: colors.textMuted },
  inlineStatusMuted: { marginTop: 6, fontSize: 13, color: colors.textMuted },
  resultCard: {
    marginTop: 16,
    maxWidth: 520,
    alignSelf: "center" as const,
    width: "100%" as const,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.10)",
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  resultTitle: { fontSize: 16, fontWeight: "900" as const, color: colors.primary },
  resultBody: { marginTop: 6, fontSize: 14, lineHeight: 20, color: colors.primary },
  resultBodyMuted: { marginTop: 8, fontSize: 12, color: colors.textMuted },
  emptyHint: { marginTop: 12, fontSize: 12, lineHeight: 17, color: colors.textMuted, fontStyle: "italic" as const },
  resultRow: { flexDirection: "row" as const, gap: 10, marginTop: 12, flexWrap: "wrap" as const },
  resultPill: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.12)",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  resultPillText: { fontSize: 12, fontWeight: "800" as const, color: colors.primary },
  breachSection: {
    marginTop: 20,
    maxWidth: 520,
    alignSelf: "center" as const,
    width: "100%" as const,
  },
  breachSectionTitle: { fontSize: 15, fontWeight: "800" as const, color: colors.primary },
  breachRow: {
    flexDirection: "row" as const,
    alignItems: "flex-start" as const,
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 8,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.08)",
  },
  breachRowText: { flex: 1, minWidth: 0 },
  breachTitle: { fontSize: 15, fontWeight: "700" as const, color: colors.primary },
  breachMeta: { marginTop: 4, fontSize: 13, color: colors.textMuted },
  watchNote: { marginTop: 6, fontSize: 12, lineHeight: 17, color: colors.textMuted },
  brandWrap: {
    width: 40,
    height: 40,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.10)",
    overflow: "hidden" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: "#fff",
  },
  addPill: {
    borderRadius: 999,
    backgroundColor: "#ECF4F0",
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignSelf: "flex-start" as const,
  },
  addPillText: {
    fontSize: 12,
    fontWeight: "900" as const,
    color: colors.primary,
  },
  addPillDisabled: {
    borderRadius: 999,
    backgroundColor: "rgba(21,63,51,0.06)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignSelf: "flex-start" as const,
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.08)",
  },
  addPillTextDisabled: {
    fontSize: 12,
    fontWeight: "900" as const,
    color: colors.textMuted,
  },
  textLink: { marginTop: 16, alignItems: "center" as const, paddingVertical: 8 },
  textLinkLabel: { fontSize: 15, fontWeight: "700" as const, color: colors.secondary },
};
