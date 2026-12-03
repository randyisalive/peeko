'use client';

import React, { useEffect, useRef, useState } from 'react';

export type PeekoMascotMood = 'curious' | 'happy' | 'reassuring' | 'shy';

type RimTone = 'surface' | 'card' | 'sidebar' | 'guava';
type SpeechTone = 'neutral' | 'mint' | 'pink';

const RIM_TONE_FILL: Record<RimTone, string> = {
  surface: 'var(--ny-bg)',
  card: 'var(--ny-card)',
  sidebar: 'var(--ny-sidebar)',
  guava: 'var(--ny-guava)',
};

const SPEECH_TONE_CLASS: Record<SpeechTone, string> = {
  neutral: 'border-ny-line bg-ny-card text-ny-text',
  mint: 'border-ny-mint/50 bg-ny-mint-soft text-ny-mint-text',
  pink: 'border-ny-blush/70 bg-ny-pink-soft text-ny-pink-text',
};

interface PeekoIconProps {
  variant: 'icon';
  size?: number;
  rimTone?: RimTone;
  label?: string;
  className?: string;
}

interface PeekoStageProps {
  variant: 'stage';
  mood?: PeekoMascotMood;
  trackCursor?: boolean;
  speechText?: string;
  speechTone?: SpeechTone;
  perched?: boolean;
  pawStroke?: string;
  width?: number;
  className?: string;
}

export type PeekoMascotProps = PeekoIconProps | PeekoStageProps;

function PeekoIconMascot({
  size = 36,
  rimTone = 'surface',
  label = 'Peeko',
  className = '',
}: Omit<PeekoIconProps, 'variant'>) {
  const rimFill = RIM_TONE_FILL[rimTone];
  const a11yProps = label
    ? ({ role: 'img', 'aria-label': label } as const)
    : ({ 'aria-hidden': true } as const);

  const tileSurfaceClass =
    rimTone === 'guava'
      ? 'border-[#1F1B3A]/15 bg-[#FFF8F0]'
      : 'border-[#FFB4C2]/70 bg-[#FFE3E9] dark:border-[#FF5C7A]/40 dark:bg-[#FF5C7A]/20';

  return (
    <span
      className={`peeko-logo-group inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border ${tileSurfaceClass} ${className}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 44 44" fill="none" className="h-full w-full" {...a11yProps}>
        <g className="peeko-head">
          <path d="M7 35C7 22.5 13.2 14 22 14C30.8 14 37 22.5 37 35V42H7V35Z" fill="#FF5C7A" />
          <circle cx="13.5" cy="29.5" r="2.2" fill="#FFB4C2" opacity="0.85" />
          <circle cx="30.5" cy="29.5" r="2.2" fill="#FFB4C2" opacity="0.85" />
          <g className="peeko-eyelid">
            <circle cx="17.2" cy="24.5" r="3.4" fill="#FFF8F0" />
            <circle cx="26.8" cy="24.5" r="3.4" fill="#FFF8F0" />
            <circle className="peeko-pupil" cx="17.8" cy="24.5" r="1.7" fill="#1F1B3A" />
            <circle className="peeko-pupil" cx="27.4" cy="24.5" r="1.7" fill="#1F1B3A" />
            <circle cx="16.8" cy="23.4" r="0.7" fill="#FFFFFF" />
            <circle cx="26.4" cy="23.4" r="0.7" fill="#FFFFFF" />
          </g>
        </g>
        <path
          d="M3 34.5C11 32.5 33 32.5 41 34.5V44H3V34.5Z"
          className="peeko-rim"
          style={{ fill: rimFill }}
        />
        <path
          d="M4 34.5C12 32.5 32 32.5 40 34.5"
          stroke="#1F1B3A"
          strokeOpacity="0.14"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

function PeekoStageMascot({
  mood = 'curious',
  trackCursor = true,
  speechText,
  speechTone = 'neutral',
  perched = true,
  pawStroke,
  width = 140,
  className = '',
}: Omit<PeekoStageProps, 'variant'>) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const eyesOpen = mood === 'curious' || mood === 'reassuring';
    if (!trackCursor || !eyesOpen) {
      setOffset({ x: 0, y: 0 });
      return;
    }
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    if (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !window.matchMedia('(pointer: fine)').matches
    ) {
      return;
    }

    const onMove = (e: MouseEvent) => {
      const el = svgRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / 220));
      const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / 220));

      setOffset({
        x: Number((nx * 3.5).toFixed(2)),
        y: Number((ny * 2.2).toFixed(2)),
      });
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', onMove);
    };
  }, [mood, trackCursor]);

  const height = Math.round((width * 82) / 140);
  const rimOverlap = Math.max(6, Math.round(height * 0.1));

  const wrapperClass = perched
    ? 'pointer-events-none absolute left-1/2 z-10 flex -translate-x-1/2 flex-col items-center'
    : 'inline-flex flex-col items-center';

  return (
    <div
      className={`${wrapperClass} ${className}`}
      style={perched ? { bottom: `calc(100% - ${rimOverlap}px)` } : undefined}
    >
      {speechText && (
        <span
          className={`mb-1 whitespace-nowrap rounded-full border px-3 py-0.5 text-[11px] font-bold shadow-xs ${SPEECH_TONE_CLASS[speechTone]}`}
        >
          {speechText}
        </span>
      )}
      <svg
        ref={svgRef}
        viewBox="0 0 140 82"
        width={width}
        height={height}
        className="mascot-stage-bob block"
        fill="none"
        aria-hidden="true"
      >
        {/* Dome Body */}
        <path d="M22 82C22 40 41 16 70 16C99 16 118 40 118 82H22Z" fill="#FF5C7A" />
        {/* Little Paws Resting on Card Rim */}
        <ellipse
          cx="26"
          cy="76"
          rx="13"
          ry="8"
          fill="#FF5C7A"
          stroke={pawStroke}
          className={pawStroke ? undefined : 'peeko-paw-stroke'}
          strokeWidth="2.5"
        />
        <ellipse
          cx="114"
          cy="76"
          rx="13"
          ry="8"
          fill="#FF5C7A"
          stroke={pawStroke}
          className={pawStroke ? undefined : 'peeko-paw-stroke'}
          strokeWidth="2.5"
        />
        {/* Rosy Blush Cheeks */}
        <ellipse cx="44" cy="59" rx="7" ry="4.5" fill="#FFB4C2" opacity="0.9" />
        <ellipse cx="96" cy="59" rx="7" ry="4.5" fill="#FFB4C2" opacity="0.9" />

        {(mood === 'curious' || mood === 'reassuring') && (
          <g className="peeko-eyelid">
            <circle cx="55" cy="46" r="10.5" fill="#FFF8F0" />
            <circle cx="85" cy="46" r="10.5" fill="#FFF8F0" />
            <g
              className="peeko-stage-pupils"
              style={{
                transform: `translate(${offset.x}px, ${offset.y}px)`,
                transition: 'transform 0.12s ease-out',
              }}
            >
              <circle cx="56" cy="47" r="5.2" fill="#1F1B3A" />
              <circle cx="86" cy="47" r="5.2" fill="#1F1B3A" />
              <circle cx="53.8" cy="44.2" r="2" fill="#FFFFFF" />
              <circle cx="83.8" cy="44.2" r="2" fill="#FFFFFF" />
            </g>
          </g>
        )}

        {mood === 'happy' && (
          <g className="peeko-eyes-happy">
            <path
              d="M46 48C49 40 61 40 64 48"
              stroke="#FFF8F0"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <path
              d="M76 48C79 40 91 40 94 48"
              stroke="#FFF8F0"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <path
              d="M64 58C67 62 73 62 76 58"
              stroke="#FFF8F0"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </g>
        )}

        {mood === 'shy' && (
          <g className="peeko-eyes-shy">
            <path
              d="M46 47C50 52 60 52 64 47"
              stroke="#FFF8F0"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              d="M76 47C80 52 90 52 94 47"
              stroke="#FFF8F0"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </g>
        )}
      </svg>
    </div>
  );
}

/** Signature Peeko peeking mascot with navbar/avatar `icon` and perched `stage` variants. */
export function PeekoMascot(props: PeekoMascotProps) {
  if (props.variant === 'icon') {
    const { variant: _variant, ...rest } = props;
    return <PeekoIconMascot {...rest} />;
  }
  const { variant: _variant, ...rest } = props;
  return <PeekoStageMascot {...rest} />;
}
