import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import Stripe from "https://esm.sh/stripe@14.21.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getUserId } from "../_shared/auth.ts";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", {
  httpClient: Stripe.createFetchHttpClient(),
});

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  }

  const userId = await getUserId(req);
  if (!userId) {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return Response.json(
        { error: "Missing Authorization header. Sign in to your account first." },
        { status: 401, headers: corsHeaders }
      );
    }
    return Response.json(
      { error: "Invalid or expired session. Please sign in again." },
      { status: 401, headers: corsHeaders }
    );
  }

  let body: { claimId?: string; amountCents?: number; requestId?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400, headers: corsHeaders });
  }

  const claimId = body.claimId?.trim();
  const requestId = body.requestId?.trim();
  const amountCents = Number(body.amountCents);
  if (!Number.isFinite(amountCents) || !Number.isInteger(amountCents) || amountCents < 50) {
    return Response.json(
      { error: "Valid support amount is required before charging." },
      { status: 400, headers: corsHeaders },
    );
  }
  if (!claimId && !requestId) {
    return Response.json(
      { error: "requestId required when charging generic support." },
      { status: 400, headers: corsHeaders },
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const { data: row } = await supabase
    .from("stripe_customers")
    .select("stripe_customer_id")
    .eq("user_id", userId)
    .single();

  if (!row?.stripe_customer_id) {
    return Response.json({ error: "No payment method on file" }, { status: 400, headers: corsHeaders });
  }

  if (claimId) {
    const { data: existingCharge } = await supabase
      .from("claim_fee_charges")
      .select("id")
      .eq("claim_id", claimId)
      .eq("user_id", userId)
      .maybeSingle();

    if (existingCharge != null) {
      return Response.json({ error: "Fee already charged for this claim" }, { status: 409, headers: corsHeaders });
    }
  } else {
    const { data: existingSupport } = await supabase
      .from("oyster_support_payments")
      .select("id")
      .eq("user_id", userId)
      .eq("request_id", requestId!)
      .maybeSingle();

    if (existingSupport != null) {
      return Response.json({ error: "Support already received." }, { status: 409, headers: corsHeaders });
    }
  }

  try {
    const paymentIntent = await stripe.paymentIntents.create(
      {
        amount: amountCents,
        currency: "usd",
        customer: row.stripe_customer_id,
        confirm: true,
        automatic_payment_methods: { enabled: true },
      },
      {
        idempotencyKey: claimId
          ? `fee_${userId}_${claimId}_${amountCents}`
          : `support_${userId}_${requestId}_${amountCents}`,
      }
    );

    if (paymentIntent.status !== "succeeded") {
      return Response.json(
        { error: "Payment failed or requires action" },
        { status: 402, headers: corsHeaders }
      );
    }

    if (claimId) {
      await supabase.from("claim_fee_charges").insert({
        claim_id: claimId,
        user_id: userId,
        amount_cents: amountCents,
      });
    } else {
      await supabase.from("oyster_support_payments").insert({
        user_id: userId,
        request_id: requestId,
        amount_cents: amountCents,
        payment_intent_id: paymentIntent.id,
      });
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json(
      { error: message.includes("declined") ? "Card declined" : "Payment failed" },
      { status: 402, headers: corsHeaders }
    );
  }

  return Response.json({ ok: true, amountChargedCents: amountCents }, { headers: corsHeaders });
});
