'use client';

import React from 'react';
import { useGlobalBurst } from './BurstProvider';
import { NyInfoTooltip } from './InfoTooltip';
import { PeekoMascot } from './PeekoMascot';

export { NyInfoTooltip };

export function NyPageHeader({
  title,
  subtitle,
  actions,
  className = '',
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between ${className}`}
    >
      <div className="min-w-0">
        <h1 className="font-display text-[26px] font-semibold leading-tight tracking-tight text-ny-text sm:text-[30px]">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-[13px] leading-relaxed text-ny-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function NyCard({
  children,
  className = '',
  lift = false,
  rise = true,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  lift?: boolean;
  rise?: boolean;
}) {
  return (
    <div
      className={`min-w-0 rounded-[22px] border border-ny-line bg-ny-card p-4 text-ny-text shadow-(--ny-shadow-card) sm:p-5 ${
        rise ? 'ny-rise' : ''
      } ${lift ? 'ny-lift' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function NyStatCard({
  label,
  value,
  sub,
  tone = 'default',
  icon,
  helpText,
  className = '',
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: 'default' | 'mint' | 'pink';
  icon?: React.ReactNode;
  helpText?: string;
  className?: string;
}) {
  const valueToneClass =
    tone === 'mint'
      ? 'text-ny-mint-text'
      : tone === 'pink'
        ? 'text-ny-pink-text'
        : 'text-ny-text';

  return (
    <NyCard className={className}>
      <div className="flex items-start justify-between gap-2 text-xs font-medium text-ny-muted">
        <span className="flex min-w-0 items-center gap-1 leading-snug">
          <span className="min-w-0 break-words">{label}</span>
          {helpText && <NyInfoTooltip label={label} text={helpText} />}
        </span>
        {icon && <span className="shrink-0">{icon}</span>}
      </div>
      <div
        className={`mt-1.5 break-words font-display text-xl font-semibold tabular-nums sm:text-2xl ${valueToneClass}`}
      >
        {value}
      </div>
      {sub && <div className="mt-1 text-xs leading-snug text-ny-muted">{sub}</div>}
    </NyCard>
  );
}

export function NyPill({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'mint' | 'pink' | 'ink';
  className?: string;
}) {
  const toneClass =
    tone === 'mint'
      ? 'bg-ny-mint-soft text-ny-mint-text'
      : tone === 'pink'
        ? 'bg-ny-pink-soft text-ny-pink-text'
        : tone === 'ink'
          ? 'bg-ny-ink text-ny-milk dark:bg-ny-guava dark:text-ny-ink'
          : 'bg-ny-track text-ny-text';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${toneClass} ${className}`}
    >
      {children}
    </span>
  );
}

export function NyButton({
  children,
  variant = 'primary',
  size = 'md',
  burstOnClick = false,
  onClick,
  className = '',
  type = 'button',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'outline' | 'ghost' | 'mint';
  size?: 'sm' | 'md';
  burstOnClick?: boolean;
}) {
  const burst = useGlobalBurst();

  const variantClass =
    variant === 'primary'
      ? 'bg-ny-guava text-ny-ink font-bold border border-transparent'
      : variant === 'mint'
        ? 'bg-ny-mint-soft text-ny-mint-text font-bold border border-transparent'
        : variant === 'outline'
          ? 'bg-ny-card text-ny-text font-bold border-[1.5px] border-ny-field hover:border-ny-ink dark:border-ny-field dark:hover:border-ny-lilac'
          : 'bg-ny-track text-ny-text font-bold border border-transparent hover:bg-ny-pink-soft hover:text-ny-pink-text';

  const sizeClass =
    size === 'sm' ? 'min-h-10 px-3.5 py-2 text-xs' : 'min-h-11 px-4.5 py-2.5 text-sm';

  return (
    <button
      type={type}
      onClick={(e) => {
        if (burstOnClick) burst(e);
        onClick?.(e);
      }}
      className={`ny-press inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full transition disabled:cursor-not-allowed disabled:opacity-50 ${variantClass} ${sizeClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function NyTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  className = '',
}: {
  tabs: ReadonlyArray<{ key: T; label: string }>;
  activeTab: T;
  onChange: (key: T) => void;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {tabs.map((tab) => {
        const active = tab.key === activeTab;
        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => onChange(tab.key)}
            className={`ny-press min-h-10 cursor-pointer whitespace-nowrap rounded-full border px-4 py-2 text-xs font-bold sm:text-sm ${
              active
                ? 'border-ny-ink bg-ny-ink text-ny-milk dark:border-ny-guava dark:bg-ny-guava dark:text-ny-ink'
                : 'border-ny-line bg-ny-card text-ny-muted hover:border-ny-field hover:bg-ny-bg hover:text-ny-text dark:hover:border-ny-lilac/60 dark:hover:bg-ny-track'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export function NyStepper({
  valueDisplay,
  onDecrement,
  onIncrement,
  disableDecrement = false,
  disableIncrement = false,
  decrementLabel,
  incrementLabel,
  className = '',
}: {
  valueDisplay: React.ReactNode;
  onDecrement: () => void;
  onIncrement: () => void;
  disableDecrement?: boolean;
  disableIncrement?: boolean;
  decrementLabel: string;
  incrementLabel: string;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <button
        type="button"
        aria-label={decrementLabel}
        disabled={disableDecrement}
        onClick={onDecrement}
        className="ny-press flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-ny-ink bg-ny-card px-3 text-base font-bold text-ny-text disabled:cursor-not-allowed disabled:opacity-40 dark:border-ny-field"
      >
        −
      </button>
      <span className="min-w-[48px] text-center font-display text-[22px] font-semibold tabular-nums text-ny-text">
        {valueDisplay}
      </span>
      <button
        type="button"
        aria-label={incrementLabel}
        disabled={disableIncrement}
        onClick={onIncrement}
        className="ny-press flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-ny-ink bg-ny-card px-3 text-base font-bold text-ny-text disabled:cursor-not-allowed disabled:opacity-40 dark:border-ny-field"
      >
        +
      </button>
    </div>
  );
}

export function NyProgressBar({
  pct,
  fillTone = 'mint',
  height = 'md',
  trackClassName = '',
  className = '',
}: {
  pct: number;
  fillTone?: 'mint' | 'guava' | 'ink';
  height?: 'sm' | 'md';
  trackClassName?: string;
  className?: string;
}) {
  const clamped = Math.min(100, Math.max(0, pct));
  const fillColor =
    fillTone === 'guava'
      ? 'bg-ny-guava'
      : fillTone === 'ink'
        ? 'bg-ny-ink dark:bg-ny-lilac'
        : 'bg-ny-mint';

  return (
    <div
      className={`ny-bar w-full overflow-hidden rounded-[9px] bg-ny-track ${
        height === 'sm' ? 'h-2' : 'h-2.5'
      } ${trackClassName} ${className}`}
    >
      <i className={fillColor} style={{ width: `${clamped}%` }} />
    </div>
  );
}

export function NyBanner({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: 'neutral' | 'mint' | 'pink' | 'ink';
  children: React.ReactNode;
  className?: string;
}) {
  const toneClass =
    tone === 'mint'
      ? 'border-ny-mint bg-ny-mint-soft text-ny-mint-text'
      : tone === 'pink'
        ? 'border-ny-blush bg-ny-pink-soft text-ny-pink-text'
        : tone === 'ink'
          ? 'border-ny-ink bg-ny-ink text-ny-milk dark:border-ny-line'
          : 'border-ny-line bg-ny-card text-ny-text';

  return (
    <div className={`rounded-[22px] border p-4 sm:p-5 ${toneClass} ${className}`}>
      {children}
    </div>
  );
}

export function NyEmptyState({
  icon,
  perchedMascot = false,
  title,
  description,
  action,
  className = '',
}: {
  icon?: React.ReactNode;
  perchedMascot?: boolean;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[22px] border-2 border-dashed border-ny-field bg-ny-card p-6 text-center sm:p-8 ${
        perchedMascot ? 'relative mt-20 pt-8' : ''
      } ${className}`}
    >
      {perchedMascot && <PeekoMascot variant="stage" mood="curious" width={120} />}
      {icon && <div className="mx-auto mb-3 flex justify-center">{icon}</div>}
      <h2 className="font-display text-lg font-semibold text-ny-text">{title}</h2>
      <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ny-muted sm:text-sm">
        {description}
      </p>
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2.5">{action}</div>}
    </div>
  );
}

export function NyCheckCircle({
  checked,
  onClick,
  ariaLabel,
  disabled = false,
}: {
  checked: boolean;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={checked}
      disabled={disabled}
      onClick={onClick}
      className="ny-press flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full disabled:opacity-50"
    >
      <span className="ny-check" data-done={checked ? 'true' : 'false'}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M3 8.5l3.2 3.2L13 4.8"
            fill="none"
            stroke="var(--ny-ink)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </button>
  );
}
