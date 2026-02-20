import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export function getAuthHeader(req: Request): string | null {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  return authHeader.slice(7);
}

export async function getUserId(req: Request): Promise<string | null> {
  const token = getAuthHeader(req);
  if (!token) return null;
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) {
    console.error("[auth] SUPABASE_URL or SUPABASE_ANON_KEY missing in Edge Function env.");
    return null;
  }
  const supabase = createClient(supabaseUrl, anonKey);
  const { data, error } = await supabase.auth.getUser(token);
  if (error) {
    console.warn("[auth] getUser failed:", error.message);
    return null;
  }
  if (!data?.user) return null;
  return data.user.id;
}
