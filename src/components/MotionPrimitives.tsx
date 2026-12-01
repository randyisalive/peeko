'use client';

import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { acquireScrollLock } from '@/lib/ui/scroll-lock';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export function PageTransition({
  routeKey,
  children,
}: {
  routeKey: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerContainer({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.04,
          },
        },
      }}
      className={`ny-stagger ${className}`}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 8 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.22, ease: EASE_OUT },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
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
    <div
      data-tab-group={layoutId}
      className="no-scrollbar -mx-1 -my-2 flex flex-nowrap gap-2 overflow-x-auto px-1 py-2 sm:mx-0 sm:my-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:py-0"
    >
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
    <AnimatePresence mode="wait">
      <motion.div
        key={panelKey}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.16, ease: EASE_OUT }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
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

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose?.();
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-ny-ink/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className={`max-h-[92dvh] w-full ${maxWidthClass} overflow-y-auto rounded-t-[22px] border border-ny-line bg-ny-card p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-ny-text shadow-(--ny-shadow-card) sm:rounded-[22px] sm:p-6`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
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
}: React.ComponentPropsWithoutRef<typeof motion.button>) {
  return (
    <motion.button
      whileTap={{ scale: 0.96 }}
      transition={{ duration: 0.1 }}
      className={`ny-press cursor-pointer ${className}`}
      {...props}
    >
      {children}
    </motion.button>
  );
}
