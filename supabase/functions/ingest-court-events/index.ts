import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 25;
const SEARCH_RESULTS_PER_QUERY = 5;

type RequestBody = {
  limit?: number;
  dryRun?: boolean;
  queueIds?: string[];
  triggerType?: "cron" | "manual" | "backfill";
};

type BackfillQueueRow = {
  id: string;
  hibp_name: string;
  hibp_domain: string | null;
  hibp_pwn_count: number;
  hibp_rank_by_pwn: number;
  status: string;
  candidate_claim_id: string | null;
  source_url: string | null;
  notes: string | null;
};

type CourtListenerSearchResult = {
  absolute_url?: string;
  caseName?: string;
  caseNameFull?: string;
  cluster_id?: number;
  docket_id?: number;
  docketNumber?: string;
  court?: string;
  court_id?: string;
  court_citation_string?: string;
  dateFiled?: string;
  snippet?: string;
  suitNature?: string;
  source?: string;
  meta?: Record<string, unknown> | null;
  [key: string]: unknown;
};

type CourtListenerSearchResponse = {
  count?: number;
  next?: string | null;
  previous?: string | null;
  results?: CourtListenerSearchResult[];
};

type NormalizedLead = {
  searchQuery: string;
  sourceRecordKey: string;
  absoluteUrl: string;
  caseName: string;
  docketId: number | null;
  clusterId: number | null;
  docketNumber: string | null;
  court: string | null;
  courtId: string | null;
  dateFiled: string | null;
  snippet: string | null;
  confidenceScore: number;
  confidenceBand: "high" | "medium" | "low";
  matchReasons: string[];
  rawPayload: Record<string, unknown>;
};

function asErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return String(error ?? "Unknown error");
}

function parseBody(raw: unknown): RequestBody {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as RequestBody;
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.toLowerCase().startsWith("bearer ")) return null;
  return authHeader.slice(7).trim() || null;
}

function hasServiceAccess(req: Request): boolean {
  const bearerToken = extractBearerToken(req);
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (serviceRoleKey && bearerToken === serviceRoleKey) return true;
  const apiKey = req.headers.get("apikey");
  if (serviceRoleKey && apiKey === serviceRoleKey) return true;

  const expected = Deno.env.get("COURTLISTENER_SYNC_SECRET");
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

function normalizeInt(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function normalizeText(value: string | null | undefined): string {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizeDomain(value: string | null | undefined): string {
  const normalized = normalizeText(value).toLowerCase();
  return normalized.replace(/^www\./, "");
}

function registrableRoot(value: string | null | undefined): string {
  const domain = normalizeDomain(value);
  if (!domain) return "";
  const parts = domain.split(".").filter(Boolean);
  if (parts.length <= 2) return parts[0] ?? "";
  return parts[parts.length - 2] ?? parts[0] ?? "";
}

function tokenize(value: string | null | undefined): string[] {
  return normalizeText(value)
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length >= 2);
}

function tokenSet(value: string | null | undefined): Set<string> {
  return new Set(tokenize(value));
}

function scoreLead(args: {
  queueRow: BackfillQueueRow;
  searchQuery: string;
  result: CourtListenerSearchResult;
}): {
  confidenceScore: number;
  confidenceBand: "high" | "medium" | "low";
  matchReasons: string[];
} {
  const caseName = normalizeText(args.result.caseNameFull || args.result.caseName);
  const snippet = normalizeText(args.result.snippet);
  const haystack = `${caseName} ${snippet}`.toLowerCase();
  const hibpName = normalizeText(args.queueRow.hibp_name).toLowerCase();
  const domain = normalizeDomain(args.queueRow.hibp_domain);
  const domainRoot = registrableRoot(domain);
  const query = normalizeText(args.searchQuery).toLowerCase();
  const haystackTokens = tokenSet(haystack);
  const hibpTokens = tokenize(args.queueRow.hibp_name);
  const hibpNameTokenJoined = hibpTokens.join(" ");
  const exactTokenPhrase =
    hibpTokens.length > 0 &&
    hibpTokens.every((token) => haystackTokens.has(token)) &&
    haystack.includes(hibpNameTokenJoined);

  let score = 0.08;
  const reasons: string[] = [];

  if (hibpName && exactTokenPhrase) {
    score += 0.42;
    reasons.push("exact_hibp_name_in_case");
  } else if (
    hibpTokens.length > 0 &&
    hibpTokens.length <= 2 &&
    hibpTokens.every((token) => haystackTokens.has(token))
  ) {
    score += 0.22;
    reasons.push("hibp_token_match");
  }

  if (domain && haystack.includes(domain)) {
    score += 0.26;
    reasons.push("exact_domain_match");
  } else if (domainRoot && haystackTokens.has(domainRoot)) {
    score += 0.18;
    reasons.push("domain_root_match");
  }

  if (query && query === hibpName) {
    score += 0.05;
    reasons.push("hibp_query");
  } else if (domainRoot && query === domainRoot) {
    score += 0.04;
    reasons.push("domain_query");
  }

  const positivePhrases = [
    { phrase: "data breach", reason: "data_breach_phrase", delta: 0.18 },
    { phrase: "privacy", reason: "privacy_phrase", delta: 0.09 },
    { phrase: "class action", reason: "class_action_phrase", delta: 0.1 },
    { phrase: "settlement", reason: "settlement_phrase", delta: 0.08 },
    { phrase: "litigation", reason: "litigation_phrase", delta: 0.05 },
    { phrase: "consumer", reason: "consumer_phrase", delta: 0.04 },
    { phrase: "breach", reason: "breach_phrase", delta: 0.08 },
  ];
  let positiveHits = 0;
  for (const entry of positivePhrases) {
    if (haystack.includes(entry.phrase)) {
      score += entry.delta;
      reasons.push(entry.reason);
      positiveHits += 1;
    }
  }

  const negativePhrases = [
    { phrase: "securities", reason: "securities_penalty", delta: -0.22 },
    { phrase: "derivative", reason: "derivative_penalty", delta: -0.22 },
    { phrase: "tax", reason: "tax_penalty", delta: -0.18 },
    { phrase: "patent", reason: "patent_penalty", delta: -0.18 },
    { phrase: "bankruptcy", reason: "bankruptcy_penalty", delta: -0.18 },
    { phrase: "criminal", reason: "criminal_penalty", delta: -0.18 },
    { phrase: "employment", reason: "employment_penalty", delta: -0.12 },
    { phrase: "patent", reason: "patent_penalty", delta: -0.22 },
    { phrase: "trademark", reason: "trademark_penalty", delta: -0.22 },
    { phrase: "copyright", reason: "copyright_penalty", delta: -0.18 },
    { phrase: "contract", reason: "contract_penalty", delta: -0.14 },
    { phrase: "tax", reason: "tax_penalty", delta: -0.18 },
  ];
  for (const entry of negativePhrases) {
    if (haystack.includes(entry.phrase)) {
      score += entry.delta;
      reasons.push(entry.reason);
    }
  }

  const tokenHits = hibpTokens.filter((token) => token.length >= 4 && haystack.includes(token));
  if (tokenHits.length > 0) {
    score += Math.min(0.08, tokenHits.length * 0.02);
    reasons.push("token_overlap");
  }

  if (positiveHits === 0) {
    score -= 0.18;
    reasons.push("missing_consumer_signal");
  }

  if (!reasons.includes("exact_hibp_name_in_case") && !reasons.includes("exact_domain_match") && !reasons.includes("data_breach_phrase")) {
    score -= 0.12;
    reasons.push("weak_primary_link");
  }

  const bounded = Math.max(0, Math.min(0.9999, score));
  return {
    confidenceScore: Math.round(bounded * 10000) / 10000,
    confidenceBand: bounded >= 0.75 ? "high" : bounded >= 0.55 ? "medium" : "low",
    matchReasons: Array.from(new Set(reasons)),
  };
}

function buildSearchQueries(row: BackfillQueueRow): string[] {
  const queries = new Set<string>();
  const hibpName = normalizeText(row.hibp_name);
  const domain = normalizeDomain(row.hibp_domain);
  const domainRoot = registrableRoot(domain);

  if (hibpName) {
    queries.add(`${hibpName} data breach`);
    queries.add(`${hibpName} privacy settlement`);
  }
  if (domainRoot && domainRoot.toLowerCase() !== hibpName.toLowerCase()) {
    queries.add(`${domainRoot} data breach`);
  }

  return Array.from(queries).slice(0, 3);
}

async function createRun(
  supabase: SupabaseClient,
  triggerType: "cron" | "manual" | "backfill",
): Promise<string> {
  const { data, error } = await supabase
    .from("settlement_source_runs")
    .insert({
      source_name: "courtlistener",
      trigger_type: triggerType,
      status: "running",
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return String(data?.id ?? "");
}

async function completeRun(
  supabase: SupabaseClient,
  runId: string,
  values: {
    status: "success" | "partial" | "failed";
    fetchedCount: number;
    upsertedCount: number;
    skippedCount: number;
    failedCount: number;
    errorSummary?: string | null;
  },
): Promise<void> {
  const { error } = await supabase
    .from("settlement_source_runs")
    .update({
      status: values.status,
      fetched_count: values.fetchedCount,
      upserted_count: values.upsertedCount,
      skipped_count: values.skippedCount,
      failed_count: values.failedCount,
      error_summary: values.errorSummary ?? null,
      finished_at: new Date().toISOString(),
    })
    .eq("id", runId);
  if (error) throw new Error(error.message);
}

async function logFailure(
  supabase: SupabaseClient,
  runId: string,
  values: {
    sourceRecordKey?: string | null;
    sourceUrl?: string | null;
    errorCode?: string | null;
    errorMessage: string;
  },
): Promise<void> {
  await supabase.from("settlement_source_failures").insert({
    run_id: runId,
    source_record_key: values.sourceRecordKey ?? null,
    source_url: values.sourceUrl ?? null,
    error_code: values.errorCode ?? null,
    error_message: values.errorMessage.slice(0, 500),
  });
}

async function loadQueueRows(
  supabase: SupabaseClient,
  limit: number,
  queueIds: string[],
): Promise<BackfillQueueRow[]> {
  if (queueIds.length > 0) {
    const { data, error } = await supabase
      .from("hibp_settlement_backfill_queue")
      .select("id,hibp_name,hibp_domain,hibp_pwn_count,hibp_rank_by_pwn,status,candidate_claim_id,source_url,notes")
      .in("id", queueIds)
      .order("hibp_rank_by_pwn", { ascending: true })
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []) as BackfillQueueRow[];
  }

  const query = supabase
    .from("hibp_settlement_backfill_queue")
    .select("id,hibp_name,hibp_domain,hibp_pwn_count,hibp_rank_by_pwn,status,candidate_claim_id,source_url,notes")
    .in("status", ["pending_research", "researching"])
    .order("hibp_rank_by_pwn", { ascending: true })
    .limit(limit);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as BackfillQueueRow[];
}

async function searchCourtListener(query: string): Promise<CourtListenerSearchResult[]> {
  const url = new URL("https://www.courtlistener.com/api/rest/v4/search/");
  url.searchParams.set("q", query);

  const headers: HeadersInit = {
    "Accept": "application/json",
  };
  const token = Deno.env.get("COURTLISTENER_API_TOKEN");
  if (token) {
    headers["Authorization"] = `Token ${token}`;
  }

  const response = await fetch(url.toString(), { headers });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`CourtListener search failed (${response.status}): ${body.slice(0, 240)}`);
  }

  const payload = (await response.json()) as CourtListenerSearchResponse;
  return (payload.results ?? []).slice(0, SEARCH_RESULTS_PER_QUERY);
}

function normalizeLead(
  queueRow: BackfillQueueRow,
  searchQuery: string,
  result: CourtListenerSearchResult,
): NormalizedLead | null {
  const caseName = normalizeText(result.caseNameFull || result.caseName);
  const absoluteUrl = normalizeText(result.absolute_url);
  if (!caseName || !absoluteUrl) return null;

  const scoring = scoreLead({ queueRow, searchQuery, result });
  const docketId = Number.isFinite(result.docket_id) ? Number(result.docket_id) : null;
  const clusterId = Number.isFinite(result.cluster_id) ? Number(result.cluster_id) : null;
  const sourceRecordKey = docketId
    ? `courtlistener:docket:${docketId}`
    : clusterId
      ? `courtlistener:cluster:${clusterId}`
      : `courtlistener:url:${absoluteUrl}`;

  return {
    searchQuery,
    sourceRecordKey,
    absoluteUrl: absoluteUrl.startsWith("http")
      ? absoluteUrl
      : `https://www.courtlistener.com${absoluteUrl}`,
    caseName,
    docketId,
    clusterId,
    docketNumber: normalizeText(result.docketNumber) || null,
    court: normalizeText(result.court_citation_string || result.court) || null,
    courtId: normalizeText(result.court_id) || null,
    dateFiled: normalizeText(result.dateFiled) || null,
    snippet: normalizeText(result.snippet) || null,
    confidenceScore: scoring.confidenceScore,
    confidenceBand: scoring.confidenceBand,
    matchReasons: scoring.matchReasons,
    rawPayload: result as Record<string, unknown>,
  };
}

async function upsertLeadArtifacts(
  supabase: SupabaseClient,
  runId: string,
  queueRow: BackfillQueueRow,
  leads: NormalizedLead[],
): Promise<{ leadCount: number; sourceCount: number }> {
  if (leads.length === 0) return { leadCount: 0, sourceCount: 0 };

  const sourceRows = leads.map((lead) => ({
    claim_id: queueRow.candidate_claim_id,
    source_class: "court",
    source_name: "courtlistener",
    source_url: lead.absoluteUrl,
    source_record_key: lead.sourceRecordKey,
    trust_score: lead.confidenceScore,
    fetched_at: new Date().toISOString(),
    raw_payload: lead.rawPayload,
  }));

  const { error: sourceError } = await supabase
    .from("settlement_sources")
    .upsert(sourceRows, { onConflict: "source_name,source_record_key" });
  if (sourceError) throw new Error(sourceError.message);

  const leadRows = leads.map((lead) => ({
    run_id: runId,
    backfill_queue_id: queueRow.id,
    claim_id: queueRow.candidate_claim_id,
    source_record_key: lead.sourceRecordKey,
    hibp_name: queueRow.hibp_name,
    hibp_domain: queueRow.hibp_domain,
    search_query: lead.searchQuery,
    courtlistener_cluster_id: lead.clusterId,
    courtlistener_docket_id: lead.docketId,
    case_name: lead.caseName,
    docket_number: lead.docketNumber,
    court: lead.court,
    court_id: lead.courtId,
    date_filed: lead.dateFiled,
    absolute_url: lead.absoluteUrl,
    snippet: lead.snippet,
    confidence_score: lead.confidenceScore,
    confidence_band: lead.confidenceBand,
    match_reasons: lead.matchReasons,
    raw_payload: lead.rawPayload,
  }));

  const { error: leadError } = await supabase
    .from("courtlistener_research_leads")
    .upsert(leadRows, { onConflict: "backfill_queue_id,source_record_key" });
  if (leadError) throw new Error(leadError.message);

  const bestLead = leads
    .slice()
    .sort((a, b) => b.confidenceScore - a.confidenceScore)[0];

  if (bestLead) {
    await supabase
      .from("hibp_settlement_backfill_queue")
      .update({
        status: "researching",
        source_url: bestLead.absoluteUrl,
      })
      .eq("id", queueRow.id)
      .in("status", ["pending_research", "researching"]);
  }

  return { leadCount: leadRows.length, sourceCount: sourceRows.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (!hasServiceAccess(req)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const startedAt = Date.now();
  const supabase = getServiceClient();
  const body = parseBody(await req.json().catch(() => ({})));
  const limit = normalizeInt(body.limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
  const queueIds = Array.isArray(body.queueIds)
    ? body.queueIds.map((value) => String(value ?? "").trim()).filter(Boolean)
    : [];
  const dryRun = Boolean(body.dryRun);
  const triggerType = body.triggerType ?? "manual";

  let runId = "";
  let fetchedCount = 0;
  let upsertedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  let errorSummary: string | null = null;
  const summaries: Array<Record<string, unknown>> = [];

  try {
    if (!dryRun) {
      runId = await createRun(supabase, triggerType);
    }

    const queueRows = await loadQueueRows(supabase, limit, queueIds);
    for (const row of queueRows) {
      const perRowResults: NormalizedLead[] = [];
      const seenKeys = new Set<string>();
      const queries = buildSearchQueries(row);

      for (const searchQuery of queries) {
        try {
          const results = await searchCourtListener(searchQuery);
          fetchedCount += results.length;

          for (const result of results) {
            const lead = normalizeLead(row, searchQuery, result);
            if (!lead) {
              skippedCount += 1;
              continue;
            }
            if (seenKeys.has(lead.sourceRecordKey)) {
              skippedCount += 1;
              continue;
            }
            seenKeys.add(lead.sourceRecordKey);
            perRowResults.push(lead);
          }
        } catch (error) {
          failedCount += 1;
          const message = asErrorMessage(error);
          if (!dryRun && runId) {
            await logFailure(supabase, runId, {
              sourceRecordKey: `query:${searchQuery}`,
              sourceUrl: "https://www.courtlistener.com/api/rest/v4/search/",
              errorCode: "search_failed",
              errorMessage: message,
            });
          }
        }
      }

      const strongLeads = perRowResults
        .filter((lead) => lead.confidenceScore >= 0.45)
        .sort((a, b) => b.confidenceScore - a.confidenceScore)
        .slice(0, SEARCH_RESULTS_PER_QUERY);

      summaries.push({
        queueId: row.id,
        hibpName: row.hibp_name,
        queries,
        hits: strongLeads.length,
        topLead: strongLeads[0]?.caseName ?? null,
        topConfidence: strongLeads[0]?.confidenceScore ?? null,
      });

      if (strongLeads.length === 0) {
        skippedCount += 1;
        continue;
      }

      if (!dryRun && runId) {
        const persisted = await upsertLeadArtifacts(supabase, runId, row, strongLeads);
        upsertedCount += persisted.leadCount;
      }
    }

    if (!dryRun && runId) {
      const finalStatus = failedCount > 0 ? (upsertedCount > 0 ? "partial" : "failed") : "success";
      await completeRun(supabase, runId, {
        status: finalStatus,
        fetchedCount,
        upsertedCount,
        skippedCount,
        failedCount,
      });
    }

    return new Response(JSON.stringify({
      ok: true,
      runId: dryRun ? null : runId,
      dryRun,
      fetchedCount,
      upsertedCount,
      skippedCount,
      failedCount,
      summaries,
      durationMs: Date.now() - startedAt,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    errorSummary = asErrorMessage(error);
    if (!dryRun && runId) {
      await completeRun(supabase, runId, {
        status: upsertedCount > 0 ? "partial" : "failed",
        fetchedCount,
        upsertedCount,
        skippedCount,
        failedCount: failedCount + 1,
        errorSummary,
      }).catch(() => {});
      await logFailure(supabase, runId, {
        errorCode: "fatal",
        errorMessage: errorSummary,
      }).catch(() => {});
    }

    return new Response(JSON.stringify({
      ok: false,
      error: errorSummary,
      runId: dryRun ? null : runId,
      fetchedCount,
      upsertedCount,
      skippedCount,
      failedCount: failedCount + 1,
      summaries,
      durationMs: Date.now() - startedAt,
    }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
