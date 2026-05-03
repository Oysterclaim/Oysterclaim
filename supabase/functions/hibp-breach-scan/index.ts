import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getUserId } from "../_shared/auth.ts";
import {
  isJunkBreachEvidence,
  mergeSharedBreachEvidence,
  normalizeEvidenceDisplayName,
  normalizeEvidenceDomain,
  normalizeEvidenceName,
  toComparableEvidenceName,
  type SharedBreachEvidence,
} from "../_shared/breachEvidence.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};

const HIBP_BASE_URL = "https://haveibeenpwned.com/api/v3";
const HIBP_USER_AGENT = "claimly-native/hibp-breach-scan";
const HIBP_SOURCE_PREFIX = "hibp:";
const SIGNAL_TYPE_PROFILE_MATCH = "profile_match";
const SIGNAL_TYPE_RECEIPT_EMAIL = "receipt_email";
const SIGNAL_TYPE_NOTICE_EMAIL = "notice_email";

const HIGH_VALUE_CLASSES = new Set([
  "social security numbers",
  "health records",
  "financial data",
  "financial information",
  "bank account numbers",
  "credit cards",
  "tax records",
  "tax returns",
]);

const MEDIUM_VALUE_CLASSES = new Set([
  "passwords",
  "phone numbers",
  "physical addresses",
  "dates of birth",
  "drivers licenses",
]);

type ScanTrigger = "onboarding" | "profile_email_change" | "manual";

type RequestBody = {
  userId?: string;
  email?: string;
  trigger?: ScanTrigger;
  debug?: boolean;
  includeBreaches?: boolean;
  seedUnmappedQueue?: boolean;
};

type ClaimAliasRow = {
  claim_id?: string | null;
  alias_type?: string | null;
  alias_value?: string | null;
};

type ClaimEntityAliasRow = {
  entity_key?: string | null;
  alias_type?: string | null;
  alias_value?: string | null;
};

type ClaimEntityClaimLinkRow = {
  entity_key?: string | null;
  claim_id?: string | null;
};

type HIBPBreach = {
  Name?: string;
  Title?: string;
  Domain?: string;
  PwnCount?: number;
  BreachDate?: string;
  DataClasses?: string[];
  IsVerified?: boolean;
  IsFabricated?: boolean;
  IsSensitive?: boolean;
  IsRetired?: boolean;
};

type ClaimMatcher = {
  entityKey: string;
  claimId: string;
  domains: Set<string>;
  hibpNames: Set<string>;
};

type MatchedEntityResult = {
  entityKey: string;
  claimIds: string[];
};

type TierHint = "confirmed" | "likely" | "watchlist";

type ClassifiedBreach = {
  tierHint: TierHint;
  signalStrength: number;
  highClassHits: string[];
  mediumClassHits: string[];
  breachAgeYears: number | null;
};

type BuildSignalRowsResult = {
  rows: SignalRow[];
  mappedBreaches: number;
  unmappedBreaches: number;
  uniqueMatchedClaims: number;
  breachDebugRows: BreachDebugRow[];
};

type BreachDebugRow = {
  breachName: string;
  breachDomain: string | null;
  breachDate: string | null;
  matchedEntityKeys: string[];
  matchedClaimIds: string[];
  activeClaimIds: string[];
  filteredOutClaimIds: string[];
};

type SignalRow = {
  user_id: string;
  claim_id: string;
  entity_key?: string | null;
  signal_type: string;
  signal_strength: number;
  source_ref: string;
  reason: Record<string, unknown>;
  metadata: Record<string, unknown>;
  source_email?: string | null;
  observed_at?: string;
  event_date?: string | null;
  last_revalidated_at?: string;
  last_seen_at: string;
};

type TransientMappedCandidate = {
  claim_id: string;
  tier: "confirmed" | "likely" | "watchlist";
  reasons: Record<string, unknown>;
  signal_summary: Record<string, unknown>;
  source_types: string[];
  source_emails: string[];
  evidence_tier: "T0_unbacked" | "T1_weak_inference" | "T2_source_matched" | "T3_multi_source";
  last_evaluated_at: string;
};

type TransientWatchItem = {
  watch_key: string;
  entity_key: string | null;
  related_claim_id: string | null;
  source_type: "hibp";
  status: "watching" | "researching" | "claim_opened";
  breach_name: string;
  breach_domain: string | null;
  source_email: string;
  breach_date: string | null;
  note: string;
  last_checked_at: string;
};

function asErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return String(err ?? "Unknown error");
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function normalizeDomain(input: string | null | undefined): string | null {
  return normalizeEvidenceDomain(input);
}

function normalizeText(input: string | null | undefined): string | null {
  if (!input) return null;
  const next = normalizeEvidenceName(input);
  return next || null;
}

function slugify(input: string | null | undefined): string {
  const value = (input ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return value || "unknown";
}

function parseDateToIso(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function extractBreachAgeYears(value: string | null | undefined): number | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  const diffMs = Date.now() - parsed.getTime();
  const years = diffMs / (1000 * 60 * 60 * 24 * 365.25);
  if (!Number.isFinite(years) || years < 0) return null;
  return years;
}

function roundSignalStrength(value: number): number {
  const bounded = Math.max(0.42, Math.min(0.9999, value));
  return Math.round(bounded * 10000) / 10000;
}

function classifyBreach(breach: SharedBreachEvidence): ClassifiedBreach {
  const dataClasses = Array.isArray(breach.dataClasses) ? breach.dataClasses : [];
  const normalized = dataClasses.map((entry) => normalizeText(entry) ?? "").filter(Boolean);

  const highClassHits = normalized.filter((entry) => HIGH_VALUE_CLASSES.has(entry));
  const mediumClassHits = normalized.filter((entry) => MEDIUM_VALUE_CLASSES.has(entry));
  const breachAgeYears = extractBreachAgeYears(breach.breachDate ?? null);

  let tierHint: TierHint = "watchlist";
  let signalStrength = 0.62;

  if (highClassHits.length > 0) {
    tierHint = "confirmed";
    signalStrength = 0.97;
  } else if (mediumClassHits.length > 0) {
    tierHint = "likely";
    signalStrength = 0.86;
  }

  if (breachAgeYears != null && breachAgeYears >= 5 && highClassHits.length === 0) {
    signalStrength -= 0.18;
  } else if (breachAgeYears != null && breachAgeYears >= 3 && highClassHits.length === 0) {
    signalStrength -= 0.12;
  }

  if (breach.isVerified) signalStrength += 0.02;
  if (breach.isFabricated) signalStrength -= 0.2;
  if (breach.isRetired) signalStrength -= 0.1;

  return {
    tierHint,
    signalStrength: roundSignalStrength(signalStrength),
    highClassHits,
    mediumClassHits,
    breachAgeYears,
  };
}

function getSignalTypesForTier(tierHint: TierHint): string[] {
  if (tierHint === "confirmed") {
    // Use two evidence types so v3 scorer can legitimately classify into confirmed.
    return [SIGNAL_TYPE_NOTICE_EMAIL, SIGNAL_TYPE_RECEIPT_EMAIL];
  }
  if (tierHint === "likely") {
    return [SIGNAL_TYPE_RECEIPT_EMAIL];
  }
  return [SIGNAL_TYPE_PROFILE_MATCH];
}

function buildEvidenceSummary(breachName: string, dataClasses: string[]): string {
  const classes = dataClasses.map((entry) => entry.trim()).filter(Boolean);
  const shortClasses =
    classes.length > 0
      ? classes.slice(0, 3).join(", ")
      : "data types";
  return `Found in ${breachName} breach - ${shortClasses} exposed - Settlement open`;
}

function domainMatches(actualDomain: string | null, expectedDomain: string): boolean {
  if (!actualDomain) return false;
  return actualDomain === expectedDomain || actualDomain.endsWith(`.${expectedDomain}`);
}

function normalizeComparableName(input: string | null | undefined): string {
  return toComparableEvidenceName(input);
}

function hibpNameMatches(breachName: string, aliasName: string): boolean {
  const breachComparable = normalizeComparableName(breachName);
  const aliasComparable = normalizeComparableName(aliasName);
  if (!breachComparable || !aliasComparable) return false;
  return breachComparable === aliasComparable;
}

function getMatchedEntities(breach: SharedBreachEvidence, matchers: ClaimMatcher[]): MatchedEntityResult[] {
  const breachName = normalizeText(breach.displayName ?? null) ?? "";
  const breachDomain = breach.domain;
  const matched: MatchedEntityResult[] = [];

  for (const matcher of matchers) {
    const domainMatch = breachDomain ? Array.from(matcher.domains).some((domain) => domainMatches(breachDomain, domain)) : false;
    const hibpNameMatch = breachName
      ? Array.from(matcher.hibpNames).some((hibpName) => hibpNameMatches(breachName, hibpName))
      : false;

    // HIBP onboarding discovery needs stronger evidence than loose substring overlap.
    // Term-only matches create noisy false positives like "PeoplesEnergy" -> unrelated
    // settlement brands that merely share a generic word.
    if (domainMatch || hibpNameMatch) {
      const existing = matched.find((item) => item.entityKey === matcher.entityKey);
      if (existing) {
        if (!existing.claimIds.includes(matcher.claimId)) existing.claimIds.push(matcher.claimId);
      } else {
        matched.push({
          entityKey: matcher.entityKey,
          claimIds: [matcher.claimId],
        });
      }
    }
  }

  return matched;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function parseBody(bodyRaw: unknown): RequestBody {
  if (!bodyRaw || typeof bodyRaw !== "object" || Array.isArray(bodyRaw)) return {};
  return bodyRaw as RequestBody;
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.toLowerCase().startsWith("bearer ")) return null;
  return authHeader.slice(7).trim() || null;
}

function hasServiceAccess(req: Request): boolean {
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const bearerToken = extractBearerToken(req);
  if (serviceRoleKey && bearerToken === serviceRoleKey) return true;

  const expected = Deno.env.get("HIBP_SCAN_SECRET");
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

async function loadClaimMatchers(supabase: SupabaseClient): Promise<ClaimMatcher[]> {
  const { data: entityAliasData, error: entityAliasError } = await supabase
    .from("claim_entity_aliases")
    .select("entity_key,alias_type,alias_value")
    .eq("is_active", true)
    .limit(20000);
  if (entityAliasError) throw new Error(entityAliasError.message);

  const { data: entityLinkData, error: entityLinkError } = await supabase
    .from("claim_entity_claim_links")
    .select("entity_key,claim_id");
  if (entityLinkError) throw new Error(entityLinkError.message);

  const claimIdsByEntity = new Map<string, string[]>();
  for (const raw of (entityLinkData ?? []) as ClaimEntityClaimLinkRow[]) {
    const entityKey = String(raw.entity_key ?? "").trim();
    const claimId = String(raw.claim_id ?? "").trim();
    if (!entityKey || !claimId) continue;
    const existing = claimIdsByEntity.get(entityKey) ?? [];
    if (!existing.includes(claimId)) existing.push(claimId);
    claimIdsByEntity.set(entityKey, existing);
  }

  const byEntityClaim = new Map<string, ClaimMatcher>();
  for (const raw of (entityAliasData ?? []) as ClaimEntityAliasRow[]) {
    const entityKey = String(raw.entity_key ?? "").trim();
    const aliasType = String(raw.alias_type ?? "").trim().toLowerCase();
    const aliasValue = String(raw.alias_value ?? "").trim();
    const claimIds = claimIdsByEntity.get(entityKey) ?? [];
    if (!entityKey || !aliasType || !aliasValue || claimIds.length === 0) continue;

    for (const claimId of claimIds) {
      const matcherKey = `${entityKey}::${claimId}`;
      const matcher = byEntityClaim.get(matcherKey) ?? {
        entityKey,
        claimId,
        domains: new Set<string>(),
        hibpNames: new Set<string>(),
      };

      if (aliasType === "domain") {
        const domain = normalizeDomain(aliasValue);
        if (domain) matcher.domains.add(domain);
      } else if (aliasType === "hibp_name") {
        const hibpName = normalizeText(aliasValue);
        if (hibpName) matcher.hibpNames.add(hibpName);
      }

      byEntityClaim.set(matcherKey, matcher);
    }
  }

  if (byEntityClaim.size > 0) {
    return Array.from(byEntityClaim.values()).filter((item) => item.domains.size > 0 || item.hibpNames.size > 0);
  }

  const { data, error } = await supabase
    .from("claim_aliases")
    .select("claim_id,alias_type,alias_value")
    .eq("is_active", true)
    .limit(10000);
  if (error) throw new Error(error.message);

  const byClaim = new Map<string, ClaimMatcher>();
  for (const raw of (data ?? []) as ClaimAliasRow[]) {
    const claimId = String(raw.claim_id ?? "").trim();
    const aliasType = String(raw.alias_type ?? "").trim().toLowerCase();
    const aliasValue = String(raw.alias_value ?? "").trim();
    if (!claimId || !aliasType || !aliasValue) continue;

    const matcher = byClaim.get(claimId) ?? { entityKey: claimId, claimId, domains: new Set<string>(), hibpNames: new Set<string>() };

    if (aliasType === "domain") {
      const domain = normalizeDomain(aliasValue);
      if (domain) matcher.domains.add(domain);
    } else if (aliasType === "hibp_name") {
      const hibpName = normalizeText(aliasValue);
      if (hibpName) matcher.hibpNames.add(hibpName);
    }

    byClaim.set(claimId, matcher);
  }

  return Array.from(byClaim.values()).filter((item) => item.domains.size > 0 || item.hibpNames.size > 0);
}

async function fetchHIBPBreaches(email: string): Promise<HIBPBreach[]> {
  const apiKey = Deno.env.get("HIBP_API_KEY");
  if (!apiKey) throw new Error("HIBP_API_KEY is required.");

  const url = `${HIBP_BASE_URL}/breachedaccount/${encodeURIComponent(email)}?truncateResponse=false`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      "hibp-api-key": apiKey,
      "user-agent": HIBP_USER_AGENT,
      "accept": "application/json",
    },
  });

  if (res.status === 404) return [];
  if (res.status === 429) throw new Error("HIBP rate limited. Try again.");
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HIBP request failed (${res.status}): ${text || "unknown_error"}`);
  }

  const json = await res.json().catch(() => []);
  if (!Array.isArray(json)) return [];
  return json as HIBPBreach[];
}

function mapHIBPBreachToEvidence(breach: HIBPBreach): SharedBreachEvidence | null {
  const rawName = String(breach.Name ?? "").trim();
  const domain = normalizeDomain(breach.Domain ?? null);
  if (!rawName || isJunkBreachEvidence({ name: rawName, domain })) return null;

  const displayName = normalizeEvidenceDisplayName(rawName);
  const normalizedName = normalizeEvidenceName(displayName);
  const comparableName = toComparableEvidenceName(displayName);
  if (!displayName || !normalizedName || !comparableName) return null;

  return {
    provider: "hibp",
    rawName,
    displayName,
    normalizedName,
    comparableName,
    domain,
    breachDate: breach.BreachDate ?? null,
    pwnCount: typeof breach.PwnCount === "number" ? breach.PwnCount : null,
    dataClasses: Array.isArray(breach.DataClasses) ? breach.DataClasses : [],
    isVerified: !!breach.IsVerified,
    isSensitive: !!breach.IsSensitive,
    isFabricated: !!breach.IsFabricated,
    isRetired: !!breach.IsRetired,
    providers: ["hibp"],
  };
}

async function upsertUserDiscoveryEmail(args: {
  supabase: SupabaseClient;
  userId: string;
  email: string;
  trigger: string;
  nowIso: string;
}): Promise<void> {
  const source =
    args.trigger === "onboarding"
      ? "onboarding"
      : args.trigger === "profile_email_change"
        ? "manual"
        : "manual";

  const { data: existingRows, error: selectError } = await args.supabase
    .from("user_discovery_emails")
    .select("id,is_primary")
    .eq("user_id", args.userId)
    .eq("status", "active");
  if (selectError) throw new Error(selectError.message);

  const hasPrimary = Array.isArray(existingRows) && existingRows.some((row) => Boolean((row as { is_primary?: unknown }).is_primary));

  const { error: upsertError } = await args.supabase
    .from("user_discovery_emails")
    .upsert(
      {
        user_id: args.userId,
        email_normalized: args.email,
        is_primary: !hasPrimary,
        status: "active",
        source,
        last_scanned_at: args.nowIso,
      },
      { onConflict: "user_id,email_normalized" },
    );
  if (upsertError) throw new Error(upsertError.message);
}

function buildSignalRows(args: {
  userId: string;
  trigger: string;
  email: string;
  breaches: SharedBreachEvidence[];
  matchers: ClaimMatcher[];
  nowIso: string;
}): BuildSignalRowsResult {
  const rows: SignalRow[] = [];
  const breachDebugRows: BreachDebugRow[] = [];
  let mappedBreaches = 0;
  let unmappedBreaches = 0;
  const matchedClaimIds = new Set<string>();

  for (const breach of args.breaches) {
    const breachName = String(breach.displayName ?? "").trim();
    if (!breachName) continue;

    const matchedEntities = getMatchedEntities(breach, args.matchers);
    if (!matchedEntities.length) {
      breachDebugRows.push({
        breachName,
        breachDomain: breach.domain,
        breachDate: breach.breachDate ?? null,
        matchedEntityKeys: [],
        matchedClaimIds: [],
        activeClaimIds: [],
        filteredOutClaimIds: [],
      });
      unmappedBreaches += 1;
      continue;
    }
    mappedBreaches += 1;
    for (const match of matchedEntities) {
      for (const claimId of match.claimIds) {
        matchedClaimIds.add(claimId);
      }
    }

    const breachDomain = breach.domain;
    const breachDateIso = parseDateToIso(breach.breachDate ?? null);
    const dataClasses = Array.isArray(breach.dataClasses) ? breach.dataClasses : [];
    const classified = classifyBreach(breach);
    const normalizedNameSlug = slugify(breach.normalizedName || breachName);
    const sourceBase = `${HIBP_SOURCE_PREFIX}${normalizedNameSlug}:${breachDomain ?? "na"}:${breach.breachDate ?? "na"}`;
    const signalTypes = getSignalTypesForTier(classified.tierHint);
    const evidenceSummary = buildEvidenceSummary(breachName, dataClasses);

    const breachClaimIds = Array.from(
      new Set(matchedEntities.flatMap((match) => match.claimIds.map((claimId) => String(claimId || "").trim()).filter(Boolean))),
    );
    breachDebugRows.push({
      breachName,
      breachDomain,
      breachDate: breach.breachDate ?? null,
      matchedEntityKeys: Array.from(new Set(matchedEntities.map((match) => match.entityKey))),
      matchedClaimIds: breachClaimIds,
      activeClaimIds: [],
      filteredOutClaimIds: [],
    });

    for (const match of matchedEntities) {
      for (const claimId of match.claimIds) {
        for (const signalType of signalTypes) {
          rows.push({
            user_id: args.userId,
            claim_id: claimId,
            entity_key: match.entityKey,
            signal_type: signalType,
            signal_strength: classified.signalStrength,
            source_ref: `${sourceBase}:${signalType}:${claimId}`,
            reason: {
              source: "hibp",
              trigger: args.trigger,
              email_domain: args.email.split("@")[1] ?? null,
              breach_name: breachName,
              breach_domain: breachDomain,
              breach_date: breachDateIso,
              data_classes: dataClasses,
              tier_hint: classified.tierHint,
              high_value_hits: classified.highClassHits,
              medium_value_hits: classified.mediumClassHits,
              breach_age_years: classified.breachAgeYears,
              merchant: breachName,
              from_domain: breachDomain,
              message_date_iso: breachDateIso,
              evidence_summary: evidenceSummary,
              event_type: "hibp_breach_match",
              entity_key: match.entityKey,
            },
            metadata: {
              hibp: {
                is_verified: breach.isVerified,
                is_sensitive: breach.isSensitive,
                is_fabricated: breach.isFabricated,
                is_retired: breach.isRetired,
                merged_providers: breach.providers,
              },
            },
            source_email: args.email,
            observed_at: args.nowIso,
            event_date: breach.breachDate ?? null,
            last_revalidated_at: args.nowIso,
            last_seen_at: args.nowIso,
          });
        }
      }
    }
  }

  const deduped = new Map<string, SignalRow>();
  for (const row of rows) {
    const key = `${row.user_id}|${row.claim_id}|${row.signal_type}|${row.source_ref}`;
    deduped.set(key, row);
  }
  return {
    rows: Array.from(deduped.values()),
    mappedBreaches,
    unmappedBreaches,
    uniqueMatchedClaims: matchedClaimIds.size,
    breachDebugRows,
  };
}

async function upsertSignalsAndRecompute(args: {
  supabase: SupabaseClient;
  userId: string;
  email: string;
  trigger: string;
  rows: SignalRow[];
}): Promise<{ upserted: number; deleted: number }> {
  const { supabase, userId, email, trigger, rows } = args;

  await upsertUserDiscoveryEmail({
    supabase,
    userId,
    email,
    trigger,
    nowIso: new Date().toISOString(),
  });

  if (rows.length > 0) {
    const { error } = await supabase
      .from("claim_discovery_signals")
      .upsert(rows, { onConflict: "user_id,claim_id,signal_type,source_ref" });
    if (error) throw new Error(error.message);
  }

  const { data: existingRowsRaw, error: existingError } = await supabase
    .from("claim_discovery_signals")
    .select("source_ref")
    .eq("user_id", userId)
    .like("source_ref", `${HIBP_SOURCE_PREFIX}%`);
  if (existingError) throw new Error(existingError.message);

  const keepRefs = new Set(rows.map((row) => row.source_ref));
  const staleRefs = (existingRowsRaw ?? [])
    .map((row) => String((row as { source_ref?: unknown }).source_ref ?? ""))
    .filter((sourceRef) => sourceRef && !keepRefs.has(sourceRef));

  let deleted = 0;
  for (const group of chunk(staleRefs, 200)) {
    const { error } = await supabase
      .from("claim_discovery_signals")
      .delete()
      .eq("user_id", userId)
      .in("source_ref", group);
    if (error) throw new Error(error.message);
    deleted += group.length;
  }

  const { error: recomputeError } = await supabase.rpc("recompute_user_claim_candidates", { p_user_id: userId });
  if (recomputeError) throw new Error(recomputeError.message);

  return { upserted: rows.length, deleted };
}

async function upsertWatchItems(args: {
  supabase: SupabaseClient;
  userId: string;
  email: string;
  debugRows: BreachDebugRow[];
}): Promise<number> {
  const nowIso = new Date().toISOString();
  const payload = args.debugRows.map((row) => {
    // Only link catalog claims that exist and are open/closing (avoids FK violations on related_claim_id).
    const matchedClaimId = row.activeClaimIds[0] ?? null;
    const status =
      row.activeClaimIds.length > 0
        ? "claim_opened"
        : row.matchedClaimIds.length > 0
          ? "researching"
          : "watching";
    const watchKey = `${String(row.breachName || "").trim().toLowerCase()}::${String(row.breachDomain || "").trim().toLowerCase()}`;
    return {
      user_id: args.userId,
      watch_key: watchKey,
      entity_key: row.matchedEntityKeys[0] ?? null,
      related_claim_id: matchedClaimId,
      source_type: "hibp",
      status,
      breach_name: row.breachName,
      breach_domain: row.breachDomain,
      source_email: args.email,
      breach_date: row.breachDate,
      note:
        status === "claim_opened"
          ? "Claimly found a related claim path."
          : "We found a relevant breach. We'll notify you if a claim form opens.",
      metadata: {
        matched_entity_keys: row.matchedEntityKeys,
        matched_claim_ids: row.matchedClaimIds,
        active_claim_ids: row.activeClaimIds,
        filtered_out_claim_ids: row.filteredOutClaimIds,
      },
      last_checked_at: nowIso,
    };
  });

  if (payload.length === 0) return 0;

  const { error } = await args.supabase
    .from("user_watch_items")
    .upsert(payload, { onConflict: "user_id,watch_key" });

  if (error) throw new Error(error.message);
  return payload.length;
}

async function seedUnmappedBreachesToQueue(args: {
  supabase: SupabaseClient;
  debugRows: BreachDebugRow[];
  breaches: SharedBreachEvidence[];
  email: string;
}): Promise<number> {
  const byKey = new Map<string, HIBPEvidence>();
  for (const breach of args.breaches) {
    const name = String(breach.displayName ?? "").trim();
    if (!name) continue;
    const key = `${name}::${breach.domain ?? ""}`;
    byKey.set(key, breach);
  }

  const unmapped = args.debugRows
    .filter((row) => row.matchedClaimIds.length === 0)
    .map((row) => {
      const key = `${row.breachName}::${row.breachDomain ?? ""}`;
      const breach = byKey.get(key);
      return {
        row,
        pwnCount: typeof breach?.pwnCount === "number" ? breach.pwnCount : 0,
      };
    })
    .sort((a, b) => b.pwnCount - a.pwnCount);

  if (unmapped.length === 0) return 0;

  const payload = unmapped.map((item, index) => ({
    hibp_name: item.row.breachName,
    hibp_domain: item.row.breachDomain,
    hibp_pwn_count: item.pwnCount,
    hibp_rank_by_pwn: 50000 + index + 1,
    status: "pending_research",
    notes: `Seeded from live HIBP debug scan for ${args.email} on ${new Date().toISOString().slice(0, 10)}.`,
  }));

  const candidateNames = Array.from(new Set(payload.map((item) => item.hibp_name)));
  const { data: existingRows, error: existingError } = await args.supabase
    .from("hibp_settlement_backfill_queue")
    .select("id,hibp_name,hibp_domain,status,notes")
    .in("hibp_name", candidateNames);
  if (existingError) throw new Error(existingError.message);

  const existingByKey = new Map<
    string,
    { id: string; hibp_name: string; hibp_domain: string | null; status: string; notes: string | null }
  >();
  for (const row of (existingRows ?? []) as { id: string; hibp_name: string; hibp_domain: string | null; status: string; notes: string | null }[]) {
    const key = `${row.hibp_name}::${normalizeDomain(row.hibp_domain) ?? ""}`;
    if (!existingByKey.has(key)) existingByKey.set(key, row);
  }

  const inserts: typeof payload = [];
  for (const item of payload) {
    const key = `${item.hibp_name}::${normalizeDomain(item.hibp_domain) ?? ""}`;
    if (!existingByKey.has(key)) {
      inserts.push(item);
    }
  }

  if (inserts.length > 0) {
    const { error } = await args.supabase
      .from("hibp_settlement_backfill_queue")
      .insert(inserts);
    if (error) throw new Error(error.message);
  }

  return inserts.length;
}

async function filterToActiveClaimIds(
  supabase: SupabaseClient,
  claimIds: string[],
): Promise<Set<string>> {
  const ids = Array.from(new Set(claimIds.map((value) => String(value || "").trim()).filter(Boolean)));
  if (ids.length === 0) return new Set<string>();

  const { data, error } = await supabase
    .from("claim_catalog")
    .select("claim_id")
    .in("claim_id", ids)
    .in("status", ["open", "closing"]);

  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((row) => String((row as { claim_id?: unknown }).claim_id ?? "").trim()).filter(Boolean));
}

function buildTransientMappedCandidates(rows: SignalRow[], nowIso: string): TransientMappedCandidate[] {
  const byClaimId = new Map<string, SignalRow[]>();
  for (const row of rows) {
    const claimId = String(row.claim_id || "").trim();
    if (!claimId) continue;
    const existing = byClaimId.get(claimId) ?? [];
    existing.push(row);
    byClaimId.set(claimId, existing);
  }

  const out: TransientMappedCandidate[] = [];
  for (const [claimId, claimRows] of byClaimId.entries()) {
    const hasNotice = claimRows.some((row) => row.signal_type === SIGNAL_TYPE_NOTICE_EMAIL);
    const hasReceipt = claimRows.some((row) => row.signal_type === SIGNAL_TYPE_RECEIPT_EMAIL);
    const tier: "confirmed" | "likely" | "watchlist" = hasNotice ? "confirmed" : hasReceipt ? "likely" : "watchlist";
    const strongest = [...claimRows].sort((a, b) => b.signal_strength - a.signal_strength)[0];
    const sourceTypes = Array.from(new Set(claimRows.map((row) => String(row.reason?.source ?? "").trim()).filter(Boolean)));
    const sourceEmails = Array.from(new Set(claimRows.map((row) => String(row.source_email ?? "").trim().toLowerCase()).filter(Boolean)));
    const evidenceTier: "T0_unbacked" | "T1_weak_inference" | "T2_source_matched" | "T3_multi_source" =
      tier === "confirmed" ? "T3_multi_source" : tier === "likely" ? "T2_source_matched" : "T1_weak_inference";

    out.push({
      claim_id: claimId,
      tier,
      reasons: {
        reason_version: 0,
        signal_count: claimRows.length,
        top_signals: claimRows.slice(0, 6).map((row) => ({
          signal_type: row.signal_type,
          signal_strength: row.signal_strength,
          source_ref: row.source_ref,
          reason: row.reason,
          at: row.last_seen_at,
        })),
      },
      signal_summary: {
        signal_count: claimRows.length,
        strong_signal_count: claimRows.filter((row) => row.signal_strength >= 0.8).length,
        confidence_band: tier === "confirmed" ? "strong" : tier === "likely" ? "medium" : "low",
      },
      source_types: sourceTypes,
      source_emails: sourceEmails,
      evidence_tier: evidenceTier,
      last_evaluated_at: strongest?.last_seen_at || nowIso,
    });
  }

  return out;
}

function buildTransientWatchItems(args: {
  debugRows: BreachDebugRow[];
  email: string;
  nowIso: string;
}): TransientWatchItem[] {
  return args.debugRows.map((row) => {
    const relatedClaimId = row.activeClaimIds[0] ?? null;
    const status: "watching" | "researching" | "claim_opened" =
      row.activeClaimIds.length > 0
        ? "claim_opened"
        : row.matchedClaimIds.length > 0
          ? "researching"
          : "watching";
    return {
      watch_key: `${String(row.breachName || "").trim().toLowerCase()}::${String(row.breachDomain || "").trim().toLowerCase()}`,
      entity_key: row.matchedEntityKeys[0] ?? null,
      related_claim_id: relatedClaimId,
      source_type: "hibp",
      status,
      breach_name: row.breachName,
      breach_domain: row.breachDomain,
      source_email: args.email,
      breach_date: row.breachDate,
      note:
        status === "claim_opened"
          ? "Claimly found a related claim path."
          : "We found a relevant breach. We'll notify you if a claim form opens.",
      last_checked_at: args.nowIso,
    };
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  }

  try {
    const body = parseBody(await req.json().catch(() => ({})));
    const serviceAccess = hasServiceAccess(req);
    const authUserId = await getUserId(req);
    const requestedUserId = String(body.userId ?? "").trim();
    const trigger = String(body.trigger ?? "manual").trim() || "manual";
    const email = normalizeEmail(String(body.email ?? ""));
    const includeBreaches = serviceAccess && (body.debug === true || body.includeBreaches === true);
    const seedUnmappedQueue = serviceAccess && body.seedUnmappedQueue === true;
    const allowServiceDebugPreview = serviceAccess && includeBreaches && !requestedUserId && !authUserId;

    const allowUnauthedPreview = !serviceAccess && !authUserId;

    if (!serviceAccess && !authUserId && !allowUnauthedPreview) {
      return Response.json(
        { error: "Unauthorized. Provide user JWT or x-sync-secret." },
        { status: 401, headers: corsHeaders },
      );
    }

    if (!serviceAccess && requestedUserId && requestedUserId !== authUserId) {
      return Response.json(
        { error: "Forbidden. You can only scan your own account." },
        { status: 403, headers: corsHeaders },
      );
    }

    const userId = serviceAccess ? requestedUserId || authUserId || "" : authUserId || "";
    if (!userId && !allowUnauthedPreview && !allowServiceDebugPreview) {
      return Response.json({ error: "userId is required." }, { status: 400, headers: corsHeaders });
    }

    if (!email || !isValidEmail(email)) {
      return Response.json({ error: "Valid email is required." }, { status: 400, headers: corsHeaders });
    }

    const supabase = getServiceClient();
    const [rawBreaches, matchers] = await Promise.all([fetchHIBPBreaches(email), loadClaimMatchers(supabase)]);
    const breaches = mergeSharedBreachEvidence(
      rawBreaches.map(mapHIBPBreachToEvidence).filter((item): item is SharedBreachEvidence => Boolean(item)),
    );
    const nowIso = new Date().toISOString();
    const { rows, mappedBreaches, unmappedBreaches, uniqueMatchedClaims, breachDebugRows } = buildSignalRows({
      userId: userId || "onboarding-preview",
      trigger,
      email,
      breaches,
      matchers,
      nowIso,
    });
    const activeClaimIds = await filterToActiveClaimIds(
      supabase,
      rows.map((row) => row.claim_id),
    );
    const activeRows = rows.filter((row) => activeClaimIds.has(row.claim_id));
    const activeClaimIdsList = Array.from(activeClaimIds);

    const debugRowsWithFilters = breachDebugRows.map((row) => {
      const activeIds = row.matchedClaimIds.filter((claimId) => activeClaimIds.has(claimId));
      const filteredOutIds = row.matchedClaimIds.filter((claimId) => !activeClaimIds.has(claimId));
      return {
        ...row,
        activeClaimIds: activeIds,
        filteredOutClaimIds: filteredOutIds,
      };
    });

    // Include matches tied to closed catalog rows so /check-style UIs match oysterclaim.com (persistence still uses activeRows only).
    const transientMappedCandidates = buildTransientMappedCandidates(rows, nowIso);
    const transientWatchItems = buildTransientWatchItems({
      debugRows: debugRowsWithFilters,
      email,
      nowIso,
    });

    let upserted = 0;
    let deleted = 0;
    let unmappedQueueSeeded = 0;
    let watchItemsUpserted = 0;
    if (!allowUnauthedPreview && !allowServiceDebugPreview) {
      const persisted = await upsertSignalsAndRecompute({
        supabase,
        userId,
        email,
        trigger,
        rows: activeRows,
      });
      upserted = persisted.upserted;
      deleted = persisted.deleted;
      watchItemsUpserted = await upsertWatchItems({
        supabase,
        userId,
        email,
        debugRows: debugRowsWithFilters,
      });
    }

    if (seedUnmappedQueue) {
      unmappedQueueSeeded = await seedUnmappedBreachesToQueue({
        supabase,
        debugRows: debugRowsWithFilters,
        breaches,
        email,
      });
    }

    // Raw HIBP list for client display (same spirit as website /check); `breaches` may drop junk stealer dumps used only for matching.
    const previewBreaches = (rawBreaches || [])
      .map((b) => {
        const name = String(b.Name ?? "").trim();
        if (!name) return null;
        const title = String(b.Title ?? b.Name ?? "").trim() || name;
        return {
          name,
          title,
          domain: normalizeDomain(b.Domain ?? null),
          breachDate: b.BreachDate ?? null,
        };
      })
      .filter((row): row is { name: string; title: string; domain: string | null; breachDate: string | null } => Boolean(row));

    const responsePayload: Record<string, unknown> = {
      ok: true,
      userId: userId || null,
      trigger,
      scannedBreaches: rawBreaches.length,
      usableBreaches: breaches.length,
      filteredJunkBreaches: Math.max(0, rawBreaches.length - breaches.length),
      mappedBreaches,
      unmappedBreaches,
      matchedClaims: uniqueMatchedClaims,
      matchedSignals: upserted,
      staleSignalsDeleted: deleted,
      watchItemsUpserted,
      unmappedQueueSeeded,
      transientMappedCandidates,
      transientWatchItems,
      previewBreaches,
      previewOnly: allowUnauthedPreview || allowServiceDebugPreview,
    };

    if (includeBreaches) {
      responsePayload.scannedBreachRows = rawBreaches.map((breach) => ({
        name: String(breach.Name ?? "").trim(),
        domain: normalizeDomain(breach.Domain ?? null),
        pwnCount: typeof breach.PwnCount === "number" ? breach.PwnCount : null,
        breachDate: breach.BreachDate ?? null,
        isVerified: !!breach.IsVerified,
        isRetired: !!breach.IsRetired,
      }));
      responsePayload.usableBreachRows = breaches.map((breach) => ({
        name: breach.displayName,
        domain: breach.domain,
        pwnCount: breach.pwnCount,
        breachDate: breach.breachDate,
        providers: breach.providers,
      }));
      responsePayload.debugBreakdown = {
        totalMatcherCount: matchers.length,
        rawMatchedClaimIds: Array.from(new Set(rows.map((row) => row.claim_id))),
        activeClaimIds: activeClaimIdsList,
        filteredOutClaimIds: Array.from(new Set(rows.map((row) => row.claim_id).filter((claimId) => !activeClaimIds.has(claimId)))),
        breaches: debugRowsWithFilters,
      };
    }

    return Response.json(responsePayload, { status: 200, headers: corsHeaders });
  } catch (err) {
    return Response.json(
      {
        ok: false,
        error: asErrorMessage(err),
      },
      { status: 500, headers: corsHeaders },
    );
  }
});
