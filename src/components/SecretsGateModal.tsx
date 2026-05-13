import { useEffect, useMemo, useState } from "react";
import { Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { Adapter } from "../lib/adapters/types";
import type { ClaimCard } from "../types";
import { buildSecretDisplayHint, canonicalizeSecretType, storeSecret } from "../storage/vault";
import { resolveClaimAdminEmail } from "../lib/adminContact";
import { isFdroidBuild } from "../lib/buildChannel";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  claim: ClaimCard | null;
  adapter: Adapter | null;
  missingRequiredSecrets: string[];
  gmailConnected: boolean;
  onComplete: (options?: { bypassMissingValidation?: boolean }) => void;
  onCancel: () => void;
  onHaveNoticeId?: () => void;
  onConnectGmail?: () => void;
  onOpenUpdates?: () => void;
  onCheckPdfFallback?: () => void;
  onOpenPdfInApp?: (url: string) => void;
  pdfFallbackLoading?: boolean;
  pdfFallbackUrls?: string[];
  pdfFallbackMessage?: string | null;
  pdfPrefillPreviews?: PdfPrefillPreview[];
  onGeneratePrefilledPdf?: (url: string) => void;
  pdfGeneratingUrl?: string | null;
};

type NoticeMode = "choose" | "enter" | "no_notice";

export type PdfPrefillPreview = {
  url: string;
  totalFieldCount: number;
  mappedFieldCount: number;
  mappedPreview: Array<{ name: string; value: string; source: string }>;
};

function formatSecretType(type: string): string {
  const map: Record<string, string> = {
    claim_id: "Claim ID",
    pin: "PIN",
    account_number: "Account Number",
    ssn_last4: "SSN Last 4",
    vin: "VIN",
    vin_last7: "VIN (last 7)",
    unique_id: "Unique ID",
    passcode: "Passcode",
    class_member_id: "Class Member ID",
    notice_id: "Notice ID",
    claim_number: "Claim Number",
    other: "Other",
  };
  return map[type] || type.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getPlaceholder(type: string): string {
  if (type === "vin") return "17 characters";
  if (type === "vin_last7") return "Last 7 characters";
  if (type === "ssn_last4") return "Last 4 digits";
  if (type === "pin" || type === "passcode") return "4-8 digits";
  return "Enter value";
}

function isIdLikeSecretType(secretType: string): boolean {
  const canonical = canonicalizeSecretType(secretType);
  return canonical === "claim_id" || canonical === "pin";
}

export function SecretsGateModal({
  visible,
  claim,
  adapter,
  missingRequiredSecrets,
  gmailConnected,
  onComplete,
  onCancel,
  onHaveNoticeId,
  onConnectGmail,
  onOpenUpdates,
  onCheckPdfFallback,
  onOpenPdfInApp,
  pdfFallbackLoading = false,
  pdfFallbackUrls = [],
  pdfFallbackMessage = null,
  pdfPrefillPreviews = [],
  onGeneratePrefilledPdf,
  pdfGeneratingUrl = null,
}: Props) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [resolvingAdminEmail, setResolvingAdminEmail] = useState(false);
  const [mode, setMode] = useState<NoticeMode>("choose");

  const requiredSecrets = useMemo(() => {
    return Array.from(
      new Set(
        (missingRequiredSecrets || [])
          .map((value) => String(value || "").trim())
          .filter(Boolean),
      ),
    );
  }, [missingRequiredSecrets]);

  const claimRequirements = claim?.id_requirements;

  const hasNoticeFlow = useMemo(() => {
    if (!claimRequirements) return requiredSecrets.some(isIdLikeSecretType);
    if (claimRequirements.requires_notice_id) return true;
    return requiredSecrets.some(isIdLikeSecretType);
  }, [claimRequirements, requiredSecrets]);

  useEffect(() => {
    if (!visible) return;
    setValues({});
    setSaving(false);
    setResolvingAdminEmail(false);
    setMode(hasNoticeFlow ? "choose" : "enter");
  }, [hasNoticeFlow, visible]);

  const previewByUrl = useMemo(() => {
    const out = new Map<string, PdfPrefillPreview>();
    for (const preview of pdfPrefillPreviews) {
      out.set(preview.url, preview);
    }
    return out;
  }, [pdfPrefillPreviews]);

  if (!adapter || !visible) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      for (const secretType of requiredSecrets) {
        const value = values[secretType]?.trim();
        if (!value) {
          Alert.alert("Missing field", `Please enter ${formatSecretType(secretType)}.`);
          setSaving(false);
          return;
        }
      }

      for (const secretType of requiredSecrets) {
        const value = values[secretType].trim();
        const displayHint = buildSecretDisplayHint(value);
        await storeSecret(secretType, value, displayHint, { claimId: adapter.claim_id });
      }

      setValues({});
      onComplete();
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "Could not save required information.");
    } finally {
      setSaving(false);
    }
  };

  const noticeLabel = claimRequirements?.primary_label || "Claim ID";
  const secondaryLabel = claimRequirements?.secondary_label;
  const noNoticeAllowed = Boolean(claimRequirements?.allows_filing_without_notice);
  const searchHint = `${claim?.brand || "Settlement"} notice, ${noticeLabel}`;

  const handleSendToAdmin = async () => {
    const claimName = claim?.title || claim?.brand || "Settlement claim";
    setResolvingAdminEmail(true);
    let adminEmail = isFdroidBuild ? "support@oysterclaim.com" : "support@claimly.com";
    try {
      adminEmail = await resolveClaimAdminEmail(claim, adapter);
    } catch {
      // Keep fallback email.
    }
    const subject = `${claim?.brand || "Claim"} - Missing ${noticeLabel}`;
    const body =
      `Hello Settlement Administrator,\n\n` +
      `I'm trying to submit ${claimName} and I can't find my ${noticeLabel}.\n` +
      `Can you share the next steps to file without it or how I can recover it?\n\n` +
      `Thank you.`;
    const gmailComposeUrl = `googlegmail://co?to=${encodeURIComponent(adminEmail)}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    const mailtoUrl = `mailto:${adminEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    try {
      const canOpenGmail = await Linking.canOpenURL(gmailComposeUrl);
      if (canOpenGmail) {
        await Linking.openURL(gmailComposeUrl);
        return;
      }
      await Linking.openURL(mailtoUrl);
    } catch {
      Alert.alert("Couldn't open email app", `Email ${adminEmail} and include: ${claimName}.`);
    } finally {
      setResolvingAdminEmail(false);
    }
  };

  const handleDownloadClaimForm = async () => {
    try {
      if (pdfFallbackUrls.length > 0) {
        await Linking.openURL(pdfFallbackUrls[0]);
        return;
      }
      if (onCheckPdfFallback) {
        onCheckPdfFallback();
        return;
      }
      const fallbackUrl = claimRequirements?.no_notice_path_url || claim?.official_claim_url;
      if (fallbackUrl) {
        await Linking.openURL(fallbackUrl);
        return;
      }
      Alert.alert("No claim form found yet", "Try again in a moment.");
    } catch {
      Alert.alert("Couldn't open official form", "Try again or use Send to admin.");
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.modal}>
          {hasNoticeFlow && mode === "choose" ? (
            <>
              <Text style={styles.title}>Need a notice ID</Text>
              <Text style={styles.subtitle}>
                If the first page asks for {noticeLabel}{secondaryLabel ? ` and ${secondaryLabel}` : ""}, we&apos;ll use it there.
              </Text>

              <View style={styles.actions}>
                <Pressable onPress={onCancel} style={styles.cancelButton} disabled={saving}>
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </Pressable>
                <Pressable onPress={onHaveNoticeId ?? (() => setMode("enter"))} style={styles.saveButton} disabled={saving}>
                  <Text style={styles.saveButtonText}>Continue</Text>
                </Pressable>
              </View>

              <Pressable style={styles.backLink} onPress={() => setMode("no_notice")}>
                <Text style={styles.backLinkText}>Can&apos;t find it?</Text>
              </Pressable>
            </>
          ) : null}

          {hasNoticeFlow && mode === "no_notice" ? (
            <>
              <Text style={styles.title}>Can't Find Your ID?</Text>
              <Text style={styles.subtitle}>
                {claimRequirements?.no_notice_message ||
                  (noNoticeAllowed
                    ? "You can continue through the alternate no-notice path."
                    : `This claim requires ${noticeLabel}${secondaryLabel ? ` + ${secondaryLabel}` : ""} from the official notice.`)}
              </Text>
              <Text style={styles.smallInfo}>{`Gmail tip: search "${searchHint}".`}</Text>

              <View style={styles.noNoticeActions}>
                <Pressable
                  onPress={() => void handleSendToAdmin()}
                  style={[styles.optionCard, resolvingAdminEmail ? styles.buttonDisabled : null]}
                  disabled={resolvingAdminEmail}
                >
                  <Text style={styles.optionTitle}>{resolvingAdminEmail ? "Preparing admin email..." : "Send to admin"}</Text>
                  <Text style={styles.optionBody}>Email the settlement admin for help recovering your ID.</Text>
                </Pressable>

                <Pressable
                  onPress={() => void handleDownloadClaimForm()}
                  style={[styles.optionCard, pdfFallbackLoading ? styles.buttonDisabled : null]}
                  disabled={pdfFallbackLoading}
                >
                  <Text style={styles.optionTitle}>
                    {pdfFallbackLoading ? "Finding claim form..." : "Download claim form"}
                  </Text>
                  <Text style={styles.optionBody}>
                    {pdfFallbackUrls.length > 0
                      ? "Open the official claim form."
                      : "Find the official claim form."}
                  </Text>
                </Pressable>
              </View>

              {pdfFallbackMessage ? <Text style={styles.smallInfo}>{pdfFallbackMessage}</Text> : null}

              <View style={styles.actions}>
                <Pressable onPress={() => setMode("choose")} style={styles.cancelButton}>
                  <Text style={styles.cancelButtonText}>Back</Text>
                </Pressable>
              </View>
            </>
          ) : null}

          {(!hasNoticeFlow || mode === "enter") && requiredSecrets.length > 0 ? (
            <>
              <Text style={styles.title}>Required Information</Text>
              <Text style={styles.subtitle}>
                Enter the required information so we can prefill it once and reuse it on this claim.
              </Text>

              <ScrollView style={styles.helpScroll} contentContainerStyle={styles.helpContent}>
                <View style={styles.fields}>
                  {requiredSecrets.map((secretType) => (
                    <View key={secretType} style={styles.field}>
                      <Text style={styles.label}>{formatSecretType(secretType)}</Text>
                      <TextInput
                        style={styles.input}
                        value={values[secretType] || ""}
                        onChangeText={(text) => setValues((prev) => ({ ...prev, [secretType]: text }))}
                        placeholder={getPlaceholder(secretType)}
                        placeholderTextColor={colors.textMuted}
                        secureTextEntry={canonicalizeSecretType(secretType) === "pin"}
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                    </View>
                  ))}
                </View>
              </ScrollView>

              <View style={styles.actions}>
                <Pressable onPress={hasNoticeFlow ? () => setMode("choose") : onCancel} style={styles.cancelButton} disabled={saving}>
                  <Text style={styles.cancelButtonText}>{hasNoticeFlow ? "Back" : "Cancel"}</Text>
                </Pressable>
                <Pressable onPress={() => void handleSave()} style={styles.saveButton} disabled={saving}>
                  <Text style={styles.saveButtonText}>{saving ? "Saving..." : "Save & Continue"}</Text>
                </Pressable>
              </View>
            </>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modal: {
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 20,
    width: "100%",
    maxWidth: 420,
    maxHeight: "85%",
  },
  title: {
    fontSize: 20,
    fontWeight: "900",
    color: colors.primary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textMuted,
    lineHeight: 20,
    marginBottom: 16,
  },
  optionCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 10,
    backgroundColor: "#fff",
  },
  optionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.primary,
  },
  optionBody: {
    marginTop: 4,
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 18,
  },
  fields: {
    gap: 14,
    marginBottom: 8,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.primary,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.primary,
    backgroundColor: colors.bg,
  },
  helpScroll: {
    maxHeight: 260,
  },
  helpContent: {
    paddingBottom: 8,
  },
  hintGroup: {
    marginBottom: 12,
    gap: 4,
  },
  hintTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.primary,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  hintLine: {
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 18,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 6,
  },
  rowActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 6,
  },
  noNoticeActions: {
    gap: 10,
    marginTop: 6,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.textMuted,
  },
  saveButton: {
    flex: 2,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  saveButtonText: {
    fontSize: 14,
    fontWeight: "900",
    color: "#fff",
  },
  secondaryActionButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  secondaryActionText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.primary,
  },
  primaryActionButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  primaryActionText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#fff",
  },
  backLink: {
    alignSelf: "center",
    marginTop: 10,
    paddingVertical: 8,
  },
  backLinkText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.textMuted,
    textDecorationLine: "underline",
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  smallInfo: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 10,
    lineHeight: 17,
  },
  pdfList: {
    marginTop: 10,
    maxHeight: 120,
  },
  pdfRow: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
    backgroundColor: "#fff",
  },
  pdfRowText: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: "600",
  },
  pdfMetaText: {
    marginTop: 4,
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: "600",
  },
  pdfRowActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  pdfActionButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingVertical: 7,
    alignItems: "center",
  },
  pdfActionText: {
    fontSize: 11,
    color: colors.primary,
    fontWeight: "700",
  },
  pdfActionButtonPrimary: {
    flex: 2,
    borderRadius: 8,
    paddingVertical: 7,
    alignItems: "center",
    backgroundColor: colors.primary,
  },
  pdfActionPrimaryText: {
    fontSize: 11,
    color: "#fff",
    fontWeight: "800",
  },
  previewList: {
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 2,
  },
  previewRowText: {
    fontSize: 11,
    color: colors.textMuted,
  },
});
