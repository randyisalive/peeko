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
import { acquireScrollLock } from '@/lib/ui/scroll-lock';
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
    const releaseLock = acquireScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      releaseLock();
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
        className="relative flex h-10 w-10 items-center justify-center rounded-full border-[1.5px] border-ny-field bg-ny-card text-ny-text transition-colors hover:border-ny-ink"
      >
        <Bell className="h-4 w-4" />
        {alerts.length > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-ny-guava px-1 text-[10px] font-bold text-ny-ink shadow-xs">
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
                  className="fixed inset-0 bg-ny-ink/60 backdrop-blur-xs"
                />
                <motion.aside
                  initial={{ x: '100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '100%' }}
                  transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                  className="relative z-10 flex h-dvh w-full max-w-md flex-col border-l border-ny-line bg-ny-card text-ny-text shadow-2xl"
                >
              <div className="flex items-center justify-between gap-2 border-b border-ny-line px-4 py-3.5 sm:px-5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-ny-pink-soft text-ny-pink-text">
                    <Bell className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-semibold text-ny-text">
                      Alerts Center
                    </h2>
                    <p className="text-[11px] text-ny-muted">
                      {alerts.length} active alert{alerts.length === 1 ? '' : 's'} for {month}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowRules((v) => !v)}
                    className={`inline-flex h-10 items-center gap-1 rounded-full border-[1.5px] px-3 text-xs font-bold transition-colors ${
                      showRules
                        ? 'border-ny-ink bg-ny-ink text-ny-milk dark:border-ny-guava dark:bg-ny-guava dark:text-ny-ink'
                        : 'border-ny-field bg-ny-card text-ny-text hover:border-ny-ink'
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Rules
                  </button>
                  <button
                    type="button"
                    aria-label="Close alerts center"
                    onClick={() => setOpen(false)}
                    className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {showRules && (
                <div className="border-b border-ny-line bg-ny-bg/60 p-4">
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
                            className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
                          />
                        </FormField>
                      )}
                    </div>

                    {ruleError && (
                      <p className="text-xs font-semibold text-ny-pink-text">
                        {ruleError}
                      </p>
                    )}

                    <MotionButton
                      type="submit"
                      disabled={ruleBusy}
                      className="ny-press inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-ny-guava px-4 text-xs font-bold text-ny-ink disabled:opacity-50"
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
                          className="flex items-center justify-between gap-2 rounded-[14px] border border-ny-line bg-ny-card px-3 py-2 text-xs"
                        >
                          <span className="min-w-0 truncate font-medium text-ny-text">
                            {formatRuleLabel(r)}
                          </span>
                          <button
                            type="button"
                            aria-label="Remove alert rule"
                            onClick={() => void handleDeleteRule(r.id)}
                            className="shrink-0 rounded-full p-1.5 text-ny-muted transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text"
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
                  <div className="rounded-[22px] border border-dashed border-ny-field p-8 text-center">
                    <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-ny-mint-text" />
                    <p className="font-display text-sm font-semibold text-ny-text">
                      All clear!
                    </p>
                    <p className="mt-1 text-xs text-ny-muted">
                      No overdue bills, budget breaches, or reconciliation issues need attention.
                    </p>
                  </div>
                ) : (
                  alerts.map((alert) => {
                    const iconClass =
                      alert.severity === 'critical'
                        ? 'text-ny-pink-text'
                        : alert.severity === 'warning'
                          ? 'text-ny-pink-text'
                          : 'text-ny-mint-text';

                    const borderClass =
                      alert.severity === 'critical'
                        ? 'border-ny-blush bg-ny-pink-soft/70'
                        : alert.severity === 'warning'
                          ? 'border-ny-field bg-ny-bg'
                          : 'border-ny-line bg-ny-bg/60';

                    return (
                      <div
                        key={alert.key}
                        className={`rounded-[20px] border p-3.5 ${borderClass}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2">
                            {alert.severity === 'info' ? (
                              <Info className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`} />
                            ) : (
                              <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`} />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-ny-text">
                                {alert.title}
                              </div>
                              <p className="mt-0.5 text-xs text-ny-muted">
                                {alert.message}
                              </p>
                              {alert.amountMinor !== undefined && (
                                <div className="mt-1 font-display text-xs font-semibold text-ny-text">
                                  {formatMoney(alert.amountMinor, currency)}
                                </div>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDismiss(alert.key)}
                            aria-label={`Dismiss ${alert.title}`}
                            className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold text-ny-muted transition-colors hover:bg-ny-card hover:text-ny-text"
                          >
                            Dismiss
                          </button>
                        </div>
                        <div className="mt-2.5 flex justify-end">
                          <Link
                            href={alert.href}
                            onClick={() => setOpen(false)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-ny-pink-text hover:underline"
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
                <div className="border-t border-ny-line px-4 py-3">
                  <button
                    type="button"
                    onClick={() => void handleResetDismissals()}
                    className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-ny-muted transition-colors hover:text-ny-text"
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
