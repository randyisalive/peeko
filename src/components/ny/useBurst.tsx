'use client';

import React, { useCallback, useState } from 'react';

const BURST_COLORS = [
  'var(--ny-guava)',
  'var(--ny-mint)',
  'var(--ny-blush)',
  'var(--ny-ink)',
  'var(--ny-lilac)',
] as const;

interface BurstParticle {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  color: string;
}

export interface BurstEvent {
  clientX: number;
  clientY: number;
  currentTarget?: EventTarget | null;
}

/**
 * Triggers confetti bursts anchored at the pointer or target element center.
 */
export function useBurst() {
  const [particles, setParticles] = useState<BurstParticle[]>([]);

  const burst = useCallback((e?: BurstEvent) => {
    if (
      typeof matchMedia !== 'undefined' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let x = e?.clientX ?? 0;
    let y = e?.clientY ?? 0;
    if (!x && !y && e?.currentTarget instanceof HTMLElement) {
      const rect = e.currentTarget.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }
    if (!x && !y && typeof window !== 'undefined') {
      x = window.innerWidth / 2;
      y = window.innerHeight / 3;
    }

    const baseId = Date.now() + Math.floor(Math.random() * 1000);
    const count = 14;
    const nextParticles: BurstParticle[] = Array.from({ length: count }, (_, i) => {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const dist = 50 + Math.random() * 60;
      return {
        id: baseId + i,
        x,
        y,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        color: BURST_COLORS[i % BURST_COLORS.length],
      };
    });

    setParticles((prev) => [...prev, ...nextParticles]);
    setTimeout(() => {
      setParticles((prev) => prev.filter((p) => p.id < baseId || p.id >= baseId + count));
    }, 900);
  }, []);

  const layer = (
    <>
      {particles.map((p) => (
        <i
          key={p.id}
          className="ny-burst"
          aria-hidden="true"
          style={{
            left: p.x,
            top: p.y,
            background: p.color,
            ['--dx' as never]: `${p.dx}px`,
            ['--dy' as never]: `${p.dy}px`,
          }}
        />
      ))}
    </>
  );

  return { burst, layer };
}
