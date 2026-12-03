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
      ? 'border-ny-field bg-ny-ink text-ny-milk'
      : 'border-ny-field bg-ny-card text-ny-text';

  const wrapperHeight = size === 'sm' ? 'h-11 sm:h-9' : 'h-11';
  const textClass = size === 'sm' ? 'text-base sm:text-xs' : 'text-base sm:text-sm';

  return (
    <div
      className={`flex w-full items-center overflow-hidden rounded-[14px] border-[1.5px] pl-3 transition focus-within:border-ny-guava ${wrapperHeight} ${surfaceClass} ${
        disabled ? 'opacity-60' : ''
      } ${className}`}
    >
      <Lock className="h-4 w-4 shrink-0 text-ny-muted" />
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
        className={`h-full w-full min-w-0 bg-transparent px-2.5 outline-none placeholder:text-ny-muted/70 ${textClass}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className={`flex h-full ${size === 'sm' ? 'w-9' : 'w-10'} shrink-0 cursor-pointer items-center justify-center text-ny-muted transition hover:text-ny-text`}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
