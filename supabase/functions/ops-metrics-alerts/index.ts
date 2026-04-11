import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-alert-secret",
};

const DEFAULT_DASHBOARD_URL = "https://tryclaimly.app/ops-metrics-2f8c9d4a";

type AlertRequest = {
  dryRun?: boolean;
  force?: boolean;
  cooldownMinutes?: number;
  minRunnerSessions?: number;
  dashboardUrl?: string;
};

type SnapshotRow = {
  runner_sessions_started: number | string | null;
  submit_attestation_rate: number | string | null;
  browser_handoff_rate: number | string | null;
  run_error_rate: number | string | null;
};

type AlertCandidate = {
  alert_key: string;
  alert_name: string;
  window_key: "24h" | "7d";
  metric_name: "run_error_rate" | "browser_handoff_rate" | "submit_attestation_rate";
  metric_value: number;
  threshold_value: number;
  summary: string;
  severity: "warning" | "critical";
};

type DispatchLogInsert = {
  alert_key: string;
  alert_name: string;
  status: "sent" | "suppressed" | "failed" | "dry_run";
  summary: string;
  window_key: string;
  metric_value: number;
  threshold_value: number;
  runner_sessions_started: number;
  cooldown_until: string | null;
  payload: Record<string, unknown>;
  delivery: Record<string, unknown>;
};

function parseBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "1" || normalized === "yes") return true;
    if (normalized === "false" || normalized === "0" || normalized === "no") return false;
  }
  return fallback;
}

function normalizeInt(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function normalizeRate(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed)) return 0;
  if (parsed < 0) return 0;
  return Number(parsed.toFixed(5));
}

function normalizeCount(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed)) return 0;
  if (parsed < 0) return 0;
  return Math.round(parsed);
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

  const expectedSecret = Deno.env.get("OPS_METRICS_ALERT_SECRET");
  if (!expectedSecret) return false;
  const providedSecret = req.headers.get("x-alert-secret");
  return Boolean(providedSecret && providedSecret === expectedSecret);
}

function parseWebhookUrls(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[\s,]+/)
    .map((url) => url.trim())
    .filter((url) => /^https?:\/\//i.test(url));
}

function uniqueStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const key = value.trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

function collectWebhookTargets(): string[] {
  const urls = [
    ...parseWebhookUrls(Deno.env.get("OPS_ALERT_WEBHOOK_URLS")),
    ...parseWebhookUrls(Deno.env.get("OPS_ALERT_WEBHOOK_URL")),
    ...parseWebhookUrls(Deno.env.get("OPS_ALERT_SLACK_WEBHOOK_URL")),
    ...parseWebhookUrls(Deno.env.get("OPS_ALERT_EMAIL_WEBHOOK_URL")),
  ];
  return uniqueStrings(urls);
}

function resolveDashboardUrl(value: unknown): string {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return Deno.env.get("OPS_METRICS_DASHBOARD_URL")?.trim() || DEFAULT_DASHBOARD_URL;
  if (!/^https?:\/\//i.test(trimmed)) return DEFAULT_DASHBOARD_URL;
  return trimmed;
}

function formatPct(value: number): string {
  return `${(value * 100).toFixed(2)}%`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function cooldownIso(minutes: number): string {
  return new Date(Date.now() + minutes * 60 * 1000).toISOString();
}

async function parseBody(req: Request): Promise<AlertRequest> {
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) return {};
  try {
    const raw = await req.json();
    if (!raw || typeof raw !== "object") return {};
    return raw as AlertRequest;
  } catch {
    return {};
  }
}

async function fetchSnapshot(supabase: ReturnType<typeof createClient>, intervalLiteral: string): Promise<SnapshotRow> {
  const { data, error } = await supabase.rpc("ops_kpi_snapshot_v1", {
    p_window: intervalLiteral,
    p_claim_id: null,
    p_platform: null,
    p_app_version: null,
  });

  if (error) {
    throw new Error(`KPI snapshot fetch failed (${intervalLiteral}): ${error.message}`);
  }

  const row = (Array.isArray(data) ? data[0] : data) as SnapshotRow | null;
  if (!row) {
    return {
      runner_sessions_started: 0,
      submit_attestation_rate: 0,
      browser_handoff_rate: 0,
      run_error_rate: 0,
    };
  }
  return row;
}

function buildAlertCandidates(
  snapshot24h: SnapshotRow,
  snapshot7d: SnapshotRow,
  minRunnerSessions: number,
): AlertCandidate[] {
  const sessions24h = normalizeCount(snapshot24h.runner_sessions_started);
  const runErrorRate24h = normalizeRate(snapshot24h.run_error_rate);
  const handoffRate24h = normalizeRate(snapshot24h.browser_handoff_rate);
  const handoffRate7d = normalizeRate(snapshot7d.browser_handoff_rate);
  const submitRate24h = normalizeRate(snapshot24h.submit_attestation_rate);
  const submitRate7d = normalizeRate(snapshot7d.submit_attestation_rate);

  const alerts: AlertCandidate[] = [];

  if (sessions24h >= minRunnerSessions && runErrorRate24h > 0.1) {
    alerts.push({
      alert_key: "ops_runner_error_spike",
      alert_name: "Runner Error Spike",
      window_key: "24h",
      metric_name: "run_error_rate",
      metric_value: runErrorRate24h,
      threshold_value: 0.1,
      summary: `Run error rate is ${formatPct(runErrorRate24h)} in 24h (threshold 10%).`,
      severity: runErrorRate24h >= 0.2 ? "critical" : "warning",
    });
  }

  const handoffHighAbsolute = sessions24h >= minRunnerSessions && handoffRate24h > 0.25;
  const handoffHighRelative = sessions24h >= minRunnerSessions && handoffRate7d > 0 && handoffRate24h > handoffRate7d * 2;
  if (handoffHighAbsolute || handoffHighRelative) {
    const threshold = handoffHighAbsolute ? 0.25 : Number((handoffRate7d * 2).toFixed(5));
    alerts.push({
      alert_key: "ops_browser_handoff_spike",
      alert_name: "Browser Handoff Spike",
      window_key: "24h",
      metric_name: "browser_handoff_rate",
      metric_value: handoffRate24h,
      threshold_value: threshold,
      summary: `Browser handoff rate is ${formatPct(handoffRate24h)} in 24h (7d baseline ${formatPct(handoffRate7d)}).`,
      severity: handoffRate24h >= 0.4 ? "critical" : "warning",
    });
  }

  const submitRateBelowFloor = submitRate7d < 0.65;
  const submitRateDroppedVsBaseline =
    sessions24h >= minRunnerSessions &&
    submitRate7d >= 0.4 &&
    submitRate24h < submitRate7d * 0.8 &&
    submitRate7d - submitRate24h >= 0.08;
  if (submitRateBelowFloor || submitRateDroppedVsBaseline) {
    const threshold = submitRateBelowFloor ? 0.65 : Number((submitRate7d * 0.8).toFixed(5));
    alerts.push({
      alert_key: "ops_submit_attestation_drop",
      alert_name: "Submission Attestation Drop",
      window_key: submitRateBelowFloor ? "7d" : "24h",
      metric_name: "submit_attestation_rate",
      metric_value: submitRateBelowFloor ? submitRate7d : submitRate24h,
      threshold_value: threshold,
      summary: `Submit attestation rate is ${formatPct(submitRate24h)} (24h) and ${formatPct(submitRate7d)} (7d).`,
      severity: submitRateBelowFloor && submitRate7d < 0.55 ? "critical" : "warning",
    });
  }

  return alerts;
}

async function getSuppressedKeys(
  supabase: ReturnType<typeof createClient>,
  alertKeys: string[],
  cooldownMinutes: number,
): Promise<Set<string>> {
  if (alertKeys.length === 0) return new Set<string>();
  const since = new Date(Date.now() - cooldownMinutes * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("ops_alert_dispatch_log")
    .select("alert_key")
    .in("alert_key", alertKeys)
    .eq("status", "sent")
    .gte("triggered_at", since);

  if (error) {
    console.warn("[ops-metrics-alerts] cooldown lookup failed:", error.message);
    return new Set<string>();
  }

  return new Set((data ?? []).map((row) => String(row.alert_key ?? "").trim()).filter(Boolean));
}

async function sendWebhook(
  url: string,
  payload: Record<string, unknown>,
): Promise<{ target: string; ok: boolean; status: number; response: string }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const text = await res.text().catch(() => "");
    return {
      target: url,
      ok: res.ok,
      status: res.status,
      response: text.slice(0, 240),
    };
  } catch (error) {
    return {
      target: url,
      ok: false,
      status: 0,
      response: String(error ?? "Network error"),
    };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  }

  if (!hasServiceAccess(req)) {
    return Response.json(
      { error: "Unauthorized. Provide service role bearer token or x-alert-secret." },
      { status: 401, headers: corsHeaders },
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return Response.json(
      { error: "Server misconfiguration: missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY." },
      { status: 500, headers: corsHeaders },
    );
  }

  const body = await parseBody(req);
  const dryRun = parseBoolean(body.dryRun, false);
  const force = parseBoolean(body.force, false);
  const cooldownMinutes = normalizeInt(body.cooldownMinutes, 120, 5, 1440);
  const minRunnerSessions = normalizeInt(body.minRunnerSessions, 20, 1, 5000);
  const dashboardUrl = resolveDashboardUrl(body.dashboardUrl);
  const webhookTargets = collectWebhookTargets();

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  let snapshot24h: SnapshotRow;
  let snapshot7d: SnapshotRow;
  try {
    [snapshot24h, snapshot7d] = await Promise.all([
      fetchSnapshot(supabase, "24 hours"),
      fetchSnapshot(supabase, "7 days"),
    ]);
  } catch (error) {
    return Response.json(
      { error: String(error ?? "Failed to fetch KPI snapshots.") },
      { status: 500, headers: corsHeaders },
    );
  }

  const candidates = buildAlertCandidates(snapshot24h, snapshot7d, minRunnerSessions);
  const candidateKeys = candidates.map((candidate) => candidate.alert_key);
  const suppressedKeys = force || dryRun ? new Set<string>() : await getSuppressedKeys(supabase, candidateKeys, cooldownMinutes);

  const triggeredAt = nowIso();
  const dispatchRows: DispatchLogInsert[] = [];
  const sentAlerts: Array<{ alert_key: string; status: string; deliveries: unknown[] }> = [];

  for (const candidate of candidates) {
    const isSuppressed = suppressedKeys.has(candidate.alert_key);
    const rowBase = {
      alert_key: candidate.alert_key,
      alert_name: candidate.alert_name,
      summary: candidate.summary,
      window_key: candidate.window_key,
      metric_value: candidate.metric_value,
      threshold_value: candidate.threshold_value,
      runner_sessions_started: normalizeCount(snapshot24h.runner_sessions_started),
      cooldown_until: cooldownIso(cooldownMinutes),
      payload: {
        severity: candidate.severity,
        dashboard_url: dashboardUrl,
        metric_name: candidate.metric_name,
        metric_value: candidate.metric_value,
        threshold_value: candidate.threshold_value,
        snapshot_24h: {
          runner_sessions_started: normalizeCount(snapshot24h.runner_sessions_started),
          submit_attestation_rate: normalizeRate(snapshot24h.submit_attestation_rate),
          browser_handoff_rate: normalizeRate(snapshot24h.browser_handoff_rate),
          run_error_rate: normalizeRate(snapshot24h.run_error_rate),
        },
        snapshot_7d: {
          runner_sessions_started: normalizeCount(snapshot7d.runner_sessions_started),
          submit_attestation_rate: normalizeRate(snapshot7d.submit_attestation_rate),
          browser_handoff_rate: normalizeRate(snapshot7d.browser_handoff_rate),
          run_error_rate: normalizeRate(snapshot7d.run_error_rate),
        },
      },
    };

    if (isSuppressed) {
      dispatchRows.push({
        ...rowBase,
        status: "suppressed",
        delivery: {
          triggered_at: triggeredAt,
          reason: "cooldown",
          cooldown_minutes: cooldownMinutes,
        },
      });
      sentAlerts.push({ alert_key: candidate.alert_key, status: "suppressed", deliveries: [] });
      continue;
    }

    if (dryRun) {
      dispatchRows.push({
        ...rowBase,
        status: "dry_run",
        delivery: {
          triggered_at: triggeredAt,
          reason: "dry_run",
        },
      });
      sentAlerts.push({ alert_key: candidate.alert_key, status: "dry_run", deliveries: [] });
      continue;
    }

    if (webhookTargets.length === 0) {
      dispatchRows.push({
        ...rowBase,
        status: "failed",
        delivery: {
          triggered_at: triggeredAt,
          reason: "no_webhook_targets_configured",
        },
      });
      sentAlerts.push({ alert_key: candidate.alert_key, status: "failed", deliveries: [] });
      continue;
    }

    const text = [
      `[Claimly Ops Alert] ${candidate.alert_name}`,
      candidate.summary,
      `Metric: ${candidate.metric_name}=${formatPct(candidate.metric_value)} threshold=${formatPct(candidate.threshold_value)}`,
      `Dashboard: ${dashboardUrl}`,
    ].join("\n");

    const alertPayload = {
      text,
      alert_key: candidate.alert_key,
      alert_name: candidate.alert_name,
      severity: candidate.severity,
      summary: candidate.summary,
      dashboard_url: dashboardUrl,
      window_key: candidate.window_key,
      metric_name: candidate.metric_name,
      metric_value: candidate.metric_value,
      threshold_value: candidate.threshold_value,
      triggered_at: triggeredAt,
    };

    const deliveries = await Promise.all(webhookTargets.map((target) => sendWebhook(target, alertPayload)));
    const failedCount = deliveries.filter((delivery) => !delivery.ok).length;
    const status: DispatchLogInsert["status"] = failedCount === 0 ? "sent" : "failed";

    dispatchRows.push({
      ...rowBase,
      status,
      delivery: {
        triggered_at: triggeredAt,
        webhook_targets: webhookTargets.length,
        failures: failedCount,
        attempts: deliveries,
      },
    });

    sentAlerts.push({ alert_key: candidate.alert_key, status, deliveries });
  }

  if (dispatchRows.length > 0) {
    const { error: insertError } = await supabase.from("ops_alert_dispatch_log").insert(dispatchRows);
    if (insertError) {
      console.error("[ops-metrics-alerts] failed to persist dispatch rows:", insertError.message);
    }
  }

  return Response.json(
    {
      ok: true,
      dryRun,
      force,
      cooldownMinutes,
      minRunnerSessions,
      dashboardUrl,
      webhookTargetsConfigured: webhookTargets.length,
      snapshots: {
        "24h": {
          runner_sessions_started: normalizeCount(snapshot24h.runner_sessions_started),
          submit_attestation_rate: normalizeRate(snapshot24h.submit_attestation_rate),
          browser_handoff_rate: normalizeRate(snapshot24h.browser_handoff_rate),
          run_error_rate: normalizeRate(snapshot24h.run_error_rate),
        },
        "7d": {
          runner_sessions_started: normalizeCount(snapshot7d.runner_sessions_started),
          submit_attestation_rate: normalizeRate(snapshot7d.submit_attestation_rate),
          browser_handoff_rate: normalizeRate(snapshot7d.browser_handoff_rate),
          run_error_rate: normalizeRate(snapshot7d.run_error_rate),
        },
      },
      alertsTriggered: candidates.length,
      alerts: sentAlerts,
    },
    { headers: corsHeaders },
  );
});
