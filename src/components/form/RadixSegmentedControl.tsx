'use client';

import React from 'react';
import * as RadioGroup from '@radix-ui/react-radio-group';
import { motion } from 'framer-motion';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface RadixSegmentedControlProps<T extends string> {
  value: T;
  onValueChange: (val: T) => void;
  options: ReadonlyArray<SegmentedOption<T>>;
  layoutId: string;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

/** Accessible segmented pill picker combining Radix RadioGroup with Framer Motion sliding pill. */
export function RadixSegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  layoutId,
  size = 'md',
  fullWidth = false,
  disabled = false,
  ariaLabel,
  className = '',
}: RadixSegmentedControlProps<T>) {
  const rootSizeClass = size === 'sm' ? 'min-h-9 p-0.5' : 'min-h-11 p-1';
  const itemSizeClass =
    size === 'sm' ? 'min-h-7 px-2.5 py-1 text-xs' : 'min-h-9 px-3 py-1 text-sm';

  return (
    <RadioGroup.Root
      aria-label={ariaLabel}
      value={value}
      disabled={disabled}
      onValueChange={(next) => onValueChange(next as T)}
      className={`flex flex-wrap gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 ${rootSizeClass} ${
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
            className={`relative flex cursor-pointer items-center justify-center rounded-lg font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 disabled:cursor-not-allowed disabled:opacity-50 ${
              fullWidth ? 'flex-1' : ''
            } ${itemSizeClass} ${
              active
                ? 'text-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-slate-700"
              />
            )}
            <span className="relative z-10 whitespace-nowrap">{opt.label}</span>
          </RadioGroup.Item>
        );
      })}
    </RadioGroup.Root>
  );
}
