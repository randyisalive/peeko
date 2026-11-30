'use client';

import React, { useState } from 'react';
import { fromMinor, getCurrencyConfig, toMinor } from '@/lib/finance/currency';

export interface CurrencyInputProps {
  value: string;
  onChange: (raw: string) => void;
  currency?: string;
  id?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  allowNegative?: boolean;
  size?: 'sm' | 'md';
  className?: string;
  ariaLabel?: string;
}

function sanitizeDecimalInput(raw: string, allowNegative: boolean): string {
  const cleaned = raw.replace(/,/g, '').replace(allowNegative ? /[^0-9.-]/g : /[^0-9.]/g, '');
  let sign = '';
  let rest = cleaned;
  if (allowNegative && rest.startsWith('-')) {
    sign = '-';
    rest = rest.slice(1).replace(/-/g, '');
  } else {
    rest = rest.replace(/-/g, '');
  }
  const firstDot = rest.indexOf('.');
  if (firstDot >= 0) {
    rest = rest.slice(0, firstDot + 1) + rest.slice(firstDot + 1).replace(/\./g, '');
  }
  return sign + rest;
}

function formatWithCurrencyLocale(raw: string, locale: string, fractionDigits: number): string {
  if (!raw || raw === '-' || raw === '.') return raw;
  const amount = Number(raw);
  if (!Number.isFinite(amount)) return raw;
  const displayAmount = fractionDigits === 0 ? Math.round(amount) : amount;
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(displayAmount);
}

function normalizeCurrencyInput(raw: string, fractionDigits: number): string {
  if (!raw || raw === '-' || raw === '.') return raw;
  const minor = toMinor(raw);
  if (fractionDigits === 0) return String(Math.round(minor / 100));
  return fromMinor(minor).toFixed(fractionDigits);
}

/** Decimal-safe amount input localized to its currency on blur. */
export function CurrencyInput({
  value,
  onChange,
  currency = 'USD',
  id,
  placeholder,
  required = false,
  disabled = false,
  allowNegative = false,
  size = 'md',
  className = '',
  ariaLabel,
}: CurrencyInputProps) {
  const [focused, setFocused] = useState(false);
  const cfg = getCurrencyConfig(currency);

  const wrapperHeight = size === 'sm' ? 'h-9' : 'h-11';
  const textClass = size === 'sm' ? 'text-base sm:text-xs' : 'text-base sm:text-sm';
  const displayValue = focused
    ? value
    : formatWithCurrencyLocale(value, cfg.locale, cfg.fractionDigits);
  const defaultPlaceholder = cfg.fractionDigits > 0 ? `0.${'0'.repeat(cfg.fractionDigits)}` : '0';
  const effectivePlaceholder =
    placeholder && !/^0(?:[.,]0+)?$/.test(placeholder) ? placeholder : defaultPlaceholder;

  return (
    <div
      className={`flex w-full items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white transition focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 ${wrapperHeight} ${
        disabled ? 'opacity-60' : ''
      } ${className}`}
    >
      <span className="flex shrink-0 select-none items-center border-r border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400">
        {cfg.symbol}
      </span>
      <input
        id={id}
        type="text"
        inputMode={allowNegative ? 'text' : cfg.fractionDigits === 0 ? 'numeric' : 'decimal'}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        placeholder={effectivePlaceholder}
        value={displayValue}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          const normalized = normalizeCurrencyInput(value, cfg.fractionDigits);
          if (normalized !== value) onChange(normalized);
        }}
        onChange={(e) => onChange(sanitizeDecimalInput(e.target.value, allowNegative))}
        className={`h-full w-full min-w-0 bg-transparent px-3 text-slate-900 tabular-nums outline-none placeholder:text-slate-400 dark:text-white ${textClass}`}
      />
    </div>
  );
}
