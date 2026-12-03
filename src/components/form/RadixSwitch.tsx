'use client';

import React, { useId } from 'react';
import * as Label from '@radix-ui/react-label';
import * as Switch from '@radix-ui/react-switch';

export interface RadixSwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  id?: string;
  accent?: 'sky' | 'emerald' | 'indigo';
  className?: string;
}

const ACCENT_BG = {
  sky: 'data-[state=checked]:bg-ny-guava',
  emerald: 'data-[state=checked]:bg-ny-mint',
  indigo: 'data-[state=checked]:bg-ny-ink dark:data-[state=checked]:bg-ny-guava',
};

/** Accessible animated toggle switch using Radix UI Switch + Label. */
export function RadixSwitch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled = false,
  id,
  accent = 'sky',
  className = '',
}: RadixSwitchProps) {
  const generatedId = useId();
  const switchId = id ?? generatedId;
  const labelId = `${switchId}-label`;

  return (
    <div className={`flex min-h-11 items-center justify-between gap-3 sm:min-h-9 ${className}`}>
      <div className="min-w-0">
        <Label.Root
          id={labelId}
          htmlFor={switchId}
          className="cursor-pointer text-xs font-bold text-ny-text"
        >
          {label}
        </Label.Root>
        {description && (
          <p className="text-[11px] text-ny-muted">{description}</p>
        )}
      </div>
      <Switch.Root
        id={switchId}
        aria-labelledby={labelId}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent bg-ny-field transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${ACCENT_BG[accent]}`}
      >
        <Switch.Thumb className="pointer-events-none block h-5 w-5 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0" />
      </Switch.Root>
    </div>
  );
}
