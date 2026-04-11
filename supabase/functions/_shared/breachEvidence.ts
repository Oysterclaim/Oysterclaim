export type BreachEvidenceProvider = "hibp" | "databreach";

export type SharedBreachEvidence = {
  provider: BreachEvidenceProvider;
  rawName: string;
  displayName: string;
  normalizedName: string;
  comparableName: string;
  domain: string | null;
  breachDate: string | null;
  pwnCount: number | null;
  dataClasses: string[];
  isVerified: boolean;
  isSensitive: boolean;
  isFabricated: boolean;
  isRetired: boolean;
  providers: BreachEvidenceProvider[];
};

const JUNK_NAME_PATTERNS = [
  /\balien(\s|[-_])?(txt|stealer|logs?)\b/i,
  /\bstealer(\s|[-_])?log(s)?\b/i,
  /\bexploit\.?in\b/i,
  /\btelegram\b/i,
  /\bcombo(\s|[-_])?list(s)?\b/i,
  /\btxtbase\b/i,
  /\blogs?\b/i,
  /\bdump(s|ed)?\b/i,
  /\bcredential(s)?\b/i,
];

const JUNK_DOMAIN_PATTERNS = [
  /exploit\.in$/i,
  /telegram\./i,
];

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function normalizeEvidenceDomain(input: string | null | undefined): string | null {
  if (!input) return null;
  const next = String(input).trim().toLowerCase().replace(/\.$/, "");
  return next || null;
}

function insertWordBreaks(value: string): string {
  return value
    .replace(/([a-z])([A-Z0-9])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2");
}

export function normalizeEvidenceDisplayName(input: string | null | undefined): string {
  const raw = String(input ?? "").trim();
  if (!raw) return "";
  const withBreaks = insertWordBreaks(raw)
    .replace(/[_-]+/g, " ")
    .replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)\s*\d{4}\b/gi, "")
    .replace(/\b(19|20)\d{2}\b/g, "")
    .replace(/\b(v\d+|final|updated?)\b/gi, "");
  return normalizeWhitespace(withBreaks);
}

export function normalizeEvidenceName(input: string | null | undefined): string {
  return normalizeEvidenceDisplayName(input).toLowerCase();
}

export function toComparableEvidenceName(input: string | null | undefined): string {
  return normalizeEvidenceDisplayName(input)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

export function isJunkBreachEvidence(args: {
  name: string | null | undefined;
  domain?: string | null | undefined;
}): boolean {
  const displayName = normalizeEvidenceDisplayName(args.name);
  const domain = normalizeEvidenceDomain(args.domain);
  if (!displayName) return true;
  if (JUNK_NAME_PATTERNS.some((pattern) => pattern.test(displayName))) return true;
  if (domain && JUNK_DOMAIN_PATTERNS.some((pattern) => pattern.test(domain))) return true;
  return false;
}

function buildMergeKey(item: SharedBreachEvidence): string {
  return item.domain ? `domain:${item.domain}` : `name:${item.comparableName}`;
}

export function mergeSharedBreachEvidence(items: SharedBreachEvidence[]): SharedBreachEvidence[] {
  const byKey = new Map<string, SharedBreachEvidence>();
  for (const item of items) {
    if (!item.displayName || !item.comparableName) continue;
    const key = buildMergeKey(item);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, item);
      continue;
    }

    const mergedProviders = Array.from(new Set([...existing.providers, ...item.providers]));
    const mergedDataClasses = Array.from(new Set([...(existing.dataClasses ?? []), ...(item.dataClasses ?? [])]));
    const stronger =
      (typeof item.pwnCount === "number" ? item.pwnCount : -1) > (typeof existing.pwnCount === "number" ? existing.pwnCount : -1)
        ? item
        : existing;

    byKey.set(key, {
      ...stronger,
      providers: mergedProviders,
      dataClasses: mergedDataClasses,
      isVerified: existing.isVerified || item.isVerified,
      isSensitive: existing.isSensitive || item.isSensitive,
      isFabricated: existing.isFabricated || item.isFabricated,
      isRetired: existing.isRetired || item.isRetired,
      breachDate: existing.breachDate || item.breachDate,
    });
  }

  return Array.from(byKey.values());
}
