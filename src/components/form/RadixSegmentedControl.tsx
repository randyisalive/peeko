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
  const rootSizeClass = size === 'sm' ? 'min-h-10 p-0.5' : 'min-h-11 p-1';
  const itemSizeClass =
    size === 'sm' ? 'min-h-9 px-3 py-1 text-xs' : 'min-h-10 px-3.5 py-1.5 text-sm';

  return (
    <RadioGroup.Root
      aria-label={ariaLabel}
      value={value}
      disabled={disabled}
      onValueChange={(next) => onValueChange(next as T)}
      className={`flex flex-wrap gap-1 rounded-full border border-ny-line bg-ny-track ${rootSizeClass} ${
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
            className={`relative flex cursor-pointer items-center justify-center rounded-full font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              fullWidth ? 'flex-1' : ''
            } ${itemSizeClass} ${
              active
                ? 'text-ny-milk dark:text-ny-ink dark:focus-visible:outline-ny-milk'
                : 'text-ny-muted hover:text-ny-text'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-full bg-ny-ink shadow-xs dark:bg-ny-guava"
              />
            )}
            <span className="relative z-10 whitespace-nowrap">{opt.label}</span>
          </RadioGroup.Item>
        );
      })}
    </RadioGroup.Root>
  );
}
