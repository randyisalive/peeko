'use client';

import React from 'react';
import { Search, X } from 'lucide-react';

export interface SearchInputProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  id?: string;
  size?: 'sm' | 'md';
  className?: string;
  ariaLabel?: string;
}

/** Search input with leading icon and one-tap clear button. */
export function SearchInput({
  value,
  onChange,
  placeholder = 'Search...',
  id,
  size = 'sm',
  className = '',
  ariaLabel,
}: SearchInputProps) {
  const wrapperHeight = size === 'sm' ? 'h-9' : 'h-11';
  const textClass = size === 'sm' ? 'text-base sm:text-xs' : 'text-base sm:text-sm';

  return (
    <div
      className={`flex w-full items-center overflow-hidden rounded-xl border border-slate-200 bg-white pl-3 transition focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 ${wrapperHeight} ${className}`}
    >
      <Search className="h-4 w-4 shrink-0 text-slate-400" />
      <input
        id={id}
        type="text"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`h-full w-full min-w-0 bg-transparent px-2.5 text-slate-900 outline-none placeholder:text-slate-400 dark:text-white ${textClass}`}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange('')}
          className="flex h-full w-9 shrink-0 items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
