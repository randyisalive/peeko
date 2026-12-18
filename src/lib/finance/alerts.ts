import { detectSubscriptionAnomalies } from './subscriptions';

export type AlertSeverity = 'info' | 'warning' | 'critical';

export type AlertCategory =
  | 'recurring'
  | 'income'
  | 'cash_gap'
  | 'credit_card'
  | 'subscription'
  | 'reconciliation'
  | 'backup'
  | 'budget'
  | 'large_expense';

export interface EvaluatedAlert {
  key: string;
  severity: AlertSeverity;
  category: AlertCategory;
  title: string;
  message: string;
  href: string;
  amountMinor?: number;
}

export interface AlertRuleInput {
  id: number;
  ruleType: string; // 'large_expense' | 'upcoming_bill_days' | 'category_threshold_pct'
  thresholdValue: number;
  isActive: boolean;
}

export interface EvaluateAlertsInput {
  month: string;
  todayIso: string; // YYYY-MM-DD
  recurringItems: Array<{
    id: number;
    name: string;
    amount: number;
    type: string;
    frequency: string;
    nextDueDate: string;
    isActive: boolean;
  }>;
  creditUtilization: Array<{
    accountId: number;
    accountName: string;
    utilizationPct: number;
    balance: number;
    creditLimit: number;
  }>;
  transactions: Array<{
    id: number;
    date: string;
    amount: number;
    type: string;
    description: string;
    deletedAt?: string | null;
  }>;
  categoryProgress: Array<{
    id: number;
    name: string;
    type: string;
    effectiveBudgetMinor: number;
    spentMinor: number;
  }>;
  statementReviews: Array<{
    accountId: number;
    accountName: string;
    month: string;
    unmatchedCount: number;
    differenceMinor: number | null;
    completedAt: string | null;
  }>;
  syncTargets: Array<{
    id: number;
    name: string;
    lastStatus: string;
    lastError: string;
  }>;
  rules: AlertRuleInput[];
  dismissedKeys: Set<string> | string[];
  overdueIncomeSources?: Array<{
    id: number;
    name: string;
    pendingAmount: number;
    nextDueDate: string | null;
  }>;
  cashGap?: {
    cashGapAmount: number;
    dueBeforePaydayTotal: number;
    paydayDate: string | null;
  };
}

function daysBetweenIso(a: string, b: string): number {
  const ta = Date.parse(`${a}T00:00:00Z`);
  const tb = Date.parse(`${b}T00:00:00Z`);
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return 0;
  return Math.round((tb - ta) / 86_400_000);
}

/**
 * Evaluates all active financial signals and custom threshold rules into
 * stable-keyed, dismissible alerts for the header Alerts Drawer.
 */
export function evaluateAlerts(input: EvaluateAlertsInput): EvaluatedAlert[] {
  const dismissed =
    input.dismissedKeys instanceof Set
      ? input.dismissedKeys
      : new Set(input.dismissedKeys);

  const activeTxs = input.transactions.filter((t) => !t.deletedAt);
  const alerts: EvaluatedAlert[] = [];

  const activeRules = input.rules.filter((r) => r.isActive);
  const upcomingWindowDays =
    activeRules.find((r) => r.ruleType === 'upcoming_bill_days')?.thresholdValue ?? 7;
  const customPctThresholds = activeRules
    .filter((r) => r.ruleType === 'category_threshold_pct' && r.thresholdValue > 0)
    .map((r) => r.thresholdValue);
  const budgetWarnPct =
    customPctThresholds.length > 0 ? Math.min(...customPctThresholds) : 80;
  const largeExpenseRules = activeRules.filter(
    (r) => r.ruleType === 'large_expense' && r.thresholdValue > 0
  );

  // 1. Overdue and upcoming recurring bills
  for (const rec of input.recurringItems) {
    if (!rec.isActive || rec.type !== 'expense') continue;
    const diffDays = daysBetweenIso(input.todayIso, rec.nextDueDate);
    if (diffDays < 0) {
      alerts.push({
        key: `recurring-overdue:${rec.id}:${rec.nextDueDate}`,
        severity: 'critical',
        category: 'recurring',
        title: `Overdue bill: ${rec.name}`,
        message: `Was due on ${rec.nextDueDate} (${Math.abs(diffDays)}d overdue).`,
        href: '/transactions?tab=recurring',
        amountMinor: rec.amount,
      });
    } else if (diffDays <= upcomingWindowDays) {
      alerts.push({
        key: `recurring-upcoming:${rec.id}:${rec.nextDueDate}`,
        severity: 'info',
        category: 'recurring',
        title: `Upcoming bill: ${rec.name}`,
        message:
          diffDays === 0
            ? 'Due today.'
            : `Due in ${diffDays} day${diffDays === 1 ? '' : 's'} (${rec.nextDueDate}).`,
        href: '/transactions?tab=recurring',
        amountMinor: rec.amount,
      });
    }
  }

  // 1b. Overdue expected income & pre-payday cash gap
  for (const inc of input.overdueIncomeSources ?? []) {
    if (inc.pendingAmount <= 0) continue;
    const dueLabel = inc.nextDueDate || input.month;
    alerts.push({
      key: `income-overdue:${inc.id}:${dueLabel}`,
      severity: 'warning',
      category: 'income',
      title: `Expected income overdue: ${inc.name}`,
      message: `Scheduled for ${dueLabel} and not logged yet. Still included in your monthly plan.`,
      href: '/transactions?tab=recurring',
      amountMinor: inc.pendingAmount,
    });
  }

  if (input.cashGap && input.cashGap.cashGapAmount > 0 && input.cashGap.paydayDate) {
    alerts.push({
      key: `cash-gap:${input.month}:${input.cashGap.paydayDate}`,
      severity: 'warning',
      category: 'cash_gap',
      title: 'Pre-payday cash gap detected',
      message: `Bills/loans due before payday (${input.cashGap.paydayDate}) exceed your liquid checking/cash balance.`,
      href: '/plan',
      amountMinor: input.cashGap.cashGapAmount,
    });
  }

  // 2. Credit card utilization > 30%
  for (const card of input.creditUtilization) {
    if (card.utilizationPct >= 30) {
      alerts.push({
        key: `cc-util:${card.accountId}:${input.month}`,
        severity: card.utilizationPct >= 75 ? 'critical' : 'warning',
        category: 'credit_card',
        title: `High card utilization: ${card.accountName}`,
        message: `${card.utilizationPct.toFixed(1)}% of credit limit used.`,
        href: '/savings',
        amountMinor: card.balance,
      });
    }
  }

  // 3. Subscription price hikes & duplicate charges
  const anomalies = detectSubscriptionAnomalies(activeTxs, input.recurringItems);
  for (const hike of anomalies.priceHikes) {
    alerts.push({
      key: `sub-hike:${hike.merchant.toLowerCase()}:${hike.latestMonth}`,
      severity: 'warning',
      category: 'subscription',
      title: `Price hike: ${hike.merchant}`,
      message: `Up ${hike.increasePct}% vs. prior baseline (+${(hike.increaseAmount / 100).toFixed(2)}/mo).`,
      href: '/analytics',
      amountMinor: hike.increaseAmount,
    });
  }
  for (const dup of anomalies.duplicateCharges) {
    alerts.push({
      key: `sub-dup:${dup.merchant.toLowerCase()}:${dup.month}:${dup.amount}`,
      severity: 'warning',
      category: 'subscription',
      title: `Duplicate charge: ${dup.merchant}`,
      message: `Charged ${dup.occurrences} times in ${dup.month}.`,
      href: '/transactions',
      amountMinor: dup.amount,
    });
  }

  // 4. Unreconciled statements
  for (const rev of input.statementReviews) {
    const needsAttention =
      !rev.completedAt ||
      rev.unmatchedCount > 0 ||
      (rev.differenceMinor !== null && rev.differenceMinor !== 0);
    if (needsAttention) {
      alerts.push({
        key: `reconcile:${rev.accountId}:${rev.month}`,
        severity: rev.differenceMinor && rev.differenceMinor !== 0 ? 'warning' : 'info',
        category: 'reconciliation',
        title: `Statement review: ${rev.accountName} (${rev.month})`,
        message:
          rev.unmatchedCount > 0
            ? `${rev.unmatchedCount} unmatched statement row${rev.unmatchedCount === 1 ? '' : 's'} remaining.`
            : 'Statement reconciliation needs confirmation.',
        href: '/transactions?tab=reconcile',
      });
    }
  }

  // 5. Failed auto-backups
  for (const target of input.syncTargets) {
    if (target.lastStatus === 'error') {
      alerts.push({
        key: `backup-failed:${target.id}`,
        severity: 'critical',
        category: 'backup',
        title: `Backup failed: ${target.name}`,
        message: target.lastError || 'Last automated backup returned an error.',
        href: '/settings',
      });
    }
  }

  // 6. Category budget thresholds
  for (const cat of input.categoryProgress) {
    if (cat.type !== 'expense' || cat.effectiveBudgetMinor <= 0) continue;
    const pct = (cat.spentMinor / cat.effectiveBudgetMinor) * 100;
    if (pct >= 100) {
      alerts.push({
        key: `budget-100:${cat.id}:${input.month}`,
        severity: 'critical',
        category: 'budget',
        title: `Budget exceeded: ${cat.name}`,
        message: `Used ${pct.toFixed(0)}% of ${input.month} budget.`,
        href: '/transactions?tab=budgets',
        amountMinor: cat.spentMinor,
      });
    } else if (pct >= budgetWarnPct) {
      alerts.push({
        key: `budget-warn:${cat.id}:${input.month}:${budgetWarnPct}`,
        severity: 'warning',
        category: 'budget',
        title: `Budget approaching cap: ${cat.name}`,
        message: `Used ${pct.toFixed(0)}% (threshold ${budgetWarnPct}%).`,
        href: '/transactions?tab=budgets',
        amountMinor: cat.spentMinor,
      });
    }
  }

  // 7. Custom large expense threshold rules (current month)
  if (largeExpenseRules.length > 0) {
    const minLargeThreshold = Math.min(...largeExpenseRules.map((r) => r.thresholdValue));
    for (const tx of activeTxs) {
      if (tx.type !== 'expense') continue;
      if (!tx.date.startsWith(input.month)) continue;
      if (tx.amount >= minLargeThreshold) {
        alerts.push({
          key: `large-tx:${tx.id}:${minLargeThreshold}`,
          severity: 'warning',
          category: 'large_expense',
          title: `Large expense: ${tx.description}`,
          message: `Recorded on ${tx.date}, exceeding your custom alert threshold.`,
          href: '/transactions',
          amountMinor: tx.amount,
        });
      }
    }
  }

  const severityRank: Record<AlertSeverity, number> = {
    critical: 0,
    warning: 1,
    info: 2,
  };

  return alerts
    .filter((a) => !dismissed.has(a.key))
    .sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
}
