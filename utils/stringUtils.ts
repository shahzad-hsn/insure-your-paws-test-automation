import type { CurrencySymbol } from '@config/brands';

/**
 * Escapes all RegExp metacharacters in a literal string so dynamic values
 * (pet names, breeds, formatted amounts, addresses) can be safely embedded
 * inside `new RegExp(...)` without throwing or matching unintended text.
 */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Builds a case-insensitive RegExp that matches a literal string safely.
 */
export function literalRegex(value: string, flags = 'i'): RegExp {
  return new RegExp(escapeRegex(value), flags);
}

/**
 * Extracts the first formatted currency price from UI text (e.g. `£34.98`, `€1,234.56`)
 * and strips any internal whitespace between the symbol and digits.
 */
export function extractPrice(text: string, currencySymbol?: CurrencySymbol): string | undefined {
  const pattern = currencySymbol
    ? new RegExp(`${escapeRegex(currencySymbol)}\\s?[\\d,]+\\.\\d{2}`)
    : /[£€]\s?[\d,]+\.\d{2}/;
  const match = text.match(pattern);
  return match ? match[0].replace(/\s+/g, '') : undefined;
}

/**
 * Parses a formatted currency string (e.g. `£1,116.36` or `€17.57`) into a finite number.
 * Throws immediately if the value cannot be parsed so numeric price assertions never
 * silently compare `NaN`.
 */
export function parsePriceAmount(priceText: string): number {
  const normalized = priceText.replace(/[^0-9.]/g, '');
  const value = Number.parseFloat(normalized);
  if (!normalized || Number.isNaN(value)) {
    throw new Error(`Unable to parse currency price from "${priceText}".`);
  }
  return value;
}

/**
 * Extracts Cover-More Blue policy reference numbers from a confirmation container's text.
 * Matches slash-delimited policy codes (e.g. `IYPU0001JS/2026555/1`, `BIPETI2025JM/2026271/1`)
 * while avoiding false matches on footer IDs or form codes like `SI-2000`.
 */
export function extractPolicyNumbers(text: string): string[] {
  const matches = text.match(/\b[A-Z]{3,}[0-9A-Z]+(?:\/[0-9A-Z]+)+\b/g) ?? [];
  return Array.from(new Set(matches));
}
