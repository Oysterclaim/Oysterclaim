import type { ImageSourcePropType } from "react-native";
import { getDomainForRemoteBrandLogo } from "../lib/claimBrandHostLookup";
import { hunterBrandLogoUri } from "../lib/hunterBrandLogoUri";
import { shouldSkipRemoteLogo } from "../lib/logoCache";

const CLAIM_BRAND_LOGOS: Record<string, ImageSourcePropType> = {
  Amazon: require("../../assets/brand-icons/amazon.png"),
  "Amazon Prime": require("../../assets/brand-icons/amazon_prime.png"),
  Adobe: require("../../assets/brand-icons/adobe.png"),
  AAA: require("../../assets/brand-icons/aaa.png"),
  Aetna: require("../../assets/brand-icons/aetna_official.png"),
  "Akeela Inc.": require("../../assets/brand-icons/akeela_inc.png"),
  "AlphaCentric $20M Securities": require("../../assets/brand-icons/alphacentric_20m_securities.png"),
  "American Addiction Centers": require("../../assets/brand-icons/american_addiction_centers.png"),
  Apple: require("../../assets/brand-icons/apple.png"),
  "AT&T": require("../../assets/brand-icons/att.png"),
  "Arizona AG reaches Hefty": require("../../assets/brand-icons/arizona_ag_reaches_hefty.png"),
  "Balance of Nature": require("../../logos/balance-of-nature.png"),
  Belkin: require("../../assets/brand-icons/belkin.png"),
  "BMW, Ford, Hyundai, Kia, Mercedes": require("../../assets/brand-icons/auto_parts_canada.png"),
  "Capital Health": require("../../assets/brand-icons/capital_health_official.png"),
  Chase: require("../../assets/brand-icons/chase.jpg"),
  "Canadian Armed Forces": require("../../assets/brand-icons/caf.png"),
  "Cathay Bank": require("../../assets/brand-icons/cathay_bank.png"),
  "Catholic Health System": require("../../assets/brand-icons/catholic_health_system.png"),
  "CMLS III $7.25M Securities": require("../../assets/brand-icons/cmls_iii_7_25m_securities.png"),
  "Choose Your Horizon $400,000": require("../../assets/brand-icons/choose_your_horizon_400_000.png"),
  Chrysler: require("../../assets/brand-icons/chrysler.png"),
  Costco: require("../../assets/brand-icons/costco.png"),
  Citi: require("../../assets/brand-icons/citi.png"),
  "Coos County Family Health": require("../../assets/brand-icons/coos_county_family_health.png"),
  Comcast: require("../../assets/brand-icons/comcast.png"),
  "Copa America": require("../../assets/brand-icons/copa_america.png"),
  "Cornerstone Specialty Hospitals $2.35M": require("../../assets/brand-icons/cornerstone_specialty_hospitals_2_35m.png"),
  Crunchyroll: require("../../assets/brand-icons/crunchyroll.png"),
  "Cumming Management Group $5.29M": require("../../assets/brand-icons/cumming_management_group_5_29m.png"),
  DataMaxx: require("../../assets/brand-icons/datamaxx.png"),
  Discover: require("../../assets/brand-icons/discover.png"),
  "District of Columbia $3.79M": require("../../assets/brand-icons/district_of_columbia_3_79m.png"),
  "Dollar General": require("../../logos/dollar-general.png"),
  DoorDash: require("../../logos/doordash.png"),
  Dropbox: require("../../assets/brand-icons/dropbox.png"),
  eBay: require("../../assets/brand-icons/ebay.png"),
  "Eureka Casino": require("../../assets/brand-icons/eureka_casino.png"),
  Everest: require("../../assets/brand-icons/everest.png"),
  Facebook: require("../../assets/brand-icons/facebook.png"),
  "Federal Indian Hospitals": require("../../assets/brand-icons/federal_indian_hospitals.png"),
  Flo: require("../../assets/brand-icons/flo.png"),
  "G.Skill": require("../../assets/brand-icons/gskill_official.png"),
  "G.Skill DDR-4 desktop": require("../../assets/brand-icons/g_skill_ddr_4_desktop.png"),
  GameSpot: require("../../assets/brand-icons/gamespot.png"),
  Geisinger: require("../../assets/brand-icons/geisinger_official.png"),
  "Gen Digital": require("../../assets/brand-icons/gen_digital_official.png"),
  "General Physician $2.5M": require("../../assets/brand-icons/general_physician_2_5m.png"),
  Google: require("../../assets/brand-icons/google.png"),
  Granite: require("../../assets/brand-icons/granite.png"),
  Grubhub: require("../../assets/brand-icons/grubhub_touch.png"),
  "Gryphon Healthcare": require("../../assets/brand-icons/gryphon_healthcare.png"),
  HackerOne: require("../../assets/brand-icons/hackerone.png"),
  "HopSkipDrive": require("../../assets/brand-icons/hopskipdrive_official.png"),
  "Ideal Image $3.5M Website": require("../../assets/brand-icons/ideal_image_3_5m_website.png"),
  "Infiniti CVT": require("../../assets/brand-icons/infiniti_cvt.png"),
  "Infiniti of Clarendon Hills": require("../../assets/brand-icons/infiniti_of_clarendon_hills.png"),
  "JBS USA Food $200.2M": require("../../assets/brand-icons/jbs_usa_food_200_2m.png"),
  "Kittles Home Furnishings": require("../../assets/brand-icons/kittles_home_furnishings.png"),
  "Lee Enterprises": require("../../assets/brand-icons/lee_enterprises.png"),
  "Legacy Health": require("../../assets/brand-icons/legacy_health.png"),
  "Lockton Southeast": require("../../assets/brand-icons/lockton_southeast.png"),
  "Los Angeles Times": require("../../logos/los-angeles-times.jpg"),
  LinkedIn: require("../../assets/brand-icons/linkedin.png"),
  Mastercard: require("../../assets/brand-icons/mastercard.png"),
  "Masimo $33.75 Million Securities": require("../../assets/brand-icons/masimo_33_75_million_securities.png"),
  "McLaren Health Care": require("../../assets/brand-icons/mclaren_health_care_official.png"),
  "Michael Kors": require("../../logos/michael-kors.jpg"),
  Microsoft: require("../../assets/brand-icons/microsoft.png"),
  "Monterey County Jail $2.47M": require("../../assets/brand-icons/monterey_county_jail_2_47m.png"),
  Mitsubishi: require("../../assets/brand-icons/mitsubishi.png"),
  Netflix: require("../../assets/brand-icons/netflix.png"),
  "Northwell Health": require("../../assets/brand-icons/northwell_health_official.png"),
  "Northwestern University": require("../../assets/brand-icons/northwestern_university.png"),
  Norton: require("../../assets/brand-icons/norton_official.png"),
  Nissan: require("../../assets/brand-icons/nissan.png"),
  "NRS Pay": require("../../assets/brand-icons/nrs_pay.png"),
  "Nova Scotia Deaf Schools": require("../../assets/brand-icons/ns_deaf_schools.png"),
  "Osprey BlackSky $7.5M Securities": require("../../assets/brand-icons/osprey_blacksky_7_5m_securities.png"),
  "Pacific Life": require("../../assets/brand-icons/pacific_life.png"),
  "Panda Express": require("../../logos/panda-express.png"),
  PayPal: require("../../assets/brand-icons/paypal.png"),
  PharMerica: require("../../assets/brand-icons/pharmerica_official.png"),
  "PIEPS / Black Diamond": require("../../assets/brand-icons/pieps_black_diamond.png"),
  "RevitaLash": require("../../assets/brand-icons/revitalash.png"),
  SiriusXM: require("../../logos/siriusxm.png"),
  "Google Play": require("../../assets/brand-icons/google.png"),
  "Hyundai / Kia": require("../../logos/hyundai-kia.png"),
  Instagram: require("../../assets/brand-icons/instagram.png"),
  "Joint Juice": require("../../assets/brand-icons/joint_juice.png"),
  JustPlay: require("../../assets/brand-icons/justplay.png"),
  Keurig: require("../../assets/brand-icons/keurig.png"),
  Kroger: require("../../assets/brand-icons/kroger.png"),
  "Southern California Edison Utility": require("../../assets/brand-icons/southern_california_edison_utility.png"),
  "State Farm": require("../../assets/brand-icons/state_farm_official.png"),
  "SunTrust / Truist": require("../../assets/brand-icons/suntrust_truist_official.png"),
  Toyota: require("../../logos/download (5).png"),
  Ford: require("../../logos/download (6).png"),
  "Sutter Health": require("../../logos/sutter-health.png"),
  Target: require("../../assets/brand-icons/target.png"),
  Ticketmaster: require("../../assets/brand-icons/ticketmaster.png"),
  Uprise: require("../../assets/brand-icons/uprise.png"),
  USAA: require("../../assets/brand-icons/usaa_official.png"),
  "Wells Fargo": require("../../assets/brand-icons/wells_fargo.png"),
  Uber: require("../../assets/brand-icons/uber.png"),
  "Visa / Mastercard / Discover": require("../../assets/brand-icons/visa.png"),
  Visa: require("../../assets/brand-icons/visa.png"),
  Verizon: require("../../assets/brand-icons/verizon.png"),
  Westlake: require("../../assets/brand-icons/westlake.png"),
  "T-Mobile": require("../../assets/brand-icons/tmobile.png"),
  Spotify: require("../../assets/brand-icons/spotify.png"),
  Walmart: require("../../assets/brand-icons/walmart.png"),
  Yahoo: require("../../assets/brand-icons/yahoo.png"),
  Robinhood: require("../../logos/download (8).png"),
  "Kaiser Permanente": require("../../logos/download (9).png"),
  "New York Times": require("../../logos/download (10).png"),
  "Capital One": require("../../assets/brand-icons/capital_one.png"),
  Tinder: require("../../logos/tinder.png"),
  "Simpson Strong-Tie": require("../../logos/download (25).jpg"),
  "Ramsey / Lampo Group": require("../../logos/download (11).png"),
  "First Commonwealth FCU": require("../../logos/download (12).png"),
  Starbucks: require("../../assets/brand-icons/starbucks.png"),
  "Word & Brown / WBIA": require("../../logos/download (14).png"),
  "ZOA Energy": require("../../logos/download (15).png"),
  "University of Ottawa Health Services": require("../../assets/brand-icons/uottawa_health.png"),
};

const LOCAL_ALIAS_RULES: Array<{ pattern: RegExp; sourceBrand: string }> = [
  { pattern: /la times|los angeles times/i, sourceBrand: "Los Angeles Times" },
  { pattern: /new york times/i, sourceBrand: "New York Times" },
  { pattern: /panda/i, sourceBrand: "Panda Express" },
  { pattern: /doordash/i, sourceBrand: "DoorDash" },
  { pattern: /at&t|att/i, sourceBrand: "AT&T" },
  { pattern: /dollar general/i, sourceBrand: "Dollar General" },
  { pattern: /balance of nature/i, sourceBrand: "Balance of Nature" },
  { pattern: /\baaa\b/i, sourceBrand: "AAA" },
  { pattern: /aetna/i, sourceBrand: "Aetna" },
  { pattern: /amazon prime/i, sourceBrand: "Amazon Prime" },
  { pattern: /\bamazon\b/i, sourceBrand: "Amazon" },
  { pattern: /american addiction centers|aac/i, sourceBrand: "American Addiction Centers" },
  { pattern: /belkin/i, sourceBrand: "Belkin" },
  { pattern: /caf|canadian armed forces/i, sourceBrand: "Canadian Armed Forces" },
  { pattern: /capital health/i, sourceBrand: "Capital Health" },
  { pattern: /catholic health/i, sourceBrand: "Catholic Health System" },
  { pattern: /comcast/i, sourceBrand: "Comcast" },
  { pattern: /crunchyroll/i, sourceBrand: "Crunchyroll" },
  { pattern: /datamaxx/i, sourceBrand: "DataMaxx" },
  { pattern: /federal indian hospitals/i, sourceBrand: "Federal Indian Hospitals" },
  { pattern: /\bflo\b|flo health/i, sourceBrand: "Flo" },
  { pattern: /gamespot/i, sourceBrand: "GameSpot" },
  { pattern: /geisinger/i, sourceBrand: "Geisinger" },
  { pattern: /gen digital/i, sourceBrand: "Gen Digital" },
  { pattern: /granite/i, sourceBrand: "Granite" },
  { pattern: /grubhub/i, sourceBrand: "Grubhub" },
  { pattern: /gryphon/i, sourceBrand: "Gryphon Healthcare" },
  { pattern: /hackerone/i, sourceBrand: "HackerOne" },
  { pattern: /hopskipdrive/i, sourceBrand: "HopSkipDrive" },
  { pattern: /joint juice/i, sourceBrand: "Joint Juice" },
  { pattern: /g\.?\s*skill/i, sourceBrand: "G.Skill" },
  { pattern: /keurig/i, sourceBrand: "Keurig" },
  { pattern: /legacy health/i, sourceBrand: "Legacy Health" },
  { pattern: /lockton/i, sourceBrand: "Lockton Southeast" },
  { pattern: /mclaren/i, sourceBrand: "McLaren Health Care" },
  { pattern: /michael kors/i, sourceBrand: "Michael Kors" },
  { pattern: /master\s*card|mastercard/i, sourceBrand: "Mastercard" },
  { pattern: /mitsubishi/i, sourceBrand: "Mitsubishi" },
  { pattern: /northwell/i, sourceBrand: "Northwell Health" },
  { pattern: /northwestern/i, sourceBrand: "Northwestern University" },
  { pattern: /norton/i, sourceBrand: "Norton" },
  { pattern: /nova scotia deaf schools/i, sourceBrand: "Nova Scotia Deaf Schools" },
  { pattern: /nissan/i, sourceBrand: "Nissan" },
  { pattern: /nrs pay/i, sourceBrand: "NRS Pay" },
  { pattern: /pacific life/i, sourceBrand: "Pacific Life" },
  { pattern: /pharmerica/i, sourceBrand: "PharMerica" },
  { pattern: /pieps|black diamond/i, sourceBrand: "PIEPS / Black Diamond" },
  { pattern: /revitalash/i, sourceBrand: "RevitaLash" },
  { pattern: /sirius/i, sourceBrand: "SiriusXM" },
  { pattern: /starbucks/i, sourceBrand: "Starbucks" },
  { pattern: /state farm/i, sourceBrand: "State Farm" },
  { pattern: /suntrust|truist/i, sourceBrand: "SunTrust / Truist" },
  { pattern: /target/i, sourceBrand: "Target" },
  { pattern: /ticketmaster/i, sourceBrand: "Ticketmaster" },
  { pattern: /tinder/i, sourceBrand: "Tinder" },
  { pattern: /toyota/i, sourceBrand: "Toyota" },
  { pattern: /ford/i, sourceBrand: "Ford" },
  { pattern: /uprise/i, sourceBrand: "Uprise" },
  { pattern: /usaa/i, sourceBrand: "USAA" },
  { pattern: /visa/i, sourceBrand: "Visa" },
  { pattern: /westlake/i, sourceBrand: "Westlake" },
  { pattern: /wells fargo/i, sourceBrand: "Wells Fargo" },
  { pattern: /capital one/i, sourceBrand: "Capital One" },
  { pattern: /robinhood/i, sourceBrand: "Robinhood" },
  { pattern: /kaiser/i, sourceBrand: "Kaiser Permanente" },
  { pattern: /hyundai|kia/i, sourceBrand: "Hyundai / Kia" },
  { pattern: /just\s*play|justplay/i, sourceBrand: "JustPlay" },
  { pattern: /google play/i, sourceBrand: "Google Play" },
  { pattern: /\bgoogle\b/i, sourceBrand: "Google" },
  { pattern: /\bmeta\b|instagram/i, sourceBrand: "Instagram" },
  { pattern: /target/i, sourceBrand: "Target" },
  { pattern: /\bnetflix\b/i, sourceBrand: "Netflix" },
  { pattern: /\bpaypal\b|pay pal/i, sourceBrand: "PayPal" },
  { pattern: /\buber\b/i, sourceBrand: "Uber" },
  { pattern: /\bebay\b/i, sourceBrand: "eBay" },
  { pattern: /\bvisa\b.*\bdiscover\b|\bmastercard\b.*\bdiscover\b|\bvisa\b.*\bmastercard\b/i, sourceBrand: "Visa / Mastercard / Discover" },
  { pattern: /linkedin/i, sourceBrand: "LinkedIn" },
  { pattern: /microsoft|xbox|hotmail|outlook\.com/i, sourceBrand: "Microsoft" },
  { pattern: /adobe/i, sourceBrand: "Adobe" },
  { pattern: /yahoo/i, sourceBrand: "Yahoo" },
  { pattern: /dropbox/i, sourceBrand: "Dropbox" },
];

const LOCAL_DOMAIN_RULES: Array<{ pattern: RegExp; sourceBrand: string }> = [
  { pattern: /amazon\./i, sourceBrand: "Amazon" },
  { pattern: /att\.|atandt/i, sourceBrand: "AT&T" },
  { pattern: /belkin\./i, sourceBrand: "Belkin" },
  { pattern: /capitalone\./i, sourceBrand: "Capital One" },
  { pattern: /comcast\.|xfinity\./i, sourceBrand: "Comcast" },
  { pattern: /crunchyroll\./i, sourceBrand: "Crunchyroll" },
  { pattern: /discord|facebook\.|fb\./i, sourceBrand: "Facebook" },
  { pattern: /dropbox\./i, sourceBrand: "Dropbox" },
  { pattern: /ebay\./i, sourceBrand: "eBay" },
  { pattern: /flo\./i, sourceBrand: "Flo" },
  { pattern: /ghdeliveryfeesettlement\.com/i, sourceBrand: "Grubhub" },
  { pattern: /google\./i, sourceBrand: "Google" },
  { pattern: /gskilldramsettlement\.com/i, sourceBrand: "G.Skill" },
  { pattern: /geisingerdatasettlement\.com/i, sourceBrand: "Geisinger" },
  { pattern: /capitalhealthdatabreachsettlement\.com/i, sourceBrand: "Capital Health" },
  { pattern: /pixellegacyhealthsettlement\.com/i, sourceBrand: "Legacy Health" },
  { pattern: /nwpixelsettlement\.com/i, sourceBrand: "Northwell Health" },
  { pattern: /instagram\./i, sourceBrand: "Instagram" },
  { pattern: /justplay\./i, sourceBrand: "JustPlay" },
  { pattern: /keurig\./i, sourceBrand: "Keurig" },
  { pattern: /linkedin\./i, sourceBrand: "LinkedIn" },
  { pattern: /microsoft\.|outlook\.|hotmail\.|live\./i, sourceBrand: "Microsoft" },
  { pattern: /netflix\./i, sourceBrand: "Netflix" },
  { pattern: /nissan\./i, sourceBrand: "Nissan" },
  { pattern: /paypal\./i, sourceBrand: "PayPal" },
  { pattern: /pmcsettlement\.com/i, sourceBrand: "PharMerica" },
  { pattern: /robinhood\./i, sourceBrand: "Robinhood" },
  { pattern: /spotify\./i, sourceBrand: "Spotify" },
  { pattern: /starbucks\./i, sourceBrand: "Starbucks" },
  { pattern: /suntrustoverdraftclassaction\.com/i, sourceBrand: "SunTrust / Truist" },
  { pattern: /target\./i, sourceBrand: "Target" },
  { pattern: /ticketmaster\./i, sourceBrand: "Ticketmaster" },
  { pattern: /tmobile\./i, sourceBrand: "T-Mobile" },
  { pattern: /uber\./i, sourceBrand: "Uber" },
  { pattern: /usaalatefeelitigation\.com/i, sourceBrand: "USAA" },
  { pattern: /verizon\./i, sourceBrand: "Verizon" },
  { pattern: /visa\./i, sourceBrand: "Visa" },
  { pattern: /walmart\./i, sourceBrand: "Walmart" },
  { pattern: /klarefeesettlement\.com/i, sourceBrand: "Westlake" },
  { pattern: /wellsfargo\./i, sourceBrand: "Wells Fargo" },
  { pattern: /yahoo\./i, sourceBrand: "Yahoo" },
];

function normalizeBrand(brand: string | null | undefined): string {
  return String(brand || "").replace(/\s+/g, " ").trim();
}

const REMOTE_LOGO_CACHE = new Map<string, ImageSourcePropType>();

export function getRemoteBrandLogoForClaimBrand(brand: string | null | undefined): ImageSourcePropType | undefined {
  const key = normalizeBrand(brand);
  if (!key) return undefined;
  return getRemoteBrandLogo(key);
}

export function getBundledBrandLogoForClaimBrand(brand: string | null | undefined): ImageSourcePropType | undefined {
  const key = normalizeBrand(brand);
  if (!key) return undefined;
  return getLocalBrandLogo(key);
}

function getRemoteBrandLogo(brand: string): ImageSourcePropType | undefined {
  const domain = getDomainForRemoteBrandLogo(brand);
  if (!domain) return undefined;
  const fromCache = REMOTE_LOGO_CACHE.get(domain);
  if (fromCache) return fromCache;
  const uri = hunterBrandLogoUri(domain);
  if (!uri) return undefined;
  // If this host has recently failed to load, skip remote to avoid empty tiles.
  // This is async, so we use a best-effort in-memory fallback: only skip when previously cached by REMOTE_LOGO_CACHE.
  // The component-level onError handling still provides immediate fallback.
  const src: ImageSourcePropType = { uri };
  REMOTE_LOGO_CACHE.set(domain, src);
  return src;
}

function getLocalBrandLogo(brand: string): ImageSourcePropType | undefined {
  if (CLAIM_BRAND_LOGOS[brand]) return CLAIM_BRAND_LOGOS[brand];
  for (const rule of LOCAL_ALIAS_RULES) {
    if (rule.pattern.test(brand)) {
      const bundled = CLAIM_BRAND_LOGOS[rule.sourceBrand as keyof typeof CLAIM_BRAND_LOGOS];
      if (bundled) return bundled;
      const via = getRemoteBrandLogo(rule.sourceBrand);
      if (via) return via;
    }
  }
  return undefined;
}

function getLocalDomainLogo(domain: string): ImageSourcePropType | undefined {
  for (const rule of LOCAL_DOMAIN_RULES) {
    if (rule.pattern.test(domain)) {
      const bundled = CLAIM_BRAND_LOGOS[rule.sourceBrand as keyof typeof CLAIM_BRAND_LOGOS];
      if (bundled) return bundled;
    }
  }
  return undefined;
}

export function getClaimBrandLogo(brand: string | null | undefined): ImageSourcePropType | undefined {
  const key = normalizeBrand(brand);
  if (!key) return undefined;
  // Prefer Hunter (remote) when we know the right host; fallback to bundled assets.
  return getRemoteBrandLogo(key) ?? getLocalBrandLogo(key);
}

/**
 * Watched claims: prefer an explicitly curated brand logo when we have one.
 */
export function getBrandLogoForWatchDisplay(
  brandDisplayName: string | null | undefined,
  breachDomain: string | null | undefined,
): ImageSourcePropType | undefined {
  const key = normalizeBrand(brandDisplayName);
  if (key) {
    const local = getLocalBrandLogo(key);
    if (local) return local;
    const byBrand = getRemoteBrandLogo(key);
    if (byBrand) return byBrand;
  }
  const domainKey = normalizeBrand(breachDomain).toLowerCase();
  if (domainKey) {
    const local = getLocalDomainLogo(domainKey);
    if (local) return local;
    const host = domainKey.replace(/^https?:\/\//i, "").split("/")[0]?.replace(/^www\./i, "") ?? "";
    if (host) {
      const cacheKey = host.toLowerCase();
      const fromCache = REMOTE_LOGO_CACHE.get(cacheKey);
      if (fromCache) return fromCache;
      const uri = hunterBrandLogoUri(host);
      if (!uri) return undefined;
      const src: ImageSourcePropType = { uri };
      REMOTE_LOGO_CACHE.set(cacheKey, src);
      return src;
    }
  }
  return undefined;
}
