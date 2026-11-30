'use client';

import React, { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { CalendarDays, X } from 'lucide-react';

export interface DayOfMonthPickerProps {
  compact?: boolean;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  id?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
  ariaLabel?: string;
}

function formatOrdinal(day: number): string {
  if (!Number.isFinite(day) || day < 1 || day > 31) return '';
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

/** Popover 1–31 day grid built on Radix UI Popover for due dates and billing days. */
export function DayOfMonthPicker({
  value,
  onChange,
  placeholder = 'Pick day',
  allowClear = false,
  id,
  disabled = false,
  size = 'md',
  className = '',
  ariaLabel,
  compact = false,
}: DayOfMonthPickerProps) {
  const [open, setOpen] = useState(false);
  const numericDay = parseInt(value, 10);
  const hasDay = Number.isFinite(numericDay) && numericDay >= 1 && numericDay <= 31;

  const sizeClass =
    size === 'sm' ? 'h-9 px-2.5 text-base sm:text-xs' : 'h-11 px-3 text-base sm:text-sm';

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          className={`flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white text-left text-slate-900 outline-none transition hover:border-slate-300 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:border-slate-600 ${sizeClass} ${className}`}
        >
          <span className={`flex min-w-0 items-center gap-2 truncate ${!hasDay ? 'text-slate-400' : ''}`}>
            <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="truncate">
              {hasDay ? `${formatOrdinal(numericDay)}${compact ? '' : ' of month'}` : placeholder}
            </span>
          </span>
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          align="start"
          className="z-[70] w-64 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Select day of month
            </span>
            {allowClear && hasDay && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-3 w-3" />
                Clear
              </button>
            )}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
              const selected = numericDay === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => {
                    onChange(String(day));
                    setOpen(false);
                  }}
                  className={`flex h-8 items-center justify-center rounded-lg text-xs font-semibold transition ${
                    selected
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
