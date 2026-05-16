import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

/**
 * Minimal TopClassActions (TCA) ingest:
 * - Fetches "open-lawsuit-settlements" listing pages
 * - Visits each settlement post
 * - Extracts/chooses an official claim/info URL (non-TCA) using heuristics
 * - Upserts into claim_catalog
 * - Seeds claim_entities + claim_entity_claim_links + claim_entity_aliases (domain + hibp_name)
 *
 * Usage (PowerShell):
 *   node tools/scrapers/ingest-tca.mjs --limit 30 --dry-run
 *   node tools/scrapers/ingest-tca.mjs --limit 30
 */

const SUPABASE_URL = String(process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || "").trim();
const SUPABASE_SERVICE_ROLE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

if (!SUPABASE_URL) throw new Error("Missing SUPABASE_URL (or EXPO_PUBLIC_SUPABASE_URL).");
if (!SUPABASE_SERVICE_ROLE_KEY) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY (service role key).");

const supabase = createClient(SUPABASE_URL.replace(/\/+$/, ""), SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const DEFAULT_UA = "ClaimlyTCAIngest/0.1 (+https://oysterclaim.com)";

const ADMIN_DOMAIN_HINTS = [
  "kroll.com",
  "epiqglobal.com",
  "angeiongroup.com",
  "jndla.com",
  "rustconsulting.com",
  "gilardi.com",
  "simpluris.com",
  "cptgroupcaseinfo.com",
  "veritaconnect.com",
  "settlementadministrator.com",
  "claimsadministrator.com",
  "claims",
  "settlement",
];

function argValue(name) {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return null;
  return process.argv[idx + 1] ?? null;
}

const limit = Math.max(1, Math.min(300, Number(argValue("--limit") || "40")));
const dryRun = process.argv.includes("--dry-run");

function normalizeSpaces(s) {
  return String(s || "").replace(/\s+/g, " ").trim();
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#8211;|&#8212;|&ndash;|&mdash;/gi, "-")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      try {
        return String.fromCodePoint(Number.parseInt(hex, 16));
      } catch {
        return "";
      }
    })
    .replace(/&#([0-9]+);/g, (_, num) => {
      try {
        return String.fromCodePoint(Number.parseInt(num, 10));
      } catch {
        return "";
      }
    });
}

function stripTags(value) {
  return String(value || "").replace(/<[^>]+>/g, "");
}

function slugify(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function shortHash(value) {
  // cheap stable id derivation (not cryptographic)
  let h = 2166136261;
  const s = String(value || "");
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function absoluteUrl(rawHref, baseUrl) {
  const href = String(rawHref || "").trim();
  if (!href) return "";
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return "";
  }
}

async function fetchHtml(url) {
  const res = await fetch(url, {
    method: "GET",
    redirect: "follow",
    headers: {
      "User-Agent": String(process.env.SCRAPE_USER_AGENT || DEFAULT_UA).trim(),
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    },
  });
  if (!res.ok) throw new Error(`Fetch failed (${res.status}) for ${url}`);
  return await res.text();
}

function extractLinks(html, baseUrl) {
  const out = [];
  const re = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    const href = String(match[1] || "").trim();
    if (!href) continue;
    const text = normalizeSpaces(decodeHtml(stripTags(match[2] || "")));
    const url = absoluteUrl(href, baseUrl);
    if (!url) continue;
    out.push({ url, text });
  }
  return out;
}

function extractDeadlineIso(html) {
  const text = normalizeSpaces(decodeHtml(stripTags(html))).toLowerCase();
  // common forms: "Claim Deadline: May 11, 2026" or "Deadline: 05/11/2026"
  const m1 = text.match(/\b(claim\s+)?deadline[:\s]+([a-z]{3,9}\s+\d{1,2},\s+\d{4})\b/i);
  const m2 = text.match(/\b(claim\s+)?deadline[:\s]+(\d{1,2}\/\d{1,2}\/\d{2,4})\b/i);
  const raw = (m1?.[2] || m2?.[2] || "").trim();
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  const y = parsed.getUTCFullYear();
  const mm = String(parsed.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(parsed.getUTCDate()).padStart(2, "0");
  return `${y}-${mm}-${dd}`;
}

function looksLikeTca(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    return host.endsWith("topclassactions.com");
  } catch {
    return false;
  }
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function scoreOfficialCandidate({ url, text }) {
  const host = hostOf(url);
  if (!host) return -1;
  if (looksLikeTca(url)) return -1000;
  const t = `${text} ${url}`.toLowerCase();
  let score = 0;
  if (/\b(file|submit|claim form|claim|submit a claim)\b/i.test(t)) score += 50;
  if (/\b(settlement administrator|administrator|official)\b/i.test(t)) score += 15;
  if (/\blogin\b/i.test(t)) score -= 5;
  if (/\bprivacy policy\b/i.test(t)) score -= 20;

  // trusted admin domains boost
  for (const hint of ADMIN_DOMAIN_HINTS) {
    if (host.includes(hint)) score += 35;
  }

  // prefer https
  if (url.startsWith("https://")) score += 5;
  return score;
}

function pickOfficialUrl(links) {
  const candidates = links
    .filter((l) => !looksLikeTca(l.url))
    .map((l) => ({ ...l, score: scoreOfficialCandidate(l) }))
    .filter((l) => l.score > 0);
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.url ?? null;
}

function deriveBrandFromTitle(title) {
  const raw = normalizeSpaces(title);
  if (!raw) return "Unknown";
  const seps = [" - ", ":", "|"];
  for (const sep of seps) {
    const idx = raw.indexOf(sep);
    if (idx > 0) return raw.slice(0, idx).trim().slice(0, 80);
  }
  const words = raw.split(" ").filter(Boolean);
  return words.slice(0, 3).join(" ").slice(0, 80) || raw.slice(0, 80);
}

function entityKeyFromBrand(brand) {
  const key = slugify(brand).slice(0, 80) || "entity";
  return `brand:${key}`;
}

function normalizeHibpName(value) {
  return normalizeSpaces(String(value || ""))
    .replace(/\b(inc|llc|l\.l\.c|corp|corporation|co|company|ltd|limited)\b/gi, "")
    .replace(/\b(class action|settlement|lawsuit|litigation)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function upsertClaimEntityAndAliases({ brand, officialUrl, claimId, sourceUrl }) {
  const entityKey = entityKeyFromBrand(brand);
  const displayName = brand;
  const primaryDomain = hostOf(officialUrl) || null;

  if (dryRun) {
    return { entityKey };
  }

  const entityUpsert = await supabase
    .from("claim_entities")
    .upsert(
      { entity_key: entityKey, display_name: displayName, entity_type: "brand_service", primary_domain: primaryDomain },
      { onConflict: "entity_key" },
    );
  if (entityUpsert.error) throw new Error(entityUpsert.error.message);

  const linkUpsert = await supabase
    .from("claim_entity_claim_links")
    .upsert(
      { entity_key: entityKey, claim_id: claimId, link_type: "primary", confidence_score: 0.8, source: `tca:${sourceUrl}` },
      { onConflict: "entity_key,claim_id" },
    );
  if (linkUpsert.error) throw new Error(linkUpsert.error.message);

  const domain = hostOf(officialUrl);
  const hibpName = normalizeHibpName(brand);
  const aliases = [
    domain ? { entity_key: entityKey, alias_type: "domain", alias_value: domain, quality_score: 0.8, source: `tca:${sourceUrl}`, is_active: true } : null,
    hibpName ? { entity_key: entityKey, alias_type: "hibp_name", alias_value: hibpName, quality_score: 0.65, source: `tca:${sourceUrl}`, is_active: true } : null,
    brand ? { entity_key: entityKey, alias_type: "brand", alias_value: brand.toLowerCase(), quality_score: 0.7, source: `tca:${sourceUrl}`, is_active: true } : null,
  ].filter(Boolean);

  if (aliases.length) {
    const aliasUpsert = await supabase.from("claim_entity_aliases").upsert(aliases, {
      onConflict: "entity_key,alias_type,alias_value",
    });
    if (aliasUpsert.error) throw new Error(aliasUpsert.error.message);
  }

  return { entityKey };
}

async function upsertClaimCatalogRow({ claimId, brand, title, deadlineDate, officialUrl, sourceUrl }) {
  const patch = {
    claim_id: claimId,
    country_code: "US",
    brand,
    title,
    status: "open",
    deadline_date: deadlineDate,
    amount_label: "Varies",
    proof_required: false,
    may_require_notice: false,
    official_info_url: officialUrl,
    official_claim_url: officialUrl,
    administrator: hostOf(officialUrl) || null,
    quiz_enabled: false,
  };

  if (dryRun) return patch;

  const upsert = await supabase.from("claim_catalog").upsert(patch, { onConflict: "claim_id" });
  if (upsert.error) throw new Error(upsert.error.message);
  return patch;
}

function claimIdFromOfficialUrl(title, officialUrl) {
  const titleSlug = slugify(title).slice(0, 60) || "claim";
  return `${titleSlug}-${shortHash(officialUrl)}`;
}

function parseTcaListingLinks(html, sourceUrl) {
  const out = [];
  for (const { url, text } of extractLinks(html, sourceUrl)) {
    // settle on relevant settlement posts, not category nav
    if (!/topclassactions\.com\/lawsuit-settlements\//i.test(url)) continue;
    if (!/(settlement|class action|lawsuit)/i.test(text)) continue;
    out.push({ url, title: text });
  }
  // dedupe
  const seen = new Set();
  return out.filter((row) => {
    const k = row.url;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

async function main() {
  const baseListing = "https://topclassactions.com/category/lawsuit-settlements/open-lawsuit-settlements/";
  const listingPages = [baseListing];
  // TCA has paged listings; try first 7 pages (cheap) but we’ll stop once we hit limit.
  for (let i = 2; i <= 7; i += 1) listingPages.push(`${baseListing}page/${i}/`);

  const discovered = [];
  for (const pageUrl of listingPages) {
    if (discovered.length >= limit) break;
    const html = await fetchHtml(pageUrl);
    discovered.push(...parseTcaListingLinks(html, pageUrl));
  }

  const picked = discovered.slice(0, limit);
  console.log(`[tca] discovered=${discovered.length} picked=${picked.length} dryRun=${dryRun}`);

  let ingested = 0;
  let skippedNoOfficial = 0;
  let failed = 0;

  for (const row of picked) {
    try {
      const postHtml = await fetchHtml(row.url);
      const title = normalizeSpaces(decodeHtml(stripTags(row.title))) || normalizeSpaces(decodeHtml(stripTags(extractLinks(postHtml, row.url)[0]?.text || ""))) || "Settlement";
      const brand = deriveBrandFromTitle(title);
      const deadline = extractDeadlineIso(postHtml);
      const links = extractLinks(postHtml, row.url);
      const officialUrl = pickOfficialUrl(links);

      if (!officialUrl) {
        skippedNoOfficial += 1;
        continue;
      }

      const claimId = claimIdFromOfficialUrl(title, officialUrl);
      await upsertClaimCatalogRow({ claimId, brand, title, deadlineDate: deadline, officialUrl, sourceUrl: row.url });
      await upsertClaimEntityAndAliases({ brand, officialUrl, claimId, sourceUrl: row.url });

      ingested += 1;
      if (ingested % 10 === 0) {
        console.log(`[tca] progress ingested=${ingested} skippedNoOfficial=${skippedNoOfficial} failed=${failed}`);
      }
    } catch (err) {
      failed += 1;
      console.warn("[tca] failed", row.url, err instanceof Error ? err.message : String(err));
    }
  }

  console.log(`[tca] done ingested=${ingested} skippedNoOfficial=${skippedNoOfficial} failed=${failed}`);
}

await main();

