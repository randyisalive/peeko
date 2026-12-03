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
  sky: 'data-[state=checked]:border-ny-guava data-[state=checked]:bg-ny-guava data-[state=checked]:text-ny-ink',
  emerald:
    'data-[state=checked]:border-ny-mint data-[state=checked]:bg-ny-mint data-[state=checked]:text-ny-ink',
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
      className={`relative flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md border-[1.5px] border-ny-field bg-ny-card transition after:absolute after:-inset-2 after:content-[''] disabled:cursor-not-allowed disabled:opacity-50 ${CHECKED_CLASS[accent]} ${className}`}
    >
      <Checkbox.Indicator>
        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
      </Checkbox.Indicator>
    </Checkbox.Root>
  );
}
