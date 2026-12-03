'use client';

import React, { useState } from 'react';
import { Hash, Plus, X } from 'lucide-react';

export interface TagInputProps {
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  suggestions?: string[];
  id?: string;
  size?: 'sm' | 'md';
  className?: string;
}

/** Interactive tag chip input with keyboard entry (Enter/comma) and quick suggestion pills. */
export function TagInput({
  tags,
  onChange,
  placeholder = 'Type a tag and press Enter',
  suggestions = [],
  id,
  size = 'md',
  className = '',
}: TagInputProps) {
  const [draft, setDraft] = useState('');

  function addTag(raw: string) {
    const clean = raw.replace(/,/g, '').trim();
    if (!clean) return;
    if (!tags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      onChange([...tags, clean]);
    }
    setDraft('');
  }

  function removeTag(idx: number) {
    onChange(tags.filter((_, i) => i !== idx));
  }

  const unusedSuggestions = suggestions.filter(
    (s) => !tags.some((t) => t.toLowerCase() === s.toLowerCase())
  );
  const fieldSize = size === 'sm' ? 'min-h-11 py-1 sm:min-h-9 sm:py-0.5' : 'min-h-11 py-1.5';
  const inputSize = size === 'sm' ? 'py-0.5 sm:text-xs' : 'py-1 sm:text-sm';

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className={`flex flex-wrap items-center gap-1.5 rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-2.5 transition focus-within:border-ny-guava ${fieldSize}`}>
        {tags.map((tag, idx) => (
          <span
            key={`${tag}-${idx}`}
            className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-full bg-ny-pink-soft px-2.5 py-0.5 text-xs font-bold text-ny-pink-text"
          >
            <Hash className="h-3 w-3 shrink-0 opacity-70" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{tag}</span>
            <button
              type="button"
              aria-label={`Remove ${tag}`}
              onClick={() => removeTag(idx)}
              className="shrink-0 cursor-pointer rounded-full p-0.5 text-ny-pink-text hover:bg-ny-guava hover:text-ny-ink"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          value={draft}
          placeholder={tags.length === 0 ? placeholder : 'Add tag...'}
          onChange={(e) => {
            const val = e.target.value;
            if (val.includes(',')) {
              const parts = val.split(',');
              parts.slice(0, -1).forEach(addTag);
              setDraft(parts[parts.length - 1] ?? '');
            } else {
              setDraft(val);
            }
          }}
          onBlur={() => {
            if (draft.trim()) addTag(draft);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              if (draft.trim()) {
                e.preventDefault();
                addTag(draft);
              }
            } else if (e.key === 'Backspace' && !draft && tags.length > 0) {
              removeTag(tags.length - 1);
            }
          }}
          className={`min-w-[110px] flex-1 bg-transparent text-base text-ny-text outline-none placeholder:text-ny-muted/70 ${inputSize}`}
        />
      </div>

      {unusedSuggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {unusedSuggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => addTag(s)}
              className="inline-flex cursor-pointer items-center gap-0.5 rounded-full border border-ny-line bg-ny-track px-2.5 py-0.5 text-[11px] font-bold text-ny-muted hover:text-ny-text"
            >
              <Plus className="h-3 w-3" />
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
