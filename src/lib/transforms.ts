import type { Transform } from "./adapters/types";

export function applyTransforms(value: string, transforms: Transform[]): string {
  let result = value;

  for (const transform of transforms) {
    if (transform === "trim") {
      result = result.trim();
    } else if (transform === "upper") {
      result = result.toUpperCase();
    } else if (transform === "lower") {
      result = result.toLowerCase();
    } else if (typeof transform === "object") {
      if (transform.type === "phone_national") {
        result = formatPhoneNational(result, transform.country);
      } else if (transform.type === "postal_normalize") {
        result = normalizePostal(result, transform.country);
      } else if (transform.type === "date_format") {
        result = formatDate(result, transform.pattern);
      }
    }
  }

  return result;
}

function formatPhoneNational(phone: string, country: string): string {
  const digits = phone.replace(/\D/g, "");
  if (country === "US" && digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return phone;
}

function normalizePostal(postal: string, country: string): string {
  if (country === "US") {
    return postal.replace(/\s+/g, "").toUpperCase();
  }
  if (country === "CA") {
    return postal.replace(/\s+/g, "").toUpperCase();
  }
  return postal.toUpperCase();
}

function formatDate(dateStr: string, pattern: string): string {
  try {
    const date = new Date(dateStr);
    if (pattern === "MM/DD/YYYY") {
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      const year = date.getFullYear();
      return `${month}/${day}/${year}`;
    }
  } catch {
    // invalid date
  }
  return dateStr;
}
