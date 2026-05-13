export type TrustedAuthRedirectKind = "auth_callback" | "gmail_callback";

const TRUSTED_HTTPS_HOSTS = new Set(["oysterclaim.com", "www.oysterclaim.com"]);

function isTrustedCustomScheme(hostname: string, pathname: string): TrustedAuthRedirectKind | null {
  if (hostname === "auth" && pathname === "/callback") return "auth_callback";
  if (hostname === "auth" && pathname === "/gmail") return "gmail_callback";
  if (!hostname && pathname === "/auth/callback") return "auth_callback";
  if (!hostname && pathname === "/auth/gmail") return "gmail_callback";
  return null;
}

function isTrustedHttpsRedirect(hostname: string, pathname: string): TrustedAuthRedirectKind | null {
  if (!TRUSTED_HTTPS_HOSTS.has(hostname)) return null;
  if (pathname === "/auth/callback") return "auth_callback";
  if (pathname === "/auth/gmail") return "gmail_callback";
  return null;
}

export function getTrustedAuthRedirectKind(rawUrl: string | null | undefined): TrustedAuthRedirectKind | null {
  const value = String(rawUrl || "").trim();
  if (!value) return null;

  try {
    const parsed = new URL(value);
    const hostname = parsed.hostname.toLowerCase().trim();
    const pathname = parsed.pathname.trim();

    if (parsed.protocol === "claimly:" || parsed.protocol === "oysterclaim:") {
      return isTrustedCustomScheme(hostname, pathname);
    }

    if (parsed.protocol === "https:") {
      return isTrustedHttpsRedirect(hostname, pathname);
    }
  } catch {
    return null;
  }

  return null;
}

export function isTrustedAuthRedirectUrl(rawUrl: string | null | undefined): boolean {
  return getTrustedAuthRedirectKind(rawUrl) !== null;
}
