import type { Adapter } from "../adapters/types";

/**
 * Common CAPTCHA and support hosts that should be auto-allowed
 * for any adapter, even if not explicitly listed.
 */
const COMMON_CAPTCHA_HOSTS = [
  "challenges.cloudflare.com",
  "www.google.com",
  "www.gstatic.com",
  "www.recaptcha.net",
  "www.google-analytics.com", // Some sites use GA
  "www.googletagmanager.com",
];

/**
 * Check if a URL is allowed by the adapter's allowlist.
 * 
 * @param url - The URL to check
 * @param adapter - The adapter with allowlist configuration
 * @returns true if URL is allowed, false otherwise
 */
export function isUrlAllowed(url: string, adapter: Adapter): boolean {
  try {
    const urlObj = new URL(url);
    const host = urlObj.hostname.toLowerCase();

    // Auto-allow common CAPTCHA hosts
    if (COMMON_CAPTCHA_HOSTS.includes(host)) {
      return true;
    }

    // Check allowed_url_prefixes first (strongest match)
    if (adapter.allowlist.allowed_url_prefixes && adapter.allowlist.allowed_url_prefixes.length > 0) {
      const normalizedPrefixes = adapter.allowlist.allowed_url_prefixes.map((p) => p.toLowerCase());
      return normalizedPrefixes.some((prefix) => url.toLowerCase().startsWith(prefix));
    }

    // Check allowed_hosts (exact hostname match)
    const normalizedHosts = adapter.allowlist.allowed_hosts.map((h) => h.toLowerCase());
    return normalizedHosts.includes(host);
  } catch (e) {
    // Invalid URL format
    console.warn("Invalid URL format in allowlist check:", url, e);
    return false;
  }
}

/**
 * Extract the hostname from a URL for display purposes.
 * Returns null if URL is invalid.
 */
export function extractHostname(url: string): string | null {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname;
  } catch {
    return null;
  }
}
