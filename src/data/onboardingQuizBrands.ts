import type { ImageSourcePropType } from "react-native";
import type { ClaimCard } from "../types";

export type OnboardingBrandKey =
  | "amazon"
  | "target"
  | "doordash"
  | "dollar_general"
  | "michael_kors"
  | "panda_express"
  | "capital_one"
  | "wells_fargo"
  | "visa_mastercard_discover"
  | "robinhood"
  | "kaiser_permanente"
  | "balance_of_nature"
  | "toyota"
  | "ford"
  | "hyundai_kia"
  | "nissan"
  | "google_play"
  | "facebook"
  | "tinder"
  | "siriusxm"
  | "new_york_times"
  | "los_angeles_times"
  | "justplay";

export type OnboardingBrandQuizOption = {
  key: OnboardingBrandKey;
  label: string;
};

export type OnboardingBrandQuizSection = {
  key: string;
  prompt: string;
  options: readonly OnboardingBrandQuizOption[];
};

export const ONBOARDING_BRAND_QUIZ_SECTIONS: readonly OnboardingBrandQuizSection[] = [
  {
    key: "shopping",
    prompt: "Which shopping brands have you used in the last 5 years?",
    options: [
      { key: "amazon", label: "Amazon" },
      { key: "target", label: "Target" },
      { key: "doordash", label: "DoorDash" },
      { key: "dollar_general", label: "Dollar General" },
      { key: "michael_kors", label: "Michael Kors" },
      { key: "panda_express", label: "Panda Express" },
    ],
  },
  {
    key: "finance_services",
    prompt: "Which financial or service brands apply to you?",
    options: [
      { key: "capital_one", label: "Capital One" },
      { key: "wells_fargo", label: "Wells Fargo" },
      { key: "visa_mastercard_discover", label: "Visa/Mastercard/Discover" },
      { key: "robinhood", label: "Robinhood" },
      { key: "kaiser_permanente", label: "Kaiser Permanente" },
      { key: "balance_of_nature", label: "Balance of Nature" },
    ],
  },
  {
    key: "auto",
    prompt: "Which of these vehicle brands have you owned or leased?",
    options: [
      { key: "toyota", label: "Toyota" },
      { key: "ford", label: "Ford" },
      { key: "hyundai_kia", label: "Hyundai / Kia" },
      { key: "nissan", label: "Nissan" },
    ],
  },
  {
    key: "apps_media",
    prompt: "Which apps/media brands have you used recently?",
    options: [
      { key: "google_play", label: "Google Play" },
      { key: "facebook", label: "Facebook" },
      { key: "tinder", label: "Tinder" },
      { key: "siriusxm", label: "SiriusXM" },
      { key: "new_york_times", label: "New York Times" },
      { key: "los_angeles_times", label: "Los Angeles Times" },
      { key: "justplay", label: "JustPlay" },
    ],
  },
];

export const ONBOARDING_BRAND_LOGO_SOURCES: Record<OnboardingBrandKey, ImageSourcePropType> = {
  amazon: require("../../assets/brand-icons/amazon.png"),
  target: require("../../assets/brand-icons/target.png"),
  doordash: require("../../assets/brand-icons/doordash.png"),
  dollar_general: require("../../logos/dollar-general.png"),
  michael_kors: require("../../logos/michael-kors.jpg"),
  panda_express: require("../../logos/panda-express.png"),
  capital_one: require("../../assets/brand-icons/capital_one.png"),
  wells_fargo: require("../../assets/brand-icons/wells_fargo.png"),
  visa_mastercard_discover: require("../../assets/brand-icons/visa_mastercard_discover.png"),
  robinhood: require("../../logos/download (8).png"),
  kaiser_permanente: require("../../logos/download (9).png"),
  balance_of_nature: require("../../logos/balance-of-nature.png"),
  toyota: require("../../logos/download (5).png"),
  ford: require("../../logos/download (6).png"),
  hyundai_kia: require("../../logos/hyundai-kia.png"),
  nissan: require("../../assets/brand-icons/nissan.png"),
  google_play: require("../../assets/brand-icons/google.png"),
  facebook: require("../../assets/brand-icons/facebook.png"),
  tinder: require("../../logos/tinder.png"),
  siriusxm: require("../../assets/brand-icons/siriusxm.png"),
  new_york_times: require("../../logos/download (10).png"),
  los_angeles_times: require("../../logos/los-angeles-times.jpg"),
  justplay: require("../../assets/brand-icons/justplay.png"),
};

// Backward-compatible aliases for older quiz keys are kept so previous selections still map.
export const ONBOARDING_QUIZ_BRAND_ALIASES: Record<string, string[]> = {
  amazon: ["amazon"],
  target: ["target"],
  doordash: ["doordash", "door dash"],
  dollar_general: ["dollar general"],
  michael_kors: ["michael kors"],
  panda_express: ["panda express"],
  capital_one: ["capital one"],
  wells_fargo: ["wells fargo"],
  visa_mastercard_discover: ["visa", "mastercard", "master card", "discover", "amex", "american express"],
  robinhood: ["robinhood"],
  kaiser_permanente: ["kaiser", "kaiser permanente"],
  balance_of_nature: ["balance of nature"],
  toyota: ["toyota"],
  ford: ["ford"],
  hyundai_kia: ["hyundai", "kia", "hyundai kia"],
  nissan: ["nissan"],
  google_play: ["google play", "google"],
  facebook: ["facebook", "meta"],
  tinder: ["tinder"],
  siriusxm: ["siriusxm", "sirius xm"],
  new_york_times: ["new york times", "nyt"],
  los_angeles_times: ["los angeles times", "la times"],
  justplay: ["justplay", "just play"],

  // Legacy onboarding keys preserved for users with older saved quiz selections.
  walmart: ["walmart"],
  costco: ["costco"],
  starbucks: ["starbucks"],
  uber: ["uber"],
  kroger: ["kroger"],
  chase: ["chase", "jp morgan"],
  amex: ["amex", "american express"],
  citi: ["citi", "citibank"],
  boa: ["bank of america", "boa"],
  discover: ["discover"],
  paypal: ["paypal", "pay pal"],
  att: ["at&t", "att"],
  verizon: ["verizon"],
  tmobile: ["t-mobile", "tmobile"],
  comcast: ["comcast", "xfinity"],
  spectrum: ["spectrum", "charter"],
  cox: ["cox"],
  optimum: ["optimum", "altice"],
  centurylink: ["centurylink", "lumen"],
  instagram: ["instagram", "meta", "facebook"],
  google: ["google", "alphabet", "google play"],
  apple: ["apple"],
  ticketmaster: ["ticketmaster", "live nation"],
  netflix: ["netflix"],
  spotify: ["spotify"],
  sirius_xm: ["siriusxm", "sirius xm"],
};

function normalizeText(value: string): string {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function claimMatchesOnboardingBrand(claim: Pick<ClaimCard, "brand" | "title">, brandKey: string): boolean {
  const haystack = normalizeText(`${claim.brand} ${claim.title}`);
  const aliases = ONBOARDING_QUIZ_BRAND_ALIASES[String(brandKey || "").toLowerCase()] ?? [
    String(brandKey || "").replace(/_/g, " "),
  ];
  return aliases.some((alias) => {
    const needle = normalizeText(alias);
    return needle.length > 0 && haystack.includes(needle);
  });
}
