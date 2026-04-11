export type CountryCode = "US" | "CA";

export type GeoOption = {
  code: string;
  label: string;
  aliases?: string[];
};

const COUNTRY_OPTIONS: GeoOption[] = [
  { code: "US", label: "United States", aliases: ["USA", "U.S.", "U.S.A.", "America"] },
  { code: "CA", label: "Canada", aliases: ["CAN", "C.A."] },
];

const REGION_OPTIONS_BY_COUNTRY: Record<CountryCode, GeoOption[]> = {
  US: [
    { code: "AL", label: "Alabama" },
    { code: "AK", label: "Alaska" },
    { code: "AZ", label: "Arizona" },
    { code: "AR", label: "Arkansas" },
    { code: "CA", label: "California" },
    { code: "CO", label: "Colorado" },
    { code: "CT", label: "Connecticut" },
    { code: "DE", label: "Delaware" },
    { code: "DC", label: "District of Columbia" },
    { code: "FL", label: "Florida" },
    { code: "GA", label: "Georgia" },
    { code: "HI", label: "Hawaii" },
    { code: "ID", label: "Idaho" },
    { code: "IL", label: "Illinois" },
    { code: "IN", label: "Indiana" },
    { code: "IA", label: "Iowa" },
    { code: "KS", label: "Kansas" },
    { code: "KY", label: "Kentucky" },
    { code: "LA", label: "Louisiana" },
    { code: "ME", label: "Maine" },
    { code: "MD", label: "Maryland" },
    { code: "MA", label: "Massachusetts" },
    { code: "MI", label: "Michigan" },
    { code: "MN", label: "Minnesota" },
    { code: "MS", label: "Mississippi" },
    { code: "MO", label: "Missouri" },
    { code: "MT", label: "Montana" },
    { code: "NE", label: "Nebraska" },
    { code: "NV", label: "Nevada" },
    { code: "NH", label: "New Hampshire" },
    { code: "NJ", label: "New Jersey" },
    { code: "NM", label: "New Mexico" },
    { code: "NY", label: "New York" },
    { code: "NC", label: "North Carolina" },
    { code: "ND", label: "North Dakota" },
    { code: "OH", label: "Ohio" },
    { code: "OK", label: "Oklahoma" },
    { code: "OR", label: "Oregon" },
    { code: "PA", label: "Pennsylvania" },
    { code: "RI", label: "Rhode Island" },
    { code: "SC", label: "South Carolina" },
    { code: "SD", label: "South Dakota" },
    { code: "TN", label: "Tennessee" },
    { code: "TX", label: "Texas" },
    { code: "UT", label: "Utah" },
    { code: "VT", label: "Vermont" },
    { code: "VA", label: "Virginia" },
    { code: "WA", label: "Washington" },
    { code: "WV", label: "West Virginia" },
    { code: "WI", label: "Wisconsin" },
    { code: "WY", label: "Wyoming" },
  ],
  CA: [
    { code: "AB", label: "Alberta" },
    { code: "BC", label: "British Columbia" },
    { code: "MB", label: "Manitoba" },
    { code: "NB", label: "New Brunswick" },
    { code: "NL", label: "Newfoundland and Labrador", aliases: ["Newfoundland"] },
    { code: "NS", label: "Nova Scotia" },
    { code: "NT", label: "Northwest Territories" },
    { code: "NU", label: "Nunavut" },
    { code: "ON", label: "Ontario" },
    { code: "PE", label: "Prince Edward Island" },
    { code: "QC", label: "Quebec", aliases: ["Quebec", "Quebec Province"] },
    { code: "SK", label: "Saskatchewan" },
    { code: "YT", label: "Yukon" },
  ],
};

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function uniqueOptions(options: GeoOption[]): GeoOption[] {
  const seen = new Set<string>();
  const out: GeoOption[] = [];
  for (const option of options) {
    const key = option.code.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...option, code: key });
  }
  return out;
}

export function getCountryOptions(): GeoOption[] {
  // Launch is US-only for now.
  return uniqueOptions(COUNTRY_OPTIONS.filter((country) => country.code === "US"));
}

export function getCountryLabel(countryCode: string): string {
  const code = countryCode.trim().toUpperCase();
  const match = COUNTRY_OPTIONS.find((item) => item.code === code);
  return match?.label ?? code;
}

export function resolveCountryCode(input: string): string {
  const raw = input.trim();
  if (!raw) return "";
  const normalized = normalizeToken(raw);
  for (const country of COUNTRY_OPTIONS) {
    if (normalizeToken(country.code) === normalized) return country.code;
    if (normalizeToken(country.label) === normalized) return country.code;
    if (country.aliases?.some((alias) => normalizeToken(alias) === normalized)) return country.code;
  }
  return "";
}

export function getRegionOptions(countryCode: string): GeoOption[] {
  const code = resolveCountryCode(countryCode) as CountryCode;
  if (!code || !REGION_OPTIONS_BY_COUNTRY[code]) return [];
  return uniqueOptions(REGION_OPTIONS_BY_COUNTRY[code]);
}

export function getRegionLabel(countryCode: string, regionCode: string): string {
  const code = regionCode.trim().toUpperCase();
  const options = getRegionOptions(countryCode);
  const match = options.find((item) => item.code === code);
  return match?.label ?? code;
}

export function resolveRegionCode(countryCode: string, input: string): string {
  const raw = input.trim();
  if (!raw) return "";

  const options = getRegionOptions(countryCode);
  if (!options.length) return "";

  const normalized = normalizeToken(raw);
  for (const region of options) {
    if (normalizeToken(region.code) === normalized) return region.code;
    if (normalizeToken(region.label) === normalized) return region.code;
    if (region.aliases?.some((alias) => normalizeToken(alias) === normalized)) return region.code;
    if (normalizeToken(`state of ${region.label}`) === normalized) return region.code;
    if (normalizeToken(`province of ${region.label}`) === normalized) return region.code;
  }

  // Handle combined labels: "AB - Alberta", "Alberta (AB)".
  for (const region of options) {
    const parts = [
      region.code,
      region.label,
      ...((region.aliases || []) as string[]),
    ];
    for (const part of parts) {
      const token = normalizeToken(part);
      if (token.length < 2) continue;
      if (normalized.includes(token)) return region.code;
    }
  }

  return "";
}

export function normalizePostalForCountry(countryCode: string, postal: string): string {
  const code = resolveCountryCode(countryCode);
  const raw = postal.trim().toUpperCase();
  if (!raw) return "";

  if (code === "CA") {
    return raw.replace(/[^A-Z0-9]+/g, "").slice(0, 6);
  }

  if (code === "US") {
    const digits = raw.replace(/\D+/g, "");
    return digits.slice(0, 9);
  }

  return raw.replace(/\s+/g, "");
}

export function formatPostalForCountry(countryCode: string, postal: string): string {
  const normalized = normalizePostalForCountry(countryCode, postal);
  const code = resolveCountryCode(countryCode);

  if (code === "CA" && /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(normalized)) {
    return `${normalized.slice(0, 3)} ${normalized.slice(3)}`;
  }
  if (code === "US" && /^\d{9}$/.test(normalized)) {
    return `${normalized.slice(0, 5)}-${normalized.slice(5)}`;
  }
  return normalized;
}

export function isValidPostalForCountry(countryCode: string, postal: string): boolean {
  const normalized = normalizePostalForCountry(countryCode, postal);
  const code = resolveCountryCode(countryCode);

  if (!normalized) return false;
  if (code === "CA") return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(normalized);
  if (code === "US") return /^\d{5}(\d{4})?$/.test(normalized);
  return normalized.length >= 3;
}

export function normalizeGeography(countryInput: string, regionInput: string, postalInput: string): {
  countryCode: string;
  regionCode: string;
  postalRaw: string;
} {
  const countryCode = resolveCountryCode(countryInput) || "US";
  const regionCode = resolveRegionCode(countryCode, regionInput);
  const postalRaw = normalizePostalForCountry(countryCode, postalInput);
  return { countryCode, regionCode, postalRaw };
}
