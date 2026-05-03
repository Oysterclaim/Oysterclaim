import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DEFAULT_BATCH_LIMIT = 200;
const MAX_BATCH_LIMIT = 500;

type RequestBody = {
  limit?: number;
  dryRun?: boolean;
  source?: string;
};

type ClaimedAppEventRow = {
  id: string;
  created_at: string;
  session_id: string;
  event_name: string;
  path: string | null;
  properties: Record<string, unknown> | null;
};

function asErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return String(error ?? "Unknown error");
}

function toNumber(value: unknown, fallback = DEFAULT_BATCH_LIMIT): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseBody(raw: unknown): { limit: number; dryRun: boolean; source: string } {
  const body = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as RequestBody) : {};
  const limit = Math.max(1, Math.min(MAX_BATCH_LIMIT, Math.floor(toNumber(body.limit, DEFAULT_BATCH_LIMIT))));
  const source = String(body.source ?? "manual").trim() || "manual";
  return {
    limit,
    dryRun: Boolean(body.dryRun),
    source,
  };
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.toLowerCase().startsWith("bearer ")) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}

function hasServiceAccess(req: Request): boolean {
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const bearerToken = extractBearerToken(req);
  return Boolean(serviceRoleKey && bearerToken && bearerToken === serviceRoleKey);
}

function getServiceClient(): SupabaseClient {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  }
  return createClient(supabaseUrl, serviceRoleKey);
}

function getPostHogConfig(): { host: string; apiKey: string } {
  const apiKey = String(Deno.env.get("POSTHOG_API_KEY") ?? "").trim();
  if (!apiKey) {
    throw new Error("POSTHOG_API_KEY is required.");
  }

  const rawHost = String(Deno.env.get("POSTHOG_HOST") ?? "https://us.i.posthog.com").trim();
  const host = rawHost.replace(/\/+$/, "");
  if (!host) {
    throw new Error("POSTHOG_HOST is invalid.");
  }

  return { host, apiKey };
}

function toPlainObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

async function previewPendingRows(
  supabase: SupabaseClient,
  limit: number,
): Promise<{ pendingCount: number | null; rows: ClaimedAppEventRow[] }> {
  const [{ count, error: countError }, { data, error: rowError }] = await Promise.all([
    supabase
      .from("app_events")
      .select("id", { count: "exact", head: true })
      .in("posthog_sync_status", ["pending", "failed"]),
    supabase
      .from("app_events")
      .select("id,created_at,session_id,event_name,path,properties")
      .in("posthog_sync_status", ["pending", "failed"])
      .order("created_at", { ascending: true })
      .limit(limit),
  ]);

  if (countError) throw new Error(countError.message);
  if (rowError) throw new Error(rowError.message);

  return {
    pendingCount: count,
    rows: (data ?? []) as ClaimedAppEventRow[],
  };
}

async function claimPendingRows(
  supabase: SupabaseClient,
  limit: number,
): Promise<ClaimedAppEventRow[]> {
  const { data, error } = await supabase.rpc("claim_posthog_app_events_batch", {
    p_limit: limit,
  });
  if (error) throw new Error(error.message);
  return (data ?? []) as ClaimedAppEventRow[];
}

async function updateClaimedRows(
  supabase: SupabaseClient,
  ids: string[],
  values: Record<string, unknown>,
): Promise<void> {
  if (!ids.length) return;
  const { error } = await supabase.from("app_events").update(values).in("id", ids);
  if (error) throw new Error(error.message);
}

function buildPostHogBatch(rows: ClaimedAppEventRow[], source: string): Array<Record<string, unknown>> {
  return rows.map((row) => {
    const properties = toPlainObject(row.properties);
    return {
      event: row.event_name,
      distinct_id: row.session_id,
      timestamp: row.created_at,
      properties: {
        ...properties,
        distinct_id: row.session_id,
        session_id: row.session_id,
        app_event_id: row.id,
        event_source: source,
        $pathname: row.path ?? undefined,
      },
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

  if (!hasServiceAccess(req)) {
    return Response.json({ error: "Unauthorized." }, { status: 401, headers: corsHeaders });
  }

  const body = parseBody(await req.json().catch(() => ({})));
  const supabase = getServiceClient();

  if (body.dryRun) {
    const preview = await previewPendingRows(supabase, body.limit);
    return Response.json(
      {
        ok: true,
        dryRun: true,
        source: body.source,
        pendingCount: preview.pendingCount,
        preview: preview.rows.map((row) => ({
          id: row.id,
          created_at: row.created_at,
          session_id: row.session_id,
          event_name: row.event_name,
          path: row.path,
        })),
      },
      { headers: corsHeaders },
    );
  }

  let claimedRows: ClaimedAppEventRow[] = [];

  try {
    const posthog = getPostHogConfig();
    claimedRows = await claimPendingRows(supabase, body.limit);

    if (claimedRows.length === 0) {
      return Response.json(
        {
          ok: true,
          source: body.source,
          claimed: 0,
          sent: 0,
        },
        { headers: corsHeaders },
      );
    }

    const response = await fetch(`${posthog.host}/batch/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        api_key: posthog.apiKey,
        batch: buildPostHogBatch(claimedRows, body.source),
      }),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      const message = (text || `PostHog returned HTTP ${response.status}.`).slice(0, 400);
      await updateClaimedRows(
        supabase,
        claimedRows.map((row) => row.id),
        {
          posthog_sync_status: "failed",
          posthog_last_error: message,
        },
      );
      return Response.json(
        {
          ok: false,
          source: body.source,
          claimed: claimedRows.length,
          sent: 0,
          error: message,
        },
        { status: 502, headers: corsHeaders },
      );
    }

    await response.arrayBuffer().catch(() => new ArrayBuffer(0));
    const syncedAt = new Date().toISOString();
    await updateClaimedRows(
      supabase,
      claimedRows.map((row) => row.id),
      {
        posthog_sync_status: "sent",
        posthog_synced_at: syncedAt,
        posthog_last_error: null,
      },
    );

    return Response.json(
      {
        ok: true,
        source: body.source,
        claimed: claimedRows.length,
        sent: claimedRows.length,
        syncedAt,
      },
      { headers: corsHeaders },
    );
  } catch (error) {
    if (claimedRows.length > 0) {
      try {
        await updateClaimedRows(
          supabase,
          claimedRows.map((row) => row.id),
          {
            posthog_sync_status: "failed",
            posthog_last_error: asErrorMessage(error).slice(0, 400),
          },
        );
      } catch {
        // Best-effort failure marking only.
      }
    }

    console.error("[relay-app-events-posthog] failed:", error);
    return Response.json(
      {
        ok: false,
        source: body.source,
        error: asErrorMessage(error),
      },
      { status: 500, headers: corsHeaders },
    );
  }
});
