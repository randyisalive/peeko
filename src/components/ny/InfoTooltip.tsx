'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Info } from 'lucide-react';

export interface NyInfoTooltipProps {
  label: string;
  text: string;
  tone?: 'default' | 'ink';
  className?: string;
}

/** Accessible hover + click/keyboard info popover explaining a card, KPI, or chart. */
export function NyInfoTooltip({
  label,
  text,
  tone = 'default',
  className = '',
}: NyInfoTooltipProps) {
  const [open, setOpen] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function cancelClose() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function handleMouseEnter() {
    cancelClose();
    setOpen(true);
  }

  function handleMouseLeave() {
    cancelClose();
    closeTimerRef.current = setTimeout(() => {
      setOpen(false);
    }, 120);
  }

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const triggerToneClass =
    tone === 'ink'
      ? 'text-ny-sidebar-text hover:bg-ny-milk/15 hover:text-ny-milk focus-visible:outline-ny-milk'
      : 'text-ny-muted hover:bg-ny-track hover:text-ny-text';

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`About ${label}`}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          className={`relative inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors after:absolute after:-inset-2.5 after:content-[''] ${triggerToneClass} ${className}`}
        >
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="center"
          sideOffset={6}
          collisionPadding={12}
          onMouseEnter={cancelClose}
          onMouseLeave={handleMouseLeave}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="ny-fade-up z-[70] max-w-[260px] rounded-[14px] border border-ny-line bg-ny-ink px-3 py-2 text-xs leading-relaxed font-normal text-ny-milk shadow-(--ny-shadow-lift) dark:border-ny-field dark:bg-ny-card dark:text-ny-text"
        >
          {text}
          <Popover.Arrow className="fill-ny-ink dark:fill-ny-card" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
