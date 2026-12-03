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
    size === 'sm'
      ? 'h-11 px-3 text-base sm:h-9 sm:px-2.5 sm:text-xs'
      : 'h-11 px-3 text-base sm:text-sm';

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-[14px] border-[1.5px] border-ny-field bg-ny-card text-left text-ny-text outline-none transition hover:border-ny-lilac focus:border-ny-guava disabled:cursor-not-allowed disabled:opacity-60 ${sizeClass} ${className}`}
        >
          <span className={`flex min-w-0 items-center gap-2 truncate ${!hasDay ? 'text-ny-muted' : ''}`}>
            <CalendarDays className="h-4 w-4 shrink-0 text-ny-muted" />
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
          collisionPadding={12}
          className="z-[70] w-64 rounded-[22px] border border-ny-line bg-ny-card p-3 shadow-(--ny-shadow-lift)"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-ny-text">
              Select day of month
            </span>
            {allowClear && hasDay && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold text-ny-muted hover:bg-ny-track hover:text-ny-text"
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
                  className={`flex h-8 cursor-pointer items-center justify-center rounded-full text-xs font-bold transition ${
                    selected
                      ? 'bg-ny-guava text-ny-ink'
                      : 'text-ny-text hover:bg-ny-track'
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
