'use client';

import React from 'react';
import { Calendar } from 'lucide-react';

export interface DateInputProps {
  value: string;
  onChange: (val: string) => void;
  id?: string;
  required?: boolean;
  disabled?: boolean;
  size?: 'sm' | 'md';
  showQuickChips?: boolean;
  className?: string;
  ariaLabel?: string;
}

function localIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Styled date picker field with optional one-tap Today / Yesterday chips. */
export function DateInput({
  value,
  onChange,
  id,
  required = false,
  disabled = false,
  size = 'md',
  showQuickChips = false,
  className = '',
  ariaLabel,
}: DateInputProps) {
  const wrapperHeight = size === 'sm' ? 'h-9' : 'h-11';
  const textClass = size === 'sm' ? 'text-base sm:text-xs' : 'text-base sm:text-sm';
  const todayStr = localIsoDate(0);
  const yesterdayStr = localIsoDate(-1);

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div
        className={`flex w-full items-center overflow-hidden rounded-xl border border-slate-200 bg-white pl-3 transition focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 ${wrapperHeight} ${
          disabled ? 'opacity-60' : ''
        }`}
      >
        <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          id={id}
          type="date"
          required={required}
          disabled={disabled}
          aria-label={ariaLabel}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`h-full w-full min-w-0 bg-transparent px-2.5 text-slate-900 outline-none dark:text-white ${textClass}`}
        />
      </div>

      {showQuickChips && (
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: 'Today', val: todayStr },
            { label: 'Yesterday', val: yesterdayStr },
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => onChange(chip.val)}
              className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium transition ${
                value === chip.val
                  ? 'border-sky-500 bg-sky-50 text-sky-700 dark:border-sky-600 dark:bg-sky-950/70 dark:text-sky-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
