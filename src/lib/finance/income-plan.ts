import { resolveEffectiveCategoryBudget } from './budget-overrides';
import {
  getLastCalendarDayOfMonth,
  getWorkingDaysBeforeNextMonth,
  type RecurringDateRule,
} from './recurring-dates';
import { calculateSafeToSpend, type SafeToSpendResult } from './safe-to-spend';

export type IncomeRecognitionMode = 'planned' | 'received_only';
export type IncomeSurplusBehavior = 'savings' | 'safe_to_spend';

export interface RecurringItemLike {
  id: number;
  name: string;
  amount: number;
  type: string; // 'income' | 'expense'
  frequency: string; // 'weekly' | 'biweekly' | 'monthly' | 'yearly'
  dayOfMonth: number;
  dateRule?: string | null;
  businessDayOffset?: number | null;
  nextDueDate: string;
  categoryId?: number | null;
  accountId?: number | null;
  autoPost: boolean;
  isActive: boolean;
  profileId?: number;
  isPrimaryIncome?: boolean;
}

export interface PlanTransactionLike {
  id: number;
  date: string;
  amount: number;
  type: string; // 'income' | 'expense' | 'transfer'
  description: string;
  categoryId?: number | null;
  accountId?: number | null;
  loanId?: number | null;
  goalId?: number | null;
  recurringId?: number | null;
  deletedAt?: string | null;
}

export interface PlanSplitLike {
  transactionId: number;
  categoryId?: number | null;
  amount: number;
}

export interface PlanCategoryLike {
  id: number;
  name: string;
  type: string;
  bucket: string;
  isFixed: boolean;
  monthlyBudget: number;
}

export interface PlanLoanLike {
  id: number;
  name: string;
  currentBalance: number;
  minimumPayment: number;
  dueDay: number;
  isActive: boolean;
}

export interface PlanGoalLike {
  id: number;
  name: string;
  monthlyContribution: number;
  targetAmount: number;
  currentAmount: number;
}

export interface MonthlyPlanConfigInput {
  expectedIncomeOverride?: number | null;
  bufferMinor?: number;
  extraSavingsMinor?: number;
  extraDebtMinor?: number;
  plannedLoanInstallmentMinor?: number;
  plannedLoanName?: string;
  notes?: string;
}

export interface ExpandedRecurringItem {
  item: RecurringItemLike;
  dates: string[];
  occurrenceCount: number;
  expectedAmount: number;
}

export type IncomeSourceStatus = 'received' | 'partial' | 'upcoming' | 'overdue';

export interface ResolvedIncomeSource {
  id: number;
  name: string;
  amountPerOccurrence: number;
  frequency: string;
  dayOfMonth: number;
  dateRule: string;
  businessDayOffset: number;
  autoPost: boolean;
  isPrimaryIncome: boolean;
  categoryId: number | null;
  accountId: number | null;
  dates: string[];
  occurrenceCount: number;
  expectedAmount: number;
  receivedAmount: number;
  pendingAmount: number;
  surplusAmount: number;
  nextDueDate: string | null;
  status: IncomeSourceStatus;
  isOverdue: boolean;
}

export interface NextPaydayInfo {
  sourceId: number;
  name: string;
  date: string;
  amount: number;
  daysUntil: number;
  isOverdue: boolean;
}

export interface MonthlyIncomeSummary {
  month: string;
  mode: IncomeRecognitionMode;
  surplusBehavior: IncomeSurplusBehavior;
  hasRecurringIncome: boolean;
  expectedIncomeOverride: number | null;
  plannedRecurringIncome: number;
  expected: number;
  received: number;
  pending: number;
  unplannedReceived: number;
  surplus: number;
  recognized: number;
  nextPayday: NextPaydayInfo | null;
  overdueSources: ResolvedIncomeSource[];
  sources: ResolvedIncomeSource[];
}

export type CommitmentItemStatus = 'paid' | 'overdue' | 'due_before_payday' | 'upcoming';

export interface CommitmentLineItem {
  id: string;
  kind: 'bill' | 'fixed_category' | 'loan' | 'goal' | 'buffer' | 'extra_savings' | 'extra_debt';
  name: string;
  plannedAmount: number;
  paidAmount: number;
  remainingAmount: number;
  dueDate: string | null;
  status: CommitmentItemStatus;
}

export interface MonthlyPlanResult {
  month: string;
  income: MonthlyIncomeSummary;
  planConfig: {
    expectedIncomeOverride: number | null;
    bufferMinor: number;
    extraSavingsMinor: number;
    extraDebtMinor: number;
    plannedLoanInstallmentMinor: number;
    plannedLoanName: string;
    notes: string;
  };
  commitments: {
    fixedBillsPaid: number;
    fixedBillsRemaining: number;
    fixedBillsTotal: number;
    loansPaid: number;
    loansRemaining: number;
    loansTotal: number;
    goalsPaid: number;
    goalsRemaining: number;
    goalsTotal: number;
    bufferMinor: number;
    extraSavingsMinor: number;
    extraDebtMinor: number;
    totalCommitments: number;
    billItems: CommitmentLineItem[];
    loanItems: CommitmentLineItem[];
    goalItems: CommitmentLineItem[];
  };
  safeToSpend: SafeToSpendResult;
  maxSpendingMonthly: number;
  maxSpendingWeekly: number;
  maxSpendingDaily: number;
  discretionarySpentActual: number;
  cashGap: {
    liquidCashBalance: number;
    dueBeforePaydayTotal: number;
    cashGapAmount: number;
    paydayDate: string | null;
    itemsDueBeforePayday: CommitmentLineItem[];
  };
  realityCheck: {
    avgDiscretionary3Months: number;
    monthsSampled: number;
    deltaVsAverage: number;
    isUnrealistic: boolean;
  };
  allocation: {
    fixedBills: number;
    discretionaryBudgets: number;
    loansAndExtraDebt: number;
    savingsAndBuffer: number;
    totalAllocated: number;
    unallocatedOrDeficit: number;
  };
}

const DAY_MS = 86_400_000;

function parseMonthParts(month: string): { year: number; month1: number; daysInMonth: number } {
  const m = /^(\d{4})-(\d{2})$/.exec(month.trim());
  const now = new Date();
  const year = m ? parseInt(m[1], 10) : now.getFullYear();
  const month1 = m ? Math.min(12, Math.max(1, parseInt(m[2], 10))) : now.getMonth() + 1;
  const daysInMonth = new Date(Date.UTC(year, month1, 0)).getUTCDate();
  return { year, month1, daysInMonth };
}

function formatUtcIso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function daysBetweenIsoDates(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / DAY_MS);
}

function getPreviousMonthsList(month: string, count: number): string[] {
  const { year, month1 } = parseMonthParts(month);
  const res: string[] = [];
  for (let i = 1; i <= count; i++) {
    const total = year * 12 + (month1 - 1) - i;
    const y = Math.floor(total / 12);
    const m = (((total % 12) + 12) % 12) + 1;
    res.push(`${y}-${String(m).padStart(2, '0')}`);
  }
  return res;
}

/**
 * Expands exact scheduled occurrence dates (YYYY-MM-DD) for a recurring item within `month` (YYYY-MM).
 */
export function expandRecurringOccurrencesForMonth(
  item: Pick<
    RecurringItemLike,
    'frequency' | 'dayOfMonth' | 'dateRule' | 'businessDayOffset' | 'nextDueDate' | 'isActive'
  >,
  month: string
): string[] {
  if (!item.isActive) return [];

  const { year, month1, daysInMonth } = parseMonthParts(month);
  const paddedMonth = `${year}-${String(month1).padStart(2, '0')}`;
  const dateRule = (item.dateRule || 'fixed_day') as RecurringDateRule;

  if (item.frequency === 'monthly') {
    if (dateRule === 'working_days_before_month_end') {
      return [getWorkingDaysBeforeNextMonth(year, month1, item.businessDayOffset ?? 2)];
    }
    if (dateRule === 'last_day_of_month') {
      return [getLastCalendarDayOfMonth(year, month1)];
    }
    const anchorDay =
      item.dayOfMonth > 0
        ? item.dayOfMonth
        : parseInt(item.nextDueDate.slice(8, 10), 10) || 1;
    const clampedDay = Math.min(daysInMonth, Math.max(1, anchorDay));
    return [`${paddedMonth}-${String(clampedDay).padStart(2, '0')}`];
  }

  if (item.frequency === 'yearly') {
    const anchorMonth = parseInt(item.nextDueDate.slice(5, 7), 10);
    if (anchorMonth !== month1) return [];
    const anchorDay =
      parseInt(item.nextDueDate.slice(8, 10), 10) || item.dayOfMonth || 1;
    const clampedDay = Math.min(daysInMonth, Math.max(1, anchorDay));
    return [`${paddedMonth}-${String(clampedDay).padStart(2, '0')}`];
  }

  if (item.frequency === 'weekly' || item.frequency === 'biweekly') {
    const stepDays = item.frequency === 'weekly' ? 7 : 14;
    const stepMs = stepDays * DAY_MS;
    const monthStartMs = Date.UTC(year, month1 - 1, 1);
    const monthEndMs = Date.UTC(year, month1 - 1, daysInMonth);

    const parsedAnchor = Date.parse(`${item.nextDueDate}T00:00:00Z`);
    let cursorMs = Number.isFinite(parsedAnchor) ? parsedAnchor : monthStartMs;

    let guard = 0;
    while (cursorMs > monthStartMs && guard < 5000) {
      const prevMs = cursorMs - stepMs;
      if (prevMs < monthStartMs) break;
      cursorMs = prevMs;
      guard++;
    }
    guard = 0;
    while (cursorMs < monthStartMs && guard < 5000) {
      cursorMs += stepMs;
      guard++;
    }

    const dates: string[] = [];
    guard = 0;
    while (cursorMs <= monthEndMs && guard < 60) {
      if (cursorMs >= monthStartMs) {
        dates.push(formatUtcIso(cursorMs));
      }
      cursorMs += stepMs;
      guard++;
    }
    return dates;
  }

  const fallbackDay = Math.min(daysInMonth, Math.max(1, item.dayOfMonth || 1));
  return [`${paddedMonth}-${String(fallbackDay).padStart(2, '0')}`];
}

/**
 * Expands all active recurring income items into exact scheduled occurrences for `month`.
 */
export function expandRecurringIncomeForMonth(
  items: RecurringItemLike[],
  month: string
): {
  sources: ExpandedRecurringItem[];
  totalExpected: number;
} {
  const sources: ExpandedRecurringItem[] = [];
  let totalExpected = 0;

  for (const item of items) {
    if (!item.isActive || item.type !== 'income') continue;
    const dates = expandRecurringOccurrencesForMonth(item, month);
    const occurrenceCount = dates.length;
    const expectedAmount = item.amount * occurrenceCount;
    totalExpected += expectedAmount;
    sources.push({ item, dates, occurrenceCount, expectedAmount });
  }

  return { sources, totalExpected };
}

/**
 * Expands all active recurring expense items into exact scheduled occurrences for `month`.
 */
export function expandRecurringExpensesForMonth(
  items: RecurringItemLike[],
  month: string
): {
  items: ExpandedRecurringItem[];
  totalExpected: number;
} {
  const expanded: ExpandedRecurringItem[] = [];
  let totalExpected = 0;

  for (const item of items) {
    if (!item.isActive || item.type !== 'expense') continue;
    const dates = expandRecurringOccurrencesForMonth(item, month);
    const occurrenceCount = dates.length;
    const expectedAmount = item.amount * occurrenceCount;
    totalExpected += expectedAmount;
    expanded.push({ item, dates, occurrenceCount, expectedAmount });
  }

  return { items: expanded, totalExpected };
}

function matchMonthTransactionsToRecurring(
  expandedSources: ExpandedRecurringItem[],
  monthTxs: PlanTransactionLike[]
): {
  matchedBySourceId: Map<number, { amount: number; count: number; dates: string[] }>;
  matchedTxIds: Set<number>;
} {
  const matchedBySourceId = new Map<number, { amount: number; count: number; dates: string[] }>();
  const matchedTxIds = new Set<number>();

  for (const src of expandedSources) {
    matchedBySourceId.set(src.item.id, { amount: 0, count: 0, dates: [] });
  }

  // Pass 1: Explicit recurringId links
  for (const tx of monthTxs) {
    if (tx.recurringId == null) continue;
    const bucket = matchedBySourceId.get(tx.recurringId);
    if (!bucket) continue;
    bucket.amount += tx.amount;
    bucket.count += 1;
    bucket.dates.push(tx.date);
    matchedTxIds.add(tx.id);
  }

  // Pass 2: Heuristic match for manually logged transactions without recurringId
  for (const tx of monthTxs) {
    if (matchedTxIds.has(tx.id) || tx.recurringId != null) continue;
    const txDesc = tx.description.trim().toLowerCase();
    if (!txDesc) continue;

    let bestMatch: ExpandedRecurringItem | null = null;
    for (const src of expandedSources) {
      const bucket = matchedBySourceId.get(src.item.id)!;
      if (src.occurrenceCount > 0 && bucket.count >= src.occurrenceCount) continue;

      const srcName = src.item.name.trim().toLowerCase();
      const nameExact = txDesc === srcName;
      const nameContains =
        srcName.length >= 4 && (txDesc.includes(srcName) || srcName.includes(txDesc));
      const sameCategoryCloseAmount =
        src.item.categoryId != null &&
        tx.categoryId === src.item.categoryId &&
        src.item.amount > 0 &&
        tx.amount >= src.item.amount * 0.8 &&
        tx.amount <= src.item.amount * 1.5;

      if (nameExact || nameContains || sameCategoryCloseAmount) {
        bestMatch = src;
        if (nameExact) break;
      }
    }

    if (bestMatch) {
      const bucket = matchedBySourceId.get(bestMatch.item.id)!;
      bucket.amount += tx.amount;
      bucket.count += 1;
      bucket.dates.push(tx.date);
      matchedTxIds.add(tx.id);
    }
  }

  return { matchedBySourceId, matchedTxIds };
}

/**
 * Single source of truth for monthly income resolution:
 * calculates expected, received, pending, surplus, recognized income, and payday status.
 */
export function resolveMonthlyIncome(params: {
  month: string;
  todayIso?: string;
  recurringItems: RecurringItemLike[];
  transactions: PlanTransactionLike[];
  mode?: IncomeRecognitionMode;
  surplusBehavior?: IncomeSurplusBehavior;
  expectedIncomeOverride?: number | null;
}): MonthlyIncomeSummary {
  const todayIso = params.todayIso || new Date().toISOString().slice(0, 10);
  const mode: IncomeRecognitionMode =
    params.mode === 'received_only' ? 'received_only' : 'planned';
  const surplusBehavior: IncomeSurplusBehavior =
    params.surplusBehavior === 'safe_to_spend' ? 'safe_to_spend' : 'savings';

  const monthIncomeTxs = params.transactions.filter(
    (t) => !t.deletedAt && t.type === 'income' && t.date.startsWith(params.month)
  );

  const { sources: expanded, totalExpected: plannedRecurringIncome } =
    expandRecurringIncomeForMonth(params.recurringItems, params.month);

  const { matchedBySourceId, matchedTxIds } = matchMonthTransactionsToRecurring(
    expanded,
    monthIncomeTxs
  );

  const received = monthIncomeTxs.reduce((s, t) => s + t.amount, 0);
  const unplannedReceived = monthIncomeTxs
    .filter((t) => !matchedTxIds.has(t.id))
    .reduce((s, t) => s + t.amount, 0);

  const hasRecurringIncome = expanded.length > 0 && plannedRecurringIncome > 0;
  const overrideVal =
    params.expectedIncomeOverride != null && Number.isFinite(params.expectedIncomeOverride)
      ? Math.max(0, Math.round(params.expectedIncomeOverride))
      : null;

  const isSelectedMonthInFuture = params.month > todayIso.slice(0, 7);

  const sources: ResolvedIncomeSource[] = expanded.map((exp) => {
    const match = matchedBySourceId.get(exp.item.id) ?? { amount: 0, count: 0, dates: [] };
    const receivedAmount = match.amount;
    const pendingAmount = Math.max(0, exp.expectedAmount - receivedAmount);
    const surplusAmount = Math.max(0, receivedAmount - exp.expectedAmount);

    let unpaidDates: string[] = [];
    if (pendingAmount > 0 && exp.dates.length > 0) {
      const remainingOccurrences = Math.min(
        exp.dates.length,
        Math.max(1, Math.ceil(pendingAmount / Math.max(1, exp.item.amount)))
      );
      unpaidDates = exp.dates.slice(exp.dates.length - remainingOccurrences);
    }

    const isOverdue =
      !isSelectedMonthInFuture &&
      pendingAmount > 0 &&
      unpaidDates.some((d) => d < todayIso);

    let status: IncomeSourceStatus = 'upcoming';
    if (pendingAmount === 0) {
      status = 'received';
    } else if (isOverdue) {
      status = 'overdue';
    } else if (receivedAmount > 0) {
      status = 'partial';
    }

    const nextDueDate =
      unpaidDates.find((d) => d >= todayIso) ??
      unpaidDates[0] ??
      (exp.dates.length > 0 ? exp.dates[0] : null);

    return {
      id: exp.item.id,
      name: exp.item.name,
      amountPerOccurrence: exp.item.amount,
      frequency: exp.item.frequency,
      dayOfMonth: exp.item.dayOfMonth,
      dateRule: exp.item.dateRule || 'fixed_day',
      businessDayOffset: exp.item.businessDayOffset ?? 2,
      autoPost: exp.item.autoPost,
      isPrimaryIncome: Boolean(exp.item.isPrimaryIncome),
      categoryId: exp.item.categoryId ?? null,
      accountId: exp.item.accountId ?? null,
      dates: exp.dates,
      occurrenceCount: exp.occurrenceCount,
      expectedAmount: exp.expectedAmount,
      receivedAmount,
      pendingAmount,
      surplusAmount,
      nextDueDate,
      status,
      isOverdue,
    };
  });

  sources.sort((a, b) => {
    if (a.isPrimaryIncome !== b.isPrimaryIncome) return a.isPrimaryIncome ? -1 : 1;
    return b.expectedAmount - a.expectedAmount;
  });

  let expected = 0;
  let pending = 0;
  let surplus = 0;

  if (overrideVal !== null) {
    expected = overrideVal;
    pending = Math.max(0, expected - received);
    surplus = Math.max(0, received - expected);
  } else if (!hasRecurringIncome) {
    expected = received;
    pending = 0;
    surplus = 0;
  } else {
    expected = plannedRecurringIncome;
    pending = sources.reduce((s, src) => s + src.pendingAmount, 0);
    const totalProjected = received + pending;
    surplus = Math.max(0, totalProjected - expected);
  }

  let recognized = received;
  if (mode === 'received_only') {
    recognized = received;
  } else if (overrideVal !== null) {
    recognized =
      surplusBehavior === 'safe_to_spend' ? Math.max(expected, received) : expected;
  } else if (!hasRecurringIncome) {
    recognized = received;
  } else {
    recognized = surplusBehavior === 'safe_to_spend' ? received + pending : expected;
  }

  const overdueSources = sources.filter((s) => s.isOverdue);

  // Determine next payday: prefer upcoming unpaid occurrence >= todayIso; fallback to overdue unpaid occurrence
  const upcomingCandidates: NextPaydayInfo[] = [];
  const overdueCandidates: NextPaydayInfo[] = [];

  for (const src of sources) {
    if (src.pendingAmount <= 0 || !src.nextDueDate) continue;
    const daysUntil = daysBetweenIsoDates(todayIso, src.nextDueDate);
    const candidate: NextPaydayInfo = {
      sourceId: src.id,
      name: src.name,
      date: src.nextDueDate,
      amount: Math.min(src.pendingAmount, src.amountPerOccurrence),
      daysUntil,
      isOverdue: !isSelectedMonthInFuture && src.nextDueDate < todayIso,
    };
    if (candidate.isOverdue) overdueCandidates.push(candidate);
    else upcomingCandidates.push(candidate);
  }

  upcomingCandidates.sort((a, b) => a.date.localeCompare(b.date));
  overdueCandidates.sort((a, b) => a.date.localeCompare(b.date));
  const nextPayday = upcomingCandidates[0] ?? overdueCandidates[0] ?? null;

  return {
    month: params.month,
    mode,
    surplusBehavior,
    hasRecurringIncome,
    expectedIncomeOverride: overrideVal,
    plannedRecurringIncome,
    expected,
    received,
    pending,
    unplannedReceived,
    surplus,
    recognized,
    nextPayday,
    overdueSources,
    sources,
  };
}

/**
 * Builds the complete Monthly Plan: transparent commitments (paid vs unpaid),
 * Max Spending allowance, pre-payday cash gap check, 3-month reality check,
 * and zero-based envelope allocation.
 */
export function buildMonthlyPlan(params: {
  month: string;
  todayIso?: string;
  daysRemainingInMonth: number;
  recurringItems: RecurringItemLike[];
  categories: PlanCategoryLike[];
  categoryOverrides: Map<number, number>;
  loans: PlanLoanLike[];
  goals: PlanGoalLike[];
  transactions: PlanTransactionLike[];
  splitsByTransaction: Map<number, PlanSplitLike[]>;
  liquidCashBalance: number;
  incomeMode?: IncomeRecognitionMode;
  incomeSurplusBehavior?: IncomeSurplusBehavior;
  planConfig?: MonthlyPlanConfigInput;
}): MonthlyPlanResult {
  const todayIso = params.todayIso || new Date().toISOString().slice(0, 10);
  const { year, month1, daysInMonth } = parseMonthParts(params.month);
  const isSelectedMonthInFuture = params.month > todayIso.slice(0, 7);

  const planConfig = {
    expectedIncomeOverride: params.planConfig?.expectedIncomeOverride ?? null,
    bufferMinor: Math.max(0, Math.round(params.planConfig?.bufferMinor ?? 0)),
    extraSavingsMinor: Math.max(0, Math.round(params.planConfig?.extraSavingsMinor ?? 0)),
    extraDebtMinor: Math.max(0, Math.round(params.planConfig?.extraDebtMinor ?? 0)),
    plannedLoanInstallmentMinor: Math.max(
      0,
      Math.round(params.planConfig?.plannedLoanInstallmentMinor ?? 0)
    ),
    plannedLoanName: (params.planConfig?.plannedLoanName ?? '').trim(),
    notes: params.planConfig?.notes ?? '',
  };

  const income = resolveMonthlyIncome({
    month: params.month,
    todayIso,
    recurringItems: params.recurringItems,
    transactions: params.transactions,
    mode: params.incomeMode,
    surplusBehavior: params.incomeSurplusBehavior,
    expectedIncomeOverride: planConfig.expectedIncomeOverride,
  });

  const catMap = new Map(params.categories.map((c) => [c.id, c]));
  const monthTxs = params.transactions.filter(
    (t) => !t.deletedAt && t.date.startsWith(params.month)
  );
  const monthExpenseTxs = monthTxs.filter((t) => t.type === 'expense');

  // 1. Expand recurring expense bills & match actual expense txs
  const { items: expandedBills } = expandRecurringExpensesForMonth(
    params.recurringItems,
    params.month
  );
  const { matchedBySourceId: billMatches, matchedTxIds: matchedBillTxIds } =
    matchMonthTransactionsToRecurring(expandedBills, monthExpenseTxs);

  const paydayCutoffDate =
    income.nextPayday && !income.nextPayday.isOverdue ? income.nextPayday.date : null;

  const classifyStatus = (remaining: number, dueDate: string | null): CommitmentItemStatus => {
    if (remaining <= 0) return 'paid';
    if (!isSelectedMonthInFuture && dueDate && dueDate < todayIso) return 'overdue';
    if (paydayCutoffDate && dueDate && dueDate < paydayCutoffDate) return 'due_before_payday';
    return 'upcoming';
  };

  const billItems: CommitmentLineItem[] = [];
  const recurringSumByCat = new Map<number, number>();
  const matchedSpendByCat = new Map<number, number>();

  for (const exp of expandedBills) {
    const match = billMatches.get(exp.item.id) ?? { amount: 0, count: 0, dates: [] };
    const plannedAmount = exp.expectedAmount;
    const paidAmount = match.amount;
    const remainingAmount = Math.max(0, plannedAmount - paidAmount);

    let dueDate: string | null = exp.dates[0] ?? null;
    if (remainingAmount > 0 && exp.dates.length > 0) {
      const remainingOcc = Math.min(
        exp.dates.length,
        Math.max(1, Math.ceil(remainingAmount / Math.max(1, exp.item.amount)))
      );
      const unpaidDates = exp.dates.slice(exp.dates.length - remainingOcc);
      dueDate = unpaidDates.find((d) => d >= todayIso) ?? unpaidDates[0] ?? dueDate;
    }

    if (exp.item.categoryId != null) {
      recurringSumByCat.set(
        exp.item.categoryId,
        (recurringSumByCat.get(exp.item.categoryId) ?? 0) + plannedAmount
      );
      matchedSpendByCat.set(
        exp.item.categoryId,
        (matchedSpendByCat.get(exp.item.categoryId) ?? 0) + paidAmount
      );
    }

    billItems.push({
      id: `bill-${exp.item.id}`,
      kind: 'bill',
      name: exp.item.name,
      plannedAmount,
      paidAmount,
      remainingAmount,
      dueDate,
      status: classifyStatus(remainingAmount, dueDate),
    });
  }

  // Compute actual category spend & discretionary spend for the month
  const categorySpendMap = new Map<number, number>();
  let fixedBillsActualTotal = 0;
  let discretionarySpentActual = 0;
  let unlinkedDebtActual = 0;
  let unlinkedSavingsTransfers = 0;
  const paidByLoanId = new Map<number, number>();
  const paidByGoalId = new Map<number, number>();

  for (const tx of monthTxs) {
    const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
    if (tx.type === 'expense') {
      const splits = params.splitsByTransaction.get(tx.id);
      if (splits && splits.length > 0 && !tx.loanId) {
        for (const sp of splits) {
          const spCat = sp.categoryId ? catMap.get(sp.categoryId) : undefined;
          if (sp.categoryId) {
            categorySpendMap.set(
              sp.categoryId,
              (categorySpendMap.get(sp.categoryId) ?? 0) + sp.amount
            );
          }
          if (spCat?.bucket === 'debt') {
            unlinkedDebtActual += sp.amount;
          } else if (spCat?.isFixed || matchedBillTxIds.has(tx.id)) {
            fixedBillsActualTotal += sp.amount;
          } else {
            discretionarySpentActual += sp.amount;
          }
        }
      } else {
        if (tx.categoryId) {
          categorySpendMap.set(
            tx.categoryId,
            (categorySpendMap.get(tx.categoryId) ?? 0) + tx.amount
          );
        }
        if (tx.loanId) {
          paidByLoanId.set(tx.loanId, (paidByLoanId.get(tx.loanId) ?? 0) + tx.amount);
        } else if (cat?.bucket === 'debt') {
          unlinkedDebtActual += tx.amount;
        } else if (cat?.isFixed || matchedBillTxIds.has(tx.id)) {
          fixedBillsActualTotal += tx.amount;
        } else {
          discretionarySpentActual += tx.amount;
        }
      }
    } else if (tx.type === 'transfer' && (tx.goalId || cat?.bucket === 'savings')) {
      if (tx.goalId) {
        paidByGoalId.set(tx.goalId, (paidByGoalId.get(tx.goalId) ?? 0) + tx.amount);
      } else {
        unlinkedSavingsTransfers += tx.amount;
      }
    }
  }

  // Add uncovered fixed category budgets (avoiding double-counting recurring bills in that category)
  for (const cat of params.categories) {
    if (cat.type !== 'expense' || !cat.isFixed || cat.bucket === 'debt') continue;
    const effectiveBudget = resolveEffectiveCategoryBudget(
      cat.monthlyBudget,
      params.categoryOverrides.get(cat.id)
    );
    const recurringInCat = recurringSumByCat.get(cat.id) ?? 0;
    const uncoveredBudget = Math.max(0, effectiveBudget - recurringInCat);
    const actualInCat = categorySpendMap.get(cat.id) ?? 0;
    const unmatchedActualInCat = Math.max(0, actualInCat - (matchedSpendByCat.get(cat.id) ?? 0));

    if (uncoveredBudget > 0 || unmatchedActualInCat > 0) {
      const planned = Math.max(uncoveredBudget, unmatchedActualInCat);
      const remaining = Math.max(0, planned - unmatchedActualInCat);
      billItems.push({
        id: `fixed-cat-${cat.id}`,
        kind: 'fixed_category',
        name: cat.name,
        plannedAmount: planned,
        paidAmount: unmatchedActualInCat,
        remainingAmount: remaining,
        dueDate: null,
        status: remaining === 0 ? 'paid' : 'upcoming',
      });
    }
  }

  const fixedBillsPaid = billItems.reduce((s, b) => s + b.paidAmount, 0);
  const fixedBillsRemaining = billItems.reduce((s, b) => s + b.remainingAmount, 0);
  const fixedBillsTotal = fixedBillsPaid + fixedBillsRemaining;

  // 2. Loans
  const activeLoans = params.loans.filter((l) => l.isActive && l.currentBalance > 0);
  const loanItems: CommitmentLineItem[] = activeLoans.map((loan) => {
    const dueDay = Math.min(daysInMonth, Math.max(1, loan.dueDay || 15));
    const dueDate = `${year}-${String(month1).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`;
    const paidAmount = paidByLoanId.get(loan.id) ?? 0;
    const plannedAmount = loan.minimumPayment;
    const remainingAmount = Math.max(0, plannedAmount - paidAmount);
    return {
      id: `loan-${loan.id}`,
      kind: 'loan',
      name: loan.name,
      plannedAmount,
      paidAmount,
      remainingAmount,
      dueDate,
      status: classifyStatus(remainingAmount, dueDate),
    };
  });

  if (unlinkedDebtActual > 0) {
    loanItems.push({
      id: 'loan-unlinked-debt',
      kind: 'loan',
      name: 'Other Debt Payments',
      plannedAmount: unlinkedDebtActual,
      paidAmount: unlinkedDebtActual,
      remainingAmount: 0,
      dueDate: null,
      status: 'paid',
    });
  }

  if (planConfig.plannedLoanInstallmentMinor > 0) {
    loanItems.push({
      id: 'loan-planned-cash-loan',
      kind: 'loan',
      name: planConfig.plannedLoanName || 'Planned Cash Loan',
      plannedAmount: planConfig.plannedLoanInstallmentMinor,
      paidAmount: 0,
      remainingAmount: planConfig.plannedLoanInstallmentMinor,
      dueDate: null,
      status: 'upcoming',
    });
  }

  const loansPaid = loanItems.reduce((s, l) => s + l.paidAmount, 0);
  const loansRemaining = loanItems.reduce((s, l) => s + l.remainingAmount, 0);
  const loansTotal = loanItems.reduce(
    (s, l) => s + Math.max(l.plannedAmount, l.paidAmount),
    0
  );

  // 3. Savings goals
  const goalItems: CommitmentLineItem[] = [];
  for (const goal of params.goals) {
    const paidAmount = paidByGoalId.get(goal.id) ?? 0;
    if (goal.monthlyContribution <= 0 && paidAmount <= 0) continue;
    const plannedAmount = goal.monthlyContribution;
    const remainingAmount = Math.max(0, plannedAmount - paidAmount);
    goalItems.push({
      id: `goal-${goal.id}`,
      kind: 'goal',
      name: goal.name,
      plannedAmount,
      paidAmount,
      remainingAmount,
      dueDate: null,
      status: remainingAmount === 0 ? 'paid' : 'upcoming',
    });
  }

  if (unlinkedSavingsTransfers > 0) {
    goalItems.push({
      id: 'goal-unlinked-savings',
      kind: 'goal',
      name: 'Other Savings Transfers',
      plannedAmount: unlinkedSavingsTransfers,
      paidAmount: unlinkedSavingsTransfers,
      remainingAmount: 0,
      dueDate: null,
      status: 'paid',
    });
  }

  const goalsPaid = goalItems.reduce((s, g) => s + g.paidAmount, 0);
  const goalsRemaining = goalItems.reduce((s, g) => s + g.remainingAmount, 0);
  const goalsTotal = goalItems.reduce(
    (s, g) => s + Math.max(g.plannedAmount, g.paidAmount),
    0
  );

  const extraCommitments =
    planConfig.bufferMinor + planConfig.extraSavingsMinor + planConfig.extraDebtMinor;

  const totalCommitments = fixedBillsTotal + loansTotal + goalsTotal + extraCommitments;

  const safeToSpend = calculateSafeToSpend({
    monthlyIncome: income.recognized,
    fixedBills: fixedBillsTotal,
    minimumLoanPayments: loansTotal,
    savingsTargets: goalsTotal,
    extraCommitments,
    spentSoFar: discretionarySpentActual,
    daysRemainingInMonth: params.daysRemainingInMonth,
  });

  const maxSpendingMonthly = safeToSpend.monthlyDiscretionaryBudget;
  const maxSpendingDaily = Math.trunc(maxSpendingMonthly / Math.max(1, daysInMonth));
  const maxSpendingWeekly = Math.trunc(maxSpendingMonthly / (Math.max(1, daysInMonth) / 7));

  // 4. Pre-payday cash gap check
  const itemsDueBeforePayday = paydayCutoffDate
    ? [...billItems, ...loanItems]
        .filter((it) => it.remainingAmount > 0 && it.dueDate !== null && it.dueDate < paydayCutoffDate)
        .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
    : [];
  const dueBeforePaydayTotal = itemsDueBeforePayday.reduce(
    (s, it) => s + it.remainingAmount,
    0
  );
  const safeLiquidCash = Math.max(0, Math.round(params.liquidCashBalance));
  const cashGapAmount = Math.max(0, dueBeforePaydayTotal - safeLiquidCash);

  // 5. 3-month discretionary reality check
  const prev3Months = getPreviousMonthsList(params.month, 3);
  const prevMonthlyDiscretionary: number[] = [];
  for (const pm of prev3Months) {
    const pmExpenses = params.transactions.filter(
      (t) => !t.deletedAt && t.type === 'expense' && t.date.startsWith(pm)
    );
    if (pmExpenses.length === 0) continue;
    let disc = 0;
    for (const tx of pmExpenses) {
      const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
      const splits = params.splitsByTransaction.get(tx.id);
      if (splits && splits.length > 0 && !tx.loanId) {
        for (const sp of splits) {
          const spCat = sp.categoryId ? catMap.get(sp.categoryId) : undefined;
          if (!spCat?.isFixed && spCat?.bucket !== 'debt') {
            disc += sp.amount;
          }
        }
      } else if (!tx.loanId && cat?.bucket !== 'debt' && !cat?.isFixed) {
        disc += tx.amount;
      }
    }
    prevMonthlyDiscretionary.push(disc);
  }

  const avgDiscretionary3Months =
    prevMonthlyDiscretionary.length > 0
      ? Math.round(
          prevMonthlyDiscretionary.reduce((s, v) => s + v, 0) /
            prevMonthlyDiscretionary.length
        )
      : 0;
  const deltaVsAverage =
    avgDiscretionary3Months > 0 ? maxSpendingMonthly - avgDiscretionary3Months : 0;
  const isUnrealistic =
    avgDiscretionary3Months > 0 && maxSpendingMonthly < avgDiscretionary3Months;

  // 6. Zero-based envelope allocation
  const discretionaryBudgets = params.categories
    .filter(
      (c) =>
        c.type === 'expense' &&
        !c.isFixed &&
        c.bucket !== 'debt' &&
        c.bucket !== 'savings'
    )
    .reduce(
      (s, c) =>
        s +
        resolveEffectiveCategoryBudget(c.monthlyBudget, params.categoryOverrides.get(c.id)),
      0
    );

  const loansAndExtraDebt = loansTotal + planConfig.extraDebtMinor;
  const savingsAndBuffer = goalsTotal + planConfig.extraSavingsMinor + planConfig.bufferMinor;
  const totalAllocated =
    fixedBillsTotal + discretionaryBudgets + loansAndExtraDebt + savingsAndBuffer;
  const unallocatedOrDeficit = income.recognized - totalAllocated;

  // Preserve unused helper variable check cleanly
  void fixedBillsActualTotal;

  return {
    month: params.month,
    income,
    planConfig,
    commitments: {
      fixedBillsPaid,
      fixedBillsRemaining,
      fixedBillsTotal,
      loansPaid,
      loansRemaining,
      loansTotal,
      goalsPaid,
      goalsRemaining,
      goalsTotal,
      bufferMinor: planConfig.bufferMinor,
      extraSavingsMinor: planConfig.extraSavingsMinor,
      extraDebtMinor: planConfig.extraDebtMinor,
      totalCommitments,
      billItems,
      loanItems,
      goalItems,
    },
    safeToSpend,
    maxSpendingMonthly,
    maxSpendingWeekly,
    maxSpendingDaily,
    discretionarySpentActual,
    cashGap: {
      liquidCashBalance: safeLiquidCash,
      dueBeforePaydayTotal,
      cashGapAmount,
      paydayDate: paydayCutoffDate,
      itemsDueBeforePayday,
    },
    realityCheck: {
      avgDiscretionary3Months,
      monthsSampled: prevMonthlyDiscretionary.length,
      deltaVsAverage,
      isUnrealistic,
    },
    allocation: {
      fixedBills: fixedBillsTotal,
      discretionaryBudgets,
      loansAndExtraDebt,
      savingsAndBuffer,
      totalAllocated,
      unallocatedOrDeficit,
    },
  };
}
