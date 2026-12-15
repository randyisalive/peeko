'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, ExternalLink, FileText, Loader2, RefreshCw, X } from 'lucide-react';
import { RadixSegmentedControl } from '@/components/form';
import { PeekoMascot } from '@/components/ny/PeekoMascot';
import { NyButton } from '@/components/ny/ui';
import { formatMoney } from '@/lib/finance/currency';
import {
  buildSpendingReportData,
  getIsoWeekRange,
  type SpendingReportPeriod,
  type SpendingReportTransaction,
} from '@/lib/finance/spending-report';
import { fetchJson } from '@/lib/query/keys';

interface SpendingPdfModalProps {
  period: SpendingReportPeriod;
  selectedDate: string;
  activeProfileId: number;
  currency: string;
  categories: Array<{ id: number; name: string; color: string }>;
  ownerName?: string | null;
  onPeriodChange: (period: SpendingReportPeriod) => void;
  onClose: () => void;
}

export function SpendingPdfModal({
  period,
  selectedDate,
  activeProfileId,
  currency,
  categories,
  ownerName,
  onPeriodChange,
  onClose,
}: SpendingPdfModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const { from, to } = useMemo(() => {
    if (period === 'weekly') {
      const range = getIsoWeekRange(selectedDate);
      return { from: range.from, to: range.to };
    }
    return { from: selectedDate, to: selectedDate };
  }, [period, selectedDate]);

  const {
    data: txData,
    isLoading: txLoading,
    isFetching: txFetching,
    error: txError,
    refetch: refetchTx,
  } = useQuery({
    queryKey: ['pdf-report-transactions', from, to, activeProfileId],
    queryFn: () =>
      fetchJson<{ transactions: SpendingReportTransaction[] }>(
        `/api/transactions?from=${from}&to=${to}&profileId=${activeProfileId}`
      ),
  });

  const categoryColors = useMemo(
    () => new Map<number | null, string>(categories.map((c) => [c.id, c.color])),
    [categories]
  );

  const report = useMemo(
    () =>
      buildSpendingReportData({
        period,
        selectedDate,
        transactions: txData?.transactions ?? [],
        defaultCurrency: currency,
        categoryColors,
        ownerName,
      }),
    [period, selectedDate, txData?.transactions, currency, categoryColors, ownerName]
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (txLoading || txFetching || txError || !txData) {
      return;
    }

    let cancelled = false;

    setPdfGenerating(true);
    setPdfError(null);

    (async () => {
      try {
        const { generateSpendingPdfBlob } = await import(
          '@/components/pdf/generate-spending-pdf'
        );
        const blob = await generateSpendingPdfBlob(report);
        const nextUrl = URL.createObjectURL(blob);
        if (cancelled) {
          URL.revokeObjectURL(nextUrl);
          return;
        }
        setBlobUrl(nextUrl);
      } catch (err) {
        if (cancelled) return;
        setPdfError(err instanceof Error ? err.message : 'Failed to build PDF report.');
      } finally {
        if (!cancelled) setPdfGenerating(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [report, txData, txLoading, txFetching, txError, retryCount]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  function handleDownload() {
    if (!blobUrl) return;
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = report.filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  const busy = txLoading || txFetching || pdfGenerating;
  const ready = !busy && !txError && !pdfError && Boolean(blobUrl);

  const primaryExpense = report.expenseTotals[0];
  const primaryIncome = report.incomeTotals[0];
  const primaryNet = report.netTotals[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spending-pdf-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3 backdrop-blur-xs sm:p-5"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[26px] border border-ny-line bg-ny-card text-ny-text shadow-2xl">
        {/* Header */}
        <div className="flex flex-col gap-3 border-b border-ny-line bg-ny-bg/60 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <PeekoMascot variant="icon" size={44} rimTone="guava" label="Peeko mascot" />
            <div className="min-w-0">
              <h2
                id="spending-pdf-modal-title"
                className="truncate font-display text-lg font-semibold text-ny-text sm:text-xl"
              >
                {period === 'daily' ? 'Daily PDF Report' : 'Weekly PDF Report'}
              </h2>
              <p className="truncate text-xs text-ny-muted">{report.periodLabel}</p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <RadixSegmentedControl
              size="sm"
              ariaLabel="Report period"
              value={period}
              onValueChange={onPeriodChange}
              options={[
                { value: 'daily', label: 'Daily' },
                { value: 'weekly', label: 'Weekly' },
              ]}
            />
            <button
              type="button"
              aria-label="Close report"
              onClick={onClose}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ny-line bg-ny-card text-ny-muted transition-colors hover:text-ny-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 gap-2 border-b border-ny-line bg-ny-card px-4 py-3 sm:grid-cols-4 sm:px-6">
          <div className="rounded-xl border border-ny-line bg-ny-bg/60 px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-ny-muted">
              Total Spent
            </p>
            <p className="mt-0.5 truncate font-display text-sm font-semibold tabular-nums text-ny-text">
              {primaryExpense
                ? formatMoney(primaryExpense.amount, primaryExpense.currency)
                : formatMoney(0, currency)}
            </p>
          </div>
          <div className="rounded-xl border border-ny-line bg-ny-bg/60 px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-ny-muted">
              Income
            </p>
            <p className="mt-0.5 truncate font-display text-sm font-semibold tabular-nums text-ny-mint-text">
              {primaryIncome
                ? formatMoney(primaryIncome.amount, primaryIncome.currency)
                : formatMoney(0, currency)}
            </p>
          </div>
          <div className="rounded-xl border border-ny-line bg-ny-bg/60 px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-ny-muted">
              Net Flow
            </p>
            <p
              className={`mt-0.5 truncate font-display text-sm font-semibold tabular-nums ${
                (primaryNet?.amount ?? 0) >= 0 ? 'text-ny-mint-text' : 'text-ny-pink-text'
              }`}
            >
              {primaryNet
                ? formatMoney(primaryNet.amount, primaryNet.currency, { signed: true })
                : formatMoney(0, currency)}
            </p>
          </div>
          <div className="rounded-xl border border-ny-line bg-ny-bg/60 px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-ny-muted">
              Transactions
            </p>
            <p className="mt-0.5 font-display text-sm font-semibold tabular-nums text-ny-text">
              {report.transactionCount}
            </p>
          </div>
        </div>

        {/* Preview Body */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-ny-bg/40 p-4 sm:p-5">
          {busy && (
            <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-ny-line bg-ny-card/80 p-6 text-center sm:h-[55vh]">
              <Loader2 className="h-7 w-7 animate-spin text-ny-guava" />
              <div>
                <p className="font-display text-base font-semibold text-ny-text">
                  {txLoading || txFetching
                    ? 'Loading period transactions…'
                    : 'Building your Peeko PDF report…'}
                </p>
                <p className="mt-1 text-xs text-ny-muted">
                  Rendering charts, category bars, and transaction tables.
                </p>
              </div>
            </div>
          )}

          {!busy && (txError || pdfError) && (
            <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-ny-blush/70 bg-ny-pink-soft/50 p-6 text-center">
              <p className="font-display text-base font-semibold text-ny-pink-text">
                Could not generate PDF report
              </p>
              <p className="max-w-md text-xs text-ny-muted">
                {pdfError ||
                  (txError instanceof Error
                    ? txError.message
                    : 'Unable to load transactions for this period.')}
              </p>
              <NyButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (txError) {
                    void refetchTx();
                  } else {
                    setRetryCount((c) => c + 1);
                  }
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </NyButton>
            </div>
          )}

          {ready && blobUrl && (
            <>
              <iframe
                src={blobUrl}
                title={report.title}
                className="hidden h-[56vh] w-full rounded-2xl border border-ny-line bg-white shadow-inner sm:block"
              />
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-ny-line bg-ny-card p-6 text-center sm:hidden">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ny-pink-soft text-ny-guava">
                  <FileText className="h-6 w-6" />
                </span>
                <div>
                  <p className="font-display text-base font-semibold text-ny-text">
                    PDF Report Ready
                  </p>
                  <p className="mt-1 text-xs text-ny-muted">
                    Includes {period === 'weekly' ? '7-day trend bars, ' : 'cash flow bars, '}
                    category donut chart, breakdown bars, and {report.rows.length}{' '}
                    {report.rows.length === 1 ? 'transaction' : 'transactions'}.
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ny-line bg-ny-card px-4 py-3 sm:px-6">
          <p className="hidden text-[11px] text-ny-muted sm:block">{report.filename}</p>
          <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
            <NyButton type="button" variant="outline" size="sm" onClick={onClose}>
              Close
            </NyButton>
            {ready && blobUrl && (
              <a
                href={blobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ny-press inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-ny-field bg-ny-card px-4 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open PDF
              </a>
            )}
            <NyButton
              type="button"
              size="sm"
              onClick={handleDownload}
              disabled={!ready}
            >
              <Download className="h-4 w-4" />
              Download PDF
            </NyButton>
          </div>
        </div>
      </div>
    </div>
  );
}
