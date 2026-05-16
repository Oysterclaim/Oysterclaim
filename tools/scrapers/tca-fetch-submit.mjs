import "dotenv/config";

/**
 * Fetch + parse TopClassActions locally (avoids 403 from datacenter IPs),
 * then submit compact candidates to Supabase Edge Function `tca-ingest`.
 *
 * Usage:
 *   node tools/scrapers/tca-fetch-submit.mjs --limit 20 --dry-run
 *   node tools/scrapers/tca-fetch-submit.mjs --limit 40
 */

const SUPABASE_URL = String(process.env.EXPO_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").trim();
const SUPABASE_ANON_KEY = String(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || "").trim();
const TCA_INGEST_SECRET = String(process.env.TCA_INGEST_SECRET || "").trim();

if (!SUPABASE_URL) throw new Error("Missing EXPO_PUBLIC_SUPABASE_URL.");
if (!SUPABASE_ANON_KEY) throw new Error("Missing EXPO_PUBLIC_SUPABASE_ANON_KEY.");
if (!TCA_INGEST_SECRET) throw new Error("Missing TCA_INGEST_SECRET in .env.");

const DEFAULT_UA = "ClaimlyTCAFetchSubmit/0.1 (+https://oysterclaim.com)";

function argValue(name) {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return null;
  return process.argv[idx + 1] ?? null;
}

const limit = Math.max(1, Math.min(300, Number(argValue("--limit") || "40")));
const dryRun = process.argv.includes("--dry-run");
const maxPages = Math.max(1, Math.min(10, Number(argValue("--max-pages") || "7")));

function normalizeSpaces(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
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

function absoluteUrl(rawHref, baseUrl) {
  const href = String(rawHref || "").trim();
  if (!href) return "";
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return "";
  }
}

function looksLikeTca(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    return host.endsWith("topclassactions.com");
  } catch {
    return false;
  }
}

const DISALLOWED_OFFICIAL_HOST_SUBSTRINGS = [
  // TCA-owned/controlled domains (not official settlement/admin sites)
  "topclassactions.com",
  "top-class-actions.",
  "rippling-ats.com",
  // social/share junk
  "addtoany.com",
  "tiktok.com",
  "facebook.com",
  "twitter.com",
  "x.com",
  "linkedin.com",
];

function isDisallowedOfficialUrl(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    return DISALLOWED_OFFICIAL_HOST_SUBSTRINGS.some((s) => host.includes(s));
  } catch {
    return true;
  }
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

async function fetchHtml(url, { retries = 2 } = {}) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetch(url, {
        method: "GET",
        redirect: "follow",
        headers: {
          "User-Agent": String(process.env.SCRAPE_USER_AGENT || DEFAULT_UA).trim(),
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Fetch failed (${res.status}) for ${url}`);
      return await res.text();
    } catch (err) {
      lastErr = err;
      // small backoff
      if (attempt < retries) await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

async function fetchAjaxListingPage({ page }) {
  const adminUrl = "https://topclassactions.com/wp-admin/admin-ajax.php";
  const body = new URLSearchParams();
  body.set("action", "cb14-search-and-filter");
  body.set("search", "");
  body.set("category_1", "");
  body.set("category_2", "");
  body.set("category_3", "");
  body.set("current_cat", "18"); // Open Class Action Settlements
  body.set("current_tag", "");
  body.set("post_type", "post");
  body.set("author_id", "");
  body.set("page", String(page));
  body.set("searchFilterText", "");
  body.set("searchActionType", "category");
  body.set("post_ids", "");
  body.set("cached_search", "");
  body.set("cached_search_action_type", "");
  body.set("search_type", "");

  const res = await fetch(adminUrl, {
    method: "POST",
    redirect: "follow",
    headers: {
      "User-Agent": String(process.env.SCRAPE_USER_AGENT || DEFAULT_UA).trim(),
      Accept: "text/html,*/*;q=0.8",
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
    },
    body,
  });

  if (!res.ok) throw new Error(`Listing ajax failed (${res.status}) for page=${page}`);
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
  "forms.ksacms.com",
  "azurewebsites.net",
];

function scoreOfficialCandidate({ url, text }) {
  const host = hostOf(url);
  if (!host) return -1;
  if (looksLikeTca(url)) return -1000;
  if (isDisallowedOfficialUrl(url)) return -1000;
  const t = `${text} ${url}`.toLowerCase();
  let score = 0;
  if (/\b(file|submit|claim form|claim|submit a claim)\b/i.test(t)) score += 50;
  if (/\b(settlement administrator|administrator|official)\b/i.test(t)) score += 15;
  if (/\bprivacy policy\b/i.test(t)) score -= 20;
  if (url.startsWith("https://")) score += 5;
  for (const hint of ADMIN_DOMAIN_HINTS) {
    if (host.includes(hint)) score += 35;
  }
  return score;
}

function pickOfficialUrl(links) {
  const candidates = links
    .filter((l) => !looksLikeTca(l.url))
    .filter((l) => !isDisallowedOfficialUrl(l.url))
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

const NON_SETTLEMENT_TITLE_HINTS = [
  "investigation",
  "lawsuit investigation",
  "legal news",
  "seeks dismissal",
  "motion to dismiss",
  "appeal",
  "class action complaint",
  "complaint alleges",
];

function isLikelySettlementPost(title, html) {
  const t = normalizeSpaces(String(title || "")).toLowerCase();
  if (!t) return false;
  if (NON_SETTLEMENT_TITLE_HINTS.some((h) => t.includes(h))) return false;

  // Keep local candidate list aligned with server-side guard: require a settlement-y title.
  const titleLooksLikeSettlement = t.includes("settlement") || (t.includes("class action") && /\$\d/.test(t));
  if (!titleLooksLikeSettlement) return false;

  const body = normalizeSpaces(decodeHtml(stripTags(String(html || "")))).toLowerCase();
  // require at least one settlement-style signal
  const hasSettlementSignal =
    t.includes("settlement") ||
    body.includes("class action settlement") ||
    body.includes("settlement fund") ||
    body.includes("claim deadline") ||
    body.includes("submit a claim") ||
    body.includes("submit claim") ||
    body.includes("file a claim");

  if (!hasSettlementSignal) return false;

  // if it looks like an investigation article, reject even if it mentions "claim"
  if (t.includes("investigation")) return false;
  return true;
}

function parseTcaListingLinks(html, baseUrl) {
  const out = [];
  for (const link of extractLinks(html, baseUrl)) {
    if (!/topclassactions\.com\/lawsuit-settlements\//i.test(link.url)) continue;
    if (!/(settlement|class action|lawsuit)/i.test(link.text)) continue;
    out.push({ url: link.url, title: link.text });
  }
  const seen = new Set();
  return out.filter((row) => {
    const k = row.url;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

async function callTcaIngest(candidates) {
  const base = SUPABASE_URL.replace(/\/+$/, "");
  const url = `${base}/functions/v1/tca-ingest`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      "x-sync-secret": TCA_INGEST_SECRET,
    },
    body: JSON.stringify({ dryRun, candidates }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`tca-ingest HTTP ${res.status}: ${text}`);
  return text;
}

async function main() {
  const baseListing = "https://topclassactions.com/category/lawsuit-settlements/open-lawsuit-settlements/";

  const discovered = [];
  for (let page = 1; page <= maxPages; page += 1) {
    if (discovered.length >= limit) break;
    const html = await fetchAjaxListingPage({ page });
    const rows = parseTcaListingLinks(html, baseListing);
    if (!rows.length) break;
    discovered.push(...rows);
  }

  const picked = discovered.slice(0, limit);
  console.log(`[tca] picked=${picked.length} dryRun=${dryRun} maxPages=${maxPages}`);

  const candidates = [];
  let skippedNoOfficial = 0;
  let skippedNonSettlement = 0;

  for (const row of picked) {
    try {
      const postHtml = await fetchHtml(row.url);
      if (!postHtml) continue;
      const title = normalizeSpaces(decodeHtml(stripTags(row.title))) || "Settlement";
      if (!isLikelySettlementPost(title, postHtml)) {
        skippedNonSettlement += 1;
        continue;
      }
      const brand = deriveBrandFromTitle(title);
      const deadline = extractDeadlineIso(postHtml);
      const links = extractLinks(postHtml, row.url);
      const officialUrl = pickOfficialUrl(links);
      if (!officialUrl) {
        skippedNoOfficial += 1;
        continue;
      }
      candidates.push({
        source_url: baseListing,
        tca_url: row.url,
        title,
        brand,
        deadline_date: deadline,
        official_url: officialUrl,
      });
    } catch (err) {
      // keep going; server-side will report fails too
      let host = "(bad-url)";
      try {
        host = new URL(row.url).hostname;
      } catch {
        /* ignore */
      }
      console.warn("[tca] post failed", host, err instanceof Error ? err.message : String(err));
    }
  }

  console.log(
    `[tca] candidates=${candidates.length} skippedNoOfficial=${skippedNoOfficial} skippedNonSettlement=${skippedNonSettlement}`,
  );
  const raw = await callTcaIngest(candidates);
  let ingestSummary = { response_bytes: String(raw).length };
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      ingestSummary = {
        ok: parsed.ok,
        dryRun: parsed.dryRun,
        discovered: parsed.discovered,
        picked: parsed.picked,
        ingested: parsed.ingested,
        skippedNoOfficial: parsed.skippedNoOfficial,
        failed: parsed.failed,
        error: typeof parsed.error === "string" ? parsed.error.slice(0, 240) : undefined,
      };
    }
  } catch {
    ingestSummary.non_json = true;
  }
  console.log("[tca] ingest", ingestSummary);
}

await main();

