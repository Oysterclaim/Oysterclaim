import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {
  getServiceSupabaseClient,
  normalizeLookbackHours,
  runUserGmailSync,
  type GmailSyncResult,
} from "../_shared/gmail-sync.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};

type SyncBatchBody = {
  lookbackHours?: number;
  chunkSize?: number;
  maxUsers?: number;
  userIds?: string[];
};

function normalizeInt(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

async function parseBody(req: Request): Promise<SyncBatchBody> {
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) return {};
  try {
    const raw = await req.json();
    if (!raw || typeof raw !== "object") return {};
    return raw as SyncBatchBody;
  } catch {
    return {};
  }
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

  const expected = Deno.env.get("GMAIL_SYNC_CRON_SECRET");
  if (!expected) return true;
  const provided = req.headers.get("x-sync-secret");
  return Boolean(provided && provided === expected);
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function sanitizeUserIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const id = String(item ?? "").trim();
    if (!id) continue;
    if (!out.includes(id)) out.push(id);
  }
  return out;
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
      { error: "Unauthorized. Invalid x-sync-secret." },
      { status: 401, headers: corsHeaders },
    );
  }

  const body = await parseBody(req);
  const lookbackHours = normalizeLookbackHours(body.lookbackHours);
  const chunkSize = normalizeInt(body.chunkSize, 25, 1, 100);
  const maxUsers = normalizeInt(body.maxUsers, 250, 1, 2000);
  const requestedUserIds = sanitizeUserIds(body.userIds);
  const supabase = getServiceSupabaseClient();

  let userIds: string[] = [];
  if (requestedUserIds.length > 0) {
    userIds = requestedUserIds.slice(0, maxUsers);
  } else {
    const { data, error } = await supabase
      .from("gmail_tokens")
      .select("user_id")
      .not("refresh_token", "is", null)
      .order("updated_at", { ascending: false })
      .limit(maxUsers);

    if (error) {
      return Response.json(
        { error: `Failed to load connected users: ${error.message}` },
        { status: 500, headers: corsHeaders },
      );
    }

    userIds = (data ?? [])
      .map((row) => String(row.user_id ?? "").trim())
      .filter((id) => id.length > 0);
  }

  const startedAt = new Date().toISOString();
  const errors: Array<{ userId: string; error: string }> = [];
  const results: GmailSyncResult[] = [];
  const totals = {
    scanned: 0,
    matched: 0,
    inserted: 0,
    updated: 0,
    unknown: 0,
  };

  for (const group of chunk(userIds, chunkSize)) {
    const settled = await Promise.allSettled(
      group.map((userId) => runUserGmailSync({ userId, lookbackHours, supabase })),
    );

    for (const item of settled) {
      if (item.status === "fulfilled") {
        const result = item.value;
        results.push(result);
        totals.scanned += result.scanned;
        totals.matched += result.matched;
        totals.inserted += result.inserted;
        totals.updated += result.updated;
        totals.unknown += result.unknown;
        if (!result.ok) {
          errors.push({ userId: result.userId, error: result.error ?? "Unknown sync error." });
        }
      } else {
        errors.push({ userId: "unknown", error: String(item.reason ?? "Unknown batch error.") });
      }
    }
  }

  const succeeded = results.filter((result) => result.ok).length;
  const failed = errors.length;

  return Response.json(
    {
      ok: failed === 0,
      startedAt,
      finishedAt: new Date().toISOString(),
      usersTotal: userIds.length,
      processed: results.length,
      succeeded,
      failed,
      lookbackHours,
      chunkSize,
      totals,
      errors: errors.slice(0, 25),
    },
    { headers: corsHeaders },
  );
});
