'use client';

import React from 'react';
import * as Select from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  color?: string;
  icon?: React.ReactNode;
  badge?: string;
  disabled?: boolean;
}

export interface RadixSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  id?: string;
  size?: 'sm' | 'md';
  className?: string;
}

const EMPTY_SENTINEL = '__radix_empty__';

/** Customized Radix UI dropdown rendered in a portal so menus never clip inside modals. */
export function RadixSelect({
  value,
  onValueChange,
  options,
  placeholder = 'Select...',
  disabled = false,
  ariaLabel,
  id,
  size = 'md',
  className = '',
}: RadixSelectProps) {
  const internalValue = value === '' ? EMPTY_SENTINEL : value;
  const selectedOption = options.find((opt) => opt.value === value);

  const triggerSizeClass =
    size === 'sm'
      ? 'h-9 px-2.5 text-base sm:text-xs'
      : 'h-11 px-3 text-base sm:text-sm';

  return (
    <Select.Root
      value={internalValue}
      onValueChange={(next) => onValueChange(next === EMPTY_SENTINEL ? '' : next)}
      disabled={disabled}
    >
      <Select.Trigger
        id={id}
        aria-label={ariaLabel}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white text-left text-slate-900 outline-none transition hover:border-slate-300 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:border-slate-600 ${triggerSizeClass} ${className}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
          {selectedOption?.icon ?? (selectedOption?.color && (
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: selectedOption.color }}
            />
          ))}
          <span className="truncate">
            <Select.Value placeholder={placeholder} />
          </span>
        </span>
        <Select.Icon className="shrink-0 text-slate-400">
          <ChevronDown className="h-4 w-4" />
        </Select.Icon>
      </Select.Trigger>

      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={6}
          className="z-[70] max-h-64 min-w-[var(--radix-select-trigger-width)] max-w-[92vw] overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <Select.Viewport className="max-h-60 overflow-y-auto p-0.5">
            {options.map((opt) => {
              const itemVal = opt.value === '' ? EMPTY_SENTINEL : opt.value;
              return (
                <Select.Item
                  key={itemVal}
                  value={itemVal}
                  disabled={opt.disabled}
                  className="relative flex min-h-9 cursor-pointer select-none items-center justify-between gap-2 rounded-lg py-1.5 pr-8 pl-2.5 text-sm text-slate-800 outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-sky-50 data-[highlighted]:text-sky-900 dark:text-slate-100 dark:data-[highlighted]:bg-sky-950/70 dark:data-[highlighted]:text-sky-100"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {opt.icon ?? (opt.color && (
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: opt.color }}
                      />
                    ))}
                    <Select.ItemText>{opt.label}</Select.ItemText>
                    {opt.badge && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {opt.badge}
                      </span>
                    )}
                  </span>
                  <Select.ItemIndicator className="absolute right-2 flex items-center text-sky-600 dark:text-sky-400">
                    <Check className="h-4 w-4" />
                  </Select.ItemIndicator>
                </Select.Item>
              );
            })}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
