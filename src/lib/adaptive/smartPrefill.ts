import type { PrefillAction, PrefillTarget } from "../adapters/types";
import type { StoredAdapterSnapshot } from "./adapterSnapshots";

type SnapshotFieldCandidate = {
  tag?: unknown;
  type?: unknown;
  selector?: unknown;
  name?: unknown;
  id?: unknown;
  placeholder?: unknown;
  label?: unknown;
  required?: unknown;
  visible?: unknown;
  autocomplete?: unknown;
  options?: unknown;
};

type JsonRecord = Record<string, unknown>;

const BLOCKED_FIELD_PATTERN =
  /(password|passcode|pin|claim[\s_-]*(id|number)|notice[\s_-]*(id|number)|member[\s_-]*(id|number)|ssn|social|vin|credit|card|cvv|routing|account)/i;

const PROFILE_KEY_PRIORITY: string[] = [
  "identity.first_name",
  "identity.last_name",
  "contact.email",
  "contact.phone",
  "address.street1",
  "address.city",
  "address.region",
  "address.postal_code",
  "address.country",
];

function clip(value: unknown, maxLen: number = 220): string {
  return String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function toRecord(value: unknown): JsonRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as JsonRecord;
}

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function makeTargetSignature(target: PrefillTarget): string {
  const bySelector = clip(target.bySelector, 280);
  const byName = clip(target.byName, 120);
  const byId = clip(target.byId, 120);
  return `${bySelector}|${byName}|${byId}`;
}

function safeSimpleIdentifier(value: string): boolean {
  return /^[A-Za-z0-9_:-]{1,120}$/.test(value);
}

function getFieldText(field: SnapshotFieldCandidate): string {
  const parts = [
    clip(field.name, 120),
    clip(field.id, 120),
    clip(field.label, 180),
    clip(field.placeholder, 180),
    clip(field.autocomplete, 80),
    clip(field.type, 32),
  ];
  return parts.join(" ").toLowerCase();
}

function getAutocompleteKey(field: SnapshotFieldCandidate): string {
  return normalizeKey(clip(field.autocomplete, 80));
}

function looksSensitive(field: SnapshotFieldCandidate): boolean {
  const text = getFieldText(field);
  if (BLOCKED_FIELD_PATTERN.test(text)) return true;
  const type = clip(field.type, 32).toLowerCase();
  if (type === "password" || type === "hidden" || type === "file") return true;
  return false;
}

function inferProfileKey(field: SnapshotFieldCandidate): string | null {
  if (looksSensitive(field)) return null;

  const autocomplete = getAutocompleteKey(field);
  if (autocomplete === "givenname") return "identity.first_name";
  if (autocomplete === "familyname") return "identity.last_name";
  if (autocomplete === "email") return "contact.email";
  if (autocomplete === "tel") return "contact.phone";
  if (autocomplete === "addressline1") return "address.street1";
  if (autocomplete === "addresslevel2") return "address.city";
  if (autocomplete === "addresslevel1") return "address.region";
  if (autocomplete === "postalcode") return "address.postal_code";
  if (autocomplete === "country") return "address.country";

  const text = getFieldText(field);
  const normalized = normalizeKey(text);
  const type = clip(field.type, 32).toLowerCase();

  if (/first\s*name|given\s*name|forename|\bfname\b/.test(text) || normalized.includes("firstname")) {
    return "identity.first_name";
  }
  if (/last\s*name|surname|family\s*name|\blname\b/.test(text) || normalized.includes("lastname")) {
    return "identity.last_name";
  }
  if (type === "email" || /e-?mail/.test(text) || normalized.includes("emailaddress")) {
    return "contact.email";
  }
  if (type === "tel" || /phone|mobile|cell|daytime|evening|\btel\b/.test(text)) {
    return "contact.phone";
  }
  if (/zip|postal|post\s*code/.test(text) || normalized.includes("zipcode")) {
    return "address.postal_code";
  }
  if (/country/.test(text) || normalized.includes("countrycode")) {
    return "address.country";
  }
  if (/state|province|region|\bst\b/.test(text)) {
    return "address.region";
  }
  if (/city|town/.test(text)) {
    return "address.city";
  }
  if (
    /address\s*line\s*1|street|addr1|address1|mailing\s*address/.test(text) ||
    normalized.includes("addressline1")
  ) {
    if (/address\s*line\s*2|addr2|suite|apt|apartment|unit/.test(text)) return null;
    return "address.street1";
  }

  return null;
}

function extractTargets(field: SnapshotFieldCandidate): PrefillTarget[] {
  const targets: PrefillTarget[] = [];
  const selector = clip(field.selector, 280);
  const name = clip(field.name, 120);
  const id = clip(field.id, 120);

  if (selector) {
    targets.push({ bySelector: selector });
  }
  if (name && safeSimpleIdentifier(name)) {
    targets.push({ byName: name });
  }
  if (id && safeSimpleIdentifier(id)) {
    targets.push({ byId: id });
  }

  const out: PrefillTarget[] = [];
  const seen = new Set<string>();
  for (const target of targets) {
    const sig = makeTargetSignature(target);
    if (seen.has(sig)) continue;
    seen.add(sig);
    out.push(target);
  }
  return out;
}

function mergeTargets(existing: PrefillTarget[], incoming: PrefillTarget[], maxTargets: number = 48): PrefillTarget[] {
  const out: PrefillTarget[] = [];
  const seen = new Set<string>();
  for (const target of [...existing, ...incoming]) {
    const sig = makeTargetSignature(target);
    if (!sig || seen.has(sig)) continue;
    seen.add(sig);
    out.push(target);
    if (out.length >= maxTargets) break;
  }
  return out;
}

function sortActions(actions: PrefillAction[]): PrefillAction[] {
  const rank = new Map(PROFILE_KEY_PRIORITY.map((key, index) => [key, index]));
  return [...actions].sort((a, b) => {
    const aKey = String(a.value.key || "");
    const bKey = String(b.value.key || "");
    const aRank = rank.get(aKey) ?? 999;
    const bRank = rank.get(bKey) ?? 999;
    if (aRank !== bRank) return aRank - bRank;
    return aKey.localeCompare(bKey);
  });
}

function deriveFromFieldCandidates(fields: SnapshotFieldCandidate[]): PrefillAction[] {
  const byKey = new Map<string, PrefillAction>();

  for (const field of fields) {
    const isVisible = field.visible !== false;
    if (!isVisible) continue;
    const profileKey = inferProfileKey(field);
    if (!profileKey) continue;

    const targets = extractTargets(field);
    if (!targets.length) continue;

    const existing = byKey.get(profileKey);
    if (!existing) {
      byKey.set(profileKey, {
        targets,
        value: {
          source: "profile",
          key: profileKey,
        },
      });
      continue;
    }

    const existingTargets = Array.isArray(existing.targets)
      ? existing.targets
      : existing.target
        ? [existing.target]
        : [];
    existing.targets = mergeTargets(existingTargets, targets);
    delete existing.target;
  }

  return sortActions(Array.from(byKey.values()));
}

function fieldCandidatesFromPayload(payload: unknown): SnapshotFieldCandidate[] {
  const rec = toRecord(payload);
  const rawFields = Array.isArray(rec.field_candidates) ? rec.field_candidates : [];
  const out: SnapshotFieldCandidate[] = [];
  for (const field of rawFields) {
    out.push(toRecord(field) as SnapshotFieldCandidate);
  }
  return out;
}

function hostMatches(candidateHost: string | null | undefined, preferredHost: string | null | undefined): boolean {
  const candidate = clip(candidateHost, 120).toLowerCase();
  const preferred = clip(preferredHost, 120).toLowerCase();
  if (!candidate || !preferred) return false;
  if (candidate === preferred) return true;
  return candidate.endsWith(`.${preferred}`) || preferred.endsWith(`.${candidate}`);
}

export function deriveSmartPrefillActionsFromSnapshotPayload(payload: unknown): PrefillAction[] {
  const fields = fieldCandidatesFromPayload(payload);
  return deriveFromFieldCandidates(fields);
}

export function deriveSmartPrefillActionsFromSnapshots(
  snapshots: StoredAdapterSnapshot[],
  options?: { host?: string | null; maxSnapshots?: number },
): PrefillAction[] {
  if (!Array.isArray(snapshots) || snapshots.length === 0) return [];

  const preferredHost = clip(options?.host ?? "", 120).toLowerCase();
  const maxSnapshots = Math.max(1, Math.min(120, Number(options?.maxSnapshots ?? 40)));

  const sorted = [...snapshots].sort((a, b) => {
    const aTime = Date.parse(String(a.created_at || ""));
    const bTime = Date.parse(String(b.created_at || ""));
    return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
  });

  const preferred = preferredHost
    ? sorted.filter((snapshot) => hostMatches(snapshot.host, preferredHost))
    : sorted;
  const source = preferred.length > 0 ? preferred : sorted;
  const selected = source.slice(0, maxSnapshots);

  const fields: SnapshotFieldCandidate[] = [];
  for (const snapshot of selected) {
    if (!snapshot?.payload) continue;
    fields.push(...fieldCandidatesFromPayload(snapshot.payload));
  }

  return deriveFromFieldCandidates(fields);
}
