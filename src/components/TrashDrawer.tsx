'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Trash2, X } from 'lucide-react';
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
      <div className="mb-4 flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-pink-soft text-ny-pink-text">
            <Trash2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-ny-text">
              Deleted Transactions (Trash)
            </h2>
            <p className="text-xs text-ny-muted">
              Items stay recoverable for 30 days. Restoring automatically recalculates account balances.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {items.length > 0 && (
            <MotionButton
              type="button"
              disabled={busyId !== null}
              onClick={() => void handleRestore(items.map((i) => i.id))}
              className="ny-press hidden min-h-10 items-center gap-1.5 rounded-full bg-ny-guava px-4 py-1.5 text-xs font-bold text-ny-ink disabled:opacity-50 sm:inline-flex"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore All ({items.length})
            </MotionButton>
          )}
          <button
            type="button"
            aria-label="Dismiss trash drawer"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {items.length > 0 && (
        <div className="mb-3 flex justify-end sm:hidden">
          <MotionButton
            type="button"
            disabled={busyId !== null}
            onClick={() => void handleRestore(items.map((i) => i.id))}
            className="ny-press inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ny-guava px-4 py-1.5 text-xs font-bold text-ny-ink disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore All ({items.length})
          </MotionButton>
        </div>
      )}

      {message && (
        <div className="mb-3 rounded-[14px] bg-ny-mint-soft px-3 py-2 text-xs font-semibold text-ny-mint-text">
          {message}
        </div>
      )}

      {isLoading ? (
        <div className="h-28 animate-pulse rounded-[16px] bg-ny-track" />
      ) : items.length === 0 ? (
        <div className="rounded-[22px] border border-dashed border-ny-field p-8 text-center text-xs text-ny-muted">
          Trash is empty. Deleted transactions appear here for 30 days before permanent removal.
        </div>
      ) : (
        <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-2 rounded-[16px] border border-ny-line bg-ny-bg/60 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ny-text">
                    {item.description}
                  </span>
                  <span className="rounded-full bg-ny-track px-2 py-0.5 text-[10px] font-bold text-ny-muted">
                    {item.daysRemaining}d left
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-ny-muted">
                  {item.date} · {item.categoryName} · {item.accountName}
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                <span className="font-display font-semibold tabular-nums text-ny-text">
                  {formatMoney(item.amount, currency)}
                </span>
                <div className="flex items-center gap-1.5">
                  <MotionButton
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void handleRestore([item.id])}
                    className="ny-press inline-flex h-10 items-center gap-1 rounded-full bg-ny-mint px-3.5 text-[11px] font-bold text-ny-ink disabled:opacity-50"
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
                    className="flex h-10 w-10 items-center justify-center rounded-full border-[1.5px] border-ny-field bg-ny-card text-ny-muted transition-colors hover:border-ny-guava hover:bg-ny-pink-soft hover:text-ny-pink-text"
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
          className="min-h-10 rounded-full border-[1.5px] border-ny-field bg-ny-card px-4 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
        >
          Close
        </button>
      </div>
    </AnimatedModal>
  );
}
