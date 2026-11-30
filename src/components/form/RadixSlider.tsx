'use client';

import React from 'react';
import * as Slider from '@radix-ui/react-slider';

export interface SliderPreset {
  label: string;
  value: number;
}

export interface RadixSliderProps {
  value: number;
  onValueChange: (val: number) => void;
  min: number;
  max: number;
  step?: number;
  label: string;
  valueLabel: string;
  accent?: 'sky' | 'emerald' | 'rose' | 'amber';
  presets?: ReadonlyArray<SliderPreset>;
  disabled?: boolean;
  className?: string;
}

const ACCENT_MAP = {
  sky: {
    text: 'text-sky-600 dark:text-sky-400',
    range: 'bg-sky-600 dark:bg-sky-500',
    thumb: 'border-sky-600 dark:border-sky-400 focus:ring-sky-500/30',
  },
  emerald: {
    text: 'text-emerald-600 dark:text-emerald-400',
    range: 'bg-emerald-600 dark:bg-emerald-500',
    thumb: 'border-emerald-600 dark:border-emerald-400 focus:ring-emerald-500/30',
  },
  rose: {
    text: 'text-rose-600 dark:text-rose-400',
    range: 'bg-rose-600 dark:bg-rose-500',
    thumb: 'border-rose-600 dark:border-rose-400 focus:ring-rose-500/30',
  },
  amber: {
    text: 'text-amber-600 dark:text-amber-400',
    range: 'bg-amber-500 dark:bg-amber-400',
    thumb: 'border-amber-600 dark:border-amber-400 focus:ring-amber-500/30',
  },
};

/** Touch-friendly Radix UI range slider with live value readout and optional quick presets. */
export function RadixSlider({
  value,
  onValueChange,
  min,
  max,
  step = 1,
  label,
  valueLabel,
  accent = 'sky',
  presets,
  disabled = false,
  className = '',
}: RadixSliderProps) {
  const colors = ACCENT_MAP[accent];

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium">
        <span className="text-slate-700 dark:text-slate-200">{label}</span>
        <span className={`font-bold tabular-nums ${colors.text}`}>{valueLabel}</span>
      </div>

      <Slider.Root
        min={min}
        max={max}
        step={step}
        value={[value]}
        disabled={disabled}
        aria-label={label}
        onValueChange={(vals) => onValueChange(vals[0] ?? value)}
        className="relative flex h-7 w-full touch-none select-none items-center disabled:opacity-50"
      >
        <Slider.Track className="relative h-2 w-full grow overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
          <Slider.Range className={`absolute h-full rounded-full ${colors.range}`} />
        </Slider.Track>
        <Slider.Thumb
          aria-valuetext={valueLabel}
          className={`block h-5 w-5 cursor-grab rounded-full border-2 bg-white shadow-md transition-transform hover:scale-105 focus:outline-none focus:ring-4 active:cursor-grabbing ${colors.thumb}`}
        />
      </Slider.Root>

      {presets && presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((p) => {
            const active = value === p.value;
            return (
              <button
                key={p.value}
                type="button"
                onClick={() => onValueChange(p.value)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? 'border-sky-500 bg-sky-50 text-sky-700 dark:border-sky-600 dark:bg-sky-950/70 dark:text-sky-300'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
