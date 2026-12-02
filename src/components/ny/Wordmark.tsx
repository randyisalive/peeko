import React from 'react';

/**
 * "Peeko" wordmark: Fredoka 600 with the "ee" (two peeking eyes) accented in guava.
 * Use `onDark` for ink/guava backgrounds where guava has enough contrast; use the default
 * `onLight` tone (pink-text token) on cream/white surfaces to keep WCAG AA contrast.
 */
export function Wordmark({
  tone = 'onLight',
  className = '',
}: {
  tone?: 'onLight' | 'onDark' | 'plain';
  className?: string;
}) {
  const accent =
    tone === 'onDark' ? 'text-ny-guava' : tone === 'onLight' ? 'text-ny-pink-text' : '';
  return (
    <span className={`font-display font-semibold tracking-tight ${className}`}>
      P<span className={accent}>ee</span>ko
    </span>
  );
}
