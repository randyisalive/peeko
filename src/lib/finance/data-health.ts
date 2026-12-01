export interface DataHealthTransactionInput {
  id: number;
  date: string;
  description: string;
  type: string;
  categoryId: number | null;
  accountId: number | null;
  toAccountId: number | null;
  deletedAt?: string | null;
}

export interface DataHealthFxRateInput {
  currency: string;
  rateToBase: number;
  updatedAt: string;
}

export interface DataHealthIssueSample {
  id: number;
  label: string;
  detail: string;
}

export interface DataHealthReport {
  uncategorizedCount: number;
  uncategorizedSamples: DataHealthIssueSample[];
  orphanedTransferCount: number;
  orphanedTransferSamples: DataHealthIssueSample[];
  staleFxCount: number;
  staleFxCurrencies: Array<{ currency: string; updatedAt: string; ageDays: number }>;
  totalIssues: number;
  checkedAt: string;
}

/**
 * Inspects active ledger records and FX rates to surface data quality issues
 * (uncategorized transactions, orphaned transfer legs, stale FX rates >30 days old).
 */
export function analyzeDataHealth(input: {
  transactions: DataHealthTransactionInput[];
  fxRates: DataHealthFxRateInput[];
  baseCurrency: string;
  accountIds?: Set<number>;
  now?: Date;
  staleAfterDays?: number;
}): DataHealthReport {
  const now = input.now ?? new Date();
  const staleAfterDays = input.staleAfterDays ?? 30;
  const activeTxs = input.transactions.filter((t) => !t.deletedAt);

  const uncategorizedSamples: DataHealthIssueSample[] = [];
  let uncategorizedCount = 0;

  const orphanedTransferSamples: DataHealthIssueSample[] = [];
  let orphanedTransferCount = 0;

  for (const tx of activeTxs) {
    if (tx.type !== 'transfer' && tx.categoryId === null) {
      uncategorizedCount += 1;
      if (uncategorizedSamples.length < 10) {
        uncategorizedSamples.push({
          id: tx.id,
          label: tx.description,
          detail: `${tx.date} (${tx.type})`,
        });
      }
    }

    if (tx.type === 'transfer') {
      const missingSource = tx.accountId === null;
      const missingDest = tx.toAccountId === null;
      const sameAccount = tx.accountId !== null && tx.accountId === tx.toAccountId;
      const unknownAccount =
        input.accountIds !== undefined &&
        ((tx.accountId !== null && !input.accountIds.has(tx.accountId)) ||
          (tx.toAccountId !== null && !input.accountIds.has(tx.toAccountId)));

      if (missingSource || missingDest || sameAccount || unknownAccount) {
        orphanedTransferCount += 1;
        if (orphanedTransferSamples.length < 10) {
          orphanedTransferSamples.push({
            id: tx.id,
            label: tx.description,
            detail: sameAccount
              ? `${tx.date}: source and destination are identical`
              : `${tx.date}: missing or deleted transfer account`,
          });
        }
      }
    }
  }

  const staleFxCurrencies: Array<{ currency: string; updatedAt: string; ageDays: number }> = [];
  const baseUpper = input.baseCurrency.toUpperCase();
  for (const fx of input.fxRates) {
    if (fx.currency.toUpperCase() === baseUpper) continue;
    const parsed = Date.parse(fx.updatedAt);
    const ageDays = Number.isFinite(parsed)
      ? Math.max(0, Math.floor((now.getTime() - parsed) / 86_400_000))
      : staleAfterDays + 1;
    if (ageDays > staleAfterDays) {
      staleFxCurrencies.push({
        currency: fx.currency,
        updatedAt: fx.updatedAt,
        ageDays,
      });
    }
  }

  const staleFxCount = staleFxCurrencies.length;

  return {
    uncategorizedCount,
    uncategorizedSamples,
    orphanedTransferCount,
    orphanedTransferSamples,
    staleFxCount,
    staleFxCurrencies,
    totalIssues: uncategorizedCount + orphanedTransferCount + staleFxCount,
    checkedAt: now.toISOString(),
  };
}
