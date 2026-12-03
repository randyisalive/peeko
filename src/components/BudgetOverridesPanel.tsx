'use client';

import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarRange, Copy, RotateCcw } from 'lucide-react';
import { formatMoney, fromMinor, toMinor } from '@/lib/finance/currency';
import { invalidateAllFinanceQueries } from '@/lib/query/keys';
import { useFinance } from './FinanceContext';
import { CurrencyInput } from './form';
import { MotionButton } from './MotionPrimitives';

export interface BudgetCategoryItem {
  id: number;
  name: string;
  type: string;
  monthlyBudget: number;
  baseBudgetMinor?: number;
  overrideBudgetMinor?: number | null;
  isOverridden?: boolean;
  carryOverMinor?: number;
  effectiveBudgetMinor?: number;
  color: string;
}

interface BudgetOverridesPanelProps {
  month: string;
  categories: BudgetCategoryItem[];
}

export function BudgetOverridesPanel({ month, categories }: BudgetOverridesPanelProps) {
  const { activeProfileId, currency, bumpDataVersion } = useFinance();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [copyBusy, setCopyBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const expenseCategories = categories.filter((c) => c.type === 'expense');
  const overriddenCount = expenseCategories.filter((c) => c.isOverridden).length;
  const effectiveProfile = activeProfileId > 0 ? activeProfileId : 1;

  async function refreshAll() {
    await invalidateAllFinanceQueries(queryClient);
    bumpDataVersion();
  }

  async function handleCopyPrevious() {
    setCopyBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/budget-overrides/copy-previous', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month, profileId: effectiveProfile }),
      });
      const json = (await res.json()) as {
        copiedCount?: number;
        previousMonth?: string;
        error?: string;
      };
      if (!res.ok) {
        setStatusMsg(json.error || 'Failed to copy overrides.');
        return;
      }
      setStatusMsg(
        json.copiedCount && json.copiedCount > 0
          ? `Copied ${json.copiedCount} override(s) from ${json.previousMonth}.`
          : `No overrides found in ${json.previousMonth} to copy.`
      );
      await refreshAll();
    } finally {
      setCopyBusy(false);
    }
  }

  async function handleSaveOverride(cat: BudgetCategoryItem) {
    const raw = drafts[cat.id];
    const amountMinor = toMinor(
      raw !== undefined
        ? raw
        : String(fromMinor(cat.overrideBudgetMinor ?? cat.monthlyBudget))
    );
    if (amountMinor < 0) return;
    setBusyId(cat.id);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/budget-overrides', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: effectiveProfile,
          categoryId: cat.id,
          month,
          amount: amountMinor,
        }),
      });
      if (!res.ok) {
        setStatusMsg('Failed to save monthly override.');
        return;
      }
      setStatusMsg(`Updated ${cat.name} budget for ${month}.`);
      await refreshAll();
    } finally {
      setBusyId(null);
    }
  }

  async function handleResetOverride(cat: BudgetCategoryItem) {
    setBusyId(cat.id);
    setStatusMsg(null);
    try {
      await fetch('/api/budget-overrides', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: effectiveProfile,
          categoryId: cat.id,
          month,
        }),
      });
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[cat.id];
        return next;
      });
      setStatusMsg(`Reset ${cat.name} to default budget.`);
      await refreshAll();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="rounded-[22px] border border-ny-line bg-ny-card p-5 shadow-(--ny-shadow-card)">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-pink-soft text-ny-pink-text">
            <CalendarRange className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-sm font-semibold text-ny-text">
                Seasonal &amp; Monthly Budget Overrides ({month})
              </h3>
              {overriddenCount > 0 && (
                <span className="rounded-full bg-ny-pink-soft px-2.5 py-0.5 text-[11px] font-bold text-ny-pink-text">
                  {overriddenCount} active
                </span>
              )}
            </div>
            <p className="text-xs text-ny-muted">
              Adjust budgets for just {month} (holidays, travel, annual bills) without altering your default baseline.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <MotionButton
            type="button"
            disabled={copyBusy}
            onClick={() => void handleCopyPrevious()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border-[1.5px] border-ny-field bg-ny-card px-4 py-1.5 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink disabled:opacity-50"
          >
            <Copy className="h-3.5 w-3.5" />
            {copyBusy ? 'Copying...' : "Copy previous month's overrides"}
          </MotionButton>
          <MotionButton
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ny-ink px-4 py-1.5 text-xs font-bold text-ny-milk transition-colors dark:border-[1.5px] dark:border-ny-field dark:bg-ny-track dark:text-ny-text dark:hover:border-ny-lilac"
          >
            {expanded ? 'Hide Overrides Editor' : 'Customize This Month'}
          </MotionButton>
        </div>
      </div>

      {statusMsg && (
        <div className="mt-3 rounded-[14px] bg-ny-mint-soft px-3 py-2 text-xs font-semibold text-ny-mint-text">
          {statusMsg}
        </div>
      )}

      {expanded && (
        <div className="mt-4 divide-y divide-ny-line rounded-[18px] border border-ny-line">
          {expenseCategories.map((cat) => {
            const currentVal =
              drafts[cat.id] ??
              String(fromMinor(cat.overrideBudgetMinor ?? cat.monthlyBudget));
            const isOverridden = Boolean(cat.isOverridden);
            return (
              <div
                key={cat.id}
                className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="text-xs font-bold text-ny-text">
                      {cat.name}
                    </span>
                    {isOverridden && (
                      <span className="rounded-full bg-ny-pink-soft px-2 py-0.5 text-[10px] font-bold text-ny-pink-text">
                        Overridden
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] tabular-nums text-ny-muted">
                    Default: {formatMoney(cat.baseBudgetMinor ?? cat.monthlyBudget, currency)}
                    {(cat.carryOverMinor ?? 0) > 0 &&
                      ` · Rollover: +${formatMoney(cat.carryOverMinor ?? 0, currency)}`}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
                    <CurrencyInput
                      ariaLabel={`${cat.name} override for ${month}`}
                      currency={currency}
                      value={currentVal}
                      onChange={(val) =>
                        setDrafts((prev) => ({ ...prev, [cat.id]: val }))
                      }
                    />
                  </div>
                  <MotionButton
                    type="button"
                    disabled={busyId === cat.id}
                    onClick={() => void handleSaveOverride(cat)}
                    className="ny-press h-10 rounded-full bg-ny-guava px-4 text-xs font-bold text-ny-ink disabled:opacity-50"
                  >
                    {busyId === cat.id ? 'Saving...' : 'Set'}
                  </MotionButton>
                  {isOverridden && (
                    <button
                      type="button"
                      disabled={busyId === cat.id}
                      onClick={() => void handleResetOverride(cat)}
                      title="Reset to default"
                      className="inline-flex h-10 items-center gap-1 rounded-full border-[1.5px] border-ny-field bg-ny-card px-3 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
