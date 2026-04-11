import type { UserWatchItem } from "../types";

export function getDomainLogoUri(domain: string | null | undefined): string | null {
  const normalized = String(domain ?? "").trim().toLowerCase();
  if (!normalized) return null;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(normalized)}&sz=128`;
}

export function normalizeWatchName(name: string | null | undefined): string {
  const raw = String(name ?? "").trim();
  if (!raw) return "Unknown breach";

  const withoutDateSuffix = raw.replace(/(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)?\d{4}$/i, "");
  const withSpaces = withoutDateSuffix
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Za-z])(\d{2,})$/g, "$1")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!withSpaces) return raw;

  return withSpaces
    .split(" ")
    .filter(Boolean)
    .map((part) => {
      if (part.length <= 3 && part === part.toUpperCase()) return part;
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(" ");
}

export function formatWatchDiscoveryDate(item: UserWatchItem): string | null {
  const raw = String(item.breach_date ?? item.first_seen_at ?? "").trim();
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });
}

function isLowSignalWatchItem(item: UserWatchItem): boolean {
  const normalized = normalizeWatchName(item.breach_name).toLowerCase();
  return (
    normalized.includes("stealer log") ||
    normalized.includes("stealer logs") ||
    normalized.includes("combolist") ||
    normalized.includes("combo list") ||
    normalized.includes("telegram") ||
    normalized.includes("alien") ||
    normalized.includes("txtbase") ||
    normalized.includes("logs")
  );
}

/** Leak / combo / spam sources that should never appear in Watched claims. */
function isExcludedWatchRegistryItem(item: UserWatchItem): boolean {
  const name = normalizeWatchName(item.breach_name);
  const domain = String(item.breach_domain ?? "").trim().toLowerCase();
  const watchKey = String(item.watch_key ?? "").trim().toLowerCase();
  const entityKey = String(item.entity_key ?? "").trim().toLowerCase();
  const haystack = `${name} ${domain} ${watchKey} ${entityKey}`;

  const namePatterns = [
    /\bexploit\.?\s*in\b/i,
    /\bonline\s*spam\b/i,
    /\bonlinespam\b/i,
    /\bspam\s*bot\b/i,
    /\bspambot\b/i,
    /\bcollection\s*#?\s*1\b/i,
    /\bcollection1\b/i,
    /\binvite\s*\(?\s*collection\s*\)/i,
    /\bother\s+related\b/i,
    /\botherrelated\b/i,
  ];
  if (namePatterns.some((p) => p.test(haystack))) return true;

  const domainPatterns = [/exploit\.in$/i];
  if (domain && domainPatterns.some((p) => p.test(domain))) return true;

  return false;
}

export function curateWatchItems(items: UserWatchItem[]): UserWatchItem[] {
  const byName = new Map<string, UserWatchItem>();
  for (const item of items) {
    if (item.status !== "watching" && item.status !== "researching") continue;
    if (isLowSignalWatchItem(item) || isExcludedWatchRegistryItem(item)) continue;
    const key = normalizeWatchName(item.breach_name).toLowerCase();
    if (!key) continue;
    if (!byName.has(key)) {
      byName.set(key, item);
    }
  }
  return Array.from(byName.values());
}
