import type { Adapter, PrefillAction, PrefillTarget } from "../adapters/types";
import type { ProfileData } from "../../storage/profile";
import { applyTransforms } from "../transforms";
import { resolveProfileValue } from "../webview/profile-mapper";

function getTargets(action: PrefillAction): PrefillTarget[] {
  if (Array.isArray(action.targets) && action.targets.length > 0) {
    return action.targets;
  }
  if (action.target && (action.target.byName || action.target.byId || action.target.bySelector)) {
    return [action.target];
  }
  return [];
}

function actionMatchesInitialUrl(action: PrefillAction, initialUrl: string): boolean {
  if (!action.when?.url_contains?.length) return true;
  const lower = initialUrl.toLowerCase();
  return action.when.url_contains.some((frag) => lower.includes(String(frag || "").toLowerCase()));
}

function collectPrefillActions(adapter: Adapter | null, initialUrl: string): PrefillAction[] {
  if (!adapter?.steps?.length) return [];
  const out: PrefillAction[] = [];
  for (const step of adapter.steps) {
    if (!Array.isArray(step.prefill_actions)) continue;
    for (const action of step.prefill_actions) {
      if (!actionMatchesInitialUrl(action, initialUrl)) continue;
      out.push(action);
    }
  }
  return out;
}

function resolveActionValue(action: PrefillAction, profile: ProfileData, secrets: Record<string, string>): string {
  let value = "";
  if (action.value.source === "profile") {
    value = resolveProfileValue(action.value.key || "", profile);
  } else if (action.value.source === "secret") {
    const secretKey = action.value.key || action.value.type || "";
    value = secrets[secretKey] || "";
  } else if (action.value.source === "constant") {
    value = action.value.value || "";
  }
  if (action.value.transform && action.value.transform.length > 0) {
    value = applyTransforms(value, action.value.transform);
  }
  return value.trim();
}

/** Lowercase keys already present on the URL (searchParams can repeat keys; we only check first occurrence per name). */
function existingKeysLower(url: URL): Set<string> {
  const out = new Set<string>();
  for (const k of url.searchParams.keys()) {
    out.add(k.toLowerCase());
  }
  return out;
}

/**
 * Set the first of `candidateKeys` that is not already present (case-insensitive) on the URL.
 */
function appendIfMissing(url: URL, candidateKeys: string[], value: string): void {
  const v = value.trim();
  if (!v) return;
  const used = existingKeysLower(url);
  for (const key of candidateKeys) {
    const k = String(key || "").trim();
    if (!k) continue;
    if (used.has(k.toLowerCase())) continue;
    url.searchParams.set(k, v);
    used.add(k.toLowerCase());
    return;
  }
}

function appendGenericProfileQueryParams(url: URL, profile: ProfileData, secrets: Record<string, string>): void {
  const first = profile.firstName.trim();
  const last = profile.lastName.trim();
  const street = profile.street.trim();
  const city = profile.city.trim();
  const region = resolveProfileValue("address.region", profile).trim();
  const postal = resolveProfileValue("address.postal_code", profile).trim();
  const country = resolveProfileValue("address.country", profile).trim();
  const email = profile.email.trim();
  const phone = profile.phone.trim();

  appendIfMissing(url, ["FirstName", "first_name", "fname", "given_name", "GivenName"], first);
  appendIfMissing(url, ["LastName", "last_name", "lname", "family_name", "FamilyName"], last);
  appendIfMissing(url, ["Address", "address", "Address1", "address1", "Street", "street", "Addr1"], street);
  appendIfMissing(url, ["City", "city"], city);
  appendIfMissing(url, ["State", "state", "Province", "province", "Region", "region", "St"], region);
  appendIfMissing(url, ["Zip", "zip", "ZipCode", "postal", "PostalCode", "postal_code"], postal);
  appendIfMissing(url, ["Country", "country", "CountryCode"], country);
  appendIfMissing(url, ["Email", "email", "EmailAddress"], email);
  appendIfMissing(url, ["Phone", "phone", "PhoneNumber", "Mobile", "tel"], phone);

  const claimId = (secrets.claim_id || "").trim();
  if (claimId) {
    appendIfMissing(url, ["ClaimId", "claim_id", "ClaimNumber", "claimNumber", "NoticeId", "notice_id"], claimId);
  }
  const pin = (secrets.pin || "").trim();
  if (pin) {
    appendIfMissing(url, ["PIN", "pin", "Passcode", "passcode"], pin);
  }
}

function appendAdapterByNameParams(
  url: URL,
  actions: PrefillAction[],
  profile: ProfileData,
  secrets: Record<string, string>,
): void {
  for (const action of actions) {
    const value = resolveActionValue(action, profile, secrets);
    if (!value) continue;
    const targets = getTargets(action);
    for (const t of targets) {
      if (t.byName) {
        appendIfMissing(url, [t.byName], value);
        break;
      }
    }
  }
}

export type AppendQueryPrefillOptions = {
  adapter: Adapter | null;
  profile: ProfileData;
  /** Plaintext secrets keyed by type (e.g. claim_id, pin). */
  secrets: Record<string, string>;
};

/**
 * Web iframe cannot run injected JS on cross-origin claim pages. Best-effort: merge profile (and adapter
 * `byName` targets) into the claim URL as query parameters without removing existing params (e.g. ksacms
 * `form-version`). Unknown params are usually ignored by servers.
 */
export function appendQueryPrefillToClaimUrl(baseUrl: string, options: AppendQueryPrefillOptions): string {
  const raw = String(baseUrl || "").trim();
  if (!raw) return raw;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return raw;
  }

  const { adapter, profile, secrets } = options;
  const actions = collectPrefillActions(adapter, raw);
  appendAdapterByNameParams(url, actions, profile, secrets);
  appendGenericProfileQueryParams(url, profile, secrets);

  return url.toString();
}
