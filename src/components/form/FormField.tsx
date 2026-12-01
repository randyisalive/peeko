'use client';

import React from 'react';
import * as Label from '@radix-ui/react-label';

export interface FormFieldProps {
  label?: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  className?: string;
  children: React.ReactNode;
}

/** Accessible Radix-labeled form field wrapper with optional hint and inline error. */
export function FormField({
  label,
  htmlFor,
  required,
  hint,
  error,
  className = '',
  children,
}: FormFieldProps) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      {label && (
        <Label.Root
          htmlFor={htmlFor}
          className="block text-xs font-bold leading-tight text-ny-muted"
        >
          {label}
          {required && <span className="ml-0.5 text-ny-pink-text">*</span>}
        </Label.Root>
      )}
      {children}
      {hint && !error && (
        <p className="text-[11px] leading-snug text-ny-muted">{hint}</p>
      )}
      {error && (
        <p className="text-xs font-semibold text-ny-pink-text">{error}</p>
      )}
    </div>
  );
}
