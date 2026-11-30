'use client';

import React, { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';

export interface PasswordInputProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  id?: string;
  required?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  autoComplete?: string;
  variant?: 'default' | 'dark';
  size?: 'sm' | 'md';
  className?: string;
  ariaLabel?: string;
}

/** Password/PIN input with leading lock icon and accessible show/hide visibility toggle. */
export function PasswordInput({
  value,
  onChange,
  placeholder,
  id,
  required = false,
  disabled = false,
  autoFocus = false,
  autoComplete,
  variant = 'default',
  size = 'md',
  className = '',
  ariaLabel,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  const surfaceClass =
    variant === 'dark'
      ? 'border-slate-700 bg-slate-800 text-white'
      : 'border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white';

  const wrapperHeight = size === 'sm' ? 'h-9' : 'h-11';
  const textClass = size === 'sm' ? 'text-base sm:text-xs' : 'text-base sm:text-sm';

  return (
    <div
      className={`flex w-full items-center overflow-hidden rounded-xl border pl-3 transition focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/20 ${wrapperHeight} ${surfaceClass} ${
        disabled ? 'opacity-60' : ''
      } ${className}`}
    >
      <Lock className="h-4 w-4 shrink-0 text-slate-400" />
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        required={required}
        disabled={disabled}
        autoFocus={autoFocus}
        autoComplete={autoComplete}
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`h-full w-full min-w-0 bg-transparent px-2.5 outline-none placeholder:text-slate-400 ${textClass}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className={`flex h-full ${size === 'sm' ? 'w-9' : 'w-10'} shrink-0 items-center justify-center text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200`}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
