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
  sky: 'data-[state=checked]:bg-sky-600',
  emerald: 'data-[state=checked]:bg-emerald-600',
  indigo: 'data-[state=checked]:bg-indigo-600',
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

  return (
    <div className={`flex min-h-9 items-center justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <Label.Root
          htmlFor={switchId}
          className="cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-200"
        >
          {label}
        </Label.Root>
        {description && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{description}</p>
        )}
      </div>
      <Switch.Root
        id={switchId}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent bg-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-700 ${ACCENT_BG[accent]}`}
      >
        <Switch.Thumb className="pointer-events-none block h-5 w-5 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0" />
      </Switch.Root>
    </div>
  );
}
