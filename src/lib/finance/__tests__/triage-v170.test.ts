import { describe, expect, it } from 'vitest';
import {
  resolveBaseCurrencyEffectMinor,
  sanitizeCurrencyInput,
  toMinor,
} from '../currency';
import { calculateLoanPaidOffPct } from '../loans';

describe('v1.7.0 triage fixes — currency input & base-currency loan/goal effects', () => {
  describe('sanitizeCurrencyInput', () => {
    it('strips dots and commas as thousands separators for zero-decimal currencies (IDR)', () => {
      const opts = { fractionDigits: 0, locale: 'id-ID' };
      expect(sanitizeCurrencyInput('1.000.000', opts)).toBe('1000000');
      expect(toMinor(sanitizeCurrencyInput('1.000.000', opts))).toBe(100_000_000);
      expect(sanitizeCurrencyInput('500.000', opts)).toBe('500000');
      expect(sanitizeCurrencyInput('Rp 2.500.000', opts)).toBe('2500000');
      expect(sanitizeCurrencyInput('1,250,000', opts)).toBe('1250000');
    });

    it('handles US decimal and thousands separators (USD)', () => {
      const opts = { fractionDigits: 2, locale: 'en-US' };
      expect(sanitizeCurrencyInput('1,234.56', opts)).toBe('1234.56');
      expect(toMinor(sanitizeCurrencyInput('1,234.56', opts))).toBe(123_456);
      expect(sanitizeCurrencyInput('12.3.4', opts)).toBe('12.34');
    });

    it('handles comma-decimal locales (EUR de-DE)', () => {
      const opts = { fractionDigits: 2, locale: 'de-DE' };
      expect(sanitizeCurrencyInput('1.234,56', opts)).toBe('1234.56');
      expect(sanitizeCurrencyInput('50,25', opts)).toBe('50.25');
      expect(toMinor(sanitizeCurrencyInput('50,25', opts))).toBe(5_025);
    });

    it('respects allowNegative option', () => {
      expect(
        sanitizeCurrencyInput('-500.000', { allowNegative: true, fractionDigits: 0, locale: 'id-ID' })
      ).toBe('-500000');
      expect(
        sanitizeCurrencyInput('-500.000', { allowNegative: false, fractionDigits: 0, locale: 'id-ID' })
      ).toBe('500000');
    });
  });

  describe('resolveBaseCurrencyEffectMinor', () => {
    const fxRates = {
      USD: 1,
      IDR: 0.000063,
    };

    it('returns exact amount unchanged when account currency matches base currency', () => {
      expect(
        resolveBaseCurrencyEffectMinor({
          amountMinor: 50_000_000,
          accountCurrency: 'IDR',
          baseCurrency: 'IDR',
          fxRates,
        })
      ).toBe(50_000_000);
      expect(
        resolveBaseCurrencyEffectMinor({
          amountMinor: 25_000,
          accountCurrency: 'USD',
          baseCurrency: 'USD',
          fxRates,
        })
      ).toBe(25_000);
    });

    it('inherits base currency when account currency is empty or null', () => {
      expect(
        resolveBaseCurrencyEffectMinor({
          amountMinor: 50_000_000,
          accountCurrency: '',
          baseCurrency: 'IDR',
          fxRates,
        })
      ).toBe(50_000_000);
      expect(
        resolveBaseCurrencyEffectMinor({
          amountMinor: 50_000_000,
          accountCurrency: null,
          baseCurrency: 'IDR',
          fxRates,
        })
      ).toBe(50_000_000);
    });

    it('converts USD account payments into IDR base-currency loan/goal minor units', () => {
      expect(
        resolveBaseCurrencyEffectMinor({
          amountMinor: 10_000,
          accountCurrency: 'USD',
          baseCurrency: 'IDR',
          fxRates,
        })
      ).toBe(158_730_159);
    });

    it('converts IDR account payments into USD base-currency loan/goal minor units', () => {
      expect(
        resolveBaseCurrencyEffectMinor({
          amountMinor: 100_000_000,
          accountCurrency: 'IDR',
          baseCurrency: 'USD',
          fxRates,
        })
      ).toBe(6_300);
    });

    it('safely falls back to rounded amountMinor when an FX rate is missing', () => {
      expect(
        resolveBaseCurrencyEffectMinor({
          amountMinor: 12_345,
          accountCurrency: 'JPY',
          baseCurrency: 'USD',
          fxRates,
        })
      ).toBe(12_345);
    });
  });

  describe('calculateLoanPaidOffPct', () => {
    it('computes standard percentage against originalPrincipal', () => {
      expect(
        calculateLoanPaidOffPct({
          originalPrincipal: 100_000_000,
          currentBalance: 50_000_000,
          linkedPaymentsTotal: 50_000_000,
        })
      ).toBe(50);
    });

    it('uses currentBalance + linkedPaymentsTotal when originalPrincipal was entered smaller than initial balance', () => {
      // User enters Starting Loan Amount Rp 500.000 and Amount Left to Pay Rp 1.000.000
      expect(
        calculateLoanPaidOffPct({
          originalPrincipal: 50_000_000,
          currentBalance: 100_000_000,
          linkedPaymentsTotal: 0,
        })
      ).toBe(0);

      // After paying 50% (Rp 500.000), balance is Rp 500.000 -> must show 50%, not 0%
      expect(
        calculateLoanPaidOffPct({
          originalPrincipal: 50_000_000,
          currentBalance: 50_000_000,
          linkedPaymentsTotal: 50_000_000,
        })
      ).toBe(50);

      // After paying remaining Rp 500.000 -> 100%
      expect(
        calculateLoanPaidOffPct({
          originalPrincipal: 50_000_000,
          currentBalance: 0,
          linkedPaymentsTotal: 100_000_000,
        })
      ).toBe(100);
    });

    it('computes accurate percentage for partially paid loans without linked transactions', () => {
      expect(
        calculateLoanPaidOffPct({
          originalPrincipal: 2_100_000,
          currentBalance: 1_420_000,
        })
      ).toBe(32.4);
    });
  });
});
