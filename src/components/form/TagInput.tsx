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
  const fieldSize = size === 'sm' ? 'min-h-9 py-0.5' : 'min-h-11 py-1.5';
  const inputSize = size === 'sm' ? 'py-0.5 sm:text-xs' : 'py-1 sm:text-sm';

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className={`flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 transition focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 ${fieldSize}`}>
        {tags.map((tag, idx) => (
          <span
            key={`${tag}-${idx}`}
            className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800 dark:bg-sky-950/70 dark:text-sky-200"
          >
            <Hash className="h-3 w-3 shrink-0 opacity-70" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{tag}</span>
            <button
              type="button"
              aria-label={`Remove ${tag}`}
              onClick={() => removeTag(idx)}
              className="shrink-0 rounded p-0.5 text-sky-600 hover:bg-sky-100 hover:text-sky-900 dark:text-sky-300 dark:hover:bg-sky-900"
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
          className={`min-w-[110px] flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400 dark:text-white ${inputSize}`}
        />
      </div>

      {unusedSuggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {unusedSuggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => addTag(s)}
              className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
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
