/**
 * Exact monetary helpers for EGP using integer piasters (1 EGP = 100 piasters).
 * All arithmetic in SakanShare MUST go through integer piasters to prevent
 * IEEE-754 floating-point drift (e.g., 0.1 + 0.2 !== 0.3).
 */

export const PIASTERS_PER_EGP = 100;

/**
 * Parse a numeric or string EGP amount strictly into integer piasters.
 * Throws if invalid or has more than 2 decimal places.
 */
export function parseEgpToPiasters(input: number | string): number {
  const raw = typeof input === 'number' ? input.toString() : input.trim().replace(/,/g, '');
  if (!raw) throw new Error('المبلغ مطلوب.');

  // Reject scientific notation or unexpected characters
  if (!/^-?\d+(\.\d{1,2})?$/.test(raw)) {
    throw new Error('أدخل مبلغاً صحيحاً بحد أقصى رقمين عشريين.');
  }

  const isNegative = raw.startsWith('-');
  const unsigned = isNegative ? raw.slice(1) : raw;
  const [poundsPart, piastersPart = ''] = unsigned.split('.');
  const pounds = Number.parseInt(poundsPart, 10);
  const piasters = Number.parseInt(piastersPart.padEnd(2, '0'), 10);

  const total = pounds * PIASTERS_PER_EGP + piasters;
  if (!Number.isSafeInteger(total)) {
    throw new Error('المبلغ كبير جداً.');
  }
  return isNegative ? -total : total;
}

/**
 * Safe conversion for DB NUMERIC(12, 2) values that may come back as string or number.
 */
export function toPiasters(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') {
    return Math.round(value * PIASTERS_PER_EGP);
  }
  return parseEgpToPiasters(value);
}

/** Convert integer piasters back to a number strictly for display/DB serialization. */
export function fromPiasters(piasters: number): number {
  return piasters / PIASTERS_PER_EGP;
}

/** Format integer piasters as an exact 2-decimal string (e.g., "200.00") for PostgreSQL. */
export function piastersToDecimalString(piasters: number): string {
  const sign = piasters < 0 ? '-' : '';
  const abs = Math.abs(Math.round(piasters));
  const pounds = Math.floor(abs / PIASTERS_PER_EGP);
  const rem = abs % PIASTERS_PER_EGP;
  return `${sign}${pounds}.${String(rem).padStart(2, '0')}`;
}

/**
 * Format EGP value for Arabic RTL display using crisp Latin digits (tabular-nums).
 * Example: formatEGP(60000) -> "600.00 ج.م"
 */
export function formatEGP(
  value: number | string,
  options?: { fromPiasters?: boolean; showSign?: boolean }
): string {
  const piasters = options?.fromPiasters ? Math.round(Number(value)) : toPiasters(value);
  const amount = Math.abs(piasters) / PIASTERS_PER_EGP;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);

  let prefix = '';
  if (piasters < 0) prefix = '-';
  else if (options?.showSign && piasters > 0) prefix = '+';

  return `${prefix}${formatted} ج.م`;
}

/** Format an ISO date string (YYYY-MM-DD or timestamp) in Arabic. */
export function formatDateAr(dateStr: string): string {
  const date = dateStr.length === 10 ? new Date(`${dateStr}T00:00:00`) : new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

/** Format today's local date as YYYY-MM-DD for <input type="date">. */
export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
