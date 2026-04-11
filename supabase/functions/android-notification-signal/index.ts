import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getUserId } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};

const SOURCE_PREFIX = "notif:";
const SIGNAL_TYPE = "transaction";
const PAYOUT_EVENT_TYPE = "payout_detected";
const EVENT_SUBTYPE = "android_notification_listener_v1";

const MAX_BATCH = 40;
const MAX_TEXT_LEN = 400;

const PAYOUT_KEYWORDS = [
  "payout",
  "payment sent",
  "payment received",
  "cashout",
  "settlement payment",
  "class action payment",
  "venmo",
  "paypal",
  "zelle",
  "deposit",
  "direct deposit",
];

const SETTLEMENT_KEYWORDS = [
  "settlement",
  "claim",
  "class action",
  "administrator",
  "claim status",
  "approved",
];

type NotificationInput = {
  notificationId?: string;
  packageName?: string;
  appName?: string;
  title?: string;
  text?: string;
  postedAt?: string;
};

type RequestBody = {
  userId?: string;
  notifications?: NotificationInput[];
  deviceId?: string;
  trigger?: string;
};

type ClaimAliasRow = {
  claim_id?: string | null;
  alias_type?: string | null;
  alias_value?: string | null;
};

type ClaimMatcher = {
  claimId: string;
  domains: Set<string>;
  terms: Set<string>;
};

type GUpdateRow = {
  user_id: string;
  gmail_message_id: string;
  gmail_thread_id: string | null;
  message_date: string;
  from_email: string | null;
  from_domain: string | null;
  subject: string;
  snippet: string;
  event_type: string;
  event_subtype: string;
  claim_id: string;
  confidence: number;
  is_read: boolean;
  raw_metadata: Record<string, unknown>;
};

type DiscoverySignalRow = {
  user_id: string;
  claim_id: string;
  signal_type: string;
  signal_strength: number;
  source_ref: string;
  reason: Record<string, unknown>;
  metadata: Record<string, unknown>;
  last_seen_at: string;
};

function asErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return String(err ?? "Unknown error");
}

function truncate(input: string, max = MAX_TEXT_LEN): string {
  if (input.length <= max) return input;
  return input.slice(0, max);
}

function normalizeText(input: string | null | undefined): string {
  return String(input ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeDomain(input: string | null | undefined): string {
  return String(input ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\.$/, "");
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

function parsePostedAt(value: string | null | undefined): string {
  const parsed = new Date(String(value ?? ""));
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString();
  return parsed.toISOString();
}

function parseAmountCents(input: string): number | null {
  const match = input.match(/\$?\s?(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)/);
  if (!match) return null;
  const raw = match[1]?.replace(/,/g, "") ?? "";
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}

function keywordScore(text: string, terms: string[]): number {
  let hits = 0;
  for (const term of terms) {
    if (text.includes(term)) hits += 1;
  }
  return hits;
}

function computeConfidence(text: string, amountCents: number | null): number {
  const payoutHits = keywordScore(text, PAYOUT_KEYWORDS);
  const settlementHits = keywordScore(text, SETTLEMENT_KEYWORDS);

  let score = 0.45;
  if (payoutHits > 0) score += 0.25;
  if (settlementHits > 0) score += 0.16;
  if (amountCents != null && amountCents > 0) score += 0.12;
  if (payoutHits > 1) score += 0.05;

  return Math.max(0.42, Math.min(0.99, Math.round(score * 10000) / 10000));
}

function isPayoutLike(text: string, amountCents: number | null): boolean {
  const payoutHits = keywordScore(text, PAYOUT_KEYWORDS);
  const settlementHits = keywordScore(text, SETTLEMENT_KEYWORDS);
  if (amountCents != null && payoutHits > 0) return true;
  if (payoutHits > 0 && settlementHits > 0) return true;
  return false;
}

async function sha256(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function loadClaimMatchers(supabase: SupabaseClient): Promise<ClaimMatcher[]> {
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
    const aliasValue = String(raw.alias_value ?? "").trim().toLowerCase();
    if (!claimId || !aliasType || !aliasValue) continue;

    const matcher = byClaim.get(claimId) ?? { claimId, domains: new Set<string>(), terms: new Set<string>() };
    if (aliasType === "domain") {
      matcher.domains.add(normalizeDomain(aliasValue));
    } else {
      matcher.terms.add(normalizeText(aliasValue));
    }
    byClaim.set(claimId, matcher);
  }

  return Array.from(byClaim.values()).filter((item) => item.domains.size > 0 || item.terms.size > 0);
}

function findMatchedClaimIds(text: string, fromDomain: string, matchers: ClaimMatcher[]): string[] {
  const matched: string[] = [];
  for (const matcher of matchers) {
    const termHit = Array.from(matcher.terms).some((term) => term && (text.includes(term) || term.includes(text)));
    const domainHit = Array.from(matcher.domains).some((domain) => {
      if (!domain) return false;
      return fromDomain === domain || fromDomain.endsWith(`.${domain}`) || text.includes(domain);
    });
    if (termHit || domainHit) matched.push(matcher.claimId);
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

async function upsertAndRecompute(args: {
  supabase: SupabaseClient;
  userId: string;
  updateRows: GUpdateRow[];
  discoveryRows: DiscoverySignalRow[];
}) {
  const { supabase, userId, updateRows, discoveryRows } = args;

  if (updateRows.length > 0) {
    const { error } = await supabase
      .from("gmail_update_events")
      .upsert(updateRows, { onConflict: "user_id,gmail_message_id" });
    if (error) throw new Error(error.message);
  }

  if (discoveryRows.length > 0) {
    const { error } = await supabase
      .from("claim_discovery_signals")
      .upsert(discoveryRows, { onConflict: "user_id,claim_id,signal_type,source_ref" });
    if (error) throw new Error(error.message);
  }

  if (discoveryRows.length > 0) {
    const { error } = await supabase.rpc("recompute_user_claim_candidates", { p_user_id: userId });
    if (error) throw new Error(error.message);
  }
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
    const notifications = Array.isArray(body.notifications) ? body.notifications.slice(0, MAX_BATCH) : [];
    const trigger = String(body.trigger ?? "manual").trim() || "manual";
    const deviceId = String(body.deviceId ?? "").trim() || null;

    if (!serviceAccess && !authUserId) {
      return Response.json(
        { error: "Unauthorized. Provide user JWT or x-sync-secret." },
        { status: 401, headers: corsHeaders },
      );
    }

    if (!serviceAccess && requestedUserId && requestedUserId !== authUserId) {
      return Response.json(
        { error: "Forbidden. You can only ingest your own notifications." },
        { status: 403, headers: corsHeaders },
      );
    }

    const userId = serviceAccess ? requestedUserId || authUserId || "" : authUserId || "";
    if (!userId) {
      return Response.json({ error: "userId is required." }, { status: 400, headers: corsHeaders });
    }

    if (notifications.length === 0) {
      return Response.json(
        { ok: true, userId, processed: 0, payoutLike: 0, matchedClaims: 0, insertedEvents: 0, insertedSignals: 0 },
        { status: 200, headers: corsHeaders },
      );
    }

    const supabase = getServiceClient();
    const matchers = await loadClaimMatchers(supabase);
    const nowIso = new Date().toISOString();

    const updateRows: GUpdateRow[] = [];
    const discoveryRows: DiscoverySignalRow[] = [];
    let payoutLikeCount = 0;
    const matchedClaimSet = new Set<string>();

    for (const raw of notifications) {
      const packageName = normalizeDomain(raw.packageName);
      const appName = String(raw.appName ?? "").trim();
      const title = truncate(String(raw.title ?? "").trim());
      const text = truncate(String(raw.text ?? "").trim());
      const postedAtIso = parsePostedAt(raw.postedAt);
      const combined = normalizeText(`${packageName} ${appName} ${title} ${text}`);
      if (!combined) continue;

      const amountCents = parseAmountCents(`${title} ${text}`);
      const payoutLike = isPayoutLike(combined, amountCents);
      if (!payoutLike) continue;
      payoutLikeCount += 1;

      const confidence = computeConfidence(combined, amountCents);
      const claimIds = findMatchedClaimIds(combined, packageName, matchers);
      if (claimIds.length === 0) continue;

      for (const claimId of claimIds) {
        matchedClaimSet.add(claimId);
        const seed = [
          raw.notificationId ?? "",
          packageName,
          appName,
          title,
          text,
          postedAtIso,
          claimId,
          deviceId ?? "",
        ].join("|");
        const hash = await sha256(seed);
        const messageId = `${SOURCE_PREFIX}${hash.slice(0, 32)}`;
        const sourceRef = `${SOURCE_PREFIX}${hash.slice(0, 40)}:${claimId}`;

        updateRows.push({
          user_id: userId,
          gmail_message_id: messageId,
          gmail_thread_id: null,
          message_date: postedAtIso,
          from_email: packageName ? `${packageName}@android-notification.local` : null,
          from_domain: packageName || null,
          subject: truncate(title || appName || "Android notification", 180),
          snippet: truncate(text || title || appName || "Notification signal", 240),
          event_type: PAYOUT_EVENT_TYPE,
          event_subtype: EVENT_SUBTYPE,
          claim_id: claimId,
          confidence,
          is_read: false,
          raw_metadata: {
            source: "android_notification_listener",
            trigger,
            device_id: deviceId,
            package_name: packageName || null,
            app_name: appName || null,
            title,
            body: text,
            amount_cents: amountCents,
            posted_at: postedAtIso,
          },
        });

        discoveryRows.push({
          user_id: userId,
          claim_id: claimId,
          signal_type: SIGNAL_TYPE,
          signal_strength: confidence,
          source_ref: sourceRef,
          reason: {
            source: "android_notification_listener",
            trigger,
            package_name: packageName || null,
            amount_cents: amountCents,
            title,
            text,
            posted_at: postedAtIso,
          },
          metadata: {
            notification: {
              app_name: appName || null,
              device_id: deviceId,
            },
          },
          last_seen_at: nowIso,
        });
      }
    }

    const dedupedUpdates = new Map<string, GUpdateRow>();
    for (const row of updateRows) {
      dedupedUpdates.set(`${row.user_id}|${row.gmail_message_id}`, row);
    }

    const dedupedSignals = new Map<string, DiscoverySignalRow>();
    for (const row of discoveryRows) {
      dedupedSignals.set(`${row.user_id}|${row.claim_id}|${row.signal_type}|${row.source_ref}`, row);
    }

    const updateList = Array.from(dedupedUpdates.values());
    const signalList = Array.from(dedupedSignals.values());

    // Keep payload sizes reasonable for PostgREST upsert.
    for (const group of chunk(updateList, 200)) {
      await upsertAndRecompute({
        supabase,
        userId,
        updateRows: group,
        discoveryRows: [],
      });
    }
    await upsertAndRecompute({
      supabase,
      userId,
      updateRows: [],
      discoveryRows: signalList,
    });

    return Response.json(
      {
        ok: true,
        userId,
        processed: notifications.length,
        payoutLike: payoutLikeCount,
        matchedClaims: matchedClaimSet.size,
        insertedEvents: updateList.length,
        insertedSignals: signalList.length,
      },
      { status: 200, headers: corsHeaders },
    );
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

