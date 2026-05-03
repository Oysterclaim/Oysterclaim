/**
 * Hunter free Logo API — https://logos.hunter.io/{domain} (no API key).
 * @see https://hunter.io/api/logo
 */
export function normalizeHostForLogo(raw: string | null | undefined): string {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return "";
  const noProto = s.replace(/^https?:\/\//i, "");
  const host = noProto.split("/")[0] ?? "";
  return (host.replace(/^www\./i, "").split(":")[0] ?? "").trim();
}

export function hunterBrandLogoUri(host: string): string {
  const h = normalizeHostForLogo(host);
  if (!h) return "";
  return `https://logos.hunter.io/${encodeURIComponent(h)}`;
}
