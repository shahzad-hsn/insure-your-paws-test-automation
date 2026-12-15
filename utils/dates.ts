import type { DateParts } from '@typings/testData';

/**
 * Returns a zero-padded `{ day, month, year }` object `yearsAgo` years before today.
 * Used to generate relative pet DOBs via `ageYears` so test pets never age past insurer limits.
 */
export function getPastDate(yearsAgo: number): DateParts {
  const date = new Date();
  date.setFullYear(date.getFullYear() - yearsAgo);
  return {
    day: String(date.getDate()).padStart(2, '0'),
    month: String(date.getMonth() + 1).padStart(2, '0'),
    year: String(date.getFullYear()),
  };
}

/** Returns a `DD/MM/YYYY` date string `daysAhead` days in the future. */
export function getFutureDateFormatted(daysAhead: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  return formatSlashDate({
    day: String(date.getDate()),
    month: String(date.getMonth() + 1),
    year: String(date.getFullYear()),
  });
}

/** Formats `{ day, month, year }` parts as zero-padded `DD/MM/YYYY`. */
export function formatSlashDate(parts: DateParts): string {
  return `${parts.day.padStart(2, '0')}/${parts.month.padStart(2, '0')}/${parts.year}`;
}

/** Generates a future `MM/YY` card expiry string so test cards never expire over time. */
export function getFutureCardExpiry(monthsAhead = 6): string {
  const date = new Date();
  date.setMonth(date.getMonth() + monthsAhead);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yy = String(date.getFullYear()).slice(-2);
  return `${mm}/${yy}`;
}
