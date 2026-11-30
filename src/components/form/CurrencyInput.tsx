'use client';

import React, { useState } from 'react';
import { getCurrencyConfig } from '@/lib/finance/currency';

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

function formatWithCommas(raw: string): string {
  if (!raw || raw === '-' || raw === '.') return raw;
  const neg = raw.startsWith('-');
  const unsigned = neg ? raw.slice(1) : raw;
  const [wholePart = '', fracPart] = unsigned.split('.');
  const formattedWhole = wholePart
    ? Number(wholePart).toLocaleString('en-US')
    : '0';
  const result = fracPart !== undefined ? `${formattedWhole}.${fracPart}` : formattedWhole;
  return neg ? `-${result}` : result;
}

/** Decimal-safe currency input with currency symbol badge and clean comma formatting on blur. */
export function CurrencyInput({
  value,
  onChange,
  currency = 'USD',
  id,
  placeholder = '0.00',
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
  const displayValue = focused ? value : formatWithCommas(value);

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
        inputMode={allowNegative ? 'text' : 'decimal'}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={displayValue}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(sanitizeDecimalInput(e.target.value, allowNegative))}
        className={`h-full w-full min-w-0 bg-transparent px-3 text-slate-900 tabular-nums outline-none placeholder:text-slate-400 dark:text-white ${textClass}`}
      />
    </div>
  );
}
