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
  const wrapperHeight = size === 'sm' ? 'h-11 sm:h-9' : 'h-11';
  const textClass = size === 'sm' ? 'text-base sm:text-xs' : 'text-base sm:text-sm';
  const todayStr = localIsoDate(0);
  const yesterdayStr = localIsoDate(-1);

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div
        className={`flex w-full items-center overflow-hidden rounded-[14px] border-[1.5px] border-ny-field bg-ny-card pl-3 transition focus-within:border-ny-guava ${wrapperHeight} ${
          disabled ? 'opacity-60' : ''
        }`}
      >
        <Calendar className="h-4 w-4 shrink-0 text-ny-muted" />
        <input
          id={id}
          type="date"
          required={required}
          disabled={disabled}
          aria-label={ariaLabel}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`h-full w-full min-w-0 bg-transparent px-2.5 text-ny-text outline-none ${textClass}`}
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
              className={`ny-press cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                value === chip.val
                  ? 'border-ny-ink bg-ny-ink text-ny-milk dark:border-ny-guava dark:bg-ny-guava dark:text-ny-ink'
                  : 'border-ny-line bg-ny-track text-ny-muted hover:text-ny-text'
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
