import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getUserId } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};

type ScanBody = {
  userId?: string;
  firstName?: string;
  lastName?: string;
  stateCode?: string;
  city?: string;
  maxResults?: number;
};

type ProviderRecord = {
  sourceRef?: string;
  ownerName?: string;
  holderName?: string;
  propertyType?: string;
  city?: string;
  stateCode?: string;
  amountCents?: number;
  amount?: number;
  currency?: string;
  sourceUrl?: string;
  raw?: Record<string, unknown>;
};

type ProviderResponse = {
  results?: ProviderRecord[];
};

function asErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return String(err ?? "Unknown error");
}

function normalizeInt(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function normalizeName(value: string | null | undefined): string {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizeStateCode(value: string | null | undefined): string {
  const stateCode = String(value ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(stateCode) ? stateCode : "";
}

function normalizeCity(value: string | null | undefined): string {
  return normalizeName(value).toLowerCase();
}

function nameTokens(value: string): string[] {
  return normalizeName(value)
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length > 0);
}

function parseBody(raw: unknown): ScanBody {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as ScanBody;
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

  const expected = Deno.env.get("UNCLAIMED_PROPERTY_SYNC_SECRET");
  if (!expected) return false;
  const provided = req.headers.get("x-sync-secret");
  return Boolean(provided && provided === expected);
}

function getServiceSupabaseClient(): SupabaseClient {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  }
  return createClient(supabaseUrl, serviceRoleKey);
}

function firstInitial(value: string): string {
  return normalizeName(value).slice(0, 1).toLowerCase();
}

function scoreNameMatch(args: {
  queryFirst: string;
  queryLast: string;
  queryCity: string;
  candidateOwner: string;
  candidateCity: string;
}): { confidence: number; reasons: string[] } {
  const reasons: string[] = [];
  let confidence = 0.25;

  const qFirst = normalizeName(args.queryFirst).toLowerCase();
  const qLast = normalizeName(args.queryLast).toLowerCase();
  const qCity = normalizeCity(args.queryCity);
  const owner = normalizeName(args.candidateOwner).toLowerCase();
  const cCity = normalizeCity(args.candidateCity);

  const ownerTokens = nameTokens(owner);
  const ownerSet = new Set(ownerTokens);
  const ownerJoined = ownerTokens.join(" ");

  if (qFirst && qLast && (ownerJoined === `${qFirst} ${qLast}` || ownerJoined === `${qLast} ${qFirst}`)) {
    confidence += 0.50;
    reasons.push("exact_name");
  } else {
    if (qLast && ownerSet.has(qLast)) {
      confidence += 0.35;
      reasons.push("last_name_match");
    }
    if (qFirst && ownerSet.has(qFirst)) {
      confidence += 0.25;
      reasons.push("first_name_match");
    } else if (qFirst && firstInitial(qFirst) && owner.includes(`${firstInitial(qFirst)}.`)) {
      confidence += 0.15;
      reasons.push("first_initial_match");
    }
  }

  if (qCity && cCity) {
    if (qCity === cCity) {
      confidence += 0.08;
      reasons.push("city_match");
    } else {
      confidence -= 0.05;
      reasons.push("city_mismatch");
    }
  }

  const bounded = Math.max(0, Math.min(0.9999, confidence));
  return {
    confidence: Math.round(bounded * 10000) / 10000,
    reasons,
  };
}

function confidenceBand(confidence: number): "high" | "medium" | "low" {
  if (confidence >= 0.9) return "high";
  if (confidence >= 0.72) return "medium";
  return "low";
}

async function getManualSearchUrl(supabase: SupabaseClient, stateCode: string): Promise<string> {
  const { data, error } = await supabase
    .from("unclaimed_property_sources")
    .select("search_url")
    .eq("state_code", stateCode)
    .eq("is_active", true)
    .maybeSingle();

  if (error) throw new Error(error.message);
  const url = String(data?.search_url ?? "").trim();
  return url || "https://www.missingmoney.com/app/search";
}

async function createRun(
  supabase: SupabaseClient,
  payload: {
    userId: string;
    stateCode: string;
    requestedName: string;
    requestedCity: string | null;
    manualSearchUrl: string;
  },
): Promise<string> {
  const { data, error } = await supabase
    .from("unclaimed_property_search_runs")
    .insert({
      user_id: payload.userId,
      state_code: payload.stateCode,
      requested_name: payload.requestedName,
      requested_city: payload.requestedCity,
      provider: "proxy_or_manual",
      status: "running",
      manual_search_url: payload.manualSearchUrl,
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
    status: "completed" | "manual_review_required" | "failed";
    matchCount: number;
    summary: Record<string, unknown>;
    errorText?: string | null;
  },
): Promise<void> {
  const { error } = await supabase
    .from("unclaimed_property_search_runs")
    .update({
      status: values.status,
      match_count: values.matchCount,
      summary: values.summary,
      error_text: values.errorText ?? null,
      completed_at: new Date().toISOString(),
    })
    .eq("id", runId);
  if (error) throw new Error(error.message);
}

async function upsertMatches(
  supabase: SupabaseClient,
  rows: Array<Record<string, unknown>>,
): Promise<number> {
  if (!rows.length) return 0;
  const { error } = await supabase
    .from("unclaimed_property_matches")
    .upsert(rows, { onConflict: "user_id,state_code,source_ref" });
  if (error) throw new Error(error.message);
  return rows.length;
}

function parseAmountCents(record: ProviderRecord): number | null {
  if (Number.isFinite(record.amountCents) && Number(record.amountCents) >= 0) {
    return Math.round(Number(record.amountCents));
  }
  if (Number.isFinite(record.amount) && Number(record.amount) >= 0) {
    return Math.round(Number(record.amount) * 100);
  }
  return null;
}

function makeSourceRef(record: ProviderRecord): string {
  const explicit = normalizeName(record.sourceRef);
  if (explicit) return explicit.slice(0, 180);
  const fallback = [
    normalizeName(record.ownerName),
    normalizeName(record.holderName),
    normalizeName(record.propertyType),
    normalizeName(record.city),
    String(parseAmountCents(record) ?? ""),
  ]
    .filter((part) => part.length > 0)
    .join("|");
  return fallback.slice(0, 180) || crypto.randomUUID();
}

async function callProvider(args: {
  proxyUrl: string;
  proxyKey: string | null;
  firstName: string;
  lastName: string;
  stateCode: string;
  city: string;
  maxResults: number;
}): Promise<ProviderRecord[]> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (args.proxyKey) headers["x-api-key"] = args.proxyKey;

  const res = await fetch(args.proxyUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      firstName: args.firstName,
      lastName: args.lastName,
      stateCode: args.stateCode,
      city: args.city || undefined,
      maxResults: args.maxResults,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as ProviderResponse;
  if (!res.ok) {
    const errorText =
      typeof payload === "object" && payload !== null
        ? JSON.stringify(payload).slice(0, 400)
        : `Provider status ${res.status}`;
    throw new Error(`Unclaimed property provider failed: ${errorText}`);
  }

  const rows = Array.isArray(payload.results) ? payload.results : [];
  return rows;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  }

  const rawBody = await req.json().catch(() => ({}));
  const body = parseBody(rawBody);

  const serviceAccess = hasServiceAccess(req);
  const authUserId = await getUserId(req);
  const requestedUserId = normalizeName(body.userId);

  if (!serviceAccess && !authUserId) {
    return Response.json(
      { error: "Unauthorized. Provide user JWT or service secret." },
      { status: 401, headers: corsHeaders },
    );
  }

  if (!serviceAccess && requestedUserId && requestedUserId !== authUserId) {
    return Response.json(
      { error: "Forbidden. You can only run scans for your own user." },
      { status: 403, headers: corsHeaders },
    );
  }

  const userId = serviceAccess ? requestedUserId || authUserId || "" : authUserId || "";
  if (!userId) {
    return Response.json({ error: "Missing user id." }, { status: 400, headers: corsHeaders });
  }

  const firstName = normalizeName(body.firstName);
  const lastName = normalizeName(body.lastName);
  const stateCode = normalizeStateCode(body.stateCode);
  const city = normalizeName(body.city);
  const maxResults = normalizeInt(body.maxResults, 40, 1, 100);

  if (!firstName || !lastName || !stateCode) {
    return Response.json(
      { error: "firstName, lastName, and stateCode are required." },
      { status: 400, headers: corsHeaders },
    );
  }

  const requestedName = `${firstName} ${lastName}`.trim();
  const supabase = getServiceSupabaseClient();

  let runId = "";
  try {
    const manualSearchUrl = await getManualSearchUrl(supabase, stateCode);
    runId = await createRun(supabase, {
      userId,
      stateCode,
      requestedName,
      requestedCity: city || null,
      manualSearchUrl,
    });

    const proxyUrl = normalizeName(Deno.env.get("UNCLAIMED_PROPERTY_PROXY_URL"));
    const proxyKey = normalizeName(Deno.env.get("UNCLAIMED_PROPERTY_PROXY_KEY")) || null;

    if (!proxyUrl) {
      await completeRun(supabase, runId, {
        status: "manual_review_required",
        matchCount: 0,
        summary: {
          mode: "manual_only",
          reason: "proxy_not_configured",
          manual_search_url: manualSearchUrl,
        },
      });

      return Response.json(
        {
          ok: true,
          runId,
          status: "manual_review_required",
          manualSearchUrl,
          matches: [],
          summary: {
            total: 0,
            high: 0,
            medium: 0,
            low: 0,
          },
        },
        { headers: corsHeaders },
      );
    }

    const providerRows = await callProvider({
      proxyUrl,
      proxyKey,
      firstName,
      lastName,
      stateCode,
      city,
      maxResults,
    });

    const preparedRows: Array<Record<string, unknown>> = [];
    let high = 0;
    let medium = 0;
    let low = 0;

    for (const raw of providerRows) {
      const ownerName = normalizeName(raw.ownerName);
      if (!ownerName) continue;

      const candidateCity = normalizeName(raw.city);
      const { confidence, reasons } = scoreNameMatch({
        queryFirst: firstName,
        queryLast: lastName,
        queryCity: city,
        candidateOwner: ownerName,
        candidateCity,
      });

      if (confidence < 0.5) continue;

      const band = confidenceBand(confidence);
      if (band === "high") high += 1;
      else if (band === "medium") medium += 1;
      else low += 1;

      preparedRows.push({
        run_id: runId,
        user_id: userId,
        state_code: stateCode,
        owner_name: ownerName,
        holder_name: normalizeName(raw.holderName) || null,
        property_type: normalizeName(raw.propertyType) || null,
        reported_city: candidateCity || null,
        amount_cents: parseAmountCents(raw),
        currency: normalizeName(raw.currency).toUpperCase() || "USD",
        source_ref: makeSourceRef(raw),
        source_url: normalizeName(raw.sourceUrl) || null,
        confidence,
        confidence_band: band,
        review_status: band === "low" ? "manual_review" : "candidate",
        reason: {
          score_reasons: reasons,
          name_query: requestedName,
          city_query: city || null,
        },
        raw_data: raw.raw && typeof raw.raw === "object" ? raw.raw : raw,
      });
    }

    const upserted = await upsertMatches(supabase, preparedRows);
    const summary = {
      mode: "proxy",
      total: upserted,
      high,
      medium,
      low,
      manual_search_url: manualSearchUrl,
    };

    await completeRun(supabase, runId, {
      status: "completed",
      matchCount: upserted,
      summary,
    });

    return Response.json(
      {
        ok: true,
        runId,
        status: "completed",
        manualSearchUrl,
        summary,
        matches: preparedRows
          .slice(0, 25)
          .map((row) => ({
            ownerName: row.owner_name,
            holderName: row.holder_name,
            propertyType: row.property_type,
            city: row.reported_city,
            amountCents: row.amount_cents,
            confidence: row.confidence,
            confidenceBand: row.confidence_band,
            reviewStatus: row.review_status,
            sourceUrl: row.source_url,
          })),
      },
      { headers: corsHeaders },
    );
  } catch (err) {
    const errorMessage = asErrorMessage(err);
    if (runId) {
      try {
        await completeRun(supabase, runId, {
          status: "failed",
          matchCount: 0,
          summary: {
            mode: "proxy",
            reason: "scan_failed",
          },
          errorText: errorMessage,
        });
      } catch {
        // ignore in error path
      }
    }
    return Response.json(
      {
        ok: false,
        runId: runId || null,
        error: errorMessage,
      },
      { status: 500, headers: corsHeaders },
    );
  }
});
