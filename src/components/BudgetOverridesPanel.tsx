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
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <CalendarRange className="h-5 w-5 shrink-0 text-amber-500" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Seasonal &amp; Monthly Budget Overrides ({month})
              </h3>
              {overriddenCount > 0 && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                  {overriddenCount} active
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Adjust budgets for just {month} (holidays, travel, annual bills) without altering your default baseline.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <MotionButton
            type="button"
            disabled={copyBusy}
            onClick={() => void handleCopyPrevious()}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Copy className="h-3.5 w-3.5" />
            {copyBusy ? 'Copying...' : "Copy previous month's overrides"}
          </MotionButton>
          <MotionButton
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/70"
          >
            {expanded ? 'Hide Overrides Editor' : 'Customize This Month'}
          </MotionButton>
        </div>
      </div>

      {statusMsg && (
        <div className="mt-3 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {statusMsg}
        </div>
      )}

      {expanded && (
        <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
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
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {cat.name}
                    </span>
                    {isOverridden && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                        Overridden
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Default: {formatMoney(cat.baseBudgetMinor ?? cat.monthlyBudget, currency)}
                    {(cat.carryOverMinor ?? 0) > 0 &&
                      ` · Rollover: +${formatMoney(cat.carryOverMinor ?? 0, currency)}`}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-36">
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
                    className="h-11 rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                  >
                    {busyId === cat.id ? 'Saving...' : 'Set'}
                  </MotionButton>
                  {isOverridden && (
                    <button
                      type="button"
                      disabled={busyId === cat.id}
                      onClick={() => void handleResetOverride(cat)}
                      title="Reset to default"
                      className="inline-flex h-11 items-center gap-1 rounded-xl border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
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
