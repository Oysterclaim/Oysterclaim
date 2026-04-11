import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getAuthHeader, getUserId } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type WindowKey = "24h" | "7d" | "30d";

const WINDOW_CONFIG: Record<WindowKey, { interval: string; days: number }> = {
  "24h": { interval: "24 hours", days: 1 },
  "7d": { interval: "7 days", days: 7 },
  "30d": { interval: "30 days", days: 30 },
};

type RequestPayload = {
  window?: string;
  claimId?: string;
  platform?: string;
  appVersion?: string;
  eventGroup?: string;
};

type RunnerDailyRow = {
  day: string;
  claim_id: string | null;
  platform: string | null;
  app_version: string | null;
  runner_sessions_started: number | string | null;
  submit_attested_sessions: number | string | null;
  allowlist_blocked_sessions: number | string | null;
  browser_handoff_sessions: number | string | null;
  run_error_sessions: number | string | null;
};

type QueueDailyRow = {
  day: string;
  platform: string | null;
  app_version: string | null;
  queue_add_attempted: number | string | null;
  queue_add_failed: number | string | null;
};

type SubmissionDailyRow = {
  day: string;
  claim_id: string | null;
  users_submitted: number | string | null;
};

type DailyAggregate = {
  day: string;
  runner_sessions_started: number;
  submit_attested_sessions: number;
  allowlist_blocked_sessions: number;
  browser_handoff_sessions: number;
  run_error_sessions: number;
  queue_add_attempted: number;
  queue_add_failed: number;
  user_submitted_claims: number;
};

type DrilldownRow = {
  claim_id: string | null;
  event_group: string | null;
  error_type: string | null;
  host: string | null;
  app_version: string | null;
  sessions_affected: number | string | null;
  events_count: number | string | null;
  last_seen_at: string | null;
};

type AccessAuditStatus = "ok" | "unauthorized" | "forbidden" | "error";

function normalizeOptional(value: unknown): string | null {
  const trimmed = String(value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeWindow(raw: unknown): WindowKey | null {
  const value = String(raw ?? "").trim().toLowerCase();
  if (value === "24h" || value === "7d" || value === "30d") return value;
  return null;
}

async function parsePayload(req: Request): Promise<RequestPayload> {
  if (req.method !== "POST") return {};
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) return {};
  try {
    const raw = await req.json();
    if (!raw || typeof raw !== "object") return {};
    return raw as RequestPayload;
  } catch {
    return {};
  }
}

function toNumber(value: number | string | null | undefined): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function rate(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Number((numerator / denominator).toFixed(5));
}

function dayKeyFromDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function buildDayKeys(days: number): string[] {
  const keys: string[] = [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    keys.push(dayKeyFromDate(d));
  }
  return keys;
}

function firstIpFromForwardedHeader(raw: string | null): string | null {
  const first = String(raw ?? "").split(",")[0]?.trim();
  return first ? first : null;
}

async function logDashboardAccess(params: {
  req: Request;
  supabaseUrl: string | null;
  serviceRoleKey: string | null;
  userId: string | null;
  status: AccessAuditStatus;
  filters?: Record<string, unknown>;
  note?: string;
}) {
  const { req, supabaseUrl, serviceRoleKey, userId, status, filters = {}, note } = params;
  if (!supabaseUrl || !serviceRoleKey) return;

  try {
    const url = new URL(req.url);
    const auditClient = createClient(supabaseUrl, serviceRoleKey);
    const requestContext = {
      method: req.method,
      path: url.pathname,
      user_agent: req.headers.get("user-agent"),
      forwarded_for: req.headers.get("x-forwarded-for"),
      client_ip: firstIpFromForwardedHeader(req.headers.get("x-forwarded-for")),
      cf_ray: req.headers.get("cf-ray"),
      note: note ?? null,
    };

    await auditClient.from("ops_dashboard_access_log").insert({
      user_id: userId,
      endpoint: "ops-metrics-snapshot",
      status,
      request_filters: filters,
      request_context: requestContext,
    });
  } catch (error) {
    console.warn("[ops-metrics-snapshot] access audit insert failed:", String(error ?? "unknown error"));
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "GET" && req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey) {
    return Response.json(
      { error: "Server misconfiguration: missing Supabase URL or anon key." },
      { status: 500, headers: corsHeaders },
    );
  }

  const authToken = getAuthHeader(req);
  const userId = await getUserId(req);
  if (!authToken || !userId) {
    await logDashboardAccess({
      req,
      supabaseUrl,
      serviceRoleKey,
      userId,
      status: "unauthorized",
      note: "missing_or_invalid_user_session",
    });
    return Response.json(
      { error: "Unauthorized. Provide a valid user session token." },
      { status: 401, headers: corsHeaders },
    );
  }

  const payload = await parsePayload(req);
  const url = new URL(req.url);
  const queryWindow = normalizeOptional(url.searchParams.get("window"));
  const payloadWindow = normalizeOptional(payload.window);
  const resolvedWindow = normalizeWindow(queryWindow ?? payloadWindow ?? "7d");
  if (!resolvedWindow) {
    await logDashboardAccess({
      req,
      supabaseUrl,
      serviceRoleKey,
      userId,
      status: "error",
      filters: {
        window: queryWindow ?? payloadWindow ?? null,
      },
      note: "invalid_window",
    });
    return Response.json(
      { error: "Invalid window. Use one of: 24h, 7d, 30d." },
      { status: 400, headers: corsHeaders },
    );
  }

  const claimId = normalizeOptional(url.searchParams.get("claim_id")) ?? normalizeOptional(payload.claimId);
  const platform = normalizeOptional(url.searchParams.get("platform")) ?? normalizeOptional(payload.platform);
  const appVersion = normalizeOptional(url.searchParams.get("app_version")) ?? normalizeOptional(payload.appVersion);
  const eventGroup =
    normalizeOptional(url.searchParams.get("event_group")) ?? normalizeOptional(payload.eventGroup);
  const auditFilters = {
    window: resolvedWindow,
    claim_id: claimId,
    platform,
    app_version: appVersion,
    event_group: eventGroup,
  };

  const supabase = createClient(supabaseUrl, anonKey, {
    global: {
      headers: { Authorization: `Bearer ${authToken}` },
    },
  });

  const { data: snapshotData, error: snapshotError } = await supabase.rpc("ops_kpi_snapshot_v1", {
    p_window: WINDOW_CONFIG[resolvedWindow].interval,
    p_claim_id: claimId,
    p_platform: platform,
    p_app_version: appVersion,
  });

  if (snapshotError) {
    const lower = (snapshotError.message ?? "").toLowerCase();
    const isForbidden =
      snapshotError.code === "42501" ||
      lower.includes("permission denied") ||
      lower.includes("not authorized") ||
      lower.includes("admin") ||
      lower.includes("forbidden");
    await logDashboardAccess({
      req,
      supabaseUrl,
      serviceRoleKey,
      userId,
      status: isForbidden ? "forbidden" : "error",
      filters: auditFilters,
      note: isForbidden ? "forbidden_admin_required" : "snapshot_query_failed",
    });
    return Response.json(
      { error: isForbidden ? "Forbidden. Admin access required." : "Failed to fetch KPI snapshot." },
      { status: isForbidden ? 403 : 500, headers: corsHeaders },
    );
  }

  const snapshot = Array.isArray(snapshotData) ? snapshotData[0] ?? null : snapshotData ?? null;
  const dayKeys = buildDayKeys(WINDOW_CONFIG[resolvedWindow].days);
  const startDay = dayKeys[0];
  const endDay = dayKeys[dayKeys.length - 1];

  const { data: drilldownRaw, error: drilldownError } = await supabase.rpc("ops_kpi_drilldown_v1", {
    p_window: WINDOW_CONFIG[resolvedWindow].interval,
    p_claim_id: claimId,
    p_platform: platform,
    p_app_version: appVersion,
    p_event_group: eventGroup,
  });

  const queryClient =
    serviceRoleKey && serviceRoleKey.length > 0 ? createClient(supabaseUrl, serviceRoleKey) : supabase;

  let runnerQuery = queryClient
    .from("ops_runner_kpi_daily_v1")
    .select(
      "day,claim_id,platform,app_version,runner_sessions_started,submit_attested_sessions,allowlist_blocked_sessions,browser_handoff_sessions,run_error_sessions",
    )
    .gte("day", startDay)
    .lte("day", endDay);
  if (claimId) runnerQuery = runnerQuery.eq("claim_id", claimId);
  if (platform) runnerQuery = runnerQuery.eq("platform", platform);
  if (appVersion) runnerQuery = runnerQuery.eq("app_version", appVersion);

  let queueQuery = queryClient
    .from("ops_queue_add_daily_v1")
    .select("day,platform,app_version,queue_add_attempted,queue_add_failed")
    .gte("day", startDay)
    .lte("day", endDay);
  if (platform) queueQuery = queueQuery.eq("platform", platform);
  if (appVersion) queueQuery = queueQuery.eq("app_version", appVersion);

  let submissionQuery = queryClient
    .from("ops_user_claim_submissions_daily_v1")
    .select("day,claim_id,users_submitted")
    .gte("day", startDay)
    .lte("day", endDay);
  if (claimId) submissionQuery = submissionQuery.eq("claim_id", claimId);

  const [
    { data: runnerRowsRaw, error: runnerError },
    { data: queueRowsRaw, error: queueError },
    { data: submissionRowsRaw, error: submissionError },
  ] = await Promise.all([runnerQuery, queueQuery, submissionQuery]);

  if (runnerError || queueError || submissionError) {
    const warningParts = [
      runnerError ? "runner trends unavailable" : null,
      queueError ? "queue trends unavailable" : null,
      submissionError ? "submission trends unavailable" : null,
      drilldownError ? "drilldown unavailable" : null,
    ].filter(Boolean);

    await logDashboardAccess({
      req,
      supabaseUrl,
      serviceRoleKey,
      userId,
      status: "error",
      filters: auditFilters,
      note: "trend_query_partial_failure",
    });
    return Response.json(
      {
        ok: true,
        filters: auditFilters,
        snapshot,
        trends: { daily: [] },
        top_failing_claims: [],
        lookup: { claims: [], platforms: [], app_versions: [] },
        drilldown_rows: [],
        warning: warningParts.join("; "),
      },
      { headers: corsHeaders },
    );
  }

  const runnerRows = (runnerRowsRaw ?? []) as RunnerDailyRow[];
  const queueRows = (queueRowsRaw ?? []) as QueueDailyRow[];
  const submissionRows = (submissionRowsRaw ?? []) as SubmissionDailyRow[];
  const drilldownRows = (drilldownRaw ?? []) as DrilldownRow[];

  const dailyMap = new Map<string, DailyAggregate>();
  for (const day of dayKeys) {
    dailyMap.set(day, {
      day,
      runner_sessions_started: 0,
      submit_attested_sessions: 0,
      allowlist_blocked_sessions: 0,
      browser_handoff_sessions: 0,
      run_error_sessions: 0,
      queue_add_attempted: 0,
      queue_add_failed: 0,
      user_submitted_claims: 0,
    });
  }

  for (const row of runnerRows) {
    const day = String(row.day ?? "").slice(0, 10);
    if (!day) continue;
    const existing = dailyMap.get(day);
    if (!existing) continue;
    existing.runner_sessions_started += toNumber(row.runner_sessions_started);
    existing.submit_attested_sessions += toNumber(row.submit_attested_sessions);
    existing.allowlist_blocked_sessions += toNumber(row.allowlist_blocked_sessions);
    existing.browser_handoff_sessions += toNumber(row.browser_handoff_sessions);
    existing.run_error_sessions += toNumber(row.run_error_sessions);
  }

  for (const row of queueRows) {
    const day = String(row.day ?? "").slice(0, 10);
    if (!day) continue;
    const existing = dailyMap.get(day);
    if (!existing) continue;
    existing.queue_add_attempted += toNumber(row.queue_add_attempted);
    existing.queue_add_failed += toNumber(row.queue_add_failed);
  }

  for (const row of submissionRows) {
    const day = String(row.day ?? "").slice(0, 10);
    if (!day) continue;
    const existing = dailyMap.get(day);
    if (!existing) continue;
    existing.user_submitted_claims += toNumber(row.users_submitted);
  }

  const daily = Array.from(dailyMap.values()).map((row) => ({
    ...row,
    submit_attestation_rate: rate(row.submit_attested_sessions, row.runner_sessions_started),
    allowlist_block_rate: rate(row.allowlist_blocked_sessions, row.runner_sessions_started),
    browser_handoff_rate: rate(row.browser_handoff_sessions, row.runner_sessions_started),
    run_error_rate: rate(row.run_error_sessions, row.runner_sessions_started),
    queue_add_failure_rate: rate(row.queue_add_failed, row.queue_add_attempted),
  }));

  const topClaimMap = new Map<
    string,
    {
      claim_id: string;
      runner_sessions_started: number;
      submit_attested_sessions: number;
      allowlist_blocked_sessions: number;
      browser_handoff_sessions: number;
      run_error_sessions: number;
      user_submitted_claims: number;
    }
  >();

  for (const row of runnerRows) {
    const claimKey = normalizeOptional(row.claim_id) ?? "unknown";
    const existing = topClaimMap.get(claimKey) ?? {
      claim_id: claimKey,
      runner_sessions_started: 0,
      submit_attested_sessions: 0,
      allowlist_blocked_sessions: 0,
      browser_handoff_sessions: 0,
      run_error_sessions: 0,
      user_submitted_claims: 0,
    };
    existing.runner_sessions_started += toNumber(row.runner_sessions_started);
    existing.submit_attested_sessions += toNumber(row.submit_attested_sessions);
    existing.allowlist_blocked_sessions += toNumber(row.allowlist_blocked_sessions);
    existing.browser_handoff_sessions += toNumber(row.browser_handoff_sessions);
    existing.run_error_sessions += toNumber(row.run_error_sessions);
    topClaimMap.set(claimKey, existing);
  }

  for (const row of submissionRows) {
    const claimKey = normalizeOptional(row.claim_id) ?? "unknown";
    const existing = topClaimMap.get(claimKey) ?? {
      claim_id: claimKey,
      runner_sessions_started: 0,
      submit_attested_sessions: 0,
      allowlist_blocked_sessions: 0,
      browser_handoff_sessions: 0,
      run_error_sessions: 0,
      user_submitted_claims: 0,
    };
    existing.user_submitted_claims += toNumber(row.users_submitted);
    topClaimMap.set(claimKey, existing);
  }

  const topFailingClaims = Array.from(topClaimMap.values())
    .map((row) => ({
      ...row,
      submit_attestation_rate: rate(row.submit_attested_sessions, row.runner_sessions_started),
      allowlist_block_rate: rate(row.allowlist_blocked_sessions, row.runner_sessions_started),
      browser_handoff_rate: rate(row.browser_handoff_sessions, row.runner_sessions_started),
      run_error_rate: rate(row.run_error_sessions, row.runner_sessions_started),
    }))
    .sort((a, b) => {
      if (b.run_error_rate !== a.run_error_rate) return b.run_error_rate - a.run_error_rate;
      if (b.allowlist_block_rate !== a.allowlist_block_rate) return b.allowlist_block_rate - a.allowlist_block_rate;
      if (b.browser_handoff_rate !== a.browser_handoff_rate) return b.browser_handoff_rate - a.browser_handoff_rate;
      return b.runner_sessions_started - a.runner_sessions_started;
    })
    .slice(0, 15);

  const claimSet = new Set<string>();
  const platformSet = new Set<string>();
  const appVersionSet = new Set<string>();

  for (const row of runnerRows) {
    const claim = normalizeOptional(row.claim_id);
    const p = normalizeOptional(row.platform);
    const v = normalizeOptional(row.app_version);
    if (claim) claimSet.add(claim);
    if (p) platformSet.add(p);
    if (v) appVersionSet.add(v);
  }
  for (const row of submissionRows) {
    const claim = normalizeOptional(row.claim_id);
    if (claim) claimSet.add(claim);
  }
  for (const row of queueRows) {
    const p = normalizeOptional(row.platform);
    const v = normalizeOptional(row.app_version);
    if (p) platformSet.add(p);
    if (v) appVersionSet.add(v);
  }

  const drilldownClaimSet = new Set<string>();
  const drilldownHostSet = new Set<string>();
  const drilldownErrorTypeSet = new Set<string>();
  const drilldownEventGroupSet = new Set<string>();
  for (const row of drilldownRows) {
    const claim = normalizeOptional(row.claim_id);
    const host = normalizeOptional(row.host);
    const errorType = normalizeOptional(row.error_type);
    const group = normalizeOptional(row.event_group);
    if (claim) drilldownClaimSet.add(claim);
    if (host) drilldownHostSet.add(host);
    if (errorType) drilldownErrorTypeSet.add(errorType);
    if (group) drilldownEventGroupSet.add(group);
  }

  const warningParts = [drilldownError ? "drilldown unavailable" : null].filter(Boolean);

  await logDashboardAccess({
    req,
    supabaseUrl,
    serviceRoleKey,
    userId,
    status: "ok",
    filters: auditFilters,
    note: drilldownError ? "drilldown_partial_failure" : "success",
  });

  return Response.json(
    {
      ok: true,
      filters: auditFilters,
      snapshot,
      trends: {
        daily,
      },
      top_failing_claims: topFailingClaims,
      lookup: {
        claims: Array.from(claimSet).sort((a, b) => a.localeCompare(b)),
        platforms: Array.from(platformSet).sort((a, b) => a.localeCompare(b)),
        app_versions: Array.from(appVersionSet).sort((a, b) => a.localeCompare(b)),
      },
      drilldown_rows: drilldownRows,
      drilldown_lookup: {
        claims: Array.from(drilldownClaimSet).sort((a, b) => a.localeCompare(b)),
        hosts: Array.from(drilldownHostSet).sort((a, b) => a.localeCompare(b)),
        error_types: Array.from(drilldownErrorTypeSet).sort((a, b) => a.localeCompare(b)),
        event_groups: Array.from(drilldownEventGroupSet).sort((a, b) => a.localeCompare(b)),
      },
      warning: warningParts.length ? warningParts.join("; ") : null,
    },
    { headers: corsHeaders },
  );
});
