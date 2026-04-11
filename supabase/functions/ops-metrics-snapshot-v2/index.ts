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
};

type SnapshotRow = {
  window_start: string;
  window_end: string;
  runner_sessions_started: number | string | null;
  submit_attested_sessions: number | string | null;
  submit_attestation_rate: number | string | null;
  allowlist_blocked_sessions: number | string | null;
  allowlist_block_rate: number | string | null;
  browser_handoff_sessions: number | string | null;
  browser_handoff_rate: number | string | null;
  run_error_sessions: number | string | null;
  run_error_rate: number | string | null;
  user_submitted_claims: number | string | null;
  queue_add_attempted: number | string | null;
  queue_add_failed: number | string | null;
  queue_add_failure_rate: number | string | null;
};

type RollupRow = {
  day: string;
  claim_id: string | null;
  platform: string | null;
  app_version: string | null;
  runner_sessions_started: number | string | null;
  submit_attested_sessions: number | string | null;
  allowlist_blocked_sessions: number | string | null;
  browser_handoff_sessions: number | string | null;
  run_error_sessions: number | string | null;
  queue_add_attempted: number | string | null;
  queue_add_failed: number | string | null;
  user_submitted_claims: number | string | null;
};

type AlertStateRow = {
  alert_key: string;
  alert_name: string;
  status: string;
  severity: string;
  metric_name: string;
  metric_value: number | string;
  threshold_value: number | string;
  summary: string;
  dashboard_url: string | null;
  cooldown_until: string | null;
  last_evaluated_at: string | null;
  last_sent_at: string | null;
  updated_at: string;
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
      endpoint: "ops-metrics-snapshot-v2",
      status,
      request_filters: filters,
      request_context: requestContext,
    });
  } catch (error) {
    console.warn("[ops-metrics-snapshot-v2] access audit insert failed:", String(error ?? "unknown error"));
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
    return Response.json(
      { error: "Invalid window. Use one of: 24h, 7d, 30d." },
      { status: 400, headers: corsHeaders },
    );
  }

  const claimId = normalizeOptional(url.searchParams.get("claim_id")) ?? normalizeOptional(payload.claimId);
  const platform = normalizeOptional(url.searchParams.get("platform")) ?? normalizeOptional(payload.platform);
  const appVersion =
    normalizeOptional(url.searchParams.get("app_version")) ?? normalizeOptional(payload.appVersion);

  const filters = {
    window: resolvedWindow,
    claim_id: claimId,
    platform,
    app_version: appVersion,
  };

  const supabase = createClient(supabaseUrl, anonKey, {
    global: {
      headers: { Authorization: `Bearer ${authToken}` },
    },
  });

  const { data: snapshotData, error: snapshotError } = await supabase.rpc("ops_kpi_snapshot_v2", {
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
      filters,
      note: isForbidden ? "forbidden_admin_required" : "snapshot_query_failed",
    });

    return Response.json(
      { error: isForbidden ? "Forbidden. Admin access required." : "Failed to fetch v2 KPI snapshot." },
      { status: isForbidden ? 403 : 500, headers: corsHeaders },
    );
  }

  const snapshot = (Array.isArray(snapshotData) ? snapshotData[0] ?? null : snapshotData ?? null) as SnapshotRow | null;
  const dayKeys = buildDayKeys(WINDOW_CONFIG[resolvedWindow].days);
  const startDay = dayKeys[0];
  const endDay = dayKeys[dayKeys.length - 1];

  const queryClient =
    serviceRoleKey && serviceRoleKey.length > 0 ? createClient(supabaseUrl, serviceRoleKey) : supabase;

  let rollupQuery = queryClient
    .from("ops_metrics_rollups_daily_v2")
    .select(
      "day,claim_id,platform,app_version,runner_sessions_started,submit_attested_sessions,allowlist_blocked_sessions,browser_handoff_sessions,run_error_sessions,queue_add_attempted,queue_add_failed,user_submitted_claims",
    )
    .gte("day", startDay)
    .lte("day", endDay);

  if (claimId) rollupQuery = rollupQuery.eq("claim_id", claimId);
  if (platform) rollupQuery = rollupQuery.eq("platform", platform);
  if (appVersion) rollupQuery = rollupQuery.eq("app_version", appVersion);

  const { data: rollupRowsRaw, error: rollupError } = await rollupQuery;

  // Self-heal empty v2 rollups by rebuilding the selected window from source views.
  let effectiveRollupRows = (rollupRowsRaw ?? []) as RollupRow[];
  if (!rollupError && effectiveRollupRows.length === 0 && serviceRoleKey) {
    try {
      const refreshStart = new Date();
      refreshStart.setUTCDate(refreshStart.getUTCDate() - (WINDOW_CONFIG[resolvedWindow].days + 1));
      const refreshStartDay = dayKeyFromDate(refreshStart);
      const refreshEndDay = dayKeyFromDate(new Date());

      const refreshClient = createClient(supabaseUrl, serviceRoleKey);
      await refreshClient.rpc("refresh_ops_metrics_rollups_v2", {
        p_start_date: refreshStartDay,
        p_end_date: refreshEndDay,
      });

      let retryQuery = refreshClient
        .from("ops_metrics_rollups_daily_v2")
        .select(
          "day,claim_id,platform,app_version,runner_sessions_started,submit_attested_sessions,allowlist_blocked_sessions,browser_handoff_sessions,run_error_sessions,queue_add_attempted,queue_add_failed,user_submitted_claims",
        )
        .gte("day", startDay)
        .lte("day", endDay);

      if (claimId) retryQuery = retryQuery.eq("claim_id", claimId);
      if (platform) retryQuery = retryQuery.eq("platform", platform);
      if (appVersion) retryQuery = retryQuery.eq("app_version", appVersion);

      const { data: retriedRows } = await retryQuery;
      effectiveRollupRows = (retriedRows ?? []) as RollupRow[];
    } catch (refreshError) {
      console.warn("[ops-metrics-snapshot-v2] rollup self-heal failed:", String(refreshError ?? "unknown error"));
    }
  }

  const { data: alertStateRaw, error: alertStateError } = await queryClient
    .from("ops_metrics_alert_state_v2")
    .select(
      "alert_key,alert_name,status,severity,metric_name,metric_value,threshold_value,summary,dashboard_url,cooldown_until,last_evaluated_at,last_sent_at,updated_at",
    )
    .order("updated_at", { ascending: false })
    .limit(40);

  if (rollupError) {
    await logDashboardAccess({
      req,
      supabaseUrl,
      serviceRoleKey,
      userId,
      status: "error",
      filters,
      note: "rollup_query_failed",
    });
    return Response.json(
      {
        ok: true,
        filters,
        snapshot,
        trends: { daily: [] },
        top_failing_claims: [],
        lookup: { claims: [], platforms: [], app_versions: [] },
        alert_state: [],
        warning: "rollup rows unavailable",
      },
      { headers: corsHeaders },
    );
  }

  const rows = effectiveRollupRows;
  const dailyMap = new Map<
    string,
    {
      day: string;
      runner_sessions_started: number;
      submit_attested_sessions: number;
      allowlist_blocked_sessions: number;
      browser_handoff_sessions: number;
      run_error_sessions: number;
      queue_add_attempted: number;
      queue_add_failed: number;
      user_submitted_claims: number;
    }
  >();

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

  const claimSet = new Set<string>();
  const platformSet = new Set<string>();
  const appVersionSet = new Set<string>();

  for (const row of rows) {
    const day = String(row.day ?? "").slice(0, 10);
    const current = dailyMap.get(day);
    if (current) {
      current.runner_sessions_started += toNumber(row.runner_sessions_started);
      current.submit_attested_sessions += toNumber(row.submit_attested_sessions);
      current.allowlist_blocked_sessions += toNumber(row.allowlist_blocked_sessions);
      current.browser_handoff_sessions += toNumber(row.browser_handoff_sessions);
      current.run_error_sessions += toNumber(row.run_error_sessions);
      current.queue_add_attempted += toNumber(row.queue_add_attempted);
      current.queue_add_failed += toNumber(row.queue_add_failed);
      current.user_submitted_claims += toNumber(row.user_submitted_claims);
    }

    const claim = normalizeOptional(row.claim_id);
    const platformValue = normalizeOptional(row.platform);
    const appVersionValue = normalizeOptional(row.app_version);

    if (claim) {
      claimSet.add(claim);
      const top = topClaimMap.get(claim) ?? {
        claim_id: claim,
        runner_sessions_started: 0,
        submit_attested_sessions: 0,
        allowlist_blocked_sessions: 0,
        browser_handoff_sessions: 0,
        run_error_sessions: 0,
        user_submitted_claims: 0,
      };
      top.runner_sessions_started += toNumber(row.runner_sessions_started);
      top.submit_attested_sessions += toNumber(row.submit_attested_sessions);
      top.allowlist_blocked_sessions += toNumber(row.allowlist_blocked_sessions);
      top.browser_handoff_sessions += toNumber(row.browser_handoff_sessions);
      top.run_error_sessions += toNumber(row.run_error_sessions);
      top.user_submitted_claims += toNumber(row.user_submitted_claims);
      topClaimMap.set(claim, top);
    }

    if (platformValue) platformSet.add(platformValue);
    if (appVersionValue) appVersionSet.add(appVersionValue);
  }

  const daily = Array.from(dailyMap.values()).map((row) => ({
    ...row,
    submit_attestation_rate: rate(row.submit_attested_sessions, row.runner_sessions_started),
    allowlist_block_rate: rate(row.allowlist_blocked_sessions, row.runner_sessions_started),
    browser_handoff_rate: rate(row.browser_handoff_sessions, row.runner_sessions_started),
    run_error_rate: rate(row.run_error_sessions, row.runner_sessions_started),
    queue_add_failure_rate: rate(row.queue_add_failed, row.queue_add_attempted),
  }));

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
    .slice(0, 20);

  const alertState = (alertStateRaw ?? []) as AlertStateRow[];

  const warningParts = [alertStateError ? "alert state unavailable" : null].filter(Boolean);

  await logDashboardAccess({
    req,
    supabaseUrl,
    serviceRoleKey,
    userId,
    status: "ok",
    filters,
  });

  return Response.json(
    {
      ok: true,
      filters,
      snapshot,
      trends: {
        window: resolvedWindow,
        daily,
      },
      top_failing_claims: topFailingClaims,
      lookup: {
        claims: Array.from(claimSet).sort(),
        platforms: Array.from(platformSet).sort(),
        app_versions: Array.from(appVersionSet).sort(),
      },
      alert_state: alertState,
      warning: warningParts.length > 0 ? warningParts.join("; ") : undefined,
      generated_at: new Date().toISOString(),
    },
    { headers: corsHeaders },
  );
});
