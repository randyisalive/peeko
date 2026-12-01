export interface CurrencyConfig {
  code: string;
  name: string;
  symbol: string;
  locale: string;
  fractionDigits: number;
}

export const CURRENCIES: Record<string, CurrencyConfig> = {
  USD: { code: 'USD', name: 'US Dollar', symbol: '$', locale: 'en-US', fractionDigits: 2 },
  IDR: { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', locale: 'id-ID', fractionDigits: 0 },
  EUR: { code: 'EUR', name: 'Euro', symbol: '€', locale: 'de-DE', fractionDigits: 2 },
  GBP: { code: 'GBP', name: 'British Pound', symbol: '£', locale: 'en-GB', fractionDigits: 2 },
  JPY: { code: 'JPY', name: 'Japanese Yen', symbol: '¥', locale: 'ja-JP', fractionDigits: 0 },
  SGD: { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', locale: 'en-SG', fractionDigits: 2 },
  AUD: { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', locale: 'en-AU', fractionDigits: 2 },
  CAD: { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', locale: 'en-CA', fractionDigits: 2 },
};

export function getCurrencyConfig(code?: string): CurrencyConfig {
  if (!code) return CURRENCIES.USD;
  return CURRENCIES[code.toUpperCase()] ?? CURRENCIES.USD;
}

/**
 * Convert a decimal amount (in major units, e.g. 19.99 or "19.99") to integer minor units (cents = 1999).
 * Uses string parsing to avoid IEEE-754 floating-point drift (e.g. 19.99 * 100 === 1998.9999999999998).
 */
export function toMinor(input: number | string): number {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return 0;
    return toMinor(input.toFixed(4));
  }
  const trimmed = input.trim().replace(/,/g, '').replace(/[^0-9.-]/g, '');
  if (!trimmed || trimmed === '-' || trimmed === '.') return 0;

  const isNegative = trimmed.startsWith('-');
  const unsigned = isNegative ? trimmed.slice(1) : trimmed;
  const [wholePart = '0', fracPart = ''] = unsigned.split('.');

  const wholeNum = parseInt(wholePart || '0', 10);
  if (!Number.isFinite(wholeNum)) return 0;

  const paddedFrac = (fracPart + '000').slice(0, 3);
  const twoDigits = parseInt(paddedFrac.slice(0, 2), 10);
  const thirdDigit = parseInt(paddedFrac.slice(2, 3), 10);
  const roundedFrac = thirdDigit >= 5 ? twoDigits + 1 : twoDigits;

  const totalMinor = wholeNum * 100 + roundedFrac;
  return isNegative ? -totalMinor : totalMinor;
}

/**
 * Convert integer minor units (e.g. 1999) to major units (19.99).
 */
export function fromMinor(minor: number): number {
  if (!Number.isFinite(minor)) return 0;
  return Math.round(minor) / 100;
}

/**
 * Format integer minor units into a localized currency string.
 */
export function formatMoney(
  minor: number,
  currencyCode = 'USD',
  opts?: { compact?: boolean; signed?: boolean }
): string {
  const cfg = getCurrencyConfig(currencyCode);
  const safeMinor = Number.isFinite(minor) ? Math.round(minor) : 0;
  const majorValue = safeMinor / 100;

  const displayValue =
    cfg.fractionDigits === 0 ? Math.round(majorValue) : majorValue;

  const absFormatted = new Intl.NumberFormat(cfg.locale, {
    style: 'currency',
    currency: cfg.code,
    minimumFractionDigits: opts?.compact ? 0 : cfg.fractionDigits,
    maximumFractionDigits: opts?.compact ? (cfg.fractionDigits === 0 ? 0 : 1) : cfg.fractionDigits,
    notation: opts?.compact ? 'compact' : 'standard',
  }).format(Math.abs(displayValue));

  if (safeMinor < 0) {
    return `-${absFormatted}`;
  }
  if (opts?.signed && safeMinor > 0) {
    return `+${absFormatted}`;
  }
  return absFormatted;
}

/**
 * Convert an integer minor-unit amount from `fromCurrency` into `toCurrency`
 * using `fxRates` where each entry maps currencyCode -> rateToUsdBase (1 unit of currency = rate units of anchor).
 */
export function convertMinorCurrency(
  amountMinor: number,
  fromCurrency: string | null | undefined,
  toCurrency: string | null | undefined,
  fxRates?: Map<string, number> | Record<string, number>
): number {
  const target = (toCurrency || 'USD').trim().toUpperCase() || 'USD';
  const from = (fromCurrency || target).trim().toUpperCase() || target;
  if (from === target || !fxRates) return Math.round(amountMinor);

  const getRate = (code: string): number | undefined =>
    fxRates instanceof Map ? fxRates.get(code) : fxRates[code];

  const fromRate = getRate(from);
  const toRate = getRate(target);
  if (!fromRate || !toRate || fromRate <= 0 || toRate <= 0) {
    return Math.round(amountMinor);
  }

  return Math.round(amountMinor * (fromRate / toRate));
}

/**
 * Convert an integer minor-unit amount from `fromCurrency` into `baseCurrency`
 * using `fxRates` where each entry maps currencyCode -> rateToUsdBase (1 unit of currency = rate units of anchor).
 */
export function convertToBaseMinor(
  amountMinor: number,
  fromCurrency: string | null | undefined,
  baseCurrency: string,
  fxRates?: Map<string, number> | Record<string, number>
): number {
  return convertMinorCurrency(amountMinor, fromCurrency, baseCurrency, fxRates);
}

/**
 * Resolves the effective currency code for a transaction form or row:
 * selected account currency -> explicit entry currency -> workspace default currency.
 */
export function resolveTransactionCurrency(params: {
  accountCurrency?: string | null;
  entryCurrency?: string | null;
  workspaceCurrency?: string | null;
}): string {
  const acc = params.accountCurrency?.trim().toUpperCase();
  if (acc) return acc;
  const entry = params.entryCurrency?.trim().toUpperCase();
  if (entry) return entry;
  const ws = params.workspaceCurrency?.trim().toUpperCase();
  return ws || 'USD';
}

/**
 * Converts a transfer's source minor-unit amount into the destination account's currency
 * and reports whether an FX rate was applied or missing.
 */
export function calculateTransferCreditMinor(params: {
  amountMinor: number;
  fromCurrency?: string | null;
  toCurrency?: string | null;
  fxRates?: Map<string, number> | Record<string, number>;
}): { convertedMinor: number; usedFxRate: boolean; rateMissing: boolean } {
  const from = (params.fromCurrency || 'USD').trim().toUpperCase() || 'USD';
  const to = (params.toCurrency || 'USD').trim().toUpperCase() || 'USD';
  const rounded = Math.round(params.amountMinor);

  if (from === to) {
    return { convertedMinor: rounded, usedFxRate: false, rateMissing: false };
  }

  const getRate = (code: string): number | undefined =>
    params.fxRates instanceof Map ? params.fxRates.get(code) : params.fxRates?.[code];

  const fromRate = getRate(from);
  const toRate = getRate(to);
  if (!fromRate || !toRate || fromRate <= 0 || toRate <= 0) {
    return { convertedMinor: rounded, usedFxRate: false, rateMissing: true };
  }

  return {
    convertedMinor: Math.round(params.amountMinor * (fromRate / toRate)),
    usedFxRate: true,
    rateMissing: false,
  };
}
