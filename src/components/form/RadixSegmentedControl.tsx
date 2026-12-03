'use client';

import React from 'react';
import * as RadioGroup from '@radix-ui/react-radio-group';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface RadixSegmentedControlProps<T extends string> {
  value: T;
  onValueChange: (val: T) => void;
  options: ReadonlyArray<SegmentedOption<T>>;
  layoutId?: string;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

/** Accessible segmented pill picker combining Radix RadioGroup with native CSS transitions. */
export function RadixSegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  size = 'md',
  fullWidth = false,
  disabled = false,
  ariaLabel,
  className = '',
}: RadixSegmentedControlProps<T>) {
  const rootSizeClass = size === 'sm' ? 'min-h-11 p-0.5 sm:min-h-10' : 'min-h-11 p-1';
  const itemSizeClass =
    size === 'sm' ? 'min-h-10 px-3 py-1 text-xs sm:min-h-9' : 'min-h-10 px-3.5 py-1.5 text-sm';

  return (
    <RadioGroup.Root
      aria-label={ariaLabel}
      value={value}
      disabled={disabled}
      onValueChange={(next) => onValueChange(next as T)}
      className={`flex flex-wrap gap-1 rounded-[22px] border border-ny-line bg-ny-track sm:rounded-full ${rootSizeClass} ${
        fullWidth ? 'w-full' : 'inline-flex'
      } ${className}`}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <RadioGroup.Item
            key={opt.value}
            value={opt.value}
            disabled={opt.disabled}
            className={`relative flex cursor-pointer items-center justify-center rounded-full font-bold transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${
              fullWidth ? 'flex-1' : ''
            } ${itemSizeClass} ${
              active
                ? 'bg-ny-ink text-ny-milk shadow-xs dark:bg-ny-guava dark:text-ny-ink dark:focus-visible:outline-ny-milk'
                : 'text-ny-muted hover:text-ny-text'
            }`}
          >
            <span className="relative z-10 whitespace-nowrap">{opt.label}</span>
          </RadioGroup.Item>
        );
      })}
    </RadioGroup.Root>
  );
}
