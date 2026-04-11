import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { colors } from "../theme";
import type { ProfileData } from "../storage/profile";
import { getSecret } from "../storage/vault";

type PrefillRow = { key: string; label: string; value: string };

function buildPrefillRows(
  profile: ProfileData,
  secretExtras: { claimId?: string | null; pin?: string | null },
): PrefillRow[] {
  const rows: PrefillRow[] = [
    { key: "firstName", label: "First name", value: profile.firstName.trim() },
    { key: "lastName", label: "Last name", value: profile.lastName.trim() },
    { key: "street", label: "Street address", value: profile.street.trim() },
    { key: "city", label: "City", value: profile.city.trim() },
    { key: "region", label: "State / province", value: profile.region.trim() },
    { key: "postal", label: "ZIP / postal code", value: profile.postalCode.trim() },
    { key: "country", label: "Country", value: profile.country.trim() },
    { key: "email", label: "Email", value: profile.email.trim() },
    { key: "phone", label: "Phone", value: profile.phone.trim() },
  ];
  if (secretExtras.claimId?.trim()) {
    rows.push({ key: "noticeClaimId", label: "Claim / notice ID", value: secretExtras.claimId.trim() });
  }
  if (secretExtras.pin?.trim()) {
    rows.push({ key: "pin", label: "PIN / passcode", value: secretExtras.pin.trim() });
  }
  return rows.filter((r) => r.value.length > 0);
}

function rowsToBlock(rows: PrefillRow[]): string {
  return rows.map((r) => `${r.label}: ${r.value}`).join("\n");
}

async function writeClipboardText(value: string): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  throw new Error("Clipboard is not available in this browser.");
}

/**
 * Web-only: browsers block JS injection into cross-origin embedded claim pages (unlike native WebView).
 * Side panel copies the same profile/secret values the runner would prefill on iOS/Android.
 */
export function WebFilingCopyPanel({ claimId, profile }: { claimId: string; profile: ProfileData | null }) {
  const [rows, setRows] = useState<PrefillRow[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) {
      setRows([]);
      return;
    }
    let active = true;
    void (async () => {
      try {
        const [claimIdSecret, pinSecret] = await Promise.all([
          getSecret("claim_id", { claimId, allowGlobalFallback: true }),
          getSecret("pin", { claimId, allowGlobalFallback: true }),
        ]);
        if (!active) return;
        setRows(buildPrefillRows(profile, { claimId: claimIdSecret, pin: pinSecret }));
      } catch {
        if (!active) return;
        setRows([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [claimId, profile]);

  const copyValue = useCallback(async (key: string, value: string) => {
    try {
      await writeClipboardText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch (err) {
      Alert.alert("Couldn't copy", err instanceof Error ? err.message : String(err));
    }
  }, []);

  const copyAll = useCallback(async () => {
    if (rows.length === 0) return;
    try {
      await writeClipboardText(rowsToBlock(rows));
      setCopiedKey("__all__");
      setTimeout(() => setCopiedKey(null), 2000);
    } catch (err) {
      Alert.alert("Couldn't copy", err instanceof Error ? err.message : String(err));
    }
  }, [rows]);

  return (
    <View style={panelStyles.wrap}>
      <Text style={panelStyles.title}>Prefill (web)</Text>
      <Text style={panelStyles.hint}>
        Embedded claim sites block auto-fill in the browser. Copy these fields into the form — same data the app uses
        on iOS/Android.
      </Text>
      <ScrollView style={panelStyles.scroll} keyboardShouldPersistTaps="handled">
        {rows.length === 0 ? (
          <Text style={panelStyles.empty}>Add your profile (and vault IDs if needed) for copy targets.</Text>
        ) : (
          rows.map((row) => (
            <View key={row.key} style={panelStyles.row}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={panelStyles.rowLabel}>{row.label}</Text>
                <Text style={panelStyles.rowValue} numberOfLines={3} selectable>
                  {row.value}
                </Text>
              </View>
              <Pressable
                onPress={() => void copyValue(row.key, row.value)}
                style={[panelStyles.copyBtn, copiedKey === row.key ? panelStyles.copyBtnActive : null]}
              >
                <Text style={panelStyles.copyBtnText}>{copiedKey === row.key ? "Copied" : "Copy"}</Text>
              </Pressable>
            </View>
          ))
        )}
        {rows.length > 0 ? (
          <Pressable onPress={() => void copyAll()} style={panelStyles.copyAll}>
            <Text style={panelStyles.copyAllText}>{copiedKey === "__all__" ? "Copied all" : "Copy all as text"}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const panelStyles = {
  wrap: {
    width: 300,
    maxWidth: "42%" as const,
    borderLeftWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  title: {
    fontSize: 13,
    fontWeight: "900" as const,
    color: colors.primary,
    marginBottom: 6,
  },
  hint: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.textMuted,
    marginBottom: 8,
  },
  scroll: {
    flexGrow: 0,
    maxHeight: 560,
  },
  empty: {
    fontSize: 12,
    fontStyle: "italic" as const,
    color: colors.textMuted,
  },
  row: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 6,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowLabel: {
    fontSize: 10,
    fontWeight: "700" as const,
    color: colors.textMuted,
  },
  rowValue: {
    fontSize: 13,
    color: colors.primary,
    marginTop: 2,
  },
  copyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  copyBtnActive: {
    backgroundColor: colors.secondary,
  },
  copyBtnText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "800" as const,
  },
  copyAll: {
    marginTop: 8,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: "center" as const,
  },
  copyAllText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "800" as const,
  },
};
