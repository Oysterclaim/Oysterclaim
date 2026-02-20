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

  let userId = await getUserId(req);

  // Dev mode: if no auth and DEV_MODE env var is set, use a test user_id
  if (!userId) {
    const devMode = Deno.env.get("DEV_MODE") === "true";
    const testUserId = Deno.env.get("TEST_USER_ID");
    if (devMode && testUserId) {
      userId = testUserId;
      console.warn("[verify-card] Using test user_id in dev mode:", testUserId);
    } else {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return Response.json(
          { error: "Missing Authorization header. Sign in in the app first, then try adding your card again." },
          { status: 401, headers: corsHeaders }
        );
      }
      // Same project required: app must use same Supabase project as this function (EXPO_PUBLIC_CLAIMLY_API_URL = this project's /functions/v1)
      return Response.json(
        { error: "Session invalid or expired. In the app, sign out and sign in again, then try adding your card." },
        { status: 401, headers: corsHeaders }
      );
    }
  }

  let body: { paymentMethodId?: string; claimId?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400, headers: corsHeaders });
  }

  const paymentMethodId = body.paymentMethodId?.trim();
  if (!paymentMethodId) {
    return Response.json({ error: "paymentMethodId required" }, { status: 400, headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  try {
    let customerId: string | null = null;
    const { data: existing } = await supabase
      .from("stripe_customers")
      .select("stripe_customer_id")
      .eq("user_id", userId)
      .single();

    if (existing?.stripe_customer_id) {
      customerId = existing.stripe_customer_id;
    } else {
      const customer = await stripe.customers.create({
        metadata: { supabase_user_id: userId },
      });
      customerId = customer.id;
      await supabase.from("stripe_customers").upsert(
        {
          user_id: userId,
          stripe_customer_id: customerId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );
    }

    await stripe.paymentMethods.attach(paymentMethodId, { customer: customerId });
    await stripe.customers.update(customerId, { invoice_settings: { default_payment_method: paymentMethodId } });

    const paymentIntent = await stripe.paymentIntents.create({
      amount: 50,
      currency: "usd",
      customer: customerId,
      payment_method: paymentMethodId,
      confirm: true,
      capture_method: "manual",
      automatic_payment_methods: { enabled: false },
    });

    if (paymentIntent.status === "requires_capture") {
      await stripe.paymentIntents.cancel(paymentIntent.id);
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const isDecline = message.toLowerCase().includes("declined") || (err as { code?: string })?.code === "card_declined";
    return Response.json(
      { error: isDecline ? "Card could not be verified. Try another card." : message },
      { status: 402, headers: corsHeaders }
    );
  }

  return Response.json({ ok: true }, { headers: corsHeaders });
});
