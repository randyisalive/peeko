'use client';

import React, { useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { acquireScrollLock } from '@/lib/ui/scroll-lock';

const emptySubscribe = () => () => {};

export function PageTransition({
  routeKey,
  children,
}: {
  routeKey: string;
  children: React.ReactNode;
}) {
  return (
    <div key={routeKey} className="ny-fade-up">
      {children}
    </div>
  );
}

export function StaggerContainer({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`ny-stagger ${className}`}>{children}</div>;
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`ny-fade-up ${className}`}>{children}</div>;
}

export function AnimatedTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  layoutId = 'active-tab-underline',
}: {
  tabs: ReadonlyArray<{ key: T; label: string }>;
  activeTab: T;
  onChange: (key: T) => void;
  layoutId?: string;
}) {
  return (
    <div data-tab-group={layoutId}>
      <div className="no-scrollbar -mx-1 -my-2 flex flex-nowrap gap-2 overflow-x-auto px-1 py-2 sm:mx-0 sm:my-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:py-0">
        {tabs.map((t) => {
          const isActive = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => onChange(t.key)}
              className={`ny-press relative min-h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-4 py-2 text-xs font-bold sm:text-sm ${
                isActive
                  ? 'border-ny-ink bg-ny-ink text-ny-milk dark:border-ny-guava dark:bg-ny-guava dark:text-ny-ink'
                  : 'border-ny-line bg-ny-card text-ny-muted hover:border-ny-field hover:bg-ny-bg hover:text-ny-text dark:hover:border-ny-lilac/60 dark:hover:bg-ny-sidebar-hover'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function AnimatedTabPanel({
  panelKey,
  children,
}: {
  panelKey: string;
  children: React.ReactNode;
}) {
  return (
    <div key={panelKey} className="ny-tab-enter">
      {children}
    </div>
  );
}

export function AnimatedModal({
  open,
  onClose,
  maxWidthClass = 'max-w-md',
  children,
}: {
  open: boolean;
  onClose?: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
}) {
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);

  useEffect(() => {
    if (!open) return;
    const releaseLock = acquireScrollLock();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open || !isClient) return null;

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="ny-backdrop-in fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-ny-ink/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`ny-modal-in w-full ${maxWidthClass} overflow-hidden rounded-t-[22px] border border-ny-line bg-ny-card py-2 text-ny-text shadow-(--ny-shadow-card) sm:rounded-[22px]`}
      >
        <div
          data-modal-scroll="true"
          className="max-h-[calc(92dvh-1rem)] overflow-y-auto overscroll-contain px-4 py-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4"
        >
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}

export function AnimatedProgressBar({
  pct,
  colorClass = 'bg-ny-mint',
  heightClass = 'h-2.5',
}: {
  pct: number;
  colorClass?: string;
  heightClass?: string;
}) {
  const clamped = Math.min(100, Math.max(0, pct));
  return (
    <div className={`ny-bar ${heightClass} w-full overflow-hidden rounded-[9px] bg-ny-track`}>
      <i className={colorClass} style={{ width: `${clamped}%` }} />
    </div>
  );
}

export function MotionButton({
  children,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`ny-press cursor-pointer ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
