import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Token exchange doesn't require user auth (user isn't signed in yet).
    // Code + codeVerifier provide security (PKCE).
    const { code, codeVerifier, redirectUri } = await req.json();
    if (!code || !codeVerifier || !redirectUri) {
      return Response.json({ error: "Missing code, codeVerifier, or redirectUri" }, { status: 400, headers: corsHeaders });
    }

    const clientId = Deno.env.get("GOOGLE_GMAIL_CLIENT_ID");
    const clientSecret = Deno.env.get("GOOGLE_GMAIL_CLIENT_SECRET");
    if (!clientId || !clientSecret) {
      const missing = [(!clientId && "GOOGLE_GMAIL_CLIENT_ID"), (!clientSecret && "GOOGLE_GMAIL_CLIENT_SECRET")].filter(Boolean).join(", ");
      return Response.json({ error: `Google OAuth not configured. Set in Supabase secrets: ${missing}` }, { status: 500, headers: corsHeaders });
    }

    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      client_secret: clientSecret,
      code_verifier: codeVerifier,
    });

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok) {
      const msg = tokenData.error_description ?? tokenData.error ?? "Token exchange failed";
      return Response.json({ error: msg }, { status: tokenRes.status, headers: corsHeaders });
    }

    const { id_token: idToken, refresh_token: refreshToken } = tokenData;
    if (!idToken || !refreshToken) {
      return Response.json({ error: "Missing id_token or refresh_token" }, { status: 500, headers: corsHeaders });
    }

    return Response.json({ idToken, refreshToken }, { headers: corsHeaders });
  } catch (err) {
    console.error("exchange-google-token error:", err);
    return Response.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500, headers: corsHeaders }
    );
  }
});
