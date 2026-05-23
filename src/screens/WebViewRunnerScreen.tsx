import { useCallback, useEffect, useMemo, useRef, useState, type ElementRef } from "react";
import { ActivityIndicator, Alert, Linking, Platform, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { WebViewNavigation } from "react-native-webview";
import { AppScreenHeader } from "../components/AppScreenHeader";
import WebView from "../components/ClaimWebView";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/types";
import { colors } from "../theme";
import { getAdapter } from "../lib/adapters";
import type { Adapter, PrefillTarget, Step } from "../lib/adapters/types";
import type { ClaimCard } from "../types";
import { isUrlAllowed } from "../lib/webview/allowlist-enforcer";
import { detectStep } from "../lib/webview/step-detector";
import {
  generatePrefillScript,
  generateCaptureScript,
  generateAdapterSnapshotScript,
} from "../lib/webview/prefill-injector";
import { normalizeProfileKey } from "../lib/webview/profile-mapper";
import {
  getProfileCompletion,
  getMissingProfileFields,
  markProfileLearnedFromClaim,
  readProfile,
  type ProfileFieldKey,
  writeProfile,
  ProfileData,
} from "../storage/profile";
import {
  buildSecretDisplayHint,
  canonicalizeSecretType,
  getSecret,
  storeSecret,
} from "../storage/vault";

import { AllowlistBlockModal } from "../components/AllowlistBlockModal";
import { ConnectGmailModal } from "../components/ConnectGmailModal";
import { ProfilePreflightModal } from "../components/ProfilePreflightModal";
import { SecretsGateModal, type PdfPrefillPreview } from "../components/SecretsGateModal";
import { WebViewOverlay } from "../components/WebViewOverlay";
import { useQueue } from "../state/QueueContext";
import {
  createAdapterTelemetrySession,
  mapPrefillDebugEventToCanonical,
  type AdapterTelemetrySession,
} from "../lib/adaptive/adapterTelemetry";
import {
  listStoredAdapterSnapshots,
  persistAdapterSnapshot,
} from "../lib/adaptive/adapterSnapshots";
import {
  deriveSmartPrefillActionsFromSnapshotPayload,
  deriveSmartPrefillActionsFromSnapshots,
} from "../lib/adaptive/smartPrefill";
import { getClaimPdfRegistryEntry } from "../data/claimPdfRegistry";
import { useGmailConnected } from "../hooks/useGmailConnected";
import { getCachedClaimCatalog } from "../lib/claimCatalog";
import { ENABLE_GMAIL_OAUTH } from "../lib/featureFlags";
import { triggerGmailSync } from "../lib/gmailSync";
import { recordClaimSubmittedAttestation, type SubmissionSource } from "../lib/submissionTracking";
import { isClaimIdRequired } from "../lib/claims";
import {
  buildFallbackUrlCandidates,
  buildGenericAdapterForClaim,
  chooseInitialUrl,
  getHostname,
  uniqueUrls,
} from "../lib/webviewRunnerBootstrap";
import { appendQueryPrefillToClaimUrl } from "../lib/web/appendQueryPrefillToClaimUrl";
import { emitAppEvent } from "../lib/appEvents";
import { logError, logWarn } from "../lib/runtimeLogger";
import { invalidateProfileDerivedScreenCaches } from "../lib/screenCacheInvalidation";
import { buildWebClaimProxyUrl, isWebClaimProxyEnabled } from "../lib/web/webClaimProxy";
import { isClaimInlineFilingSupportedOnWeb } from "../lib/webClaimFilingSupport";
const { PDFDocument } = require("pdf-lib/dist/pdf-lib.min.js") as {
  PDFDocument: typeof import("pdf-lib").PDFDocument;
};

type Props = NativeStackScreenProps<RootStackParamList, "WebViewRunner">;
const PREFILL_DEBUG = __DEV__;
const SNAPSHOT_CAPTURE_DELAY_MS = 1300;
const SNAPSHOT_CAPTURE_FOLLOWUP_DELAY_MS = 3200;
const MAX_SNAPSHOTS_PER_SESSION = 12;
const TRANSIENT_RETRY_BACKOFF_MS = [1000, 2500] as const;
const RETRYABLE_HTTP_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);
const COMPLETION_URL_POSITIVE_TOKENS = [
  "thank-you",
  "thankyou",
  "confirmation",
  "confirmed",
  "successfully-submitted",
  "submitted",
  "receipt",
  "submission-received",
  "claim-received",
  "claimreceived",
];
const COMPLETION_URL_NEGATIVE_TOKENS = [
  "submit-a-claim",
  "/submit-claim",
  "claim-form",
  "file-a-claim",
  "verification",
  "login",
  "captcha",
  "form/claim",
];
const COMPLETION_TITLE_POSITIVE_TOKENS = [
  "thank you",
  "confirmation",
  "submitted",
  "submission received",
  "claim received",
  "receipt",
  "successfully submitted",
];
const COMPLETION_TITLE_NEGATIVE_TOKENS = [
  "login",
  "sign in",
  "verification",
  "captcha",
  "claim form",
  "file a claim",
  "submit a claim",
  "eligibility",
  "review",
];
const AUTO_SUBMIT_MIN_SESSION_MS = 30000;
const AUTO_SUBMIT_MIN_STABLE_URL_MS = 2500;
const AUTO_SUBMIT_MIN_VISITED_URLS = 4;
const PAYMENT_FLOW_HOST_SUFFIXES = [
  "stripe.com",
  "stripe.network",
  "paypal.com",
  "paypalobjects.com",
  "venmo.com",
  "zellepay.com",
  "cash.app",
  "digitaldisbursements.com",
  "epiqpay.com",
  "hyperwallet.com",
  "payoneer.com",
];
const EXTERNAL_BROWSER_HANDOFF_SCHEME_PREFIXES = [
  "mailto:",
  "tel:",
  "sms:",
  "intent:",
  "paypal:",
  "venmo:",
  "cashapp:",
];
const SECRET_PLACEHOLDER_VALUES = new Set([
  "unknown",
  "n/a",
  "na",
  "none",
  "null",
  "select",
  "select one",
  "choose",
  "choose one",
  "please select",
]);

function isLikelySecretValue(rawSecretType: string, rawValue: string): boolean {
  const value = String(rawValue || "").trim();
  if (!value) return false;
  if (value.length < 2) return false;
  if (/^[*xX\u2022\s-]+$/.test(value)) return false;

  const lower = value.toLowerCase();
  if (SECRET_PLACEHOLDER_VALUES.has(lower)) return false;

  const secretType = canonicalizeSecretType(rawSecretType);
  if (secretType === "pin") {
    return value.length >= 4 && value.length <= 12 && /[0-9]/.test(value);
  }
  if (secretType === "ssn_last4") {
    return /^\d{4}$/.test(value);
  }
  if (secretType === "vin_last7") {
    return /^[A-Za-z0-9]{7}$/.test(value);
  }
  if (secretType === "vin") {
    return /^[A-Za-z0-9]{8,17}$/.test(value);
  }
  if (secretType === "account_number") {
    return value.length >= 4 && /[0-9]/.test(value);
  }

  // claim_id/other: allow broader values but block very short tokens.
  return value.length >= 4;
}

function isLikelySubmissionCompletionUrl(rawUrl: string): boolean {
  const url = String(rawUrl || "")
    .trim()
    .toLowerCase();
  if (!url.startsWith("https://")) return false;
  const hasPositiveToken = COMPLETION_URL_POSITIVE_TOKENS.some((token) => url.includes(token));
  if (!hasPositiveToken) return false;
  const hasNegativeToken = COMPLETION_URL_NEGATIVE_TOKENS.some((token) => url.includes(token));
  if (hasNegativeToken) return false;
  return true;
}

function isLikelySubmissionCompletionTitle(rawTitle: string): boolean {
  const title = String(rawTitle || "")
    .trim()
    .toLowerCase();
  if (!title) return false;
  const hasPositiveToken = COMPLETION_TITLE_POSITIVE_TOKENS.some((token) => title.includes(token));
  if (!hasPositiveToken) return false;
  const hasNegativeToken = COMPLETION_TITLE_NEGATIVE_TOKENS.some((token) => title.includes(token));
  if (hasNegativeToken) return false;
  return true;
}

function isLikelySubmissionCompletionStep(step: Step | null): boolean {
  if (!step) return false;
  // Only use step metadata (id/label), not free-form instructions.
  // Instructions frequently include phrases like "Confirm eligibility", which
  // should not be interpreted as a submission confirmation signal.
  const haystack = `${step.id || ""} ${step.label || ""}`.toLowerCase();
  const hasPositive =
    /(thank\s*you|confirmation|confirmed|submitted|receipt|submission\s+received|claim\s+received|success)/.test(
      haystack,
    );
  if (!hasPositive) return false;
  const hasNegative =
    /(captcha|verify|verification|login|authentication|challenge|start\s+here|begin\s+here|entry|eligibility|claim\s*form|review)/.test(
      haystack,
    );
  if (hasNegative) return false;
  return true;
}

function normalizeNavigationUrl(rawUrl: string): string {
  const value = String(rawUrl || "").trim();
  if (!value) return "";
  try {
    const parsed = new URL(value);
    const path = parsed.pathname.replace(/\/+$/, "") || "/";
    return `${parsed.protocol}//${parsed.host}${path}`.toLowerCase();
  } catch {
    return value.toLowerCase();
  }
}

// Keep target=_blank and window.open flows inside the same in-app WebView.
const IN_APP_WINDOW_BRIDGE_SCRIPT = `
(function () {
  if (window.__CLAIMLY_WINDOW_BRIDGE__) return true;
  window.__CLAIMLY_WINDOW_BRIDGE__ = true;

  function resolveUrl(raw) {
    var value = String(raw || "").trim();
    if (!value || value === "#" || value.indexOf("javascript:") === 0) return "";
    if (value.indexOf("mailto:") === 0 || value.indexOf("tel:") === 0 || value.indexOf("sms:") === 0) return "";
    try {
      return new URL(value, window.location.href).toString();
    } catch (_) {
      return "";
    }
  }

  function navigateSameView(raw) {
    var next = resolveUrl(raw);
    if (!next) return false;
    try {
      window.location.assign(next);
      return true;
    } catch (_) {
      return false;
    }
  }
  document.addEventListener("click", function (event) {
    var el = event && event.target;
    while (el && el !== document) {
      if (el.tagName === "A") {
        var href = el.getAttribute("href") || "";
        var target = String(el.getAttribute("target") || "").toLowerCase();
        if (target === "_blank") {
          event.preventDefault();
          navigateSameView(href);
        }
        return;
      }
      el = el.parentElement;
    }
  }, true);

  document.addEventListener("submit", function (event) {
    var form = event && event.target;
    if (!form || form.tagName !== "FORM") return;
    var target = String(form.getAttribute("target") || "").toLowerCase();
    if (target === "_blank") {
      try { form.setAttribute("target", "_self"); } catch (_) {}
    }
  }, true);

  var originalOpen = window.open;
  window.open = function (url, target, features) {
    if (navigateSameView(url)) return window;
    try {
      if (typeof originalOpen === "function") return originalOpen.call(window, url, target, features);
    } catch (_) {}
    return null;
  };

  return true;
})();
true;
`;
type StepPrefillAction = NonNullable<Step["prefill_actions"]>[number];
const LEARNED_PREFILL_DISABLED_CLAIMS = new Set<string>(["michael-kors-outlet-pricing-1178b6ae"]);
const DEFAULT_PREFILL_DISABLED_CLAIMS = new Set<string>(["michael-kors-outlet-pricing-1178b6ae"]);
const SINGLE_PASS_PREFILL_CLAIMS = new Set<string>(["michael-kors-outlet-pricing-1178b6ae"]);
const RUNNER_BASE_REQUIRED_PROFILE_FIELDS: readonly ProfileFieldKey[] = [
  "identity.first_name",
  "identity.last_name",
  "contact.email",
  "contact.phone",
];
const PROFILE_PREFLIGHT_REPEAT_OPEN_INTERVAL = 3;
let profilePrefillRunnerOpenCount = 0;
let profilePrefillLastPromptOpenCount: number | null = null;

function shouldShowProfilePreflightReminderInSession(hasMissingRequiredProfile: boolean): boolean {
  profilePrefillRunnerOpenCount += 1;
  if (!hasMissingRequiredProfile) return false;

  if (profilePrefillLastPromptOpenCount == null) {
    profilePrefillLastPromptOpenCount = profilePrefillRunnerOpenCount;
    return true;
  }

  if (
    profilePrefillRunnerOpenCount - profilePrefillLastPromptOpenCount >=
    PROFILE_PREFLIGHT_REPEAT_OPEN_INTERVAL
  ) {
    profilePrefillLastPromptOpenCount = profilePrefillRunnerOpenCount;
    return true;
  }
  return false;
}

type PrefillInventory = {
  profileKeys: ProfileFieldKey[];
  secretKeys: string[];
  profileActions: number;
  secretActions: number;
  totalActions: number;
  requiredProfileFields: ProfileFieldKey[];
};

function asProfileFieldKey(value: string): ProfileFieldKey | null {
  const normalized = normalizeProfileKey(value);
  if (normalized === "identity.first_name") return "identity.first_name";
  if (normalized === "identity.last_name") return "identity.last_name";
  if (normalized === "contact.email") return "contact.email";
  if (normalized === "contact.phone") return "contact.phone";
  if (normalized === "address.street1") return "address.street1";
  if (normalized === "address.city") return "address.city";
  if (normalized === "address.region") return "address.region";
  if (normalized === "address.postal_code") return "address.postal_code";
  if (normalized === "address.country") return "address.country";
  return null;
}

function buildPrefillInventory(adapter: Adapter | null): PrefillInventory {
  const profileSet = new Set<ProfileFieldKey>();
  const secretSet = new Set<string>();
  const explicitRequiredProfileSet = new Set<ProfileFieldKey>();
  let profileActions = 0;
  let secretActions = 0;
  let totalActions = 0;

  const inventoryFields = Array.isArray(adapter?.field_inventory?.fields)
    ? adapter?.field_inventory?.fields
    : [];

  if (inventoryFields && inventoryFields.length > 0) {
    for (const field of inventoryFields) {
      totalActions += 1;
      if (field.source === "profile") {
        profileActions += 1;
        const key = asProfileFieldKey(String(field.key || "").trim());
        if (!key) continue;
        profileSet.add(key);
        if (field.required) explicitRequiredProfileSet.add(key);
        continue;
      }
      if (field.source === "secret") {
        secretActions += 1;
        const secretKey = String(field.key || "").trim();
        if (secretKey) secretSet.add(canonicalizeSecretType(secretKey));
      }
    }
  } else if (adapter?.steps?.length) {
    for (const step of adapter.steps) {
      const actions = Array.isArray(step.prefill_actions) ? step.prefill_actions : [];
      for (const action of actions) {
        totalActions += 1;
        if (action.value.source === "profile") {
          profileActions += 1;
          const key = asProfileFieldKey(String(action.value.key || action.value.type || "").trim());
          if (key) profileSet.add(key);
          continue;
        }
        if (action.value.source === "secret") {
          secretActions += 1;
          const secretKey = String(action.value.key || action.value.type || "").trim();
          if (secretKey) secretSet.add(canonicalizeSecretType(secretKey));
        }
      }
    }
  }

  const requiredProfileFields = new Set<ProfileFieldKey>(RUNNER_BASE_REQUIRED_PROFILE_FIELDS);
  for (const field of explicitRequiredProfileSet) {
    requiredProfileFields.add(field);
  }
  // Do not hard-gate every mapped field by default. Hard-gate only base fields
  // plus explicitly required inventory fields to keep flow moving.
  // Remaining mapped fields are still filled and tracked via coverage telemetry.

  return {
    profileKeys: Array.from(profileSet),
    secretKeys: Array.from(secretSet),
    profileActions,
    secretActions,
    totalActions,
    requiredProfileFields: Array.from(requiredProfileFields),
  };
}

function shouldUseLearnedPrefillActions(claimId: string): boolean {
  return !LEARNED_PREFILL_DISABLED_CLAIMS.has(String(claimId || "").trim());
}

function shouldUseDefaultPrefillActions(claimId: string): boolean {
  return !DEFAULT_PREFILL_DISABLED_CLAIMS.has(String(claimId || "").trim());
}

function shouldUseSinglePassPrefill(claimId: string): boolean {
  return SINGLE_PASS_PREFILL_CLAIMS.has(String(claimId || "").trim());
}

const DEFAULT_PREFILL_ACTIONS: StepPrefillAction[] = [
  {
    targets: [
      { byName: "FirstName" },
      { byName: "First_Name" },
      { byName: "GivenName" },
      {
        bySelector:
          "input[autocomplete='given-name'], input[name*='First'], input[id*='First'], input[name*='first'], input[id*='first'], input[name*='FName'], input[id*='FName'], input[name*='fname'], input[id*='fname']",
      },
    ],
    value: { source: "profile", key: "identity.first_name" },
  },
  {
    targets: [
      { byName: "LastName" },
      { byName: "Last_Name" },
      { byName: "FamilyName" },
      {
        bySelector:
          "input[autocomplete='family-name'], input[name*='Last'], input[id*='Last'], input[name*='last'], input[id*='last'], input[name*='LName'], input[id*='LName'], input[name*='lname'], input[id*='lname']",
      },
    ],
    value: { source: "profile", key: "identity.last_name" },
  },
  {
    targets: [
      { byName: "Address" },
      { byName: "Addr1" },
      { byName: "Street" },
      {
        bySelector:
          "input[autocomplete='address-line1'], input[name*='Address'], input[id*='Address'], input[name*='address'], input[id*='address'], textarea[name*='Address'], textarea[id*='Address'], textarea[name*='address'], textarea[id*='address'], input[name*='Street'], input[id*='Street'], input[name*='street'], input[id*='street']",
      },
    ],
    value: { source: "profile", key: "address.street1" },
  },
  {
    targets: [
      { byName: "City" },
      {
        bySelector:
          "input[autocomplete='address-level2'], input[name='City'], input[id='City'], input[name*='City'], input[id*='City'], input[name*='city'], input[id*='city']",
      },
    ],
    value: { source: "profile", key: "address.city" },
  },
  {
    targets: [
      { byName: "Country" },
      { byName: "CountryCode" },
      {
        bySelector:
          "select[autocomplete='country'], select[name*='Country'], select[id*='Country'], select[name*='country'], select[id*='country'], input[autocomplete='country'], input[name*='Country'], input[id*='Country'], input[name*='country'], input[id*='country'], [role='combobox'][name*='Country'], [role='combobox'][id*='Country'], [role='combobox'][name*='country'], [role='combobox'][id*='country']",
      },
    ],
    value: { source: "profile", key: "address.country" },
  },
  {
    targets: [
      { byName: "State" },
      { byName: "St" },
      { byName: "Province" },
      { byName: "Region" },
      {
        bySelector:
          "select[autocomplete='address-level1'], select[name*='State'], select[id*='State'], select[name*='state'], select[id*='state'], select[name*='Province'], select[id*='Province'], select[name*='province'], select[id*='province'], select[name*='Region'], select[id*='Region'], input[name*='State'], input[id*='State'], input[name*='state'], input[id*='state'], input[name*='Province'], input[id*='Province'], input[name*='province'], input[id*='province'], [role='combobox'][name*='State'], [role='combobox'][id*='State'], [role='combobox'][name*='state'], [role='combobox'][id*='state'], [role='combobox'][name*='Province'], [role='combobox'][id*='Province'], [role='combobox'][name*='province'], [role='combobox'][id*='province']",
      },
    ],
    value: { source: "profile", key: "address.region" },
  },
  {
    targets: [
      { byName: "Zip" },
      { byName: "ZipCode" },
      { byName: "PostalCode" },
      {
        bySelector:
          "input[autocomplete='postal-code'], input[name*='Zip'], input[id*='Zip'], input[name*='zip'], input[id*='zip'], input[name*='Postal'], input[id*='Postal'], input[name*='postal'], input[id*='postal'], select[name*='Zip'], select[name*='Postal'], [role='combobox'][name*='Zip'], [role='combobox'][name*='Postal']",
      },
    ],
    value: { source: "profile", key: "address.postal_code" },
  },
  {
    targets: [
      { byName: "Email" },
      { byName: "EmailAddress" },
      {
        bySelector:
          "input[type='email'], input[autocomplete='email'], input[name*='Email'], input[id*='Email'], input[name*='email'], input[id*='email']",
      },
    ],
    value: { source: "profile", key: "contact.email" },
  },
  {
    targets: [
      { byName: "Phone" },
      { byName: "PhoneNumber" },
      { byName: "Mobile" },
      { byName: "DaytimePhone" },
      { byName: "EveningPhone" },
      {
        bySelector:
          "input[type='tel'], input[autocomplete='tel'], input[name*='Phone'], input[id*='Phone'], input[name*='phone'], input[id*='phone'], input[name*='Mobile'], input[id*='Mobile'], input[name*='mobile'], input[id*='mobile'], input[name*='Daytime'], input[id*='Daytime'], input[name*='Evening'], input[id*='Evening']",
      },
    ],
    value: { source: "profile", key: "contact.phone" },
  },
  {
    targets: [
      { byName: "ClaimID" },
      { byName: "ClaimId" },
      { byName: "ClaimNumber" },
      { byName: "NoticeID" },
      { byName: "NoticeId" },
      { byName: "UniqueID" },
      { byName: "UniqueId" },
      { byName: "ClassMemberID" },
      { byName: "netuser" },
      {
        bySelector:
          "input[name*='ClaimID'], input[id*='ClaimID'], input[name*='ClaimId'], input[id*='ClaimId'], input[name*='ClaimNumber'], input[id*='ClaimNumber'], input[name*='NoticeID'], input[id*='NoticeID'], input[name*='NoticeId'], input[id*='NoticeId'], input[name*='UniqueID'], input[id*='UniqueID'], input[name*='UniqueId'], input[id*='UniqueId'], input[name*='ClassMemberID'], input[id*='ClassMemberID'], input[name*='netuser'], input[id*='netuser']",
      },
    ],
    value: { source: "secret", type: "claim_id" },
  },
  {
    targets: [
      { byName: "PIN" },
      { byName: "Pin" },
      { byName: "Passcode" },
      { byName: "Password" },
      { byName: "netpass" },
      {
        bySelector:
          "input[name='PIN'], input[id='PIN'], input[name*='PIN'], input[id*='PIN'], input[name*='Passcode'], input[id*='Passcode'], input[name*='netpass'], input[id*='netpass']",
      },
    ],
    value: { source: "secret", type: "pin" },
  },
  {
    targets: [
      { byName: "VIN" },
      { byName: "Vin" },
      { byName: "Claim.UDRs.OrigVIN" },
      { bySelector: "input[name*='VIN'], input[id*='VIN'], input[name*='vin'], input[id*='vin']" },
    ],
    value: { source: "secret", type: "vin" },
  },
];

function getPrefillActionKey(action: StepPrefillAction): string {
  const source = action.value.source;
  const rawKey = String(action.value.key || action.value.type || "").trim();
  if (!rawKey) return `${source}:`;
  const normalized = source === "profile" ? normalizeProfileKey(rawKey) : rawKey.toLowerCase();
  return `${source}:${normalized}`;
}

function sanitizeCapturedProfileValue(profileKey: string, rawValue: string): string {
  let value = String(rawValue || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!value) return "";

  switch (profileKey) {
    case "identity.first_name":
    case "identity.last_name":
      value = value.replace(/[^A-Za-z0-9 .'-]/g, "").trim();
      return value.slice(0, 80);
    case "contact.email":
      value = value.toLowerCase().replace(/\s+/g, "");
      return value.slice(0, 120);
    case "contact.phone":
      value = value.replace(/[^\d+()\-.\s]/g, "").trim();
      return value.slice(0, 32);
    case "address.street1":
      value = value.replace(/[^A-Za-z0-9 .,'#/\-]/g, "").trim();
      return value.slice(0, 140);
    case "address.city":
      value = value.replace(/[^A-Za-z0-9 .'-]/g, "").trim();
      return value.slice(0, 80);
    case "address.region":
      value = value.replace(/[^A-Za-z0-9 .'-]/g, "").trim();
      return value.slice(0, 64);
    case "address.postal_code":
      value = value
        .toUpperCase()
        .replace(/[^A-Z0-9 -]/g, "")
        .trim();
      return value.slice(0, 16);
    case "address.country":
      value = value
        .toUpperCase()
        .replace(/[^A-Z ]/g, "")
        .trim();
      return value.slice(0, 56);
    default:
      return "";
  }
}

function mergeCapturedProfileValue(
  profile: ProfileData,
  rawProfileKey: string,
  rawValue: string,
  options?: { overwriteExisting?: boolean },
): ProfileData {
  const normalizedKey = normalizeProfileKey(rawProfileKey);
  const capturedValue = sanitizeCapturedProfileValue(normalizedKey, rawValue);
  if (!capturedValue) return profile;
  const overwriteExisting = options?.overwriteExisting === true;

  const takeIfEmpty = (current: string) => {
    if (overwriteExisting) return capturedValue;
    if (String(current || "").trim().length > 0) return current;
    return capturedValue;
  };

  if (normalizedKey === "identity.first_name") {
    const nextValue = takeIfEmpty(profile.firstName);
    if (nextValue === profile.firstName) return profile;
    return { ...profile, firstName: nextValue };
  }
  if (normalizedKey === "identity.last_name") {
    const nextValue = takeIfEmpty(profile.lastName);
    if (nextValue === profile.lastName) return profile;
    return { ...profile, lastName: nextValue };
  }
  if (normalizedKey === "contact.email") {
    const nextValue = takeIfEmpty(profile.email);
    if (nextValue === profile.email) return profile;
    return { ...profile, email: nextValue };
  }
  if (normalizedKey === "contact.phone") {
    const nextValue = takeIfEmpty(profile.phone);
    if (nextValue === profile.phone) return profile;
    return { ...profile, phone: nextValue };
  }
  if (normalizedKey === "address.street1") {
    const nextValue = takeIfEmpty(profile.street);
    if (nextValue === profile.street) return profile;
    return { ...profile, street: nextValue };
  }
  if (normalizedKey === "address.city") {
    const nextValue = takeIfEmpty(profile.city);
    if (nextValue === profile.city) return profile;
    return { ...profile, city: nextValue };
  }
  if (normalizedKey === "address.region") {
    const nextValue = takeIfEmpty(profile.region);
    if (nextValue === profile.region) return profile;
    return { ...profile, region: nextValue };
  }
  if (normalizedKey === "address.postal_code") {
    const nextValue = takeIfEmpty(profile.postalCode);
    if (nextValue === profile.postalCode) return profile;
    return { ...profile, postalCode: nextValue };
  }
  if (normalizedKey === "address.country") {
    const nextValue = takeIfEmpty(profile.country);
    if (nextValue === profile.country) return profile;
    return { ...profile, country: nextValue };
  }
  return profile;
}

function shouldAllowGlobalSecretFallback(rawSecretType: string): boolean {
  const canonical = canonicalizeSecretType(rawSecretType);
  return canonical !== "claim_id" && canonical !== "pin";
}

const NOTICE_GATE_SECRET_TYPES = new Set([
  "claim_id",
  "claim_number",
  "class_member_id",
  "unique_id",
  "notice_id",
  "pin",
  "passcode",
]);

function shouldBlockRunnerEntryOnSecret(
  rawSecretType: string,
  options?: { allowsFilingWithoutNotice: boolean },
): boolean {
  const canonical = canonicalizeSecretType(rawSecretType);
  // VIN values are useful for prefill, but should never block opening the official form.
  if (canonical === "vin" || canonical === "vin_last7") return false;
  if (options?.allowsFilingWithoutNotice && NOTICE_GATE_SECRET_TYPES.has(canonical)) return false;
  return true;
}

function escapeSelectorAttr(value: string): string {
  return String(value || "")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"');
}

function normalizeSelector(value: string): string {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function isOAuthAuthUrl(rawUrl: string): boolean {
  const value = String(rawUrl || "").trim();
  if (!value) return false;
  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    const hasOAuthMarkers =
      parsed.searchParams.has("redirect_uri") ||
      parsed.searchParams.has("client_id") ||
      parsed.searchParams.has("response_type");

    if (!hasOAuthMarkers) return false;

    if (
      host === "accounts.google.com" &&
      (path.includes("/o/oauth2/") || path.includes("/oauth2/"))
    ) {
      return true;
    }

    if (
      (host.endsWith(".supabase.co") || host.endsWith(".supabase.in")) &&
      path.includes("/auth/v1/authorize")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function isExternalBrowserHandoffUrl(rawUrl: string): boolean {
  const value = String(rawUrl || "").trim();
  if (!value) return false;
  const lower = value.toLowerCase();
  if (EXTERNAL_BROWSER_HANDOFF_SCHEME_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return true;
  }
  return false;
}

function isKnownPaymentFlowUrl(rawUrl: string): boolean {
  const value = String(rawUrl || "").trim();
  if (!value) return false;
  try {
    const parsed = new URL(value);
    const protocol = String(parsed.protocol || "").toLowerCase();
    if (protocol !== "http:" && protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return PAYMENT_FLOW_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`),
    );
  } catch {
    return false;
  }
}

function buildActionSelectors(action: StepPrefillAction): string[] {
  const out: string[] = [];
  const targets =
    Array.isArray(action.targets) && action.targets.length > 0
      ? action.targets
      : action.target
        ? [action.target]
        : [];
  for (const target of targets) {
    if (!target) continue;
    if (target.bySelector) {
      out.push(String(target.bySelector));
      continue;
    }
    if (target.byName) {
      const name = escapeSelectorAttr(target.byName);
      out.push(
        `input[name="${name}"], textarea[name="${name}"], select[name="${name}"], [name="${name}"][role="combobox"], [name="${name}"][contenteditable="true"]`,
      );
      continue;
    }
    if (target.byId) {
      const id = escapeSelectorAttr(target.byId);
      out.push(`#${id}, [id="${id}"]`);
      continue;
    }
  }
  return out.filter((value) => value.trim().length > 0);
}

function toRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function getSelectorsFromDebugPayload(payload: Record<string, unknown>): string[] {
  const rawSelectors = payload.selectors;
  if (Array.isArray(rawSelectors)) {
    return rawSelectors.map((item) => String(item || "").trim()).filter(Boolean);
  }
  const rawSelector = payload.selector;
  if (typeof rawSelector === "string" && rawSelector.trim().length > 0) {
    return [rawSelector.trim()];
  }
  return [];
}

function deriveFieldKeyFromStep(
  step: Step | null,
  payload: Record<string, unknown>,
  selectorsFromDebug: string[],
): string | null {
  if (!step?.prefill_actions?.length) return null;
  const normalizedPayloadSelectors = selectorsFromDebug.map((selector) =>
    normalizeSelector(selector),
  );
  const debugFieldKey = payload.field_key;
  if (typeof debugFieldKey === "string" && debugFieldKey.trim().length > 0)
    return debugFieldKey.trim();

  for (let i = 0; i < step.prefill_actions.length; i += 1) {
    const action = step.prefill_actions[i];
    const actionSelectors = buildActionSelectors(action);
    const normalizedActionSelectors = actionSelectors.map((selector) =>
      normalizeSelector(selector),
    );
    const matches = normalizedPayloadSelectors.some((selector) =>
      normalizedActionSelectors.includes(selector),
    );
    if (!matches) continue;
    if (action.value.key && action.value.key.trim().length > 0) return action.value.key.trim();
    const firstSelector = normalizedActionSelectors[0] ?? "selector";
    return `${step.id}:${i}:${firstSelector}`;
  }

  if (step.id && normalizedPayloadSelectors[0]) {
    return `${step.id}:unknown:${normalizedPayloadSelectors[0]}`;
  }

  return null;
}

function normalizeAbsoluteUrl(rawUrl: string, baseUrl?: string): string {
  const value = String(rawUrl || "").trim();
  if (!value) return "";
  if (value.startsWith("javascript:") || value.startsWith("mailto:") || value.startsWith("#"))
    return "";
  try {
    if (baseUrl) return new URL(value, baseUrl).toString();
    return new URL(value).toString();
  } catch {
    return "";
  }
}

function isLikelyPdfUrl(url: string): boolean {
  const value = String(url || "").toLowerCase();
  if (!value) return false;
  return /\.pdf(?:[?#].*)?$/.test(value) || value.includes("/pdf/") || value.includes("pdf=");
}

function extractPdfLikeLinksFromHtml(html: string, pageUrl: string): string[] {
  const out: string[] = [];
  const hrefRegex = /\b(?:href|src)\s*=\s*["']([^"']+)["']/gi;
  let match: RegExpExecArray | null = null;
  while ((match = hrefRegex.exec(html)) != null) {
    const rawLink = String(match[1] || "").trim();
    const absolute = normalizeAbsoluteUrl(rawLink, pageUrl);
    if (!absolute) continue;
    const looksPdf = isLikelyPdfUrl(absolute);
    const looksDoc = /claim|form|download|document/i.test(absolute);
    if (looksPdf || looksDoc) out.push(absolute);
  }

  const inlineUrlRegex = /https?:\/\/[^\s"'<>]+/gi;
  while ((match = inlineUrlRegex.exec(html)) != null) {
    const absolute = normalizeAbsoluteUrl(String(match[0] || "").trim());
    if (!absolute) continue;
    if (isLikelyPdfUrl(absolute)) out.push(absolute);
  }

  return uniqueUrls(out);
}

function buildCommonPdfGuessUrls(seedUrl: string): string[] {
  try {
    const parsed = new URL(seedUrl);
    const root = `${parsed.protocol}//${parsed.host}`;
    return [
      `${root}/claim-form.pdf`,
      `${root}/claimform.pdf`,
      `${root}/file-a-claim.pdf`,
      `${root}/forms/claim-form.pdf`,
      `${root}/documents/claim-form.pdf`,
      `${root}/wp-content/uploads/claim-form.pdf`,
    ];
  } catch {
    return [];
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = 8500,
): Promise<Response | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      redirect: "follow",
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function probePdfCandidate(url: string): Promise<boolean> {
  if (!url) return false;

  const head = await fetchWithTimeout(url, { method: "HEAD" }, 6000);
  if (head?.ok) {
    const contentType = String(head.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("application/pdf")) return true;
    if (isLikelyPdfUrl(url)) return true;
  }

  const get = await fetchWithTimeout(
    url,
    {
      method: "GET",
      headers: { Range: "bytes=0-2048" },
    },
    7000,
  );
  if (!get?.ok) return false;
  const contentType = String(get.headers.get("content-type") || "").toLowerCase();
  if (contentType.includes("application/pdf")) return true;
  if (isLikelyPdfUrl(url)) return true;

  try {
    const chunk = await get.text();
    return chunk.startsWith("%PDF");
  } catch {
    return false;
  }
}

async function discoverNoNoticePdfForms(
  adapter: Adapter,
  claim: ClaimCard | null,
): Promise<{ urls: string[]; message: string }> {
  const registryEntry = getClaimPdfRegistryEntry(claim?.claim_id || adapter.claim_id);
  if (registryEntry?.filingPath === "web_only") {
    return {
      urls: [],
      message:
        registryEntry.note ||
        `This settlement currently appears to file through a web form only (verified ${registryEntry.verifiedAt}).`,
    };
  }
  if (registryEntry && registryEntry.pdfUrls.length > 0) {
    const urls = uniqueUrls(
      registryEntry.pdfUrls
        .map((value) => String(value || "").trim())
        .filter((value) => value.startsWith("http")),
    );
    if (urls.length > 0) {
      return {
        urls,
        message: `Ready: ${urls.length} official PDF option${
          urls.length === 1 ? "" : "s"
        } from our verified list (${registryEntry.verifiedAt}).`,
      };
    }
  }

  const seedUrls = uniqueUrls(
    [
      claim?.id_requirements?.no_notice_path_url,
      adapter.urls.docs_url,
      adapter.urls.faq_url,
      adapter.urls.portal_url,
      adapter.urls.claim_form_url,
      adapter.urls.start_url,
      adapter.urls.landing_url,
      claim?.official_claim_url,
      claim?.official_info_url,
    ]
      .map((value) => String(value || "").trim())
      .filter(Boolean),
  ).slice(0, 10);

  const candidateUrls = new Set<string>();
  for (const seed of seedUrls) {
    if (isLikelyPdfUrl(seed)) candidateUrls.add(seed);
    for (const guess of buildCommonPdfGuessUrls(seed)) {
      candidateUrls.add(guess);
    }

    const response = await fetchWithTimeout(seed, { method: "GET" }, 9000);
    if (!response?.ok) continue;
    const finalUrl = String(response.url || seed).trim();
    const contentType = String(response.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("application/pdf")) {
      candidateUrls.add(finalUrl);
      continue;
    }

    let html = "";
    try {
      html = await response.text();
    } catch {
      html = "";
    }
    if (!html) continue;
    for (const link of extractPdfLikeLinksFromHtml(html, finalUrl)) {
      candidateUrls.add(link);
    }
  }

  const orderedCandidates = Array.from(candidateUrls).filter((url) => url.startsWith("http"));
  const verified: string[] = [];
  for (const candidate of orderedCandidates) {
    if (verified.length >= 8) break;
    if (await probePdfCandidate(candidate)) {
      verified.push(candidate);
    }
  }

  if (verified.length > 0) {
    return {
      urls: verified,
      message: `Found ${verified.length} PDF option${verified.length === 1 ? "" : "s"} from official sources.`,
    };
  }

  return {
    urls: [],
    message:
      "No direct PDF claim form was detected from official pages. Continue with guided web filing.",
  };
}

type PdfPrefillContext = {
  profile: ProfileData | null;
  secrets: Record<string, string>;
};

type PdfMappedField = {
  name: string;
  value: string;
  source: string;
};

const PDF_SECRET_KEYS: (
  | "claim_id"
  | "pin"
  | "vin"
  | "vin_last7"
  | "account_number"
  | "ssn_last4"
)[] = ["claim_id", "pin", "vin", "vin_last7", "account_number", "ssn_last4"];

function normalizeFieldToken(name: string): string {
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function pickFromProfile(profile: ProfileData | null, key: keyof ProfileData): string {
  if (!profile) return "";
  return String(profile[key] || "").trim();
}

function mapPdfFieldToValue(fieldName: string, context: PdfPrefillContext): PdfMappedField | null {
  const token = normalizeFieldToken(fieldName);
  if (!token) return null;

  const fromProfile = (key: keyof ProfileData) => {
    const value = pickFromProfile(context.profile, key);
    if (!value) return null;
    return { name: fieldName, value, source: `profile.${key}` };
  };
  const fromSecret = (key: string) => {
    const value = String(context.secrets[key] || "").trim();
    if (!value) return null;
    return { name: fieldName, value, source: `secret.${key}` };
  };

  if (
    token.includes("firstname") ||
    token.includes("givenname") ||
    token === "fname" ||
    token.endsWith("first")
  ) {
    return fromProfile("firstName");
  }

  if (
    token.includes("lastname") ||
    token.includes("surname") ||
    token.includes("familyname") ||
    token === "lname" ||
    token.endsWith("last")
  ) {
    return fromProfile("lastName");
  }

  if (token === "name" || token.includes("fullname") || token.includes("claimantname")) {
    const first = pickFromProfile(context.profile, "firstName");
    const last = pickFromProfile(context.profile, "lastName");
    const fullName = `${first} ${last}`.trim();
    if (!fullName) return null;
    return { name: fieldName, value: fullName, source: "profile.full_name" };
  }

  if (token.includes("email")) return fromProfile("email");
  if (token.includes("phone") || token.includes("mobile") || token.includes("tel"))
    return fromProfile("phone");
  if (token.includes("address1") || token === "address" || token.includes("street"))
    return fromProfile("street");
  if (token.includes("city")) return fromProfile("city");
  if (token.includes("state") || token.includes("province") || token.includes("region"))
    return fromProfile("region");
  if (token.includes("zip") || token.includes("postal")) return fromProfile("postalCode");
  if (token.includes("country")) return fromProfile("country");

  if (token.includes("vinlast7") || token.includes("last7vin") || token.includes("vin7")) {
    return fromSecret("vin_last7");
  }
  if (token.includes("vin")) return fromSecret("vin");

  if (
    token.includes("claimid") ||
    token.includes("claimnumber") ||
    token.includes("noticeid") ||
    token.includes("classmember") ||
    token.includes("memberid") ||
    token.includes("uniqueid") ||
    token.includes("cptid") ||
    token.includes("netuser") ||
    token.includes("refnum")
  ) {
    return fromSecret("claim_id");
  }

  if (
    token.includes("pin") ||
    token.includes("passcode") ||
    token.includes("netpass") ||
    token.includes("password")
  ) {
    return fromSecret("pin");
  }

  if (token.includes("accountnumber")) return fromSecret("account_number");
  if (token.includes("ssn") || token.includes("socialsecurity")) return fromSecret("ssn_last4");

  return null;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  let index = 0;
  for (; index + 2 < bytes.length; index += 3) {
    const n = (bytes[index] << 16) | (bytes[index + 1] << 8) | bytes[index + 2];
    out += alphabet[(n >> 18) & 63];
    out += alphabet[(n >> 12) & 63];
    out += alphabet[(n >> 6) & 63];
    out += alphabet[n & 63];
  }

  if (index < bytes.length) {
    const first = bytes[index];
    const second = index + 1 < bytes.length ? bytes[index + 1] : 0;
    const n = (first << 16) | (second << 8);
    out += alphabet[(n >> 18) & 63];
    out += alphabet[(n >> 12) & 63];
    out += index + 1 < bytes.length ? alphabet[(n >> 6) & 63] : "=";
    out += "=";
  }

  return out;
}

async function buildPdfPrefillContext(
  claimId: string,
  profile: ProfileData | null,
): Promise<PdfPrefillContext> {
  const secrets: Record<string, string> = {};
  for (const key of PDF_SECRET_KEYS) {
    const value = await getSecret(key, {
      claimId,
      allowGlobalFallback: key !== "claim_id" && key !== "pin",
    });
    if (!value) continue;
    secrets[key] = value;
  }
  return { profile, secrets };
}

async function buildPdfPrefillPreview(
  url: string,
  context: PdfPrefillContext,
): Promise<PdfPrefillPreview | null> {
  const response = await fetchWithTimeout(url, { method: "GET" }, 12000);
  if (!response?.ok) return null;
  const raw = new Uint8Array(await response.arrayBuffer());

  let pdfDoc: Awaited<ReturnType<typeof PDFDocument.load>>;
  try {
    pdfDoc = await PDFDocument.load(raw, { ignoreEncryption: true });
  } catch {
    return null;
  }

  let fields: { getName: () => string }[] = [];
  try {
    fields = pdfDoc.getForm().getFields() as { getName: () => string }[];
  } catch {
    fields = [];
  }

  const mapped: PdfMappedField[] = [];
  for (const field of fields) {
    const name = String(field.getName() || "").trim();
    if (!name) continue;
    const resolved = mapPdfFieldToValue(name, context);
    if (!resolved) continue;
    mapped.push(resolved);
  }

  return {
    url,
    totalFieldCount: fields.length,
    mappedFieldCount: mapped.length,
    mappedPreview: mapped.slice(0, 12).map((entry) => ({
      name: entry.name,
      value: entry.value,
      source: entry.source,
    })),
  };
}

async function createPrefilledPdfFile(
  url: string,
  claimId: string,
  profile: ProfileData | null,
): Promise<{ openUri: string; totalFieldCount: number; mappedFieldCount: number }> {
  const context = await buildPdfPrefillContext(claimId, profile);
  const response = await fetchWithTimeout(url, { method: "GET" }, 15000);
  if (!response?.ok) throw new Error("Unable to download PDF for prefill.");
  const raw = new Uint8Array(await response.arrayBuffer());

  const pdfDoc = await PDFDocument.load(raw, { ignoreEncryption: true });
  let fields: { getName: () => string }[] = [];
  try {
    fields = pdfDoc.getForm().getFields() as { getName: () => string }[];
  } catch {
    fields = [];
  }

  let mappedFieldCount = 0;
  for (const field of fields) {
    const name = String(field.getName() || "").trim();
    if (!name) continue;
    const resolved = mapPdfFieldToValue(name, context);
    if (!resolved) continue;

    const editable = field as unknown as {
      constructor?: { name?: string };
      setText?: (value: string) => void;
      select?: (value: string) => void;
      check?: () => void;
    };
    const typeName = String(editable.constructor?.name || "");
    try {
      if (typeName === "PDFTextField" && editable.setText) {
        editable.setText(resolved.value);
        mappedFieldCount += 1;
      } else if (
        (typeName === "PDFDropdown" ||
          typeName === "PDFOptionList" ||
          typeName === "PDFRadioGroup") &&
        editable.select
      ) {
        editable.select(resolved.value);
        mappedFieldCount += 1;
      } else if (typeName === "PDFCheckBox" && editable.check) {
        if (/^(yes|y|true|1)$/i.test(resolved.value)) {
          editable.check();
          mappedFieldCount += 1;
        }
      }
    } catch {
      // best-effort only for field compatibility
    }
  }

  const savedBytes = await pdfDoc.save();
  const base64 = uint8ToBase64(savedBytes);
  const openUri = `data:application/pdf;base64,${base64}`;

  return {
    openUri,
    totalFieldCount: fields.length,
    mappedFieldCount,
  };
}

function getStepActionTargets(action: StepPrefillAction): PrefillTarget[] {
  if (Array.isArray(action.targets) && action.targets.length > 0) return action.targets;
  if (action.target) return [action.target];
  return [];
}

function getTargetSignature(target: PrefillTarget): string {
  const bySelector = String(target.bySelector || "").trim();
  const byName = String(target.byName || "").trim();
  const byId = String(target.byId || "").trim();
  return `${bySelector}|${byName}|${byId}`;
}

function mergePrefillTargets(
  existing: PrefillTarget[],
  incoming: PrefillTarget[],
  maxTargets: number = 56,
): PrefillTarget[] {
  const out: PrefillTarget[] = [];
  const seen = new Set<string>();
  for (const target of [...existing, ...incoming]) {
    const signature = getTargetSignature(target);
    if (!signature || seen.has(signature)) continue;
    seen.add(signature);
    out.push(target);
    if (out.length >= maxTargets) break;
  }
  return out;
}

function mergeLearnedPrefillActions(
  existing: StepPrefillAction[],
  incoming: StepPrefillAction[],
): StepPrefillAction[] {
  if (!incoming.length) return existing;
  const byKey = new Map<string, StepPrefillAction>();

  const pushAction = (action: StepPrefillAction) => {
    const key = getPrefillActionKey(action);
    if (!key) return;
    const current = byKey.get(key);
    if (!current) {
      const targets = getStepActionTargets(action);
      if (!targets.length) return;
      byKey.set(key, {
        ...action,
        targets: [...targets],
      });
      return;
    }

    const mergedTargets = mergePrefillTargets(
      getStepActionTargets(current),
      getStepActionTargets(action),
    );
    if (!mergedTargets.length) return;
    current.targets = mergedTargets;
    delete current.target;
  };

  for (const action of existing) pushAction(action);
  for (const action of incoming) pushAction(action);

  return Array.from(byKey.values());
}

function buildRuntimePrefillStep(
  step: Step | null,
  learnedActions: StepPrefillAction[] = [],
  includeDefaultActions: boolean = true,
): Step {
  const baseStep: Step =
    step ??
    ({
      id: "__generic_prefill__",
      label: "Generic Prefill",
      match: {},
      instructions: ["Attempting generic profile prefill on this page."],
      prefill_actions: [],
    } as Step);

  const stepActions = Array.isArray(baseStep.prefill_actions) ? baseStep.prefill_actions : [];
  const merged: StepPrefillAction[] = [...stepActions];
  const seen = new Set(stepActions.map((action) => getPrefillActionKey(action)));

  if (includeDefaultActions) {
    for (const action of DEFAULT_PREFILL_ACTIONS) {
      const actionKey = getPrefillActionKey(action);
      if (seen.has(actionKey)) continue;
      merged.push(action);
      seen.add(actionKey);
    }
  }

  for (const action of learnedActions) {
    const actionKey = getPrefillActionKey(action);
    if (seen.has(actionKey)) continue;
    merged.push(action);
    seen.add(actionKey);
  }

  return {
    ...baseStep,
    prefill_actions: merged,
  };
}

export function WebViewRunnerScreen({ navigation, route }: Props) {
  const { claimId, claim: routeClaim } = route.params;
  const claim =
    routeClaim ?? getCachedClaimCatalog().find((item) => item.claim_id === claimId) ?? null;
  const filingBlockedOnWeb =
    Platform.OS === "web" && (!claim || !isClaimInlineFilingSupportedOnWeb(claim));
  const queue = useQueue();
  const { connected: gmailConnected, refetch: refetchGmailConnection } = useGmailConnected();
  const [adapter, setAdapter] = useState<Adapter | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastErrorUrl, setLastErrorUrl] = useState<string | null>(null);
  const [webViewUrl, setWebViewUrl] = useState<string | null>(null);
  const [webViewReloadToken, setWebViewReloadToken] = useState(0);
  const [missingRequiredSecrets, setMissingRequiredSecrets] = useState<string[]>([]);
  const [showSecretsGate, setShowSecretsGate] = useState(false);
  const [showConnectGmail, setShowConnectGmail] = useState(false);
  const [pdfFallbackLoading, setPdfFallbackLoading] = useState(false);
  const [pdfFallbackUrls, setPdfFallbackUrls] = useState<string[]>([]);
  const [pdfFallbackMessage, setPdfFallbackMessage] = useState<string | null>(null);
  const [pdfPrefillPreviews, setPdfPrefillPreviews] = useState<PdfPrefillPreview[]>([]);
  const [pdfGeneratingUrl, setPdfGeneratingUrl] = useState<string | null>(null);
  const [blockedUrl, setBlockedUrl] = useState<string | null>(null);
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [cloudflareLoopCount, setCloudflareLoopCount] = useState(0);
  const [showCloudflareModal, setShowCloudflareModal] = useState(false);
  const [currentStep, setCurrentStep] = useState<Step | null>(null);
  const [currentUrl, setCurrentUrl] = useState<string | null>(null);
  const [isCaptchaPage, setIsCaptchaPage] = useState(false);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [prefilledWebUri, setPrefilledWebUri] = useState<string | null>(null);
  const [showProfilePreflight, setShowProfilePreflight] = useState(false);
  const [profilePreflightFields, setProfilePreflightFields] = useState<ProfileFieldKey[]>([]);
  const [learnedPrefillActions, setLearnedPrefillActions] = useState<StepPrefillAction[]>([]);
  const profileRef = useRef<ProfileData | null>(null);
  const learnedProfileFieldsRef = useRef<Set<string>>(new Set());
  const webViewRef = useRef<ElementRef<typeof WebView>>(null);
  const prefillTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefillFollowupTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefillFinalTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const profilePersistTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const learnedNoticeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snapshotTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snapshotFollowupTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fallbackUrlCandidatesRef = useRef<string[]>([]);
  const fallbackVisitedUrlsRef = useRef<Set<string>>(new Set());
  const fallbackAttemptedRef = useRef(false);
  const telemetryRef = useRef<AdapterTelemetrySession | null>(null);
  const cloudflareReportedRef = useRef(false);
  const snapshotSignatureSetRef = useRef<Set<string>>(new Set());
  const snapshotCountRef = useRef(0);
  const lastSnapshotInjectAtRef = useRef(0);
  const transientRetryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transientRetryStateRef = useRef<{ url: string; attempt: number } | null>(null);
  const lastCapturedSecretValueRef = useRef<Record<string, string>>({});
  const autoSubmissionMarkedRef = useRef(false);
  const initialRunnerUrlRef = useRef<string>("");
  const visitedRunnerUrlsRef = useRef<Set<string>>(new Set());
  const runnerSessionStartedAtRef = useRef(0);
  const lastNormalizedUrlRef = useRef<string>("");
  const lastUrlChangeAtRef = useRef(0);
  const singlePassPrefillUrlRef = useRef<string>("");
  const prefillCoverageRef = useRef<{ applied: number; missing: number; already: number }>({
    applied: 0,
    missing: 0,
    already: 0,
  });

  useEffect(() => {
    void emitAppEvent("webview_runner_opened", {
      properties: {
        claim_id: claimId,
      },
    });
  }, [claimId]);

  useEffect(() => {
    if (!currentStep?.id) return;
    void emitAppEvent("webview_step_detected", {
      properties: {
        claim_id: claimId,
        step_id: currentStep.id,
        step_label: currentStep.label ?? null,
      },
    });
  }, [claimId, currentStep?.id, currentStep?.label]);

  useEffect(() => {
    if (!showSecretsGate) return;
    void emitAppEvent("secrets_gate_shown", {
      properties: {
        claim_id: claimId,
        missing_secret_count: missingRequiredSecrets.length,
      },
    });
  }, [claimId, missingRequiredSecrets.length, showSecretsGate]);

  useEffect(() => {
    if (!showProfilePreflight) return;
    void emitAppEvent("profile_preflight_shown", {
      properties: {
        claim_id: claimId,
        missing_profile_count: profilePreflightFields.length,
      },
    });
  }, [claimId, profilePreflightFields.length, showProfilePreflight]);

  useEffect(() => {
    if (!showBlockModal) return;
    void emitAppEvent("allowlist_blocked", {
      properties: {
        claim_id: claimId,
        blocked_url: blockedUrl ?? null,
      },
    });
  }, [blockedUrl, claimId, showBlockModal]);
  const prefillInventoryRef = useRef<PrefillInventory>({
    profileKeys: [],
    secretKeys: [],
    profileActions: 0,
    secretActions: 0,
    totalActions: 0,
    requiredProfileFields: [...RUNNER_BASE_REQUIRED_PROFILE_FIELDS],
  });

  useEffect(() => {
    if (Platform.OS !== "web" || !webViewUrl || !profile || !adapter) {
      setPrefilledWebUri(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const [claimIdSecret, pinSecret] = await Promise.all([
        getSecret("claim_id", { claimId, allowGlobalFallback: true }),
        getSecret("pin", { claimId, allowGlobalFallback: true }),
      ]);
      if (cancelled) return;
      if (isWebClaimProxyEnabled()) {
        setPrefilledWebUri(buildWebClaimProxyUrl(webViewUrl));
        return;
      }
      setPrefilledWebUri(
        appendQueryPrefillToClaimUrl(webViewUrl, {
          adapter,
          profile,
          secrets: { claim_id: claimIdSecret?.trim() ?? "", pin: pinSecret?.trim() ?? "" },
        }),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [adapter, claimId, profile, webViewUrl]);

  const webDisplayUri = useMemo(() => {
    if (Platform.OS === "web" && prefilledWebUri) return prefilledWebUri;
    return webViewUrl;
  }, [prefilledWebUri, webViewUrl]);

  const getRetryAttempt = (urlLike: string | null | undefined): number => {
    const url = String(urlLike || "").trim();
    if (!url) return 0;
    const state = transientRetryStateRef.current;
    if (!state || state.url !== url) return 0;
    return state.attempt;
  };

  const clearTransientRetryTimer = () => {
    if (!transientRetryTimeoutRef.current) return;
    clearTimeout(transientRetryTimeoutRef.current);
    transientRetryTimeoutRef.current = null;
  };

  const markTransientRetryRecovered = (urlLike: string | null | undefined) => {
    const url = String(urlLike || "").trim();
    if (!url) return;
    const state = transientRetryStateRef.current;
    if (!state || state.url !== url) return;
    if (state.attempt > 0) {
      telemetryRef.current?.emit({
        eventName: "run_error",
        stepId: currentStep?.id ?? null,
        url,
        payload: {
          source: "retry_recovered",
          retry_count: state.attempt,
          host: getHostname(url) || null,
        },
      });
    }
    clearTransientRetryTimer();
    transientRetryStateRef.current = { url, attempt: 0 };
  };

  const scheduleTransientRetry = (params: {
    url: string | null | undefined;
    source: "on_error" | "on_http_error";
    description?: string | null;
    code?: number | null;
    statusCode?: number | null;
  }): boolean => {
    const url = String(params.url || "").trim();
    if (!url) return false;

    const previous = transientRetryStateRef.current;
    const attempt = previous && previous.url === url ? previous.attempt : 0;
    if (attempt >= TRANSIENT_RETRY_BACKOFF_MS.length) return false;

    const nextAttempt = attempt + 1;
    const delayMs = TRANSIENT_RETRY_BACKOFF_MS[nextAttempt - 1];
    const host = getHostname(url) || null;
    transientRetryStateRef.current = { url, attempt: nextAttempt };
    clearTransientRetryTimer();

    telemetryRef.current?.emit({
      eventName: "run_error",
      stepId: currentStep?.id ?? null,
      url,
      payload: {
        source: "retry_scheduled",
        retry_source: params.source,
        host,
        retry_count: nextAttempt,
        retry_delay_ms: delayMs,
        description: params.description ?? null,
        code: params.code ?? null,
        status_code: params.statusCode ?? null,
      },
    });

    transientRetryTimeoutRef.current = setTimeout(() => {
      transientRetryTimeoutRef.current = null;
      setError(null);
      setLastErrorUrl(null);
      fallbackVisitedUrlsRef.current.add(url);
      setCurrentUrl(url);
      setWebViewUrl(url);
      if (adapter) {
        setCurrentStep(detectStep(url, adapter));
      }
      setWebViewReloadToken((value) => value + 1);
      telemetryRef.current?.emit({
        eventName: "run_error",
        stepId: currentStep?.id ?? null,
        url,
        payload: {
          source: "retry_attempted",
          retry_source: params.source,
          host,
          retry_count: nextAttempt,
        },
      });
    }, delayMs);

    return true;
  };

  const resolveRecoveryUrl = (): string | null => {
    const candidates = [
      lastErrorUrl,
      currentUrl,
      webViewUrl,
      adapter?.urls.claim_form_url,
      adapter?.urls.start_url,
      adapter?.urls.landing_url,
      claim?.official_claim_url,
      claim?.official_info_url,
    ];
    for (const candidate of candidates) {
      const url = String(candidate || "").trim();
      if (url) return url;
    }
    return null;
  };

  const runManualRetry = (source: "error_panel_retry" | "retry_button"): boolean => {
    const targetUrl = resolveRecoveryUrl();
    if (!targetUrl) return false;
    clearTransientRetryTimer();
    transientRetryStateRef.current = { url: targetUrl, attempt: 0 };
    fallbackVisitedUrlsRef.current.add(targetUrl);
    setError(null);
    setLastErrorUrl(null);
    setCurrentUrl(targetUrl);
    setWebViewUrl(targetUrl);
    if (adapter) {
      setCurrentStep(detectStep(targetUrl, adapter));
    }
    setWebViewReloadToken((value) => value + 1);
    telemetryRef.current?.emit({
      eventName: "run_error",
      stepId: currentStep?.id ?? null,
      url: targetUrl,
      payload: {
        source: "retry_manual",
        retry_source: source,
        host: getHostname(targetUrl) || null,
      },
    });
    return true;
  };

  useEffect(() => {
    return () => {
      if (prefillTimeoutRef.current) clearTimeout(prefillTimeoutRef.current);
      if (prefillFollowupTimeoutRef.current) clearTimeout(prefillFollowupTimeoutRef.current);
      if (prefillFinalTimeoutRef.current) clearTimeout(prefillFinalTimeoutRef.current);
      if (profilePersistTimeoutRef.current) {
        clearTimeout(profilePersistTimeoutRef.current);
        profilePersistTimeoutRef.current = null;
        const latestProfile = profileRef.current;
        if (latestProfile) {
          writeProfile(latestProfile)
            .then(() => {
              invalidateProfileDerivedScreenCaches();
            })
            .catch((err) => {
              logWarn("Failed to persist captured profile data on unmount", err);
            });
        }
      }
      if (learnedNoticeTimeoutRef.current) {
        clearTimeout(learnedNoticeTimeoutRef.current);
        learnedNoticeTimeoutRef.current = null;
        const fields = Array.from(learnedProfileFieldsRef.current);
        if (fields.length > 0) {
          markProfileLearnedFromClaim(fields, { claimId }).catch((err) => {
            logWarn("Failed to persist learned profile notice on unmount", err);
          });
        }
      }
      if (snapshotTimeoutRef.current) clearTimeout(snapshotTimeoutRef.current);
      if (snapshotFollowupTimeoutRef.current) clearTimeout(snapshotFollowupTimeoutRef.current);
      clearTransientRetryTimer();
      transientRetryStateRef.current = null;
      fallbackUrlCandidatesRef.current = [];
      fallbackVisitedUrlsRef.current = new Set();
      fallbackAttemptedRef.current = false;
    };
  }, [claimId]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    let unmounted = false;
    setLoading(true);
    setError(null);
    setLastErrorUrl(null);
    clearTransientRetryTimer();
    transientRetryStateRef.current = null;
    setLearnedPrefillActions([]);
    setMissingRequiredSecrets([]);
    setShowSecretsGate(false);
    setShowProfilePreflight(false);
    setProfilePreflightFields([]);
    setShowConnectGmail(false);
    setPdfFallbackLoading(false);
    setPdfFallbackUrls([]);
    setPdfFallbackMessage(null);
    setPdfPrefillPreviews([]);
    setPdfGeneratingUrl(null);
    lastCapturedSecretValueRef.current = {};
    autoSubmissionMarkedRef.current = false;
    initialRunnerUrlRef.current = "";
    visitedRunnerUrlsRef.current = new Set();
    runnerSessionStartedAtRef.current = Date.now();
    lastNormalizedUrlRef.current = "";
    lastUrlChangeAtRef.current = 0;
    prefillCoverageRef.current = { applied: 0, missing: 0, already: 0 };
    prefillInventoryRef.current = {
      profileKeys: [],
      secretKeys: [],
      profileActions: 0,
      secretActions: 0,
      totalActions: 0,
      requiredProfileFields: [...RUNNER_BASE_REQUIRED_PROFILE_FIELDS],
    };
    fallbackUrlCandidatesRef.current = [];
    fallbackVisitedUrlsRef.current = new Set();
    fallbackAttemptedRef.current = false;

    let loadedAdapter = getAdapter(claimId, false); // Allow draft/qa for now
    if (!loadedAdapter && claim) {
      loadedAdapter = buildGenericAdapterForClaim(claim);
    }

    if (!loadedAdapter) {
      setError(`No runner configuration found for claim: ${claimId}`);
      setLoading(false);
      return;
    }

    const initialUrl = chooseInitialUrl(loadedAdapter);
    setAdapter(loadedAdapter);
    setWebViewUrl(initialUrl);
    setCurrentUrl(initialUrl);
    const fallbackCandidates = buildFallbackUrlCandidates(loadedAdapter, claim);
    fallbackUrlCandidatesRef.current = fallbackCandidates;
    fallbackVisitedUrlsRef.current = new Set(initialUrl ? [initialUrl] : []);
    fallbackAttemptedRef.current = false;
    const registryEntry = getClaimPdfRegistryEntry(
      loadedAdapter.claim_id || claim?.claim_id || null,
    );
    if (registryEntry?.pdfUrls?.length) {
      const curatedUrls = uniqueUrls(
        registryEntry.pdfUrls
          .map((value) => String(value || "").trim())
          .filter((value) => value.startsWith("http")),
      );
      if (curatedUrls.length > 0) {
        setPdfFallbackUrls([curatedUrls[0]]);
        setPdfFallbackMessage(
          "PDF auto-filing is not available yet. Open the official PDF form to continue.",
        );
      }
    } else if (registryEntry?.filingPath === "web_only") {
      setPdfFallbackMessage(
        registryEntry.note ||
          `This settlement currently appears to file through web form only (verified ${registryEntry.verifiedAt}).`,
      );
    }

    const initialStep = detectStep(initialUrl, loadedAdapter);
    setCurrentStep(initialStep);
    const normalizedInitialUrl = normalizeNavigationUrl(initialUrl);
    initialRunnerUrlRef.current = normalizedInitialUrl;
    visitedRunnerUrlsRef.current = normalizedInitialUrl
      ? new Set([normalizedInitialUrl])
      : new Set();
    const initializedAt = Date.now();
    runnerSessionStartedAtRef.current = initializedAt;
    lastNormalizedUrlRef.current = normalizedInitialUrl;
    lastUrlChangeAtRef.current = initializedAt;

    const telemetry = createAdapterTelemetrySession({
      claimId: loadedAdapter.claim_id,
      adapterVersion: loadedAdapter.version,
    });
    telemetryRef.current = telemetry;
    snapshotSignatureSetRef.current = new Set();
    snapshotCountRef.current = 0;
    lastSnapshotInjectAtRef.current = 0;
    telemetry.emit({
      eventName: "session_started",
      stepId: initialStep?.id ?? null,
      url: initialUrl,
      payload: { source: "webview_runner" },
    });
    const inventory = buildPrefillInventory(loadedAdapter);
    prefillInventoryRef.current = inventory;

    const readMissingSecrets = async (): Promise<string[]> => {
      const allowsNoNotice = claim?.id_requirements?.allows_filing_without_notice === true;
      const requiredSecrets =
        loadedAdapter?.requirements?.required_secrets?.filter((rawType) =>
          shouldBlockRunnerEntryOnSecret(rawType, { allowsFilingWithoutNotice: allowsNoNotice }),
        ) ?? [];
      if (!requiredSecrets.length) return [];
      const missingSecrets: string[] = [];
      for (const rawSecretType of requiredSecrets) {
        const value = await getSecret(rawSecretType, {
          claimId,
          allowGlobalFallback: shouldAllowGlobalSecretFallback(rawSecretType),
        });
        if (!value) missingSecrets.push(rawSecretType);
      }
      return missingSecrets;
    };

    const shouldPromptNoticeGate = Boolean(claim && isClaimIdRequired(claim));

    const missingSecretsPromise = readMissingSecrets().catch((missingErr) => {
      if (__DEV__) {
        logWarn("Failed checking required secrets", missingErr);
      }
      return [];
    });

    void missingSecretsPromise.then((missingSecrets) => {
      if (unmounted) return;
      setMissingRequiredSecrets(missingSecrets);
    });

    readProfile()
      .then(async (nextProfile) => {
        if (unmounted) return;
        profileRef.current = nextProfile;
        setProfile(nextProfile);

        const completion = getProfileCompletion(nextProfile, inventory.requiredProfileFields);
        telemetry.emit({
          eventName: "prefill_debug_event",
          stepId: initialStep?.id ?? null,
          url: initialUrl,
          payload: {
            debug_event: "prefill_inventory_snapshot",
            total_prefill_actions: inventory.totalActions,
            profile_action_count: inventory.profileActions,
            secret_action_count: inventory.secretActions,
            profile_key_count: inventory.profileKeys.length,
            secret_key_count: inventory.secretKeys.length,
            required_profile_field_count: completion.total,
            required_profile_filled_count: completion.filled,
            required_profile_missing_count: completion.missing.length,
            required_profile_percent: completion.percent,
            required_profile_missing_fields: completion.missing,
          },
        });

        if (completion.missing.length > 0) {
          setProfilePreflightFields(completion.missing);
          const shouldPromptNow = shouldShowProfilePreflightReminderInSession(true);
          telemetry.emit({
            eventName: "prefill_debug_event",
            stepId: initialStep?.id ?? null,
            url: initialUrl,
            payload: {
              debug_event: "profile_preflight_reminder_decision",
              required_profile_missing_count: completion.missing.length,
              should_prompt: shouldPromptNow,
              session_runner_open_count: profilePrefillRunnerOpenCount,
            },
          });
          if (shouldPromptNow) {
            setShowProfilePreflight(true);
            return;
          }
        } else {
          void shouldShowProfilePreflightReminderInSession(false);
        }

        const missingSecrets = await missingSecretsPromise;
        if (unmounted) return;
        if (missingSecrets.length > 0 || shouldPromptNoticeGate) {
          setShowSecretsGate(true);
        }
      })
      .catch((profileErr) => {
        if (__DEV__) {
          logWarn("Failed reading profile for prefill", profileErr);
        }
        void missingSecretsPromise.then((missingSecrets) => {
          if (unmounted) return;
          if (missingSecrets.length > 0 || shouldPromptNoticeGate) {
            setShowSecretsGate(true);
          }
        });
      });

    void listStoredAdapterSnapshots()
      .then((storedSnapshots) => {
        if (unmounted) return;
        const claimSnapshots = storedSnapshots.filter((snapshot) => snapshot.claim_id === claimId);
        if (!claimSnapshots.length) return;
        const preferredHost = getHostname(initialUrl);
        const learnedActions = deriveSmartPrefillActionsFromSnapshots(claimSnapshots, {
          host: preferredHost || null,
          maxSnapshots: 72,
        }) as StepPrefillAction[];
        if (!learnedActions.length) return;
        setLearnedPrefillActions(learnedActions);
        telemetry.emit({
          eventName: "prefill_debug_event",
          stepId: initialStep?.id ?? null,
          url: initialUrl,
          payload: {
            debug_event: "smart_prefill_bootstrap_loaded",
            snapshot_count: claimSnapshots.length,
            learned_action_count: learnedActions.length,
          },
        });
      })
      .catch(() => {
        // Best effort only.
      });

    setLoading(false);

    return () => {
      unmounted = true;
      const activeSession = telemetryRef.current;
      telemetryRef.current = null;
      if (activeSession) {
        void activeSession.end("runner_unmount");
      }
    };
  }, [claim, claimId]);

  const fallbackToNextUrl = useCallback(
    (
      reason: string,
      context?: {
        source?: "on_error" | "on_http_error";
        url?: string | null;
        host?: string | null;
        code?: number | null;
        statusCode?: number | null;
        retryCount?: number;
      },
    ): boolean => {
      if (!adapter || !webViewUrl) return false;
      const candidates =
        fallbackUrlCandidatesRef.current.length > 0
          ? fallbackUrlCandidatesRef.current
          : buildFallbackUrlCandidates(adapter, claim);
      fallbackUrlCandidatesRef.current = candidates;
      fallbackVisitedUrlsRef.current.add(webViewUrl);

      const nextUrl =
        candidates.find(
          (candidate) => candidate !== webViewUrl && !fallbackVisitedUrlsRef.current.has(candidate),
        ) || null;
      if (!nextUrl) return false;

      fallbackAttemptedRef.current = true;
      fallbackVisitedUrlsRef.current.add(nextUrl);
      clearTransientRetryTimer();
      transientRetryStateRef.current = { url: nextUrl, attempt: 0 };
      setError(null);
      setLastErrorUrl(null);
      logWarn(`Claim URL unavailable (${reason}). Falling back to alternate URL`, nextUrl);
      telemetryRef.current?.emit({
        eventName: "run_error",
        stepId: currentStep?.id ?? null,
        url: context?.url ?? webViewUrl,
        payload: {
          source: "start_url_fallback",
          fallback_source: context?.source ?? "on_error",
          reason,
          host: context?.host ?? null,
          code: context?.code ?? null,
          status_code: context?.statusCode ?? null,
          retry_count: context?.retryCount ?? 0,
          fallback_outcome: "alternate_url",
          fallback_url: nextUrl,
          fallback_chain_size: candidates.length,
          fallback_attempted: fallbackAttemptedRef.current,
        },
      });
      setWebViewUrl(nextUrl);
      setCurrentUrl(nextUrl);
      setCurrentStep(detectStep(nextUrl, adapter));
      setWebViewReloadToken((value) => value + 1);
      return true;
    },
    [adapter, claim, currentStep?.id, webViewUrl],
  );

  const handleBack = () => {
    Alert.alert("Exit WebView?", "Your progress will be saved. You can return later.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Exit",
        style: "destructive",
        onPress: () => {
          void telemetryRef.current?.end("user_exit");
          navigation.goBack();
        },
      },
    ]);
  };

  const markClaimSubmitted = useCallback(
    async (
      source: SubmissionSource,
      options?: {
        currentUrl?: string | null;
        showAutoAlert?: boolean;
        navigateBack?: boolean;
        endTelemetryReason?: string;
      },
    ) => {
      await queue.setStatus(claimId, "submitted_user");
      await recordClaimSubmittedAttestation({
        claimId,
        source,
        currentUrl: options?.currentUrl ?? currentUrl,
      });
      void emitAppEvent("claim_submitted_attested", {
        properties: {
          claim_id: claimId,
          source,
        },
      });
      // Kick an immediate inbox pass so payout/status detection starts right after filing.
      void triggerGmailSync({ trigger: "manual", lookbackHours: 72 }).then((syncResult) => {
        telemetryRef.current?.emit({
          eventName: "prefill_debug_event",
          stepId: currentStep?.id ?? null,
          url: options?.currentUrl ?? currentUrl,
          payload: {
            debug_event: "post_submit_gmail_sync_triggered",
            sync_ok: syncResult.ok,
            sync_scanned: syncResult.ok ? syncResult.scanned : 0,
            sync_matched: syncResult.ok ? syncResult.matched : 0,
            sync_error: syncResult.ok ? null : syncResult.error,
          },
        });
      });
      if (options?.showAutoAlert) {
        Alert.alert(
          "Submission detected",
          "We detected a confirmation page and marked this claim as submitted.",
        );
      }
      if (options?.endTelemetryReason) {
        await telemetryRef.current?.end(options.endTelemetryReason);
      }
      if (options?.navigateBack) {
        navigation.replace("ClaimSubmitted", {
          claimId,
          brand: claim?.brand,
          title: claim?.title,
        });
      }
    },
    [claim, claimId, currentUrl, navigation, queue],
  );

  const handleSubmit = () => {
    Alert.alert("Mark filed?", "This saves status.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Yes, I submitted",
        onPress: async () => {
          telemetryRef.current?.emit({
            eventName: "submit_attested",
            stepId: currentStep?.id ?? null,
            url: currentUrl,
            payload: { source: "webview_overlay" },
          });
          autoSubmissionMarkedRef.current = true;
          try {
            await markClaimSubmitted("webview_overlay", {
              currentUrl,
              navigateBack: true,
              endTelemetryReason: "submit_attested",
            });
          } catch (err) {
            autoSubmissionMarkedRef.current = false;
            Alert.alert("Couldn't update", err instanceof Error ? err.message : String(err));
          }
        },
      },
    ]);
  };

  const recheckMissingRequiredSecrets = useCallback(async (): Promise<string[]> => {
    const allowsNoNotice = claim?.id_requirements?.allows_filing_without_notice === true;
    const requiredSecrets =
      adapter?.requirements?.required_secrets?.filter((rawType) =>
        shouldBlockRunnerEntryOnSecret(rawType, { allowsFilingWithoutNotice: allowsNoNotice }),
      ) ?? [];
    if (!requiredSecrets.length) return [];

    const missingSecrets: string[] = [];
    for (const rawSecretType of requiredSecrets) {
      const value = await getSecret(rawSecretType, {
        claimId,
        allowGlobalFallback: shouldAllowGlobalSecretFallback(rawSecretType),
      });
      if (!value) missingSecrets.push(rawSecretType);
    }
    return missingSecrets;
  }, [adapter, claim?.id_requirements?.allows_filing_without_notice, claimId]);

  const handleProfilePreflightCancel = useCallback(() => {
    telemetryRef.current?.emit({
      eventName: "prefill_debug_event",
      stepId: currentStep?.id ?? null,
      url: currentUrl,
      payload: {
        debug_event: "profile_preflight_cancelled",
        required_profile_missing_count: profilePreflightFields.length,
      },
    });
    setShowProfilePreflight(false);
    void recheckMissingRequiredSecrets()
      .then((stillMissingSecrets) => {
        setMissingRequiredSecrets(stillMissingSecrets);
        if (stillMissingSecrets.length > 0) {
          setShowSecretsGate(true);
        }
      })
      .catch(() => {
        // Best effort only.
      });
  }, [currentStep?.id, currentUrl, profilePreflightFields.length, recheckMissingRequiredSecrets]);

  const handleProfilePreflightOpenProfile = useCallback(() => {
    setShowProfilePreflight(false);
    void emitAppEvent("profile_preflight_open_profile", {
      properties: {
        claim_id: claimId,
      },
    });
    navigation.navigate("Profile");
  }, [claimId, navigation]);

  const handleSecretsGateComplete = useCallback(
    async (options?: { bypassMissingValidation?: boolean }) => {
      if (options?.bypassMissingValidation) {
        setShowSecretsGate(false);
        setPdfFallbackLoading(false);
        setPdfFallbackMessage(null);
        setPdfFallbackUrls([]);
        setPdfPrefillPreviews([]);
        setPdfGeneratingUrl(null);
        return;
      }

      const stillMissing = await recheckMissingRequiredSecrets();
      if (stillMissing.length > 0) {
        setMissingRequiredSecrets(stillMissing);
        setShowSecretsGate(true);
        const missingLabels = stillMissing.map((value) => value.replace(/_/g, " ")).join(", ");
        Alert.alert("Still missing", missingLabels);
        return;
      }

      setMissingRequiredSecrets([]);
      setShowSecretsGate(false);
      setPdfFallbackLoading(false);
      setPdfFallbackMessage(null);
      setPdfFallbackUrls([]);
      setPdfPrefillPreviews([]);
      setPdfGeneratingUrl(null);
    },
    [recheckMissingRequiredSecrets],
  );

  const handleSecretsGateCancel = useCallback(() => {
    setPdfFallbackLoading(false);
    setPdfFallbackMessage(null);
    setPdfFallbackUrls([]);
    setPdfPrefillPreviews([]);
    setPdfGeneratingUrl(null);
    setShowSecretsGate(false);
    navigation.goBack();
  }, [navigation]);

  const handleOpenProfileFromGate = useCallback(() => {
    setShowSecretsGate(false);
    navigation.navigate("Profile");
  }, [navigation]);

  const handleConnectGmailFromGate = useCallback(() => {
    if (!ENABLE_GMAIL_OAUTH) return;
    void emitAppEvent("gmail_connect_prompted", {
      properties: {
        claim_id: claimId,
        source: "secrets_gate",
      },
    });
    setShowConnectGmail(true);
  }, [claimId]);

  const handleHaveNoticeId = useCallback(() => {
    void handleSecretsGateComplete({ bypassMissingValidation: true });
  }, [handleSecretsGateComplete]);

  const handleCheckPdfFallback = useCallback(async () => {
    if (!adapter) return;
    setPdfFallbackLoading(true);
    setPdfFallbackUrls([]);
    setPdfPrefillPreviews([]);
    setPdfGeneratingUrl(null);
    setPdfFallbackMessage("Checking official claim form...");
    try {
      const result = await discoverNoNoticePdfForms(adapter, claim);
      const firstUrl = result.urls
        .map((value) => String(value || "").trim())
        .find((value) => value.startsWith("http"));
      if (!firstUrl) {
        setPdfFallbackUrls([]);
        setPdfPrefillPreviews([]);
        setPdfFallbackMessage(result.message);
        return;
      }
      setPdfFallbackUrls([firstUrl]);
      setPdfPrefillPreviews([]);
      setPdfFallbackMessage(
        "PDF auto-filing is not available yet. Open the official PDF form to continue.",
      );
    } catch (err) {
      setPdfFallbackMessage(
        err instanceof Error ? err.message : "Could not complete PDF fallback scan right now.",
      );
    } finally {
      setPdfFallbackLoading(false);
    }
  }, [adapter, claim, claimId, profile]);

  const openPdfInApp = useCallback(
    async (url: string, title?: string) => {
      const normalized = String(url || "").trim();
      if (!normalized) return;
      try {
        navigation.navigate("ClaimPdfViewer", {
          url: normalized,
          title: title || `${claim?.brand || "Claim"} PDF`,
        });
      } catch {
        const canOpen = await Linking.canOpenURL(normalized);
        if (canOpen) {
          await Linking.openURL(normalized);
        }
      }
    },
    [claim?.brand, navigation],
  );

  const handleGeneratePrefilledPdf = useCallback(
    async (url: string) => {
      if (!url || pdfGeneratingUrl) return;

      setPdfGeneratingUrl(url);
      try {
        const result = await createPrefilledPdfFile(url, claimId, profileRef.current ?? profile);
        setPdfFallbackMessage(
          `Created prefilled PDF with ${result.mappedFieldCount}/${result.totalFieldCount} mapped fields.`,
        );
        await openPdfInApp(result.openUri, `${claim?.brand || "Claim"} Prefilled PDF`);
      } catch (err) {
        setPdfFallbackMessage(
          err instanceof Error ? err.message : "Could not generate a prefilled PDF right now.",
        );
      } finally {
        setPdfGeneratingUrl(null);
      }
    },
    [claim?.brand, claimId, openPdfInApp, pdfGeneratingUrl, profile],
  );

  const handleNavigationRequest = (request: { url: string; isTopFrame?: boolean }): boolean => {
    if (!adapter) return true;
    const url = request.url || "";

    // WebView often emits internal scheme navigations during boot/form flows.
    // Blocking these causes false "unsupported page" failures.
    if (
      url.startsWith("about:") ||
      url.startsWith("javascript:") ||
      url.startsWith("blob:") ||
      url.startsWith("data:")
    ) {
      return true;
    }

    // Only enforce allowlist for top-level navigations. Subframes are often
    // required for CAPTCHA/widgets and can be hosted on third-party domains.
    if (request.isTopFrame === false) {
      return true;
    }

    if (isExternalBrowserHandoffUrl(url)) {
      telemetryRef.current?.emit({
        eventName: "allowlist_blocked",
        stepId: currentStep?.id ?? null,
        url,
        payload: {
          reason: "external_browser_handoff",
          is_top_frame: request.isTopFrame === true,
        },
      });
      Alert.alert(
        "Continue in browser",
        "This step opens outside Oyster (for example PayPal, Venmo, or wallet apps). Complete it there, then return to Oyster.",
      );
      void Linking.openURL(url).catch(() => {
        setBlockedUrl(url);
        setShowBlockModal(true);
      });
      return false;
    }

    if (isOAuthAuthUrl(url)) {
      telemetryRef.current?.emit({
        eventName: "allowlist_blocked",
        stepId: currentStep?.id ?? null,
        url,
        payload: {
          reason: "oauth_url_blocked_in_claim_webview",
          is_top_frame: request.isTopFrame === true,
        },
      });
      setBlockedUrl(url);
      setShowBlockModal(true);
      return false;
    }

    const allowed = isUrlAllowed(url, adapter);

    if (!allowed && isKnownPaymentFlowUrl(url)) {
      telemetryRef.current?.emit({
        eventName: "allowlist_blocked",
        stepId: currentStep?.id ?? null,
        url,
        payload: {
          reason: "payment_domain_in_app_allowed",
          is_top_frame: request.isTopFrame === true,
        },
      });
      return true;
    }

    if (!allowed) {
      const adapterIsGeneric = adapter.version === "generic-smart-v1";
      const isTopFrame = request.isTopFrame === true || typeof request.isTopFrame === "undefined";
      const isHttpsUrl = url.startsWith("https://");
      if (adapterIsGeneric && isTopFrame && isHttpsUrl) {
        telemetryRef.current?.emit({
          eventName: "allowlist_blocked",
          stepId: currentStep?.id ?? null,
          url,
          payload: {
            reason: "generic_allowlist_soft_bypass",
            is_top_frame: true,
          },
        });
        return true;
      }

      telemetryRef.current?.emit({
        eventName: "allowlist_blocked",
        stepId: currentStep?.id ?? null,
        url,
        payload: {
          is_top_frame: request.isTopFrame === true,
        },
      });
      setBlockedUrl(url);
      setShowBlockModal(true);
      return false; // Block navigation
    }

    return true; // Allow navigation
  };

  const handleNavigationStateChange = (navState: WebViewNavigation) => {
    // This fires after navigation, so we can't block here
    // But we can log for monitoring/debugging
    if (!adapter) return;

    const url = String(navState?.url || currentUrl || webViewUrl || "").trim();
    if (url) {
      setCurrentUrl(url);
    }
    if (!navState.loading) {
      markTransientRetryRecovered(url);
      if (error) {
        setError(null);
      }
      if (lastErrorUrl) {
        setLastErrorUrl(null);
      }
    }

    const detectedStep = detectStep(url, adapter);
    setCurrentStep(detectedStep);
    scheduleSnapshotCapture("navigation_state_change");

    telemetryRef.current?.emit({
      eventName: detectedStep ? "step_detected" : "step_not_detected",
      stepId: detectedStep?.id ?? null,
      url,
      payload: {
        can_go_back: navState.canGoBack,
        can_go_forward: navState.canGoForward,
        loading: navState.loading,
      },
    });

    if (profile) {
      void runPrefill(detectedStep);
    }

    const allowed = isUrlAllowed(url, adapter);
    if (
      !allowed &&
      !isKnownPaymentFlowUrl(url) &&
      url !== webViewUrl &&
      adapter.version !== "generic-smart-v1"
    ) {
      // Log blocked navigation attempt (already blocked by onShouldStartLoadWithRequest)
      logWarn("Blocked navigation detected", url);
    }

    // Detect CAPTCHA / Cloudflare challenge page (show minimal overlay)
    const captchaPage =
      !!url &&
      (url.includes("challenges.cloudflare.com") ||
        url.includes("/cdn-cgi/challenge-platform") ||
        url.includes("recaptcha") ||
        url.includes("challenge-platform"));
    setIsCaptchaPage(captchaPage);
    if (captchaPage) {
      telemetryRef.current?.emit({
        eventName: "captcha_page_detected",
        stepId: detectedStep?.id ?? null,
        url,
      });
    }

    // Detect Cloudflare challenge loop
    if (captchaPage) {
      const newCount = cloudflareLoopCount + 1;
      setCloudflareLoopCount(newCount);
      if (newCount >= 3) {
        if (!cloudflareReportedRef.current) {
          cloudflareReportedRef.current = true;
          telemetryRef.current?.emit({
            eventName: "cloudflare_loop_detected",
            stepId: detectedStep?.id ?? null,
            url,
            payload: { loop_count: newCount },
          });
        }
        setShowCloudflareModal(true);
      }
    } else {
      cloudflareReportedRef.current = false;
      if (cloudflareLoopCount > 0) setCloudflareLoopCount(0);
    }

    const currentQueueStatus = queue.statusById[claimId] ?? "queued";
    const likelyCompletionFromUrl = isLikelySubmissionCompletionUrl(url);
    const likelyCompletionFromStep = isLikelySubmissionCompletionStep(detectedStep);
    const likelyCompletionFromTitle = isLikelySubmissionCompletionTitle(
      String(navState.title || ""),
    );
    const normalizedUrl = normalizeNavigationUrl(url);
    const now = Date.now();
    if (normalizedUrl && normalizedUrl !== lastNormalizedUrlRef.current) {
      lastNormalizedUrlRef.current = normalizedUrl;
      lastUrlChangeAtRef.current = now;
    } else if (!lastUrlChangeAtRef.current) {
      lastUrlChangeAtRef.current = now;
    }
    if (normalizedUrl) {
      visitedRunnerUrlsRef.current.add(normalizedUrl);
    }
    const visitedUrlCount = visitedRunnerUrlsRef.current.size;
    const progressedBeyondInitialUrl =
      !!normalizedUrl &&
      !!initialRunnerUrlRef.current &&
      normalizedUrl !== initialRunnerUrlRef.current;
    const hasNavigationHistory =
      !!navState.canGoBack && visitedUrlCount >= AUTO_SUBMIT_MIN_VISITED_URLS;
    const sessionAgeMs = now - (runnerSessionStartedAtRef.current || now);
    const urlStableMs = now - (lastUrlChangeAtRef.current || now);
    const hasSessionMatured = sessionAgeMs >= AUTO_SUBMIT_MIN_SESSION_MS;
    const onStableUrl = urlStableMs >= AUTO_SUBMIT_MIN_STABLE_URL_MS;
    const hasStrongCompletionSignal = likelyCompletionFromUrl && likelyCompletionFromTitle;
    const likelyCompletion =
      hasStrongCompletionSignal &&
      progressedBeyondInitialUrl &&
      hasNavigationHistory &&
      hasSessionMatured &&
      onStableUrl;
    if (
      !navState.loading &&
      !captchaPage &&
      currentQueueStatus === "queued" &&
      likelyCompletion &&
      !autoSubmissionMarkedRef.current
    ) {
      autoSubmissionMarkedRef.current = true;
      telemetryRef.current?.emit({
        eventName: "submit_attested",
        stepId: detectedStep?.id ?? null,
        url,
        payload: {
          source: "auto_detection",
          signals: {
            completion_url: likelyCompletionFromUrl,
            completion_title: likelyCompletionFromTitle,
            completion_step: likelyCompletionFromStep,
            progressed_beyond_initial_url: progressedBeyondInitialUrl,
            has_navigation_history: hasNavigationHistory,
            session_age_ms: sessionAgeMs,
            url_stable_ms: urlStableMs,
          },
        },
      });
      void markClaimSubmitted("auto_detection", {
        currentUrl: url,
        navigateBack: true,
        endTelemetryReason: "auto_detection",
      }).catch((err) => {
        autoSubmissionMarkedRef.current = false;
        if (__DEV__) {
          logWarn("[Oyster] Auto submission detection failed", err);
        }
      });
    }
  };

  const handleOpenInBrowser = () => {
    void emitAppEvent("filing_opened_in_external_browser", {
      properties: {
        claim_id: claimId,
        source: "allowlist_modal",
      },
    });
    telemetryRef.current?.emit({
      eventName: "opened_in_external_browser",
      stepId: currentStep?.id ?? null,
      url: blockedUrl,
      payload: { source: "allowlist_modal" },
    });
    if (blockedUrl) {
      void Linking.openURL(blockedUrl).catch(() => {
        Alert.alert(
          "Couldn't open browser",
          "Please copy and open the link from your default browser.",
        );
      });
    }
    setShowBlockModal(false);
    setBlockedUrl(null);
  };

  const handleBackToClaims = () => {
    void emitAppEvent("filing_block_cancelled", {
      properties: {
        claim_id: claimId,
      },
    });
    setShowBlockModal(false);
    setBlockedUrl(null);
    navigation.goBack();
  };

  const handleRetryFromErrorPanel = () => {
    const didRetry = runManualRetry("error_panel_retry");
    if (!didRetry) {
      Alert.alert("Retry unavailable", "We couldn't determine a page to retry yet.");
    }
  };

  const handleOpenErrorUrlInBrowser = () => {
    const targetUrl = resolveRecoveryUrl();
    if (!targetUrl) {
      Alert.alert("No page available", "There isn't a valid claim page URL to open right now.");
      return;
    }
    telemetryRef.current?.emit({
      eventName: "opened_in_external_browser",
      stepId: currentStep?.id ?? null,
      url: targetUrl,
      payload: {
        source: "error_panel",
      },
    });
    void Linking.openURL(targetUrl).catch(() => {
      Alert.alert("Couldn't open browser", "Please open this page from your default browser.");
    });
  };

  const handleOpenCloudflareInBrowser = () => {
    telemetryRef.current?.emit({
      eventName: "opened_in_external_browser",
      stepId: currentStep?.id ?? null,
      url: webViewUrl,
      payload: { source: "cloudflare_modal" },
    });
    if (webViewUrl) {
      void Linking.openURL(webViewUrl).catch(() => {
        Alert.alert("Couldn't open browser", "Please open this page from your default browser.");
      });
    }
    setShowCloudflareModal(false);
  };

  const handleDismissCloudflareModal = () => {
    setShowCloudflareModal(false);
    setCloudflareLoopCount(0);
  };

  const scheduleSnapshotCapture = useCallback((reason: string) => {
    if (snapshotCountRef.current >= MAX_SNAPSHOTS_PER_SESSION) return;
    if (Date.now() - lastSnapshotInjectAtRef.current < 500) return;

    const injectSnapshot = () => {
      if (snapshotCountRef.current >= MAX_SNAPSHOTS_PER_SESSION) return;
      try {
        lastSnapshotInjectAtRef.current = Date.now();
        webViewRef.current?.injectJavaScript(generateAdapterSnapshotScript());
      } catch (err) {
        if (__DEV__) {
          logWarn("[adapter-snapshot] inject failed", reason, err);
        }
      }
    };

    if (snapshotTimeoutRef.current) clearTimeout(snapshotTimeoutRef.current);
    snapshotTimeoutRef.current = setTimeout(() => {
      snapshotTimeoutRef.current = null;
      injectSnapshot();
    }, SNAPSHOT_CAPTURE_DELAY_MS);

    if (snapshotFollowupTimeoutRef.current) clearTimeout(snapshotFollowupTimeoutRef.current);
    snapshotFollowupTimeoutRef.current = setTimeout(() => {
      snapshotFollowupTimeoutRef.current = null;
      injectSnapshot();
    }, SNAPSHOT_CAPTURE_FOLLOWUP_DELAY_MS);
  }, []);

  const scheduleProfilePersist = useCallback(() => {
    if (profilePersistTimeoutRef.current) clearTimeout(profilePersistTimeoutRef.current);
    profilePersistTimeoutRef.current = setTimeout(() => {
      profilePersistTimeoutRef.current = null;
      const latestProfile = profileRef.current;
      if (!latestProfile) return;
      writeProfile(latestProfile)
        .then(() => {
          invalidateProfileDerivedScreenCaches();
        })
        .catch((err) => {
          logWarn("Failed to persist captured profile data", err);
        });
    }, 650);
  }, []);

  const scheduleLearnedNoticePersist = useCallback(() => {
    if (learnedNoticeTimeoutRef.current) clearTimeout(learnedNoticeTimeoutRef.current);
    learnedNoticeTimeoutRef.current = setTimeout(() => {
      learnedNoticeTimeoutRef.current = null;
      const fields = Array.from(learnedProfileFieldsRef.current);
      if (!fields.length) return;
      markProfileLearnedFromClaim(fields, { claimId }).catch((err) => {
        logWarn("Failed to persist learned profile notice", err);
      });
    }, 800);
  }, [claimId]);

  const runPrefill = useCallback(
    async (step: Step | null) => {
      if (!adapter) return;
      if (!profile) return;
      if (showProfilePreflight) return;
      const activeLearnedActions = shouldUseLearnedPrefillActions(claimId)
        ? learnedPrefillActions
        : [];
      const includeDefaultActions = shouldUseDefaultPrefillActions(claimId);
      const singlePass = shouldUseSinglePassPrefill(claimId);
      const prefillUrl = normalizeNavigationUrl(currentUrl || webViewUrl || "");
      if (singlePass && prefillUrl && singlePassPrefillUrlRef.current === prefillUrl) {
        return;
      }
      const runtimeStep = buildRuntimePrefillStep(
        step,
        activeLearnedActions,
        includeDefaultActions,
      );
      if (!runtimeStep.prefill_actions?.length) return;

      const secretTypes = new Set<string>();
      for (const a of runtimeStep.prefill_actions) {
        if (a.value.source === "secret") {
          const k = a.value.key || a.value.type;
          if (k) secretTypes.add(k);
        }
      }

      const secrets: Record<string, string> = {};
      for (const t of secretTypes) {
        const rawType = String(t || "").trim();
        if (!rawType) continue;
        const v = await getSecret(rawType, {
          claimId,
          allowGlobalFallback: shouldAllowGlobalSecretFallback(rawType),
        });
        if (!v) continue;
        secrets[rawType] = v;
        secrets[canonicalizeSecretType(rawType)] = v;
      }

      const script = generatePrefillScript(runtimeStep, profile, secrets, PREFILL_DEBUG, {
        singlePass: shouldUseSinglePassPrefill(claimId),
      });
      const captureScript = generateCaptureScript(runtimeStep);
      const fullScript = script + (captureScript ? captureScript : "");

      if (!fullScript.trim()) return;

      const inject = (passIndex: number, delayMs: number) => {
        try {
          webViewRef.current?.injectJavaScript(fullScript);
          telemetryRef.current?.emit({
            eventName: "prefill_debug_event",
            stepId: runtimeStep?.id ?? null,
            url: currentUrl,
            payload: {
              debug_event: "prefill_pass_injected",
              pass_index: passIndex + 1,
              pass_delay_ms: delayMs,
              single_pass: singlePass,
            },
          });
        } catch (e) {
          logWarn("Prefill/capture inject failed", e);
        }
      };

      if (prefillTimeoutRef.current) clearTimeout(prefillTimeoutRef.current);
      if (prefillFollowupTimeoutRef.current) clearTimeout(prefillFollowupTimeoutRef.current);
      if (prefillFinalTimeoutRef.current) clearTimeout(prefillFinalTimeoutRef.current);

      const passDelays = singlePass ? [850] : [850, 1850, 3200];
      prefillTimeoutRef.current = setTimeout(() => {
        prefillTimeoutRef.current = null;
        if (singlePass && prefillUrl) {
          singlePassPrefillUrlRef.current = prefillUrl;
        }
        inject(0, passDelays[0]);
      }, passDelays[0]);

      if (!singlePass) {
        prefillFollowupTimeoutRef.current = setTimeout(() => {
          prefillFollowupTimeoutRef.current = null;
          inject(1, passDelays[1]);
        }, passDelays[1]);
        prefillFinalTimeoutRef.current = setTimeout(() => {
          prefillFinalTimeoutRef.current = null;
          inject(2, passDelays[2]);
        }, passDelays[2]);
      }
    },
    [
      adapter,
      claimId,
      currentUrl,
      learnedPrefillActions,
      profile,
      showProfilePreflight,
      webViewUrl,
    ],
  );

  useEffect(() => {
    if (profile) {
      void runPrefill(currentStep);
    }
  }, [profile, currentStep?.id, runPrefill]);

  const handleWebViewMessage = useCallback(
    (event: { nativeEvent: { data: string } }) => {
      try {
        const data = JSON.parse(event.nativeEvent.data) as Record<string, unknown>;
        if (data?.type === "CLAIMLY_PREFILL_DEBUG") {
          const debugEventName = String(data.event || "unknown");
          const debugPayload = toRecord(data.payload);
          const canonicalEvent = mapPrefillDebugEventToCanonical(debugEventName);
          const selectors = getSelectorsFromDebugPayload(debugPayload);
          const activeLearnedActions = shouldUseLearnedPrefillActions(claimId)
            ? learnedPrefillActions
            : [];
          const includeDefaultActions = shouldUseDefaultPrefillActions(claimId);
          const runtimeStep = buildRuntimePrefillStep(
            currentStep,
            activeLearnedActions,
            includeDefaultActions,
          );
          const fieldKey = deriveFieldKeyFromStep(runtimeStep, debugPayload, selectors);

          const payload: Record<string, unknown> = {
            debug_event: debugEventName,
          };
          if (typeof debugPayload.fieldKind === "string")
            payload.field_kind = debugPayload.fieldKind;
          if (typeof debugPayload.bestScore === "number")
            payload.best_score = debugPayload.bestScore;
          if (typeof debugPayload.considered === "number")
            payload.considered = debugPayload.considered;
          if (typeof debugPayload.threshold === "number")
            payload.threshold = debugPayload.threshold;
          if (typeof debugPayload.originalScore === "number")
            payload.original_score = debugPayload.originalScore;
          if (typeof debugPayload.optionsCount === "number")
            payload.options_count = debugPayload.optionsCount;
          if (selectors.length > 0) {
            payload.selector = selectors[0];
            payload.selector_count = selectors.length;
          }
          if (fieldKey) payload.field_key = fieldKey;

          telemetryRef.current?.emit({
            eventName: canonicalEvent,
            stepId: currentStep?.id ?? null,
            url: currentUrl,
            payload,
          });

          if (
            canonicalEvent === "prefill_value_applied" ||
            canonicalEvent === "prefill_fallback_applied"
          ) {
            prefillCoverageRef.current.applied += 1;
          } else if (
            canonicalEvent === "prefill_target_missing" ||
            canonicalEvent === "prefill_value_rejected"
          ) {
            prefillCoverageRef.current.missing += 1;
          } else if (canonicalEvent === "prefill_already_present") {
            prefillCoverageRef.current.already += 1;
          }

          const totalSignals =
            prefillCoverageRef.current.applied +
            prefillCoverageRef.current.missing +
            prefillCoverageRef.current.already;
          if (totalSignals > 0 && totalSignals % 12 === 0) {
            const actionable =
              prefillCoverageRef.current.applied + prefillCoverageRef.current.missing;
            const coveragePercent =
              actionable > 0
                ? Math.round((prefillCoverageRef.current.applied / actionable) * 100)
                : 100;
            telemetryRef.current?.emit({
              eventName: "prefill_debug_event",
              stepId: currentStep?.id ?? null,
              url: currentUrl,
              payload: {
                debug_event: "prefill_coverage_snapshot",
                applied_count: prefillCoverageRef.current.applied,
                missing_count: prefillCoverageRef.current.missing,
                already_present_count: prefillCoverageRef.current.already,
                coverage_percent: coveragePercent,
                mapped_profile_key_count: prefillInventoryRef.current.profileKeys.length,
              },
            });
          }

          return;
        }

        if (data?.type === "CLAIMLY_ADAPTER_SNAPSHOT") {
          const signature = String(data.signature || "").trim();
          const rawPayload = data.payload;
          if (!signature) return;
          if (snapshotCountRef.current >= MAX_SNAPSHOTS_PER_SESSION) return;
          if (snapshotSignatureSetRef.current.has(signature)) return;

          const learnedFromSnapshot = deriveSmartPrefillActionsFromSnapshotPayload(
            rawPayload,
          ) as StepPrefillAction[];
          if (learnedFromSnapshot.length > 0) {
            setLearnedPrefillActions((currentActions) => {
              const merged = mergeLearnedPrefillActions(currentActions, learnedFromSnapshot);
              if (merged.length !== currentActions.length) {
                telemetryRef.current?.emit({
                  eventName: "prefill_debug_event",
                  stepId: currentStep?.id ?? null,
                  url: currentUrl,
                  payload: {
                    debug_event: "smart_prefill_snapshot_learned",
                    learned_action_count: merged.length,
                    from_snapshot_actions: learnedFromSnapshot.length,
                  },
                });
              }
              return merged;
            });
          }

          snapshotSignatureSetRef.current.add(signature);
          snapshotCountRef.current += 1;

          const sessionId = telemetryRef.current?.sessionId || "";
          const adapterVersion = adapter?.version || "unknown";
          const stepId = currentStep?.id ?? null;
          const captureUrl = currentUrl || undefined;

          void persistAdapterSnapshot({
            sessionId,
            claimId,
            adapterVersion,
            stepId,
            signature,
            rawPayload,
            currentUrl: captureUrl,
          })
            .then((result) => {
              if (!result.saved && !result.duplicate) {
                snapshotSignatureSetRef.current.delete(signature);
                snapshotCountRef.current = Math.max(0, snapshotCountRef.current - 1);
                return;
              }
              const summary = result.snapshot?.summary;
              telemetryRef.current?.emit({
                eventName: "prefill_debug_event",
                stepId,
                url: captureUrl,
                payload: {
                  debug_event: "adapter_snapshot_captured",
                  signature,
                  duplicate: result.duplicate,
                  forms_count: summary?.forms ?? null,
                  fields_count: summary?.fields ?? null,
                  actions_count: summary?.actions ?? null,
                  session_snapshot_count: snapshotCountRef.current,
                },
              });
            })
            .catch(() => {
              snapshotSignatureSetRef.current.delete(signature);
              snapshotCountRef.current = Math.max(0, snapshotCountRef.current - 1);
            });
          return;
        }

        if (data?.type === "CLAIMLY_CAPTURE_PROFILE" && data.profileKey && data.value) {
          const rawProfileKey = String(data.profileKey || "").trim();
          const rawValue = String(data.value || "").trim();
          if (!rawProfileKey || !rawValue) return;
          const overwriteExisting = data.userInput === true;

          setProfile((currentProfile) => {
            if (!currentProfile) return currentProfile;
            const nextProfile = mergeCapturedProfileValue(currentProfile, rawProfileKey, rawValue, {
              overwriteExisting,
            });
            if (nextProfile === currentProfile) return currentProfile;
            profileRef.current = nextProfile;
            learnedProfileFieldsRef.current.add(normalizeProfileKey(rawProfileKey));
            scheduleProfilePersist();
            scheduleLearnedNoticePersist();
            telemetryRef.current?.emit({
              eventName: "prefill_debug_event",
              stepId: currentStep?.id ?? null,
              url: currentUrl,
              payload: {
                debug_event: "profile_field_captured",
                profile_key: normalizeProfileKey(rawProfileKey),
              },
            });
            return nextProfile;
          });
          return;
        }

        if (data?.type !== "CLAIMLY_CAPTURE_SECRET" || !data.secretType || !data.value) return;
        if (data.userInput !== true) return;

        const rawType = String(data.secretType).trim();
        const value = String(data.value).trim();
        if (!value) return;
        if (!isLikelySecretValue(rawType, value)) return;

        const displayHint = buildSecretDisplayHint(value);
        const mappedType = canonicalizeSecretType(rawType);
        const dedupeKey = `${claimId}:${mappedType}`;
        if (lastCapturedSecretValueRef.current[dedupeKey] === value) return;
        lastCapturedSecretValueRef.current[dedupeKey] = value;
        storeSecret(mappedType, value, displayHint, { claimId }).catch((err) => {
          logWarn("Failed to store captured secret", err);
        });
      } catch (_) {
        // Ignore non-JSON or other messages
      }
    },
    [
      adapter,
      claimId,
      currentStep,
      currentUrl,
      learnedPrefillActions,
      scheduleLearnedNoticePersist,
      scheduleProfilePersist,
    ],
  );

  const handleLoadEnd = useCallback(() => {
    markTransientRetryRecovered(currentUrl);
    if (error) {
      setError(null);
    }
    if (lastErrorUrl) {
      setLastErrorUrl(null);
    }
    void runPrefill(currentStep);
    scheduleSnapshotCapture("load_end");
  }, [currentStep, currentUrl, error, lastErrorUrl, runPrefill, scheduleSnapshotCapture]);

  const handleLoadStart = useCallback(() => {
    if (shouldUseSinglePassPrefill(claimId)) {
      singlePassPrefillUrlRef.current = "";
    }
  }, [claimId]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading claim form...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (filingBlockedOnWeb) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Web filing unavailable</Text>
          <Text style={styles.errorText}>
            This official claim form does not reliably stay embedded inside the browser app yet, so
            Oyster hides it on web for now.
          </Text>
          <Pressable onPress={() => navigation.goBack()} style={styles.errorButton}>
            <Text style={styles.errorButtonText}>Back to claims</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Error</Text>
          <Text style={styles.errorText}>{error}</Text>
          <View style={styles.errorActions}>
            <Pressable onPress={handleRetryFromErrorPanel} style={styles.errorButton}>
              <Text style={styles.errorButtonText}>Retry</Text>
            </Pressable>
            <Pressable onPress={handleOpenErrorUrlInBrowser} style={styles.errorButtonSecondary}>
              <Text style={styles.errorButtonSecondaryText}>Open in browser</Text>
            </Pressable>
            <Pressable onPress={() => navigation.goBack()} style={styles.errorButtonGhost}>
              <Text style={styles.errorButtonGhostText}>Back to claims</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (!adapter || !webViewUrl) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Error</Text>
          <Text style={styles.errorText}>Failed to load adapter</Text>
          <Pressable onPress={() => navigation.goBack()} style={styles.errorButton}>
            <Text style={styles.errorButtonText}>Back to claims</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <AppScreenHeader
        title={claim?.brand ?? adapter.claim_id}
        showBack
        onBackPress={handleBack}
        horizontalPad={18}
        rightSlot={<View />}
      />

      {/* WebView — ClaimWebView.web uses iframe; same runner + prefill as native */}
      <View style={styles.runnerBody}>
        <WebView
          key={`claim-webview-${webViewReloadToken}`}
          ref={webViewRef}
          source={{
            uri: webDisplayUri ?? "",
            headers: {
              Accept:
                "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
              "Accept-Language": "en-US,en;q=0.9",
            },
          }}
          style={styles.webview}
          startInLoadingState={true}
          renderLoading={() => (
            <View style={styles.webviewLoading}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          )}
          originWhitelist={["https://*", "about:blank"]}
          userAgent="Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
          applicationNameForUserAgent=""
          sharedCookiesEnabled={true}
          thirdPartyCookiesEnabled={true}
          domStorageEnabled={true}
          javaScriptEnabled={true}
          injectedJavaScriptBeforeContentLoaded={IN_APP_WINDOW_BRIDGE_SCRIPT}
          javaScriptCanOpenWindowsAutomatically={false}
          setSupportMultipleWindows={false}
          cacheEnabled={false}
          incognito={false}
          onLoadEnd={handleLoadEnd}
          onLoadStart={handleLoadStart}
          onMessage={handleWebViewMessage}
          onShouldStartLoadWithRequest={handleNavigationRequest}
          onNavigationStateChange={handleNavigationStateChange}
          onError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            const errorUrl = String(nativeEvent.url || currentUrl || webViewUrl || "").trim();
            const description = String(nativeEvent.description || "").trim();
            const code = typeof nativeEvent.code === "number" ? nativeEvent.code : null;
            const host = getHostname(errorUrl) || null;
            const retryCount = getRetryAttempt(errorUrl);
            let fallbackOutcome: "not_attempted" | "landing_url" | "not_available" =
              "not_attempted";
            const failingStartUrl = nativeEvent.url && webViewUrl && nativeEvent.url === webViewUrl;

            if (
              failingStartUrl &&
              (description.includes("403") ||
                description.includes("404") ||
                description.includes("ERR_HTTP_RESPONSE_CODE_FAILURE"))
            ) {
              if (
                fallbackToNextUrl(description, {
                  source: "on_error",
                  url: errorUrl,
                  host,
                  code,
                  retryCount,
                })
              ) {
                return;
              }
              fallbackOutcome = "not_available";
            }

            const descLower = description.toLowerCase();
            const transientNetworkError =
              descLower.includes("net::err") ||
              descLower.includes("timeout") ||
              (descLower.includes("network") && descLower.includes("error")) ||
              code === -2 ||
              code === -5 ||
              code === -6 ||
              code === -8;
            const retryScheduled = transientNetworkError
              ? scheduleTransientRetry({
                  url: errorUrl,
                  source: "on_error",
                  description,
                  code,
                })
              : false;

            if (!retryScheduled && transientNetworkError && failingStartUrl) {
              const exhaustedRetryCount = getRetryAttempt(errorUrl);
              if (
                fallbackToNextUrl(`retry_exhausted:${description || "network_error"}`, {
                  source: "on_error",
                  url: errorUrl,
                  host,
                  code,
                  retryCount: exhaustedRetryCount,
                })
              ) {
                return;
              }
              fallbackOutcome = "not_available";
            }

            telemetryRef.current?.emit({
              eventName: "run_error",
              stepId: currentStep?.id ?? null,
              url: errorUrl || currentUrl,
              payload: {
                source: "on_error",
                host,
                description: description || null,
                code,
                retry_count: retryCount,
                fallback_outcome: fallbackOutcome,
                retry_scheduled: retryScheduled,
              },
            });

            if (retryScheduled) return;
            if (description.includes("403") || description.toLowerCase().includes("challenge")) {
              logWarn("WebView load issue (often Cloudflare)", description);
              return;
            }
            if (description) {
              logError("WebView error", nativeEvent);
              setLastErrorUrl(errorUrl || null);
              setError(`Failed to load page: ${description}`);
            }
          }}
          onHttpError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            const errorUrl = String(nativeEvent.url || currentUrl || webViewUrl || "").trim();
            const host = getHostname(errorUrl) || null;
            const statusCode = Number(nativeEvent.statusCode || 0);
            const retryCount = getRetryAttempt(errorUrl);
            let fallbackOutcome: "not_attempted" | "landing_url" | "not_available" =
              "not_attempted";
            const failingStartUrl = nativeEvent.url && webViewUrl && nativeEvent.url === webViewUrl;

            if (failingStartUrl && (statusCode === 403 || statusCode === 404)) {
              if (
                fallbackToNextUrl(String(statusCode), {
                  source: "on_http_error",
                  url: errorUrl,
                  host,
                  statusCode,
                  retryCount,
                })
              ) {
                return;
              }
              fallbackOutcome = "not_available";
            }

            const retryableHttpError = statusCode >= 500 || RETRYABLE_HTTP_STATUS.has(statusCode);
            const retryScheduled = retryableHttpError
              ? scheduleTransientRetry({
                  url: errorUrl,
                  source: "on_http_error",
                  statusCode,
                  description: `HTTP ${statusCode}`,
                })
              : false;

            if (!retryScheduled && retryableHttpError && failingStartUrl) {
              const exhaustedRetryCount = getRetryAttempt(errorUrl);
              if (
                fallbackToNextUrl(`retry_exhausted_http:${statusCode}`, {
                  source: "on_http_error",
                  url: errorUrl,
                  host,
                  statusCode,
                  retryCount: exhaustedRetryCount,
                })
              ) {
                return;
              }
              fallbackOutcome = "not_available";
            }

            telemetryRef.current?.emit({
              eventName: "run_error",
              stepId: currentStep?.id ?? null,
              url: errorUrl || currentUrl,
              payload: {
                source: "on_http_error",
                host,
                status_code: statusCode,
                retry_count: retryCount,
                fallback_outcome: fallbackOutcome,
                retry_scheduled: retryScheduled,
              },
            });

            if (retryScheduled) return;

            // Never show error UI for 403 (Cloudflare) or 4xx - user can often proceed in WebView
            if (statusCode >= 500 || statusCode === 408 || statusCode === 429) {
              logError("WebView HTTP error", statusCode);
              setLastErrorUrl(errorUrl || null);
              setError(`Server error: ${statusCode}. You can retry or open in browser.`);
            } else {
              // 403, 404, etc. - log only, no error screen
              logWarn("WebView HTTP continuing", { statusCode });
            }
          }}
        />
      </View>

      {/* Allowlist Block Modal */}
      <AllowlistBlockModal
        visible={showBlockModal}
        blockedUrl={blockedUrl || ""}
        onOpenBrowser={handleOpenInBrowser}
        onBackToQueue={handleBackToClaims}
      />

      {/* Cloudflare Loop Modal */}
      {showCloudflareModal && (
        <View style={styles.cloudflareModalOverlay}>
          <View style={styles.cloudflareModal}>
            <Text style={styles.cloudflareModalTitle}>Cloudflare Challenge</Text>
            <Text style={styles.cloudflareModalMessage}>
              The security check keeps reloading. Try opening this page in your browser instead.
            </Text>
            <View style={styles.cloudflareModalButtons}>
              <Pressable
                onPress={handleOpenCloudflareInBrowser}
                style={styles.cloudflareModalPrimaryButton}
              >
                <Text style={styles.cloudflareModalPrimaryText}>Open in browser</Text>
              </Pressable>
              <Pressable
                onPress={handleDismissCloudflareModal}
                style={styles.cloudflareModalSecondaryButton}
              >
                <Text style={styles.cloudflareModalSecondaryText}>Keep trying</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      <ProfilePreflightModal
        visible={showProfilePreflight}
        missingFields={profilePreflightFields}
        onCancel={handleProfilePreflightCancel}
        onOpenProfile={handleProfilePreflightOpenProfile}
      />

      <SecretsGateModal
        visible={showSecretsGate}
        claim={claim}
        adapter={adapter}
        missingRequiredSecrets={missingRequiredSecrets}
        gmailConnected={gmailConnected}
        onComplete={(options) => void handleSecretsGateComplete(options)}
        onCancel={handleSecretsGateCancel}
        onHaveNoticeId={handleHaveNoticeId}
        onOpenUpdates={gmailConnected ? handleOpenProfileFromGate : undefined}
        onConnectGmail={
          !gmailConnected && ENABLE_GMAIL_OAUTH ? handleConnectGmailFromGate : undefined
        }
        onCheckPdfFallback={() => void handleCheckPdfFallback()}
        onOpenPdfInApp={(url) => {
          void openPdfInApp(url);
        }}
        pdfFallbackLoading={pdfFallbackLoading}
        pdfFallbackUrls={pdfFallbackUrls}
        pdfFallbackMessage={pdfFallbackMessage}
        pdfPrefillPreviews={pdfPrefillPreviews}
        onGeneratePrefilledPdf={(url) => void handleGeneratePrefilledPdf(url)}
        pdfGeneratingUrl={pdfGeneratingUrl}
      />

      {ENABLE_GMAIL_OAUTH ? (
        <ConnectGmailModal
          visible={showConnectGmail && !gmailConnected}
          onClose={() => setShowConnectGmail(false)}
          onSuccess={() => {
            void refetchGmailConnection({ force: true });
          }}
          variant="notification"
        />
      ) : null}

      {/* Step Instruction Overlay */}
      <WebViewOverlay
        step={currentStep}
        isCaptchaPage={isCaptchaPage}
        onSubmit={handleSubmit}
        onExit={handleBack}
      />
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg, minHeight: 0 },
  loadingContainer: {
    flex: 1,
    justifyContent: "center" as const,
    alignItems: "center" as const,
    padding: 20,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: colors.textMuted,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center" as const,
    alignItems: "center" as const,
    padding: 20,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: "900" as const,
    color: colors.danger,
    marginBottom: 8,
  },
  errorText: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: "center" as const,
    marginBottom: 20,
  },
  errorActions: {
    width: "100%" as const,
    maxWidth: 320,
    gap: 10,
  },
  errorButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: "center" as const,
  },
  errorButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700" as const,
  },
  errorButtonSecondary: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: "center" as const,
  },
  errorButtonSecondaryText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: "700" as const,
  },
  errorButtonGhost: {
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
    alignItems: "center" as const,
  },
  errorButtonGhostText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "600" as const,
  },
  webview: {
    flex: 1,
  },
  runnerBody: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
  },
  webviewLoading: {
    position: "absolute" as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center" as const,
    alignItems: "center" as const,
    backgroundColor: colors.bg,
  },
  cloudflareModalOverlay: {
    position: "absolute" as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center" as const,
    alignItems: "center" as const,
    padding: 20,
    zIndex: 1000,
  },
  cloudflareModal: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    width: "100%" as const,
    maxWidth: 400,
  },
  cloudflareModalTitle: {
    fontSize: 20,
    fontWeight: "900" as const,
    color: colors.primary,
    marginBottom: 12,
    textAlign: "center" as const,
  },
  cloudflareModalMessage: {
    fontSize: 14,
    color: colors.textMuted,
    lineHeight: 20,
    marginBottom: 20,
    textAlign: "center" as const,
  },
  cloudflareModalButtons: {
    gap: 10,
  },
  cloudflareModalPrimaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  cloudflareModalPrimaryText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "900" as const,
  },
  cloudflareModalSecondaryButton: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  cloudflareModalSecondaryText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: "700" as const,
  },
};
