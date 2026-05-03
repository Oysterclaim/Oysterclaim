import BRAND_DOMAIN_OVERRIDES from "../data/brandDomainOverrides.json";

const DOMAIN_OVERRIDES: Record<string, string> = BRAND_DOMAIN_OVERRIDES as unknown as Record<string, string>;

/**
 * Resolves a public hostname to use for remote brand logo fetch (Hunter, etc.).
 * Important: for claims, we ONLY use curated/enriched brand->domain mappings (e.g. CUFinder output).
 * We do NOT fall back to settlement admin hosts from claim URLs, since that produces wrong logos.
 */
export function getDomainForRemoteBrandLogo(brand: string): string | undefined {
  const d = DOMAIN_OVERRIDES[brand];
  if (!d) return undefined;
  return d.toLowerCase();
}
