'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Trash2 } from 'lucide-react';
import { formatMoney } from '@/lib/finance/currency';
import { fetchJson, invalidateAllFinanceQueries, queryKeys } from '@/lib/query/keys';
import { useFinance } from './FinanceContext';
import { AnimatedModal, MotionButton } from './MotionPrimitives';

interface TrashedTxItem {
  id: number;
  date: string;
  amount: number;
  type: string;
  description: string;
  categoryName: string;
  accountName: string;
  deletedAt: string;
  daysRemaining: number;
}

interface TrashDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function TrashDrawer({ open, onClose }: TrashDrawerProps) {
  const { activeProfileId, currency, bumpDataVersion } = useFinance();
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<number | 'all' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.trash(activeProfileId),
    queryFn: () =>
      fetchJson<{ transactions: TrashedTxItem[]; retentionDays: number }>(
        `/api/transactions/trash?profileId=${activeProfileId}`
      ),
    enabled: open,
  });

  const items = data?.transactions ?? [];

  async function handleRestore(ids: number[]) {
    if (ids.length === 0) return;
    setBusyId(ids.length === 1 ? ids[0] : 'all');
    setMessage(null);
    try {
      const res = await fetch('/api/transactions/trash/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        restoredCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setMessage(json.error || 'Failed to restore transaction(s).');
        return;
      }
      setMessage(`Restored ${json.restoredCount ?? ids.length} transaction(s) and updated balances.`);
      await invalidateAllFinanceQueries(queryClient);
      bumpDataVersion();
    } finally {
      setBusyId(null);
    }
  }

  async function handlePurge(ids: number[]) {
    if (ids.length === 0) return;
    setBusyId(ids.length === 1 ? ids[0] : 'all');
    setMessage(null);
    try {
      const res = await fetch('/api/transactions/trash', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      if (!res.ok) {
        setMessage('Failed to permanently delete item(s).');
        return;
      }
      setMessage('Permanently removed from Trash.');
      await invalidateAllFinanceQueries(queryClient);
      bumpDataVersion();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AnimatedModal open={open} onClose={onClose} maxWidthClass="max-w-2xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trash2 className="h-5 w-5 text-slate-500 dark:text-slate-400" />
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Deleted Transactions (Trash)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Items stay recoverable for 30 days. Restoring automatically recalculates account balances.
            </p>
          </div>
        </div>
        {items.length > 0 && (
          <MotionButton
            type="button"
            disabled={busyId !== null}
            onClick={() => void handleRestore(items.map((i) => i.id))}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore All ({items.length})
          </MotionButton>
        )}
      </div>

      {message && (
        <div className="mb-3 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {message}
        </div>
      )}

      {isLoading ? (
        <div className="h-28 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Trash is empty. Deleted transactions appear here for 30 days before permanent removal.
        </div>
      ) : (
        <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {item.description}
                  </span>
                  <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                    {item.daysRemaining}d left
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {item.date} · {item.categoryName} · {item.accountName}
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {formatMoney(item.amount, currency)}
                </span>
                <div className="flex items-center gap-1.5">
                  <MotionButton
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void handleRestore([item.id])}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore
                  </MotionButton>
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void handlePurge([item.id])}
                    title="Delete forever"
                    aria-label={`Permanently delete ${item.description}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="min-h-10 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Close
        </button>
      </div>
    </AnimatedModal>
  );
}
