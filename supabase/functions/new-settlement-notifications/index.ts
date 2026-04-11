import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};

const EXPO_PUSH_ENDPOINT = "https://exp.host/--/api/v2/push/send";
const DEFAULT_DISPATCH_LIMIT = 100;
const MAX_DISPATCH_LIMIT = 250;

type QueueActionBody = {
  action: "queue";
  claimId?: string;
  trigger?: string;
};

type DispatchActionBody = {
  action: "dispatch";
  limit?: number;
  dryRun?: boolean;
};

type RequestBody = QueueActionBody | DispatchActionBody;

type QueueRpcResult = {
  queued_count: number | string | null;
  eligible_count: number | string | null;
  skipped_count: number | string | null;
};

type OutboxRow = {
  id: string;
  user_id: string;
  claim_id: string;
  title: string;
  body: string;
  deep_link: string | null;
  payload: Record<string, unknown> | null;
  attempt_count: number;
};

type PushSubscriptionRow = {
  id: string;
  user_id: string;
  push_token: string;
  platform: string;
  last_seen_at: string;
};

type ExpoPushTicket = {
  status?: string;
  id?: string;
  message?: string;
  details?: {
    error?: string;
    [key: string]: unknown;
  } | null;
};

type ExpoPushResponse = {
  data?: ExpoPushTicket[];
  errors?: unknown[];
};

function toNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function asErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return String(error ?? "Unknown error");
}

function parseBody(raw: unknown): RequestBody | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const action = String((raw as Record<string, unknown>).action ?? "").trim();
  if (action === "queue") {
    return {
      action: "queue",
      claimId: String((raw as Record<string, unknown>).claimId ?? "").trim(),
      trigger: String((raw as Record<string, unknown>).trigger ?? "").trim(),
    };
  }
  if (action === "dispatch") {
    return {
      action: "dispatch",
      limit: toNumber((raw as Record<string, unknown>).limit, DEFAULT_DISPATCH_LIMIT),
      dryRun: Boolean((raw as Record<string, unknown>).dryRun),
    };
  }
  return null;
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

  const expected = Deno.env.get("NOTIFICATION_SIGNAL_SECRET");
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

async function emitOutboxEvent(
  supabase: SupabaseClient,
  eventName: string,
  properties: Record<string, unknown>,
): Promise<void> {
  try {
    await supabase.from("app_events").insert({
      session_id: `new_settlement_notifications:${crypto.randomUUID()}`,
      event_name: eventName,
      path: "/system/new-settlement-notifications",
      properties,
    });
  } catch {
    // Best-effort only.
  }
}

async function queueNotifications(
  supabase: SupabaseClient,
  claimId: string,
  trigger: string,
): Promise<{
  queuedCount: number;
  eligibleCount: number;
  skippedCount: number;
}> {
  const { data, error } = await supabase.rpc("queue_new_settlement_notifications_v1", {
    p_claim_id: claimId,
    p_trigger: trigger || "manual",
  });
  if (error) throw new Error(error.message);

  const first = (Array.isArray(data) ? data[0] : data) as QueueRpcResult | null;
  return {
    queuedCount: toNumber(first?.queued_count),
    eligibleCount: toNumber(first?.eligible_count),
    skippedCount: toNumber(first?.skipped_count),
  };
}

async function markOutboxRowsSkippedNoToken(
  supabase: SupabaseClient,
  rows: OutboxRow[],
): Promise<void> {
  if (!rows.length) return;
  const nowIso = new Date().toISOString();
  for (const row of rows) {
    await supabase
      .from("settlement_notification_outbox")
      .update({
        status: "skipped",
        attempt_count: row.attempt_count + 1,
        last_attempt_at: nowIso,
        error_code: "no_active_push_token",
        error_message: "No active push token found for user.",
      })
      .eq("id", row.id);
  }
}

async function markOutboxRowsFailed(
  supabase: SupabaseClient,
  rows: OutboxRow[],
  errorCode: string,
  errorMessage: string,
): Promise<void> {
  if (!rows.length) return;
  const nowIso = new Date().toISOString();
  for (const row of rows) {
    await supabase
      .from("settlement_notification_outbox")
      .update({
        status: "failed",
        attempt_count: row.attempt_count + 1,
        last_attempt_at: nowIso,
        error_code: errorCode,
        error_message: errorMessage.slice(0, 400),
      })
      .eq("id", row.id);
  }
}

async function dispatchNotifications(
  supabase: SupabaseClient,
  limitRaw: number,
  dryRun: boolean,
): Promise<{
  pending: number;
  withToken: number;
  missingToken: number;
  sent: number;
  failed: number;
  skipped: number;
}> {
  const limit = Math.max(1, Math.min(MAX_DISPATCH_LIMIT, Math.floor(limitRaw || DEFAULT_DISPATCH_LIMIT)));
  const { data: pendingData, error: pendingError } = await supabase
    .from("settlement_notification_outbox")
    .select("id,user_id,claim_id,title,body,deep_link,payload,attempt_count")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(limit);
  if (pendingError) throw new Error(pendingError.message);

  const pending = (pendingData ?? []) as OutboxRow[];
  if (pending.length === 0) {
    return { pending: 0, withToken: 0, missingToken: 0, sent: 0, failed: 0, skipped: 0 };
  }

  const userIds = Array.from(new Set(pending.map((row) => row.user_id)));
  const { data: subData, error: subError } = await supabase
    .from("user_push_subscriptions")
    .select("id,user_id,push_token,platform,last_seen_at")
    .eq("status", "active")
    .in("user_id", userIds)
    .order("last_seen_at", { ascending: false });
  if (subError) throw new Error(subError.message);

  const latestSubByUser = new Map<string, PushSubscriptionRow>();
  for (const sub of (subData ?? []) as PushSubscriptionRow[]) {
    if (!latestSubByUser.has(sub.user_id)) {
      latestSubByUser.set(sub.user_id, sub);
    }
  }

  const withTokenRows: Array<{ row: OutboxRow; subscription: PushSubscriptionRow }> = [];
  const noTokenRows: OutboxRow[] = [];
  for (const row of pending) {
    const sub = latestSubByUser.get(row.user_id);
    if (!sub) {
      noTokenRows.push(row);
      continue;
    }
    withTokenRows.push({ row, subscription: sub });
  }

  if (!dryRun) {
    await markOutboxRowsSkippedNoToken(supabase, noTokenRows);
  }

  if (withTokenRows.length === 0) {
    return {
      pending: pending.length,
      withToken: 0,
      missingToken: noTokenRows.length,
      sent: 0,
      failed: 0,
      skipped: noTokenRows.length,
    };
  }

  if (dryRun) {
    return {
      pending: pending.length,
      withToken: withTokenRows.length,
      missingToken: noTokenRows.length,
      sent: 0,
      failed: 0,
      skipped: 0,
    };
  }

  const messages = withTokenRows.map(({ row, subscription }) => ({
    to: subscription.push_token,
    title: row.title,
    body: row.body,
    sound: "default",
    data: {
      type: "new_settlement",
      claim_id: row.claim_id,
      deep_link: row.deep_link,
      outbox_id: row.id,
    },
  }));

  const expoResponse = await fetch(EXPO_PUSH_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(messages),
  });

  if (!expoResponse.ok) {
    const text = await expoResponse.text().catch(() => "");
    await markOutboxRowsFailed(
      supabase,
      withTokenRows.map((entry) => entry.row),
      `http_${expoResponse.status}`,
      text || "Expo push endpoint returned an error.",
    );
    return {
      pending: pending.length,
      withToken: withTokenRows.length,
      missingToken: noTokenRows.length,
      sent: 0,
      failed: withTokenRows.length,
      skipped: noTokenRows.length,
    };
  }

  const parsed = (await expoResponse.json().catch(() => ({}))) as ExpoPushResponse;
  const tickets = Array.isArray(parsed.data) ? parsed.data : [];
  const nowIso = new Date().toISOString();
  let sentCount = 0;
  let failedCount = 0;

  for (let index = 0; index < withTokenRows.length; index += 1) {
    const { row, subscription } = withTokenRows[index];
    const ticket = tickets[index];
    const isOk = ticket?.status === "ok";
    if (isOk) {
      sentCount += 1;
      await supabase
        .from("settlement_notification_outbox")
        .update({
          status: "sent",
          push_subscription_id: subscription.id,
          attempt_count: row.attempt_count + 1,
          last_attempt_at: nowIso,
          sent_at: nowIso,
          error_code: null,
          error_message: null,
        })
        .eq("id", row.id);
      continue;
    }

    failedCount += 1;
    const errorCode = String(ticket?.details?.error || ticket?.status || "expo_push_error");
    const errorMessage = String(ticket?.message || "Expo push rejected this notification.");
    await supabase
      .from("settlement_notification_outbox")
      .update({
        status: "failed",
        push_subscription_id: subscription.id,
        attempt_count: row.attempt_count + 1,
        last_attempt_at: nowIso,
        error_code: errorCode.slice(0, 120),
        error_message: errorMessage.slice(0, 400),
      })
      .eq("id", row.id);
  }

  return {
    pending: pending.length,
    withToken: withTokenRows.length,
    missingToken: noTokenRows.length,
    sent: sentCount,
    failed: failedCount,
    skipped: noTokenRows.length,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  }

  try {
    if (!hasServiceAccess(req)) {
      return Response.json(
        { error: "Unauthorized. Provide service role bearer or x-sync-secret." },
        { status: 401, headers: corsHeaders },
      );
    }

    const rawBody = await req.json().catch(() => ({}));
    const body = parseBody(rawBody);
    if (!body) {
      return Response.json({ error: "Invalid action. Use 'queue' or 'dispatch'." }, { status: 400, headers: corsHeaders });
    }

    const supabase = getServiceClient();

    if (body.action === "queue") {
      const claimId = String(body.claimId ?? "").trim();
      if (!claimId) {
        return Response.json({ error: "claimId is required for queue action." }, { status: 400, headers: corsHeaders });
      }
      const trigger = String(body.trigger ?? "").trim() || "manual";

      await emitOutboxEvent(supabase, "new_settlement_notification_queue_requested", {
        claim_id: claimId,
        trigger,
      });

      const result = await queueNotifications(supabase, claimId, trigger);

      await emitOutboxEvent(supabase, "new_settlement_notification_queue_completed", {
        claim_id: claimId,
        trigger,
        queued_count: result.queuedCount,
        eligible_count: result.eligibleCount,
        skipped_count: result.skippedCount,
      });

      return Response.json(
        {
          ok: true,
          action: "queue",
          claimId,
          trigger,
          queuedCount: result.queuedCount,
          eligibleCount: result.eligibleCount,
          skippedCount: result.skippedCount,
        },
        { status: 200, headers: corsHeaders },
      );
    }

    const limit = toNumber(body.limit, DEFAULT_DISPATCH_LIMIT);
    const dryRun = Boolean(body.dryRun);
    await emitOutboxEvent(supabase, "new_settlement_notification_dispatch_started", {
      requested_limit: limit,
      dry_run: dryRun,
    });

    const dispatchResult = await dispatchNotifications(supabase, limit, dryRun);

    await emitOutboxEvent(supabase, "new_settlement_notification_dispatch_completed", {
      requested_limit: limit,
      dry_run: dryRun,
      pending_count: dispatchResult.pending,
      with_token_count: dispatchResult.withToken,
      missing_token_count: dispatchResult.missingToken,
      sent_count: dispatchResult.sent,
      failed_count: dispatchResult.failed,
      skipped_count: dispatchResult.skipped,
    });

    if (dispatchResult.sent > 0) {
      await emitOutboxEvent(supabase, "new_settlement_notification_sent", {
        sent_count: dispatchResult.sent,
      });
    }
    if (dispatchResult.failed > 0) {
      await emitOutboxEvent(supabase, "new_settlement_notification_failed", {
        failed_count: dispatchResult.failed,
      });
    }
    if (dispatchResult.skipped > 0) {
      await emitOutboxEvent(supabase, "new_settlement_notification_skipped_no_token", {
        skipped_count: dispatchResult.skipped,
      });
    }

    return Response.json(
      {
        ok: true,
        action: "dispatch",
        dryRun,
        ...dispatchResult,
      },
      { status: 200, headers: corsHeaders },
    );
  } catch (error) {
    return Response.json(
      {
        ok: false,
        error: asErrorMessage(error),
      },
      { status: 500, headers: corsHeaders },
    );
  }
});
