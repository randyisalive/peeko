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
  const wrapperHeight = size === 'sm' ? 'h-11 sm:h-9' : 'h-11';
  const textClass = size === 'sm' ? 'text-base sm:text-xs' : 'text-base sm:text-sm';

  return (
    <div
      className={`flex w-full items-center overflow-hidden rounded-full border-[1.5px] border-ny-field bg-ny-card pl-3.5 transition focus-within:border-ny-guava ${wrapperHeight} ${className}`}
    >
      <Search className="h-4 w-4 shrink-0 text-ny-muted" />
      <input
        id={id}
        type="text"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`h-full w-full min-w-0 bg-transparent px-2.5 text-ny-text outline-none placeholder:text-ny-muted/70 ${textClass}`}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange('')}
          className="flex h-full w-9 shrink-0 cursor-pointer items-center justify-center text-ny-muted hover:text-ny-text"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
