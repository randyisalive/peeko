'use client';

import React from 'react';

export interface PercentInputProps {
  value: string;
  onChange: (raw: string) => void;
  id?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
  ariaLabel?: string;
}

/** Decimal-safe percentage input with trailing % adornment and tabular numerals. */
export function PercentInput({
  value,
  onChange,
  id,
  placeholder = '0',
  required = false,
  disabled = false,
  size = 'md',
  className = '',
  ariaLabel,
}: PercentInputProps) {
  const wrapperHeight = size === 'sm' ? 'h-9' : 'h-11';
  const textClass = size === 'sm' ? 'text-base sm:text-xs' : 'text-base sm:text-sm';

  function handleChange(raw: string) {
    let cleaned = raw.replace(/[^0-9.]/g, '');
    const firstDot = cleaned.indexOf('.');
    if (firstDot >= 0) {
      cleaned = cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
    }
    onChange(cleaned);
  }

  return (
    <div
      className={`flex w-full items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white transition focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 ${wrapperHeight} ${
        disabled ? 'opacity-60' : ''
      } ${className}`}
    >
      <input
        id={id}
        type="text"
        inputMode="decimal"
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        className={`h-full w-full min-w-0 bg-transparent px-3 text-slate-900 tabular-nums outline-none placeholder:text-slate-400 dark:text-white ${textClass}`}
      />
      <span className="flex shrink-0 select-none items-center border-l border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400">
        %
      </span>
    </div>
  );
}
