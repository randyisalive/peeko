'use client';

import React, { useId, useState } from 'react';

/**
 * Half-lidded "peek" eyelid shown briefly on hover (hidden under prefers-reduced-motion).
 * Must be a direct child of the <svg> so `svg:hover > .ny-lid-group` can target it.
 */
function EyeLid({
  cx,
  cy,
  r,
  lineWidth = 4,
}: {
  cx: number;
  cy: number;
  r: number;
  lineWidth?: number;
}) {
  const clipId = useId().replace(/:/g, '');
  return (
    <g className="ny-lid-group" clipPath={`url(#${clipId})`} aria-hidden="true">
      <clipPath id={clipId}>
        <circle cx={cx} cy={cy} r={r} />
      </clipPath>
      <g className="ny-lid">
        <rect x={cx - r} y={cy - 2 * r} width={r * 2} height={2 * r} fill="var(--ny-milk)" />
        <line
          x1={cx - r}
          x2={cx + r}
          y1={cy}
          y2={cy}
          stroke="var(--ny-ink)"
          strokeWidth={lineWidth}
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

function usePupilOffset(enabled: boolean, range = 8) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const onMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (!enabled) return;
    if (
      typeof matchMedia !== 'undefined' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dx = ((e.clientX - (r.left + r.width / 2)) / r.width) * 2;
    const dy = ((e.clientY - (r.top + r.height / 2)) / r.height) * 2;
    setOffset({
      x: Math.max(-1, Math.min(1, dx)) * range,
      y: Math.max(-1, Math.min(1, dy)) * range,
    });
  };

  return {
    offset,
    onMouseMove,
    transformStyle: {
      transform: `translate(${offset.x}px, ${offset.y}px)`,
      transition: 'transform 0.12s ease-out',
    } satisfies React.CSSProperties,
  };
}

/** Peeko Eye-Coin logo mark. `tile` = guava app icon; `mark` = ring + pupil. */
export function EyeLogo({
  size = 34,
  variant = 'tile',
  follow = false,
  className = '',
}: {
  size?: number;
  variant?: 'tile' | 'mark';
  follow?: boolean;
  className?: string;
}) {
  const { onMouseMove, transformStyle } = usePupilOffset(follow, 8);

  const svg =
    variant === 'tile' ? (
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        role="img"
        aria-label="Peeko"
        className={className}
      >
        <rect width="100" height="100" rx="26" fill="var(--ny-guava)" />
        <circle cx="50" cy="50" r="36" fill="var(--ny-milk)" />
        <g style={transformStyle}>
          <circle className="ny-pupil" cx="57" cy="59" r="15" fill="var(--ny-ink)" />
          <circle className="ny-pupil" cx="52" cy="54" r="4.5" fill="var(--ny-milk)" />
        </g>
        <EyeLid cx={50} cy={50} r={36} />
      </svg>
    ) : (
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        role="img"
        aria-label="Peeko"
        className={className}
      >
        <circle
          cx="50"
          cy="50"
          r="42"
          fill="var(--ny-milk)"
          stroke="var(--ny-ink)"
          strokeWidth="7"
        />
        <g style={transformStyle}>
          <circle className="ny-pupil" cx="58" cy="60" r="17" fill="var(--ny-guava)" />
          <circle className="ny-pupil" cx="52" cy="54" r="4.5" fill="var(--ny-milk)" />
        </g>
        <EyeLid cx={50} cy={50} r={38} lineWidth={5} />
      </svg>
    );

  return follow ? (
    <span onMouseMove={onMouseMove} className="inline-block">
      {svg}
    </span>
  ) : (
    svg
  );
}

/** Large interactive Eye-Coin illustration for Sign In and Overview Safe-to-Spend hero. */
export function HeroEye({
  size = 150,
  variant = 'ink',
  follow = true,
  className = '',
}: {
  size?: number;
  variant?: 'guava' | 'ink';
  follow?: boolean;
  className?: string;
}) {
  const { onMouseMove, transformStyle } = usePupilOffset(follow, 9);
  const isGuavaHero = variant === 'guava';

  return (
    <span onMouseMove={onMouseMove} className={`inline-block shrink-0 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 150 150"
        role="img"
        aria-label="Peeko Eye-Coin"
      >
        <circle
          cx="75"
          cy="75"
          r={isGuavaHero ? 66 : 70}
          fill="var(--ny-milk)"
          stroke={isGuavaHero ? 'var(--ny-ink)' : 'none'}
          strokeWidth={isGuavaHero ? 7.5 : 0}
        />
        <g style={transformStyle}>
          <circle
            className="ny-pupil"
            cx={isGuavaHero ? 83 : 89}
            cy={isGuavaHero ? 85 : 92}
            r={isGuavaHero ? 24 : 34}
            fill={isGuavaHero ? 'var(--ny-ink)' : 'var(--ny-guava)'}
          />
          <circle
            className="ny-pupil"
            cx={isGuavaHero ? 75 : 78}
            cy={isGuavaHero ? 77 : 81}
            r={isGuavaHero ? 7 : 9}
            fill="var(--ny-milk)"
          />
        </g>
        <EyeLid cx={75} cy={75} r={isGuavaHero ? 63 : 70} lineWidth={7} />
      </svg>
    </span>
  );
}

/** AI Coach status eye illustration: asleep (napping), scanning (running checkup), or awake. */
export function CoachEye({
  state,
  size = 64,
}: {
  state: 'asleep' | 'scanning' | 'awake';
  size?: number;
}) {
  if (state === 'asleep') {
    return (
      <svg
        className="shrink-0"
        width={size}
        height={size}
        viewBox="0 0 100 100"
        role="img"
        aria-label="Sleeping eye"
      >
        <circle
          cx="50"
          cy="50"
          r="44"
          fill="var(--ny-milk)"
          stroke="var(--ny-ink)"
          strokeWidth="5"
        />
        <path
          d="M24 54 Q50 76 76 54"
          fill="none"
          stroke="var(--ny-ink)"
          strokeWidth="6"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      className="ny-rise shrink-0"
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={state === 'scanning' ? 'Scanning eye' : 'Awake eye'}
    >
      <circle
        cx="50"
        cy="50"
        r="44"
        fill="var(--ny-milk)"
        stroke="var(--ny-ink)"
        strokeWidth="5"
      />
      <g className={state === 'scanning' ? 'ny-look' : undefined}>
        <circle className="ny-pupil" cx="50" cy="52" r="18" fill="var(--ny-guava)" />
      </g>
    </svg>
  );
}
