import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};

type RequestBody = {
  limit?: number;
  dryRun?: boolean;
  maxPages?: number;
  candidates?: Array<{
    source_url: string;
    tca_url: string;
    title: string;
    brand?: string | null;
    deadline_date?: string | null;
    official_url: string;
  }>;
};

const DEFAULT_UA = "claimly-native/tca-ingest";

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.toLowerCase().startsWith("bearer ")) return null;
  return authHeader.slice(7).trim() || null;
}

function hasServiceAccess(req: Request): boolean {
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const bearerToken = extractBearerToken(req);
  if (serviceRoleKey && bearerToken === serviceRoleKey) return true;

  const expected = Deno.env.get("TCA_INGEST_SECRET");
  if (!expected) return false;
  const provided = req.headers.get("x-sync-secret");
  return Boolean(provided && provided === expected);
}

function getServiceClient(): SupabaseClient {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  }
  return createClient(supabaseUrl, serviceRoleKey);
}

function parseBody(bodyRaw: unknown): RequestBody {
  if (!bodyRaw || typeof bodyRaw !== "object" || Array.isArray(bodyRaw)) return {};
  return bodyRaw as RequestBody;
}

function normalizeSpaces(value: string): string {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function decodeHtml(value: string): string {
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

function stripTags(value: string): string {
  return String(value || "").replace(/<[^>]+>/g, "");
}

function slugify(value: string): string {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function shortHash(value: string): string {
  // cheap stable id derivation (not cryptographic)
  let h = 2166136261;
  const s = String(value || "");
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function absoluteUrl(rawHref: string, baseUrl: string): string {
  const href = String(rawHref || "").trim();
  if (!href) return "";
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return "";
  }
}

function looksLikeTca(url: string): boolean {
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

function isDisallowedOfficialUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    return DISALLOWED_OFFICIAL_HOST_SUBSTRINGS.some((s) => host.includes(s));
  } catch {
    return true;
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, {
    method: "GET",
    redirect: "follow",
    headers: {
      "User-Agent": String(Deno.env.get("SCRAPE_USER_AGENT") || DEFAULT_UA).trim(),
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    },
  });
  if (!res.ok) throw new Error(`Fetch failed (${res.status}) for ${url}`);
  return await res.text();
}

type LinkRow = { url: string; text: string };

function extractLinks(html: string, baseUrl: string): LinkRow[] {
  const out: LinkRow[] = [];
  const re = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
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

function extractDeadlineIso(html: string): string | null {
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

function scoreOfficialCandidate(args: LinkRow): number {
  const host = hostOf(args.url);
  if (!host) return -1;
  if (looksLikeTca(args.url)) return -1000;
  if (isDisallowedOfficialUrl(args.url)) return -1000;
  const t = `${args.text} ${args.url}`.toLowerCase();
  let score = 0;
  if (/\b(file|submit|claim form|claim|submit a claim)\b/i.test(t)) score += 50;
  if (/\b(settlement administrator|administrator|official)\b/i.test(t)) score += 15;
  if (/\bprivacy policy\b/i.test(t)) score -= 20;
  if (args.url.startsWith("https://")) score += 5;
  for (const hint of ADMIN_DOMAIN_HINTS) {
    if (host.includes(hint)) score += 35;
  }
  return score;
}

function pickOfficialUrl(links: LinkRow[]): string | null {
  const candidates = links
    .filter((l) => !looksLikeTca(l.url))
    .filter((l) => !isDisallowedOfficialUrl(l.url))
    .map((l) => ({ ...l, score: scoreOfficialCandidate(l) }))
    .filter((l) => l.score > 0);
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.url ?? null;
}

function deriveBrandFromTitle(title: string): string {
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

function isLikelySettlementTitle(title: string): boolean {
  const t = normalizeSpaces(String(title || "")).toLowerCase();
  if (!t) return false;
  if (NON_SETTLEMENT_TITLE_HINTS.some((h) => t.includes(h))) return false;
  return t.includes("settlement") || (t.includes("class action") && /\$\d/.test(t));
}

function isLikelySettlementPost(title: string, htmlText: string): boolean {
  if (!isLikelySettlementTitle(title)) return false;
  const body = normalizeSpaces(decodeHtml(stripTags(String(htmlText || "")))).toLowerCase();
  return (
    body.includes("class action settlement") ||
    body.includes("settlement fund") ||
    body.includes("claim deadline") ||
    body.includes("submit a claim") ||
    body.includes("submit claim") ||
    body.includes("file a claim")
  );
}

function entityKeyFromBrand(brand: string): string {
  const key = slugify(brand).slice(0, 80) || "entity";
  return `brand:${key}`;
}

function normalizeHibpName(value: string): string {
  return normalizeSpaces(String(value || ""))
    .replace(/\b(inc|llc|l\.l\.c|corp|corporation|co|company|ltd|limited)\b/gi, "")
    .replace(/\b(class action|settlement|lawsuit|litigation)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function claimIdFromOfficialUrl(title: string, officialUrl: string): string {
  const titleSlug = slugify(title).slice(0, 60) || "claim";
  return `${titleSlug}-${shortHash(officialUrl)}`;
}

function parseTcaListingLinks(html: string, baseUrl: string): Array<{ url: string; title: string }> {
  const out: Array<{ url: string; title: string }> = [];
  for (const link of extractLinks(html, baseUrl)) {
    if (!/topclassactions\.com\/lawsuit-settlements\//i.test(link.url)) continue;
    if (!/(settlement|class action|lawsuit)/i.test(link.text)) continue;
    out.push({ url: link.url, title: link.text });
  }
  const seen = new Set<string>();
  return out.filter((row) => {
    const k = row.url;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

async function upsertClaimCatalogRow(args: {
  supabase: SupabaseClient;
  dryRun: boolean;
  claimId: string;
  brand: string;
  title: string;
  deadlineDate: string | null;
  officialUrl: string;
  sourceUrl: string;
}): Promise<void> {
  if (args.dryRun) return;
  const patch = {
    claim_id: args.claimId,
    country_code: "US",
    brand: args.brand,
    title: args.title,
    status: "open",
    deadline_date: args.deadlineDate,
    amount_label: "Varies",
    proof_required: false,
    may_require_notice: false,
    official_info_url: args.officialUrl,
    official_claim_url: args.officialUrl,
    administrator: hostOf(args.officialUrl) || null,
    quiz_enabled: false,
  };
  const upsert = await args.supabase.from("claim_catalog").upsert(patch, { onConflict: "claim_id" });
  if (upsert.error) throw new Error(upsert.error.message);
}

async function upsertEntityAndAliases(args: {
  supabase: SupabaseClient;
  dryRun: boolean;
  brand: string;
  officialUrl: string;
  claimId: string;
  sourceUrl: string;
}): Promise<void> {
  if (args.dryRun) return;
  const entityKey = entityKeyFromBrand(args.brand);
  const primaryDomain = hostOf(args.officialUrl) || null;

  const entityUpsert = await args.supabase
    .from("claim_entities")
    .upsert(
      { entity_key: entityKey, display_name: args.brand, entity_type: "brand_service", primary_domain: primaryDomain },
      { onConflict: "entity_key" },
    );
  if (entityUpsert.error) throw new Error(entityUpsert.error.message);

  const linkUpsert = await args.supabase
    .from("claim_entity_claim_links")
    .upsert(
      { entity_key: entityKey, claim_id: args.claimId, link_type: "primary", confidence_score: 0.8, source: `tca:${args.sourceUrl}` },
      { onConflict: "entity_key,claim_id" },
    );
  if (linkUpsert.error) throw new Error(linkUpsert.error.message);

  const domain = hostOf(args.officialUrl);
  const hibpName = normalizeHibpName(args.brand);
  const rows = [
    domain ? { entity_key: entityKey, alias_type: "domain", alias_value: domain, quality_score: 0.8, source: `tca:${args.sourceUrl}`, is_active: true } : null,
    hibpName ? { entity_key: entityKey, alias_type: "hibp_name", alias_value: hibpName, quality_score: 0.65, source: `tca:${args.sourceUrl}`, is_active: true } : null,
    args.brand ? { entity_key: entityKey, alias_type: "brand", alias_value: args.brand.toLowerCase(), quality_score: 0.7, source: `tca:${args.sourceUrl}`, is_active: true } : null,
  ].filter((row): row is Record<string, unknown> => Boolean(row));

  if (rows.length) {
    const aliasUpsert = await args.supabase.from("claim_entity_aliases").upsert(rows, {
      onConflict: "entity_key,alias_type,alias_value",
    });
    if (aliasUpsert.error) throw new Error(aliasUpsert.error.message);
  }
}

async function runIngest(args: { supabase: SupabaseClient; limit: number; dryRun: boolean; maxPages: number }) {
  const baseListing = "https://topclassactions.com/category/lawsuit-settlements/open-lawsuit-settlements/";
  const listingPages = [baseListing, ...Array.from({ length: Math.max(0, args.maxPages - 1) }, (_, i) => `${baseListing}page/${i + 2}/`)];

  const discovered: Array<{ url: string; title: string }> = [];
  for (const pageUrl of listingPages) {
    if (discovered.length >= args.limit) break;
    const html = await fetchHtml(pageUrl);
    discovered.push(...parseTcaListingLinks(html, pageUrl));
  }
  const picked = discovered.slice(0, args.limit);

  let ingested = 0;
  let skippedNoOfficial = 0;
  let failed = 0;

  for (const row of picked) {
    try {
      const postHtml = await fetchHtml(row.url);
      const title = normalizeSpaces(decodeHtml(stripTags(row.title))) || "Settlement";
      if (!isLikelySettlementPost(title, postHtml)) continue;
      const brand = deriveBrandFromTitle(title);
      const deadline = extractDeadlineIso(postHtml);
      const links = extractLinks(postHtml, row.url);
      const officialUrl = pickOfficialUrl(links);
      if (!officialUrl) {
        skippedNoOfficial += 1;
        continue;
      }

      const claimId = claimIdFromOfficialUrl(title, officialUrl);
      await upsertClaimCatalogRow({
        supabase: args.supabase,
        dryRun: args.dryRun,
        claimId,
        brand,
        title,
        deadlineDate: deadline,
        officialUrl,
        sourceUrl: row.url,
      });
      await upsertEntityAndAliases({
        supabase: args.supabase,
        dryRun: args.dryRun,
        brand,
        officialUrl,
        claimId,
        sourceUrl: row.url,
      });

      ingested += 1;
    } catch (err) {
      failed += 1;
      console.warn("[tca-ingest] failed", row.url, err instanceof Error ? err.message : String(err));
    }
  }

  return { discovered: discovered.length, picked: picked.length, ingested, skippedNoOfficial, failed };
}

async function ingestCandidates(args: {
  supabase: SupabaseClient;
  dryRun: boolean;
  candidates: NonNullable<RequestBody["candidates"]>;
}) {
  const picked = args.candidates.slice(0, 300);
  let ingested = 0;
  let skippedNoOfficial = 0;
  let failed = 0;

  for (const row of picked) {
    try {
      const officialUrl = String(row.official_url || "").trim();
      const sourceUrl = String(row.tca_url || row.source_url || "").trim();
      const title = normalizeSpaces(decodeHtml(stripTags(String(row.title || "")))) || "Settlement";
      const brand = normalizeSpaces(String(row.brand || "")) || deriveBrandFromTitle(title);
      const deadline = row.deadline_date ? String(row.deadline_date) : null;

      if (!officialUrl || looksLikeTca(officialUrl) || isDisallowedOfficialUrl(officialUrl)) {
        skippedNoOfficial += 1;
        continue;
      }
      if (!isLikelySettlementTitle(title)) continue;

      const claimId = claimIdFromOfficialUrl(title, officialUrl);
      await upsertClaimCatalogRow({
        supabase: args.supabase,
        dryRun: args.dryRun,
        claimId,
        brand,
        title,
        deadlineDate: deadline,
        officialUrl,
        sourceUrl,
      });
      await upsertEntityAndAliases({
        supabase: args.supabase,
        dryRun: args.dryRun,
        brand,
        officialUrl,
        claimId,
        sourceUrl,
      });
      ingested += 1;
    } catch (err) {
      failed += 1;
      console.warn("[tca-ingest] candidate failed", err instanceof Error ? err.message : String(err));
    }
  }

  return { discovered: picked.length, picked: picked.length, ingested, skippedNoOfficial, failed };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  }

  if (!hasServiceAccess(req)) {
    return Response.json({ error: "Unauthorized. Provide x-sync-secret." }, { status: 401, headers: corsHeaders });
  }

  try {
    const body = parseBody(await req.json().catch(() => ({})));
    const limit = Math.max(1, Math.min(300, Number(body.limit ?? 40)));
    const maxPages = Math.max(1, Math.min(10, Number(body.maxPages ?? 7)));
    const dryRun = body.dryRun === true;

    const supabase = getServiceClient();
    const result = Array.isArray(body.candidates) && body.candidates.length > 0
      ? await ingestCandidates({ supabase, dryRun, candidates: body.candidates })
      : await runIngest({ supabase, limit, dryRun, maxPages });

    return Response.json({ ok: true, ...result, dryRun }, { status: 200, headers: corsHeaders });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500, headers: corsHeaders },
    );
  }
});

