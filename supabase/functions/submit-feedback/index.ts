import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getUserId } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const VALID_KINDS = new Set(["feedback", "bug", "idea"]);

type RequestBody = {
  kind?: string;
  message?: string;
  email?: string | null;
};

function cleanText(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  }

  const body = (await req.json().catch(() => ({}))) as RequestBody;
  const kind = cleanText(body.kind, 40);
  const message = cleanText(body.message, 1200);
  const email = cleanText(body.email, 320) || null;

  if (!VALID_KINDS.has(kind)) {
    return Response.json({ error: "Choose feedback, bug, or idea." }, { status: 400, headers: corsHeaders });
  }

  if (!message) {
    return Response.json({ error: "Write a quick note before sending." }, { status: 400, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error("Feedback service is not configured.");
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const userId = await getUserId(req);
    const { error } = await supabase.from("user_feedback_submissions").insert({
      user_id: userId,
      email,
      kind,
      message,
    });

    if (error) throw new Error(error.message);
    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Could not send feedback." },
      { status: 500, headers: corsHeaders },
    );
  }
});
