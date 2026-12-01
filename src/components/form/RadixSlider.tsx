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
    text: 'text-ny-text',
    range: 'bg-ny-guava',
    thumb: 'border-ny-guava',
  },
  emerald: {
    text: 'text-ny-mint-text',
    range: 'bg-ny-mint',
    thumb: 'border-ny-mint',
  },
  rose: {
    text: 'text-ny-pink-text',
    range: 'bg-ny-guava',
    thumb: 'border-ny-guava',
  },
  amber: {
    text: 'text-ny-lilac',
    range: 'bg-ny-lilac',
    thumb: 'border-ny-lilac',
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
        <span className="text-ny-muted">{label}</span>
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
        <Slider.Track className="relative h-2.5 w-full grow overflow-hidden rounded-full bg-ny-track">
          <Slider.Range className={`absolute h-full rounded-full transition-all duration-300 ${colors.range}`} />
        </Slider.Track>
        <Slider.Thumb
          aria-valuetext={valueLabel}
          className={`block h-[22px] w-[22px] cursor-grab rounded-full border-[3px] bg-white shadow-md transition-transform hover:scale-110 active:cursor-grabbing ${colors.thumb}`}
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
                className={`ny-press cursor-pointer rounded-full border px-3 py-1 text-xs font-bold transition ${
                  active
                    ? 'border-ny-ink bg-ny-ink text-ny-milk dark:border-ny-guava dark:bg-ny-guava dark:text-ny-ink'
                    : 'border-ny-line bg-ny-card text-ny-muted hover:text-ny-text'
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
