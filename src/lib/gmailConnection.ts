import { isSupabaseConfigured, supabase } from "./supabase";

const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";

export type DisconnectGmailResult = {
  ok: boolean;
  revoked: boolean;
  deleted: boolean;
  alreadyDisconnected: boolean;
  warning?: string;
  error?: string;
};

async function revokeGoogleToken(token: string): Promise<{ ok: boolean; warning?: string }> {
  try {
    const response = await fetch(GOOGLE_REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `token=${encodeURIComponent(token)}`,
    });

    if (response.ok || response.status === 400) {
      return { ok: true };
    }

    return { ok: false, warning: `Google revoke request returned ${response.status}.` };
  } catch {
    return { ok: false, warning: "Google revoke request failed due to network error." };
  }
}

export async function disconnectGmailAsync(userId: string): Promise<DisconnectGmailResult> {
  if (!isSupabaseConfigured) {
    return {
      ok: false,
      revoked: false,
      deleted: false,
      alreadyDisconnected: false,
      error: "Supabase is not configured.",
    };
  }
  const { data, error } = await supabase
    .from("gmail_tokens")
    .select("refresh_token")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      revoked: false,
      deleted: false,
      alreadyDisconnected: false,
      error: error.message,
    };
  }

  if (!data?.refresh_token) {
    return {
      ok: true,
      revoked: false,
      deleted: false,
      alreadyDisconnected: true,
    };
  }

  const revokeResult = await revokeGoogleToken(data.refresh_token);

  const { error: deleteError } = await supabase
    .from("gmail_tokens")
    .delete()
    .eq("user_id", userId);

  if (deleteError) {
    return {
      ok: false,
      revoked: revokeResult.ok,
      deleted: false,
      alreadyDisconnected: false,
      warning: revokeResult.warning,
      error: deleteError.message,
    };
  }

  return {
    ok: true,
    revoked: revokeResult.ok,
    deleted: true,
    alreadyDisconnected: false,
    warning: revokeResult.warning,
  };
}
