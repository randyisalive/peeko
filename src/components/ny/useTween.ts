'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Animates a number toward `target` (ease-out cubic) on first mount and when `target` changes.
 * Honors `prefers-reduced-motion: reduce`.
 */
export function useTween(target: number, ms = 800): number {
  const [value, setValue] = useState(target);
  const currentRef = useRef(target);
  const isFirstMount = useRef(true);
  const lastTargetRef = useRef<number | null>(null);

  useEffect(() => {
    if (!Number.isFinite(target)) return;

    const reduce =
      typeof matchMedia !== 'undefined' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      currentRef.current = target;
      lastTargetRef.current = target;
      isFirstMount.current = false;
      setValue(target);
      return;
    }

    if (!isFirstMount.current && lastTargetRef.current === target) {
      return;
    }

    const startVal = isFirstMount.current ? 0 : currentRef.current;
    isFirstMount.current = false;
    lastTargetRef.current = target;

    if (startVal === target) {
      currentRef.current = target;
      setValue(target);
      return;
    }

    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - t0) / ms);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = startVal + (target - startVal) * eased;
      currentRef.current = next;
      setValue(next);
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        currentRef.current = target;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);

  return value;
}
