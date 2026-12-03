'use client';

import React, { useState } from 'react';
import {
  fromMinor,
  getCurrencyConfig,
  sanitizeCurrencyInput,
  toMinor,
} from '@/lib/finance/currency';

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

/** Decimal-safe amount input localized to its currency when not actively editing. */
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
  // Switch to raw numeric text only after an edit begins while focused, so focus/Tab/select-all
  // never reassigns input.value mid-selection and clobbers the user's selection.
  const [editing, setEditing] = useState(false);
  const cfg = getCurrencyConfig(currency);

  const wrapperHeight = size === 'sm' ? 'h-11 sm:h-9' : 'h-11';
  const textClass = size === 'sm' ? 'text-base sm:text-xs' : 'text-base sm:text-sm';
  const displayValue = editing
    ? value
    : formatWithCurrencyLocale(value, cfg.locale, cfg.fractionDigits);
  const defaultPlaceholder = cfg.fractionDigits > 0 ? `0.${'0'.repeat(cfg.fractionDigits)}` : '0';
  const effectivePlaceholder =
    placeholder && !/^0(?:[.,]0+)?$/.test(placeholder) ? placeholder : defaultPlaceholder;

  return (
    <div
      className={`flex w-full items-stretch overflow-hidden rounded-[14px] border-[1.5px] border-ny-field bg-ny-card transition focus-within:border-ny-guava ${wrapperHeight} ${
        disabled ? 'opacity-60' : ''
      } ${className}`}
    >
      <span className="flex shrink-0 select-none items-center border-r border-ny-line bg-ny-track px-2.5 text-xs font-bold text-ny-muted">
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
        onBlur={() => {
          setEditing(false);
          const normalized = normalizeCurrencyInput(value, cfg.fractionDigits);
          if (normalized !== value) onChange(normalized);
        }}
        onChange={(e) => {
          if (!editing) setEditing(true);
          onChange(
            sanitizeCurrencyInput(e.target.value, {
              allowNegative,
              fractionDigits: cfg.fractionDigits,
              locale: cfg.locale,
            })
          );
        }}
        className={`h-full w-full min-w-0 bg-transparent px-3 text-ny-text tabular-nums outline-none placeholder:text-ny-muted/70 ${textClass}`}
      />
    </div>
  );
}
