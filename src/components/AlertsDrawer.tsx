'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ExternalLink,
  Info,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { formatMoney, toMinor } from '@/lib/finance/currency';
import type { EvaluatedAlert } from '@/lib/finance/alerts';
import { fetchJson, queryKeys } from '@/lib/query/keys';
import { useFinance } from './FinanceContext';
import { CurrencyInput, FormField, RadixSelect } from './form';
import { MotionButton } from './MotionPrimitives';

interface AlertRuleRow {
  id: number;
  profileId: number;
  ruleType: 'large_expense' | 'upcoming_bill_days' | 'category_threshold_pct';
  thresholdValue: number;
  isActive: boolean;
}

export function AlertsDrawer() {
  const { month, activeProfileId, currency } = useFinance();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [showRules, setShowRules] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);
  const [ruleType, setRuleType] = useState<'large_expense' | 'upcoming_bill_days' | 'category_threshold_pct'>('large_expense');
  const [thresholdInput, setThresholdInput] = useState('250');
  const [ruleBusy, setRuleBusy] = useState(false);
  const [ruleError, setRuleError] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: queryKeys.alerts(activeProfileId, month),
    queryFn: () =>
      fetchJson<{
        alerts: EvaluatedAlert[];
        currency: string;
        dismissedCount: number;
      }>(`/api/alerts?month=${encodeURIComponent(month)}&profileId=${activeProfileId}`),
    staleTime: 30_000,
  });

  const { data: rulesData } = useQuery({
    queryKey: queryKeys.alertRules(activeProfileId),
    queryFn: () =>
      fetchJson<{ rules: AlertRuleRow[] }>(`/api/alerts/rules?profileId=${activeProfileId}`),
    enabled: open && showRules,
  });

  const alerts = data?.alerts ?? [];
  const dismissedCount = data?.dismissedCount ?? 0;
  const rules = rulesData?.rules ?? [];

  async function invalidateAlerts() {
    await queryClient.invalidateQueries({ queryKey: queryKeys.alerts(activeProfileId, month) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.alertRules(activeProfileId) });
  }

  async function handleDismiss(alertKey: string) {
    await fetch('/api/alerts/dismiss', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ alertKey }),
    });
    await invalidateAlerts();
  }

  async function handleResetDismissals() {
    await fetch('/api/alerts/dismiss', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resetAll: true }),
    });
    await invalidateAlerts();
  }

  async function handleCreateRule(e: React.FormEvent) {
    e.preventDefault();
    setRuleError(null);
    const val =
      ruleType === 'large_expense'
        ? toMinor(thresholdInput)
        : Math.max(1, Math.round(Number(thresholdInput) || 0));

    if (val <= 0) {
      setRuleError('Enter a threshold value greater than zero.');
      return;
    }
    if (ruleType === 'category_threshold_pct' && val > 200) {
      setRuleError('Percentage threshold should be between 1 and 200.');
      return;
    }

    setRuleBusy(true);
    try {
      const res = await fetch('/api/alerts/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: activeProfileId > 0 ? activeProfileId : 1,
          ruleType,
          thresholdValue: val,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setRuleError(err.error || 'Failed to add rule');
        return;
      }
      await invalidateAlerts();
    } finally {
      setRuleBusy(false);
    }
  }

  async function handleDeleteRule(id: number) {
    await fetch('/api/alerts/rules', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    await invalidateAlerts();
  }

  function formatRuleLabel(r: AlertRuleRow): string {
    if (r.ruleType === 'large_expense') {
      return `Single expense ≥ ${formatMoney(r.thresholdValue, currency)}`;
    }
    if (r.ruleType === 'upcoming_bill_days') {
      return `Upcoming bills within ${r.thresholdValue} days`;
    }
    return `Category budget ≥ ${r.thresholdValue}%`;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open alerts center"
        title="Alerts & Notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 sm:h-10 sm:w-10"
      >
        <Bell className="h-4 w-4" />
        {alerts.length > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white shadow-xs">
            {alerts.length > 99 ? '99+' : alerts.length}
          </span>
        )}
      </button>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <div className="fixed inset-0 z-50 flex justify-end">
                <motion.div
                  data-testid="alerts-drawer-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setOpen(false)}
                  className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
                />
                <motion.aside
                  initial={{ x: '100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '100%' }}
                  transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                  className="relative z-10 flex h-dvh w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
                >
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800 sm:px-5">
                <div className="flex items-center gap-2">
                  <Bell className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      Alerts Center
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {alerts.length} active alert{alerts.length === 1 ? '' : 's'} for {month}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowRules((v) => !v)}
                    className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-medium transition ${
                      showRules
                        ? 'border-sky-500 bg-sky-50 text-sky-700 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Rules
                  </button>
                  <button
                    type="button"
                    aria-label="Close alerts center"
                    onClick={() => setOpen(false)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {showRules && (
                <div className="border-b border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                  <form onSubmit={handleCreateRule} className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
                      <FormField label="Alert Rule Type">
                        <RadixSelect
                          size="sm"
                          value={ruleType}
                          onValueChange={(v) => {
                            const next = v as typeof ruleType;
                            setRuleType(next);
                            setThresholdInput(
                              next === 'large_expense'
                                ? '250'
                                : next === 'upcoming_bill_days'
                                  ? '7'
                                  : '80'
                            );
                          }}
                          options={[
                            { value: 'large_expense', label: 'Large Expense Over' },
                            { value: 'upcoming_bill_days', label: 'Bill Due Within (Days)' },
                            { value: 'category_threshold_pct', label: 'Budget % Threshold' },
                          ]}
                        />
                      </FormField>

                      {ruleType === 'large_expense' ? (
                        <FormField label="Amount Threshold">
                          <CurrencyInput
                            currency={currency}
                            value={thresholdInput}
                            onChange={setThresholdInput}
                          />
                        </FormField>
                      ) : (
                        <FormField
                          label={ruleType === 'upcoming_bill_days' ? 'Days Ahead' : 'Percent (%)'}
                        >
                          <input
                            type="number"
                            min={1}
                            max={ruleType === 'category_threshold_pct' ? 200 : 90}
                            value={thresholdInput}
                            onChange={(e) => setThresholdInput(e.target.value)}
                            className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
                          />
                        </FormField>
                      )}
                    </div>

                    {ruleError && (
                      <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                        {ruleError}
                      </p>
                    )}

                    <MotionButton
                      type="submit"
                      disabled={ruleBusy}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {ruleBusy ? 'Adding...' : 'Add Alert Rule'}
                    </MotionButton>
                  </form>

                  {rules.length > 0 && (
                    <ul className="mt-3 space-y-1.5">
                      {rules.map((r) => (
                        <li
                          key={r.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          <span className="min-w-0 truncate text-slate-700 dark:text-slate-200">
                            {formatRuleLabel(r)}
                          </span>
                          <button
                            type="button"
                            aria-label="Remove alert rule"
                            onClick={() => void handleDeleteRule(r.id)}
                            className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex-1 space-y-2.5 overflow-y-auto p-4 sm:p-5">
                {alerts.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center dark:border-slate-800">
                    <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-500" />
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      All clear!
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      No overdue bills, budget breaches, or reconciliation issues need attention.
                    </p>
                  </div>
                ) : (
                  alerts.map((alert) => {
                    const iconClass =
                      alert.severity === 'critical'
                        ? 'text-rose-600 dark:text-rose-400'
                        : alert.severity === 'warning'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-sky-600 dark:text-sky-400';

                    const borderClass =
                      alert.severity === 'critical'
                        ? 'border-rose-200 bg-rose-50/70 dark:border-rose-900/80 dark:bg-rose-950/30'
                        : alert.severity === 'warning'
                          ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900/80 dark:bg-amber-950/30'
                          : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50';

                    return (
                      <div
                        key={alert.key}
                        className={`rounded-2xl border p-3.5 ${borderClass}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2">
                            {alert.severity === 'info' ? (
                              <Info className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`} />
                            ) : (
                              <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`} />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                {alert.title}
                              </div>
                              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                                {alert.message}
                              </p>
                              {alert.amountMinor !== undefined && (
                                <div className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-200">
                                  {formatMoney(alert.amountMinor, currency)}
                                </div>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDismiss(alert.key)}
                            aria-label={`Dismiss ${alert.title}`}
                            className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-white/80 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            Dismiss
                          </button>
                        </div>
                        <div className="mt-2.5 flex justify-end">
                          <Link
                            href={alert.href}
                            onClick={() => setOpen(false)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:underline dark:text-sky-300"
                          >
                            Review
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {dismissedCount > 0 && (
                <div className="border-t border-slate-200 px-4 py-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => void handleResetDismissals()}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore {dismissedCount} dismissed alert{dismissedCount === 1 ? '' : 's'}
                  </button>
                </div>
              )}
              </motion.aside>
            </div>
          )}
        </AnimatePresence>,
          document.body
        )}
    </>
  );
}
