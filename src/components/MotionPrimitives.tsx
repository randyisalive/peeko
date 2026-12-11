'use client';

import React, { useEffect, useRef, useSyncExternalStore } from 'react';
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
                  : 'border-ny-line bg-ny-card text-ny-muted hover:border-ny-field hover:bg-ny-bg hover:text-ny-text dark:hover:border-ny-lilac/60 dark:hover:bg-ny-track'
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
  label,
  manageFocus = false,
  suspended = false,
  children,
}: {
  open: boolean;
  onClose?: () => void;
  maxWidthClass?: string;
  label?: string;
  manageFocus?: boolean;
  suspended?: boolean;
  children: React.ReactNode;
}) {
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!open || !isClient) return;
    const releaseLock = acquireScrollLock();
    return releaseLock;
  }, [open, isClient]);

  useEffect(() => {
    if (!open || !isClient || !manageFocus) return;
    const previous = document.activeElement;
    return () => {
      requestAnimationFrame(() => {
        const activeDialog = Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]'))
          .filter((element) => element.getClientRects().length > 0).at(-1);
        if (previous instanceof HTMLElement && previous.isConnected && (!activeDialog || activeDialog.contains(previous))) {
          previous.focus({ preventScroll: true });
        }
      });
    };
  }, [open, isClient, manageFocus]);

  useEffect(() => {
    if (!open || !isClient || suspended) return;
    const dialog = dialogRef.current;
    const focusable = () => Array.from(dialog?.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, summary, [tabindex]'
    ) ?? []).filter((element) =>
      (element.tabIndex >= 0 || element.tagName === 'SUMMARY') &&
      !element.matches(':disabled') && !element.closest('[inert]') && element.getClientRects().length > 0
    );
    const frame = manageFocus ? requestAnimationFrame(() => {
      if (!dialog?.contains(document.activeElement)) {
        const elements = focusable();
        (elements.find((element) => element.matches('[data-dialog-initial-focus], input[type="text"]')) ?? elements[0] ?? dialog)?.focus();
      }
    }) : undefined;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') closeRef.current?.();
      if (e.key !== 'Tab' || !manageFocus || !dialog) return;
      const elements = focusable();
      const active = document.activeElement;
      if (active instanceof Element && active.closest('[data-radix-popper-content-wrapper]')) return;
      if (!elements.length || !dialog.contains(active) ||
          (e.shiftKey ? active === elements[0] : active === elements.at(-1))) {
        e.preventDefault();
        (e.shiftKey ? elements.at(-1) ?? dialog : elements[0] ?? dialog).focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, isClient, manageFocus, suspended]);

  if (!open || !isClient) return null;

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className={`ny-backdrop-in fixed inset-0 z-50 items-end justify-center overscroll-contain bg-ny-ink/60 p-0 backdrop-blur-xs sm:items-center sm:p-4 ${suspended ? 'hidden' : 'flex'}`}
    >
      <div
        role="dialog"
        ref={dialogRef}
        tabIndex={manageFocus ? -1 : undefined}
        aria-label={label}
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
