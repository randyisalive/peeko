export interface SubscriptionTxInput {
  date: string; // YYYY-MM-DD
  amount: number; // positive minor units
  type: string;
  description: string;
}

export interface PriceHikeAlert {
  merchant: string;
  previousAmount: number;
  latestAmount: number;
  increaseAmount: number;
  increasePct: number;
  annualizedExtraCost: number;
  latestMonth: string;
}

export interface DuplicateChargeAlert {
  merchant: string;
  month: string;
  amount: number;
  occurrences: number;
}

export interface SubscriptionAnomalyReport {
  priceHikes: PriceHikeAlert[];
  duplicateCharges: DuplicateChargeAlert[];
  totalMonthlyRecurringCommitments: number;
  activeRecurringCount: number;
}

function normalizeMerchant(desc: string): string {
  return desc
    .toLowerCase()
    .replace(/#\d+/g, '')
    .replace(/\b\d{4,}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectSubscriptionAnomalies(
  transactions: SubscriptionTxInput[],
  recurringItems: Array<{ amount: number; type: string; frequency: string; isActive: boolean }>
): SubscriptionAnomalyReport {
  const expenses = transactions
    .filter((t) => t.type === 'expense' && t.amount > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  // Group by normalized merchant -> month -> amounts
  const byMerchant = new Map<string, { displayName: string; byMonth: Map<string, number[]> }>();

  for (const tx of expenses) {
    const key = normalizeMerchant(tx.description);
    if (!key) continue;
    const month = tx.date.slice(0, 7);
    const entry = byMerchant.get(key) ?? {
      displayName: tx.description.trim(),
      byMonth: new Map<string, number[]>(),
    };
    const arr = entry.byMonth.get(month) ?? [];
    arr.push(tx.amount);
    entry.byMonth.set(month, arr);
    byMerchant.set(key, entry);
  }

  const priceHikes: PriceHikeAlert[] = [];
  const duplicateCharges: DuplicateChargeAlert[] = [];

  for (const entry of byMerchant.values()) {
    const months = Array.from(entry.byMonth.keys()).sort();

    // Duplicate check within the same month
    for (const m of months) {
      const amounts = entry.byMonth.get(m) ?? [];
      if (amounts.length < 2) continue;
      const counts = new Map<number, number>();
      for (const a of amounts) {
        counts.set(a, (counts.get(a) ?? 0) + 1);
      }
      for (const [amt, occ] of counts.entries()) {
        if (occ >= 2) {
          duplicateCharges.push({
            merchant: entry.displayName,
            month: m,
            amount: amt,
            occurrences: occ,
          });
        }
      }
    }

    // Price hike check for recurring-like merchants (seen in >= 3 distinct months with 1 charge per month)
    if (months.length >= 3) {
      const monthlyTotals = months.map((m) => {
        const list = entry.byMonth.get(m) ?? [];
        return list.length === 1 ? list[0] : null;
      });
      if (monthlyTotals.some((v) => v === null)) continue;

      const vals = monthlyTotals as number[];
      const latestAmount = vals[vals.length - 1];
      const latestMonth = months[months.length - 1];

      // Compare against median/baseline of earlier months (excluding last 2 months so a 2-month hike still triggers)
      const baselineSlice = vals.slice(0, Math.max(1, vals.length - 2));
      const baselineAvg = Math.round(
        baselineSlice.reduce((s, v) => s + v, 0) / baselineSlice.length
      );
      const increaseAmount = latestAmount - baselineAvg;
      const increasePct =
        baselineAvg > 0 ? Math.round((increaseAmount / baselineAvg) * 1000) / 10 : 0;

      if (increaseAmount >= 100 && increasePct >= 5) {
        priceHikes.push({
          merchant: entry.displayName,
          previousAmount: baselineAvg,
          latestAmount,
          increaseAmount,
          increasePct,
          annualizedExtraCost: increaseAmount * 12,
          latestMonth,
        });
      }
    }
  }

  const activeExpenses = recurringItems.filter((r) => r.isActive && r.type === 'expense');
  const totalMonthlyRecurringCommitments = activeExpenses.reduce((sum, r) => {
    if (r.frequency === 'weekly') return sum + r.amount * 4;
    if (r.frequency === 'biweekly') return sum + r.amount * 2;
    if (r.frequency === 'yearly') return sum + Math.round(r.amount / 12);
    return sum + r.amount;
  }, 0);

  priceHikes.sort((a, b) => b.annualizedExtraCost - a.annualizedExtraCost);

  return {
    priceHikes,
    duplicateCharges,
    totalMonthlyRecurringCommitments,
    activeRecurringCount: activeExpenses.length,
  };
}
