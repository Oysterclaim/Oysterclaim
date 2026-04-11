import { Platform } from "react-native";

function trimTrailingSlash(value: string): string {
  return String(value || "").trim().replace(/\/+$/, "");
}

function normalizeProxyPath(value: string): string {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "/claim-proxy";
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

function getConfiguredProxyOrigin(): string {
  return trimTrailingSlash(process.env.EXPO_PUBLIC_WEB_CLAIM_PROXY_ORIGIN ?? "");
}

function getProxyBasePath(): string {
  return normalizeProxyPath(process.env.EXPO_PUBLIC_WEB_CLAIM_PROXY_PATH ?? "/claim-proxy");
}

function getImplicitProxyOrigin(): string {
  if (Platform.OS !== "web" || typeof window === "undefined") return "";
  const { protocol, hostname, origin } = window.location;
  const isLocalHost =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname.endsWith(".local");
  if (protocol !== "https:" || isLocalHost) return "";
  return trimTrailingSlash(origin);
}

export function getWebClaimProxyOrigin(): string {
  return getConfiguredProxyOrigin() || getImplicitProxyOrigin();
}

export function isWebClaimProxyEnabled(): boolean {
  if (Platform.OS !== "web") return false;
  return Boolean(getWebClaimProxyOrigin());
}

export function buildWebClaimProxyUrl(targetUrl: string): string | null {
  if (!isWebClaimProxyEnabled()) return null;
  const rawTarget = String(targetUrl || "").trim();
  if (!/^https?:\/\//i.test(rawTarget)) return null;

  const origin = getWebClaimProxyOrigin();
  const path = getProxyBasePath();
  return `${origin}${path}?url=${encodeURIComponent(rawTarget)}`;
}
