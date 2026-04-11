import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { getUserId } from "../_shared/auth.ts";
import { normalizeLookbackHours, runUserGmailSync } from "../_shared/gmail-sync.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};

type SyncUserBody = {
  userId?: string;
  lookbackHours?: number;
};

async function parseBody(req: Request): Promise<SyncUserBody> {
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) return {};
  try {
    const raw = await req.json();
    if (!raw || typeof raw !== "object") return {};
    return raw as SyncUserBody;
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
  if (!expected) return false;
  const provided = req.headers.get("x-sync-secret");
  return Boolean(provided && provided === expected);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  }

  const body = await parseBody(req);
  const serviceAccess = hasServiceAccess(req);
  const authUserId = await getUserId(req);
  const requestedUserId = String(body.userId ?? "").trim();

  if (!serviceAccess && !authUserId) {
    return Response.json(
      { error: "Unauthorized. Provide user JWT or x-sync-secret." },
      { status: 401, headers: corsHeaders },
    );
  }

  if (!serviceAccess && requestedUserId && requestedUserId !== authUserId) {
    return Response.json(
      { error: "Forbidden. You can only sync your own mailbox." },
      { status: 403, headers: corsHeaders },
    );
  }

  const userId = serviceAccess ? requestedUserId || authUserId || "" : authUserId || "";
  if (!userId) {
    return Response.json(
      { error: "userId is required when calling with service access." },
      { status: 400, headers: corsHeaders },
    );
  }

  const lookbackHours = normalizeLookbackHours(body.lookbackHours);
  const result = await runUserGmailSync({ userId, lookbackHours });
  const status = result.ok ? 200 : result.error?.toLowerCase().includes("not connected") ? 404 : 500;

  return Response.json(result, { status, headers: corsHeaders });
});
