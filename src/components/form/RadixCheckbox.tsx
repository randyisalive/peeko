'use client';

import React from 'react';
import * as Checkbox from '@radix-ui/react-checkbox';
import { Check } from 'lucide-react';

export interface RadixCheckboxProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  accent?: 'sky' | 'emerald';
  className?: string;
}

const CHECKED_CLASS = {
  sky: 'data-[state=checked]:border-sky-600 data-[state=checked]:bg-sky-600 data-[state=checked]:text-white',
  emerald:
    'data-[state=checked]:border-emerald-600 data-[state=checked]:bg-emerald-600 data-[state=checked]:text-white',
};

/** Styled Radix UI checkbox for multi-item checklists. */
export function RadixCheckbox({
  checked,
  onCheckedChange,
  disabled = false,
  id,
  ariaLabel,
  accent = 'emerald',
  className = '',
}: RadixCheckboxProps) {
  return (
    <Checkbox.Root
      id={id}
      aria-label={ariaLabel}
      checked={checked}
      onCheckedChange={(val) => onCheckedChange(val === true)}
      disabled={disabled}
      className={`flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/30 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 ${CHECKED_CLASS[accent]} ${className}`}
    >
      <Checkbox.Indicator>
        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
      </Checkbox.Indicator>
    </Checkbox.Root>
  );
}
