import type { ImageSourcePropType } from "react-native";
import { getCachedClaimCatalog } from "../lib/claimCatalog";

const FALLBACK_LOGO: ImageSourcePropType = require("../../assets/Untitled design (18).png");

const CLAIM_BRAND_LOGOS: Record<string, ImageSourcePropType> = {
  Amazon: require("../../assets/brand-icons/amazon.png"),
  "AT&T": require("../../assets/brand-icons/att.png"),
  "Balance of Nature": require("../../logos/balance-of-nature.png"),
  Comcast: require("../../logos/comcast-icon.png"),
  "Dollar General": require("../../logos/dollar-general.png"),
  DoorDash: require("../../logos/doordash.png"),
  Facebook: require("../../assets/brand-icons/facebook.png"),
  "Los Angeles Times": require("../../logos/los-angeles-times.jpg"),
  "Michael Kors": require("../../logos/michael-kors.jpg"),
  "Panda Express": require("../../logos/panda-express.png"),
  SiriusXM: require("../../logos/siriusxm.png"),
  "Google Play": require("../../logos/download (4).png"),
  "Hyundai / Kia": require("../../logos/hyundai-kia.png"),
  Toyota: require("../../logos/download (5).png"),
  Ford: require("../../logos/download (6).png"),
  "Sutter Health": require("../../logos/sutter-health.png"),
  "Wells Fargo": require("../../logos/download (7).png"),
  Robinhood: require("../../logos/download (8).png"),
  "Kaiser Permanente": require("../../logos/download (9).png"),
  "New York Times": require("../../logos/download (10).png"),
  "Capital One": require("../../logos/images.png"),
  Tinder: require("../../logos/tinder.png"),
  "Simpson Strong-Tie": require("../../logos/download (25).jpg"),
  "Ramsey / Lampo Group": require("../../logos/download (11).png"),
  "First Commonwealth FCU": require("../../logos/download (12).png"),
  Starbucks: require("../../assets/brand-icons/starbucks.png"),
  "Word & Brown / WBIA": require("../../logos/download (14).png"),
  "ZOA Energy": require("../../logos/download (15).png"),
};

const LOCAL_ALIAS_RULES: Array<{ pattern: RegExp; sourceBrand: string }> = [
  { pattern: /la times|los angeles times/i, sourceBrand: "Los Angeles Times" },
  { pattern: /new york times/i, sourceBrand: "New York Times" },
  { pattern: /panda/i, sourceBrand: "Panda Express" },
  { pattern: /doordash/i, sourceBrand: "DoorDash" },
  { pattern: /at&t|att/i, sourceBrand: "AT&T" },
  { pattern: /dollar general/i, sourceBrand: "Dollar General" },
  { pattern: /balance of nature/i, sourceBrand: "Balance of Nature" },
  { pattern: /comcast/i, sourceBrand: "Comcast" },
  { pattern: /michael kors/i, sourceBrand: "Michael Kors" },
  { pattern: /sirius/i, sourceBrand: "SiriusXM" },
  { pattern: /starbucks/i, sourceBrand: "Starbucks" },
  { pattern: /tinder/i, sourceBrand: "Tinder" },
  { pattern: /toyota/i, sourceBrand: "Toyota" },
  { pattern: /ford/i, sourceBrand: "Ford" },
  { pattern: /wells fargo/i, sourceBrand: "Wells Fargo" },
  { pattern: /capital one/i, sourceBrand: "Capital One" },
  { pattern: /robinhood/i, sourceBrand: "Robinhood" },
  { pattern: /kaiser/i, sourceBrand: "Kaiser Permanente" },
  { pattern: /hyundai|kia/i, sourceBrand: "Hyundai / Kia" },
  { pattern: /google play/i, sourceBrand: "Google Play" },
  { pattern: /linkedin/i, sourceBrand: "LinkedIn" },
  { pattern: /microsoft|xbox|hotmail|outlook\.com/i, sourceBrand: "Microsoft" },
  { pattern: /adobe/i, sourceBrand: "Adobe" },
  { pattern: /yahoo/i, sourceBrand: "Yahoo" },
  { pattern: /dropbox/i, sourceBrand: "Dropbox" },
  { pattern: /netflix/i, sourceBrand: "Netflix" },
  { pattern: /paypal/i, sourceBrand: "PayPal" },
  { pattern: /uber\b/i, sourceBrand: "Uber" },
  { pattern: /ebay/i, sourceBrand: "eBay" },
];

const BRAND_DOMAIN_OVERRIDES: Record<string, string> = {
  "AAA": "aaa.com",
  "Aadhaar": "uidai.gov.in",
  "Aetna": "aetna.com",
  "AT&T": "att.com",
  "Akeela Inc.": "akeela.com",
  "AlphaCentric $20M Securities": "alphacentricfunds.com",
  "American Express": "americanexpress.com",
  "Arizona AG reaches Hefty": "hefty.com",
  "Capital Health": "capitalhealth.org",
  "CMLS III $7.25M Securities": "cmlsfinancial.com",
  "Cathay Bank": "cathaybank.com",
  "Choose Health ADR Practices": "choosehealth.io",
  "Choose Your Horizon $400,000": "horizonservices.com",
  "Chrysler": "chrysler.com",
  Comcast: "comcast.com",
  "Coos County Family Health": "cooshealthandwellness.org",
  "Copa America": "copaamerica.com",
  "Cornerstone Specialty Hospitals $2.35M": "cornerstonespecialtyhospitals.com",
  Crunchyroll: "crunchyroll.com",
  "Cumming Management Group $5.29M": "cumming-group.com",
  "District of Columbia $3.79M": "dc.gov",
  "EasyPost": "easypost.com",
  "Eqisum": "eqisum.com",
  "Eureka Casino": "eurekamesquite.com",
  "Everest": "everestglobal.com",
  Facebook: "facebook.com",
  LinkedIn: "linkedin.com",
  Microsoft: "microsoft.com",
  Adobe: "adobe.com",
  Yahoo: "yahoo.com",
  Dropbox: "dropbox.com",
  Netflix: "netflix.com",
  PayPal: "paypal.com",
  Uber: "uber.com",
  eBay: "ebay.com",
  MySpace: "myspace.com",
  "Adobe Systems": "adobe.com",
  Flo: "flo.health",
  "G.SKILL RGB Software Privacy": "gskill.com",
  "G.Skill DDR-4 desktop": "gskill.com",
  "Gamefowl Feed Antitrust": "gametfowlfeeds.com",
  "General Physician $2.5M": "gppconline.com",
  Geisinger: "geisinger.org",
  "Granite": "granite.org",
  "Grubhub": "grubhub.com",
  "Gryphon Healthcare": "gryphonhc.com",
  "HackerOne": "hackerone.com",
  "HopSkipDrive": "hopskipdrive.com",
  "Ideal Barber Supply": "idealbarbersupply.com",
  "Ideal Image $3.5M Website": "idealimage.com",
  "Infiniti CVT": "infinitiusa.com",
  "Infiniti of Clarendon Hills": "clarendonhillsinfiniti.com",
  "JBS USA Food $200.2M": "jbsfoodsgroup.com",
  "Joint Juice": "jointjuice.com",
  "Joint Juice Deceptive Marketing": "jointjuice.com",
  Belkin: "belkin.com",
  "JustPlay": "justplaybipasettlement.com",
  "Kittles Home Furnishings": "kittles.com",
  "Lee Enterprises": "lee.net",
  "Legacy Health": "legacyhealth.org",
  "LifeLock": "lifelock.com",
  "Lockton Southeast": "lockton.com",
  "Masimo $33.75 Million Securities": "masimo.com",
  "McLaren Health Care": "mclaren.org",
  "Monterey County Jail $2.47M": "co.monterey.ca.us",
  "Nissan": "nissanusa.com",
  "Northwell Health": "northwell.edu",
  "Norton": "norton.com",
  "Osprey BlackSky $7.5M Securities": "blacksky.com",
  "Pacific Life": "pacificlife.com",
  "PharMerica": "pharmerica.com",
  "PowerSchool": "powerschool.com",
  "RevitaLash": "revitalash.com",
  "Smith's Employee": "smithsfoodanddrug.com",
  "Southern California Edison Utility": "sce.com",
  "SunTrust": "truist.com",
  "SunTrust / Truist": "truist.com",
  "Target": "target.com",
  "Traeger Pellet Grills": "traeger.com",
  "Uprise": "uprisefinancial.com",
  "Visa / Mastercard / Discover": "visa.com",
  "Westlake": "westlake.com",
};

function normalizeBrand(brand: string | null | undefined): string {
  return String(brand || "").replace(/\s+/g, " ").trim();
}

function getHostname(value: string | null | undefined): string | null {
  const raw = String(value || "").trim();
  if (!raw) return null;
  const match = raw.match(/^https?:\/\/([^\/?#]+)/i);
  if (!match?.[1]) return null;
  return match[1].replace(/^www\./i, "").toLowerCase();
}

function buildClaimBrandHostFallback(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const claim of getCachedClaimCatalog()) {
    const key = normalizeBrand(claim.brand);
    if (!key || out[key]) continue;
    const host = getHostname(claim.official_claim_url) ?? getHostname(claim.official_info_url);
    if (!host) continue;
    out[key] = host;
  }
  return out;
}

const REMOTE_LOGO_CACHE = new Map<string, ImageSourcePropType>();

function getRemoteBrandLogo(brand: string): ImageSourcePropType | undefined {
  const domain = BRAND_DOMAIN_OVERRIDES[brand] ?? buildClaimBrandHostFallback()[brand];
  if (!domain) return undefined;
  const cacheKey = domain.toLowerCase();
  const fromCache = REMOTE_LOGO_CACHE.get(cacheKey);
  if (fromCache) return fromCache;

  const remoteLogo: ImageSourcePropType = {
    // Google favicon endpoint is stable and works without API keys.
    uri: `https://www.google.com/s2/favicons?sz=128&domain=${cacheKey}`,
  };
  REMOTE_LOGO_CACHE.set(cacheKey, remoteLogo);
  return remoteLogo;
}

function getLocalBrandLogo(brand: string): ImageSourcePropType | undefined {
  if (CLAIM_BRAND_LOGOS[brand]) return CLAIM_BRAND_LOGOS[brand];
  for (const rule of LOCAL_ALIAS_RULES) {
    if (rule.pattern.test(brand)) {
      const bundled = CLAIM_BRAND_LOGOS[rule.sourceBrand as keyof typeof CLAIM_BRAND_LOGOS];
      if (bundled) return bundled;
      const viaDomain = getRemoteBrandLogo(rule.sourceBrand);
      if (viaDomain) return viaDomain;
    }
  }
  return undefined;
}

export function getClaimBrandLogo(brand: string | null | undefined): ImageSourcePropType | undefined {
  const key = normalizeBrand(brand);
  if (!key) return FALLBACK_LOGO;

  const local = getLocalBrandLogo(key);
  if (local) return local;

  const remote = getRemoteBrandLogo(key);
  if (remote) return remote;

  return FALLBACK_LOGO;
}

/**
 * Watched claims: prefer mapped brand logo, then real site favicon from `breach_domain`, then fallback.
 */
export function getBrandLogoForWatchDisplay(
  brandDisplayName: string | null | undefined,
  breachDomain: string | null | undefined,
): ImageSourcePropType {
  const key = normalizeBrand(brandDisplayName);
  if (key) {
    const local = getLocalBrandLogo(key);
    if (local) return local;
    const remote = getRemoteBrandLogo(key);
    if (remote) return remote;
  }

  const raw = String(breachDomain ?? "").trim().toLowerCase();
  if (raw) {
    const host = raw.replace(/^https?:\/\//i, "").split("/")[0]?.replace(/^www\./i, "") ?? "";
    if (host) {
      const cacheKey = host.toLowerCase();
      const fromCache = REMOTE_LOGO_CACHE.get(cacheKey);
      if (fromCache) return fromCache;
      const remoteLogo: ImageSourcePropType = {
        uri: `https://www.google.com/s2/favicons?sz=128&domain=${encodeURIComponent(cacheKey)}`,
      };
      REMOTE_LOGO_CACHE.set(cacheKey, remoteLogo);
      return remoteLogo;
    }
  }

  return FALLBACK_LOGO;
}
