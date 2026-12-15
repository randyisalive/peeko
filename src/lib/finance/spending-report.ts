import { formatMoney, getCurrencyConfig } from '@/lib/finance/currency';
import {
  getLocalIsoDate,
  isRefund,
  shiftIsoDate,
  type DailyMoneyTotal,
  type DailySpendingTransaction,
} from '@/lib/finance/daily-spending';

export type SpendingReportPeriod = 'daily' | 'weekly';

export interface SpendingReportTransaction extends DailySpendingTransaction {
  categoryColor?: string | null;
  accountName?: string | null;
  toAccountName?: string | null;
}

export interface CategoryBarItem {
  categoryId: number | null;
  categoryName: string;
  color: string;
  amount: number;
  sharePct: number;
  barPct: number;
  txCount: number;
  currency: string;
}

export interface DonutSlice {
  categoryName: string;
  color: string;
  amount: number;
  sharePct: number;
  startAngle: number;
  endAngle: number;
}

export interface DailySeriesPoint {
  date: string;
  dayShort: string;
  dayNumber: string;
  dateLabel: string;
  expense: number;
  income: number;
  refund: number;
  net: number;
  txCount: number;
  isPeakExpense: boolean;
}

export interface CashflowBarItem {
  key: 'expense' | 'income' | 'refund' | 'net';
  label: string;
  amount: number;
  signedAmount: number;
  color: string;
  tintColor: string;
}

export interface SpendingReportRow {
  id: number;
  date: string;
  dateShort: string;
  description: string;
  subtext: string;
  categoryName: string;
  categoryColor: string;
  accountName: string;
  kind: 'expense' | 'income' | 'refund' | 'transfer';
  amount: number;
  currency: string;
}

export interface SpendingReportInsightItem {
  label: string;
  amount: number;
  currency: string;
  detail: string;
}

export interface SpendingReportData {
  period: SpendingReportPeriod;
  selectedDate: string;
  from: string;
  to: string;
  title: string;
  periodLabel: string;
  generatedLabel: string;
  ownerName: string | null;
  filename: string;
  defaultCurrency: string;
  chartCurrency: string;
  hasOtherCurrencies: boolean;
  expenseTotals: DailyMoneyTotal[];
  incomeTotals: DailyMoneyTotal[];
  refundTotals: DailyMoneyTotal[];
  netTotals: DailyMoneyTotal[];
  transactionCount: number;
  expenseCount: number;
  incomeCount: number;
  refundCount: number;
  transferCount: number;
  savingsRatePct: number | null;
  averageDailyExpense: number;
  activeSpendDays: number;
  topCategory: SpendingReportInsightItem | null;
  largestExpense: SpendingReportInsightItem | null;
  categoryBars: CategoryBarItem[];
  donutSlices: DonutSlice[];
  dailySeries: DailySeriesPoint[];
  cashflowBars: CashflowBarItem[];
  rows: SpendingReportRow[];
}

export const PEEKO_REPORT_PALETTE = [
  '#FF5C7A',
  '#1F1B3A',
  '#0F8B6A',
  '#6C63B5',
  '#E88D2A',
  '#2D8BBA',
  '#C8528C',
  '#64748B',
] as const;

const OTHER_SLICE_COLOR = '#94A3B8';

function normalizeCurrency(code?: string | null, fallback = 'USD'): string {
  const cleaned = code?.trim().toUpperCase();
  if (cleaned) return cleaned;
  const fb = fallback.trim().toUpperCase();
  return fb || 'USD';
}

function parseIsoDateUtc(isoDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    const fallback = getLocalIsoDate();
    const [y, m, d] = fallback.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12));
  }
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
}

function formatUtcDate(isoDate: string, options: Intl.DateTimeFormatOptions): string {
  const dt = parseIsoDateUtc(isoDate);
  return sanitizePdfText(
    dt.toLocaleDateString('en-US', {
      ...options,
      timeZone: 'UTC',
    })
  );
}

/**
 * Returns the ISO Monday-to-Sunday week range containing `isoDate` using UTC-safe arithmetic.
 */
export function getIsoWeekRange(isoDate: string): {
  from: string;
  to: string;
  dates: string[];
} {
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate : getLocalIsoDate();
  const dt = parseIsoDateUtc(valid);
  // getUTCDay(): 0 = Sun, 1 = Mon, ..., 6 = Sat -> offset from Monday
  const mondayOffset = (dt.getUTCDay() + 6) % 7;
  const from = shiftIsoDate(valid, -mondayOffset);
  const dates = Array.from({ length: 7 }, (_, i) => shiftIsoDate(from, i));
  const to = dates[6];
  return { from, to, dates };
}

/**
 * Normalizes whitespace, Unicode minus/quotes/dashes, and strips astral/emoji glyphs
 * so built-in PDF Helvetica (WinAnsi) always renders crisply without missing-glyph boxes.
 */
export function sanitizePdfText(value: string): string {
  return value
    .replace(/[\u00A0\u202F\u2007]/g, ' ')
    .replace(/\u2212/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2192/g, '->')
    .replace(/[\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/[\u2600-\u27BF\uFE0E\uFE0F\u200D]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatPdfMoney(
  minor: number,
  currency: string,
  opts?: { compact?: boolean; signed?: boolean }
): string {
  if (!opts?.compact) {
    return sanitizePdfText(formatMoney(minor, currency, opts));
  }

  const cfg = getCurrencyConfig(currency);
  const safeMinor = Number.isFinite(minor) ? Math.round(minor) : 0;
  const majorValue = safeMinor / 100;
  const displayValue =
    cfg.fractionDigits === 0 ? Math.round(majorValue) : majorValue;

  const absFormatted = new Intl.NumberFormat(cfg.locale, {
    style: 'currency',
    currency: cfg.code,
    notation: 'compact',
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(Math.abs(displayValue));

  const signedFormatted =
    safeMinor < 0
      ? `-${absFormatted}`
      : opts?.signed && safeMinor > 0
        ? `+${absFormatted}`
        : absFormatted;

  return sanitizePdfText(signedFormatted);
}

/**
 * Computes a rounded upper axis bound and 5 evenly spaced ticks (0%, 25%, 50%, 75%, 100%)
 * using 4-divisible intervals so bars fill ~70-85% of the plot height.
 */
export function computeNiceAxisMax(maxValue: number): { max: number; ticks: number[] } {
  if (!Number.isFinite(maxValue) || maxValue <= 0) {
    return { max: 100, ticks: [0, 25, 50, 75, 100] };
  }

  const target = maxValue * 1.1;
  const exponent = Math.floor(Math.log10(target));
  const base = Math.pow(10, exponent);
  const fraction = target / base;

  const niceSteps = [1, 1.2, 1.6, 2, 2.4, 3.2, 4, 5, 6, 8, 10];
  const niceFactor = niceSteps.find((step) => fraction <= step) ?? 10;

  const niceMax = Math.max(4, Math.ceil(niceFactor * base));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(niceMax * ratio));
  return { max: niceMax, ticks };
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

/**
 * Builds a closed SVG path for an annular donut segment starting from 12 o'clock clockwise.
 */
export function buildDonutArcPath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngleDeg: number,
  endAngleDeg: number
): string {
  const sweep = Math.min(359.99, Math.max(0.01, endAngleDeg - startAngleDeg));
  const clampedEnd = startAngleDeg + sweep;
  const outerStart = polarToCartesian(cx, cy, outerR, startAngleDeg);
  const outerEnd = polarToCartesian(cx, cy, outerR, clampedEnd);
  const innerEnd = polarToCartesian(cx, cy, innerR, clampedEnd);
  const innerStart = polarToCartesian(cx, cy, innerR, startAngleDeg);
  const largeArcFlag = sweep > 180 ? 1 : 0;

  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArcFlag} 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArcFlag} 0 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function addCurrencyAmount(map: Map<string, number>, currency: string, amount: number) {
  map.set(currency, (map.get(currency) ?? 0) + Math.round(amount));
}

function mapToSortedTotals(map: Map<string, number>): DailyMoneyTotal[] {
  return [...map.entries()]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

function resolveCategoryColor(
  categoryId: number | null,
  categoryName: string,
  explicitColor: string | null | undefined,
  categoryColors: ReadonlyMap<number | null, string> | undefined,
  assignedColors: Map<string, string>
): string {
  const key = `${categoryId ?? 'none'}:${categoryName}`;
  const existing = assignedColors.get(key);
  if (existing) return existing;

  const mapColor = categoryId != null ? categoryColors?.get(categoryId) : undefined;
  const candidate = explicitColor?.trim() || mapColor?.trim();
  const resolved =
    candidate && /^#[0-9a-fA-F]{6}$/.test(candidate)
      ? candidate
      : PEEKO_REPORT_PALETTE[assignedColors.size % PEEKO_REPORT_PALETTE.length];

  assignedColors.set(key, resolved);
  return resolved;
}

function buildRowSubtext(tx: SpendingReportTransaction, currency: string): string {
  const parts: string[] = [];

  if (tx.splits && tx.splits.length > 0) {
    const splitSummary = tx.splits
      .map((sp) => `${sanitizePdfText(sp.categoryName || 'Uncategorized')} ${formatPdfMoney(sp.amount, currency)}`)
      .join(' | ');
    parts.push(`Split: ${splitSummary}`);
  }

  if (tx.type === 'transfer' && tx.toAccountName) {
    parts.push(`-> ${sanitizePdfText(tx.toAccountName)}`);
  }

  if (tx.notes?.trim()) {
    parts.push(sanitizePdfText(tx.notes));
  }

  if (tx.tags && tx.tags.length > 0) {
    const cleanTags = tx.tags.map((t) => `#${sanitizePdfText(t)}`).filter((t) => t.length > 1);
    if (cleanTags.length > 0) parts.push(cleanTags.join(' '));
  }

  const combined = parts.join(' - ');
  if (combined.length <= 92) return combined;
  return `${combined.slice(0, 89).trimEnd()}...`;
}

export function buildSpendingReportData(input: {
  period: SpendingReportPeriod;
  selectedDate: string;
  transactions: SpendingReportTransaction[];
  defaultCurrency: string;
  categoryColors?: ReadonlyMap<number | null, string>;
  ownerName?: string | null;
  generatedAt?: Date;
}): SpendingReportData {
  const defaultCurrency = normalizeCurrency(input.defaultCurrency);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(input.selectedDate)
    ? input.selectedDate
    : getLocalIsoDate();

  const range =
    input.period === 'weekly'
      ? getIsoWeekRange(validDate)
      : { from: validDate, to: validDate, dates: [validDate] };

  const inRange = input.transactions.filter(
    (tx) => tx.date >= range.from && tx.date <= range.to
  );

  const expenseByCurrency = new Map<string, number>();
  const incomeByCurrency = new Map<string, number>();
  const refundByCurrency = new Map<string, number>();
  const allCurrencies = new Set<string>();

  let expenseCount = 0;
  let incomeCount = 0;
  let refundCount = 0;
  let transferCount = 0;

  for (const tx of inRange) {
    const curr = normalizeCurrency(tx.accountCurrency, defaultCurrency);
    allCurrencies.add(curr);
    if (tx.type === 'expense') {
      expenseCount += 1;
      addCurrencyAmount(expenseByCurrency, curr, tx.amount);
    } else if (tx.type === 'income') {
      if (isRefund(tx)) {
        refundCount += 1;
        addCurrencyAmount(refundByCurrency, curr, tx.amount);
      } else {
        incomeCount += 1;
        addCurrencyAmount(incomeByCurrency, curr, tx.amount);
      }
    } else if (tx.type === 'transfer') {
      transferCount += 1;
    }
  }

  const netCurrencies = new Set<string>([
    ...expenseByCurrency.keys(),
    ...incomeByCurrency.keys(),
    ...refundByCurrency.keys(),
  ]);
  const netByCurrency = new Map<string, number>();
  for (const curr of netCurrencies) {
    const net =
      (incomeByCurrency.get(curr) ?? 0) +
      (refundByCurrency.get(curr) ?? 0) -
      (expenseByCurrency.get(curr) ?? 0);
    netByCurrency.set(curr, net);
  }

  const expenseTotals = mapToSortedTotals(expenseByCurrency);
  const incomeTotals = mapToSortedTotals(incomeByCurrency);
  const refundTotals = mapToSortedTotals(refundByCurrency);
  const netTotals = mapToSortedTotals(netByCurrency);

  // Pick primary currency for single-scale charts
  let chartCurrency = defaultCurrency;
  if (allCurrencies.size > 0 && !allCurrencies.has(defaultCurrency)) {
    if (expenseTotals.length > 0) {
      const topExpenseCurr = [...expenseTotals].sort((a, b) => b.amount - a.amount)[0];
      chartCurrency = topExpenseCurr.currency;
    } else {
      chartCurrency = [...allCurrencies].sort()[0];
    }
  }
  const hasOtherCurrencies = allCurrencies.size > 1;

  // Deterministic category colors + category aggregation in chartCurrency
  const assignedColors = new Map<string, string>();
  const categoryAgg = new Map<
    string,
    {
      categoryId: number | null;
      categoryName: string;
      color: string;
      amount: number;
      txIds: Set<number>;
    }
  >();

  let largestExpense: SpendingReportInsightItem | null = null;

  for (const tx of inRange) {
    const curr = normalizeCurrency(tx.accountCurrency, defaultCurrency);
    if (tx.type !== 'expense') continue;

    if (
      curr === chartCurrency &&
      (!largestExpense || tx.amount > largestExpense.amount)
    ) {
      const label = sanitizePdfText(tx.description || tx.categoryName || 'Expense');
      largestExpense = {
        label,
        amount: Math.round(tx.amount),
        currency: curr,
        detail: `${formatUtcDate(tx.date, { month: 'short', day: 'numeric' })} - ${sanitizePdfText(
          tx.categoryName || 'Uncategorized'
        )}`,
      };
    }

    if (curr !== chartCurrency) continue;

    const splits = tx.splits ?? [];
    if (splits.length > 0) {
      for (const sp of splits) {
        const catName = sanitizePdfText(sp.categoryName || 'Uncategorized');
        const color = resolveCategoryColor(
          sp.categoryId,
          catName,
          null,
          input.categoryColors,
          assignedColors
        );
        const key = `${sp.categoryId ?? 'none'}:${catName}`;
        const existing = categoryAgg.get(key);
        if (existing) {
          existing.amount += Math.round(sp.amount);
          existing.txIds.add(tx.id);
        } else {
          categoryAgg.set(key, {
            categoryId: sp.categoryId,
            categoryName: catName,
            color,
            amount: Math.round(sp.amount),
            txIds: new Set([tx.id]),
          });
        }
      }
    } else {
      const catName = sanitizePdfText(tx.categoryName || 'Uncategorized');
      const color = resolveCategoryColor(
        tx.categoryId,
        catName,
        tx.categoryColor,
        input.categoryColors,
        assignedColors
      );
      const key = `${tx.categoryId ?? 'none'}:${catName}`;
      const existing = categoryAgg.get(key);
      if (existing) {
        existing.amount += Math.round(tx.amount);
        existing.txIds.add(tx.id);
      } else {
        categoryAgg.set(key, {
          categoryId: tx.categoryId,
          categoryName: catName,
          color,
          amount: Math.round(tx.amount),
          txIds: new Set([tx.id]),
        });
      }
    }
  }

  const sortedCategories = [...categoryAgg.values()].sort(
    (a, b) => b.amount - a.amount || a.categoryName.localeCompare(b.categoryName)
  );
  const chartExpenseTotal = expenseByCurrency.get(chartCurrency) ?? 0;
  const maxCategoryAmount = sortedCategories[0]?.amount ?? 0;

  const categoryBars: CategoryBarItem[] = sortedCategories.slice(0, 8).map((cat) => ({
    categoryId: cat.categoryId,
    categoryName: cat.categoryName,
    color: cat.color,
    amount: cat.amount,
    sharePct: chartExpenseTotal > 0 ? (cat.amount / chartExpenseTotal) * 100 : 0,
    barPct: maxCategoryAmount > 0 ? (cat.amount / maxCategoryAmount) * 100 : 0,
    txCount: cat.txIds.size,
    currency: chartCurrency,
  }));

  // Build donut slices (top 5 + rolled-up "Other" if >6 categories, or all <=6)
  let donutSlices: DonutSlice[] = [];
  if (sortedCategories.length > 0 && chartExpenseTotal > 0) {
    const rawSlices =
      sortedCategories.length > 6
        ? [
            ...sortedCategories.slice(0, 5).map((c) => ({
              categoryName: c.categoryName,
              color: c.color,
              amount: c.amount,
            })),
            {
              categoryName: 'Other',
              color: OTHER_SLICE_COLOR,
              amount: sortedCategories
                .slice(5)
                .reduce((acc, item) => acc + item.amount, 0),
            },
          ]
        : sortedCategories.map((c) => ({
            categoryName: c.categoryName,
            color: c.color,
            amount: c.amount,
          }));

    const sliceSum = rawSlices.reduce((acc, s) => acc + s.amount, 0);
    let cursorAngle = 0;
    donutSlices = rawSlices.map((slice, idx) => {
      const sharePct = sliceSum > 0 ? (slice.amount / sliceSum) * 100 : 0;
      const startAngle = cursorAngle;
      const endAngle =
        idx === rawSlices.length - 1
          ? 360
          : cursorAngle + (sliceSum > 0 ? (slice.amount / sliceSum) * 360 : 0);
      cursorAngle = endAngle;
      return {
        categoryName: slice.categoryName,
        color: slice.color,
        amount: slice.amount,
        sharePct,
        startAngle,
        endAngle,
      };
    });
  }

  const topCategory: SpendingReportInsightItem | null =
    sortedCategories.length > 0
      ? {
          label: sortedCategories[0].categoryName,
          amount: sortedCategories[0].amount,
          currency: chartCurrency,
          detail: `${(
            (sortedCategories[0].amount / Math.max(1, chartExpenseTotal)) *
            100
          ).toFixed(1)}% of ${chartCurrency} spending`,
        }
      : null;

  // Daily series for charts & weekly table (scoped to chartCurrency for amounts, all txns for txCount)
  const dayBuckets = new Map<
    string,
    { expense: number; income: number; refund: number; txCount: number }
  >();
  for (const date of range.dates) {
    dayBuckets.set(date, { expense: 0, income: 0, refund: 0, txCount: 0 });
  }

  for (const tx of inRange) {
    const bucket = dayBuckets.get(tx.date);
    if (!bucket) continue;
    bucket.txCount += 1;
    const curr = normalizeCurrency(tx.accountCurrency, defaultCurrency);
    if (curr !== chartCurrency) continue;

    if (tx.type === 'expense') {
      bucket.expense += Math.round(tx.amount);
    } else if (tx.type === 'income') {
      if (isRefund(tx)) bucket.refund += Math.round(tx.amount);
      else bucket.income += Math.round(tx.amount);
    }
  }

  let peakExpenseAmount = 0;
  let peakExpenseDate: string | null = null;
  let activeSpendDays = 0;

  for (const date of range.dates) {
    const bucket = dayBuckets.get(date)!;
    if (bucket.expense > 0) {
      activeSpendDays += 1;
      if (bucket.expense > peakExpenseAmount) {
        peakExpenseAmount = bucket.expense;
        peakExpenseDate = date;
      }
    }
  }

  const dailySeries: DailySeriesPoint[] = range.dates.map((date) => {
    const bucket = dayBuckets.get(date)!;
    return {
      date,
      dayShort: formatUtcDate(date, { weekday: 'short' }),
      dayNumber: String(Number(date.slice(-2))),
      dateLabel: formatUtcDate(date, { month: 'short', day: 'numeric' }),
      expense: bucket.expense,
      income: bucket.income,
      refund: bucket.refund,
      net: bucket.income + bucket.refund - bucket.expense,
      txCount: bucket.txCount,
      isPeakExpense: peakExpenseDate === date && bucket.expense > 0,
    };
  });

  const averageDailyExpense =
    input.period === 'weekly'
      ? Math.round(chartExpenseTotal / 7)
      : chartExpenseTotal;

  const chartIncomeTotal = incomeByCurrency.get(chartCurrency) ?? 0;
  const chartRefundTotal = refundByCurrency.get(chartCurrency) ?? 0;
  const chartNetTotal = netByCurrency.get(chartCurrency) ?? 0;

  const cashflowBars: CashflowBarItem[] = [
    {
      key: 'expense',
      label: 'Expenses',
      amount: chartExpenseTotal,
      signedAmount: -chartExpenseTotal,
      color: '#FF5C7A',
      tintColor: '#FFE8ED',
    },
    {
      key: 'income',
      label: 'Income',
      amount: chartIncomeTotal,
      signedAmount: chartIncomeTotal,
      color: '#0F8B6A',
      tintColor: '#E1F7F0',
    },
    {
      key: 'refund',
      label: 'Refunds',
      amount: chartRefundTotal,
      signedAmount: chartRefundTotal,
      color: '#6C63B5',
      tintColor: '#EEECF9',
    },
    {
      key: 'net',
      label: 'Net',
      amount: Math.abs(chartNetTotal),
      signedAmount: chartNetTotal,
      color: chartNetTotal >= 0 ? '#1F1B3A' : '#B3243F',
      tintColor: chartNetTotal >= 0 ? '#ECEAF5' : '#FFE3E9',
    },
  ];

  const savingsRatePct =
    chartIncomeTotal > 0
      ? Math.round(((chartIncomeTotal + chartRefundTotal - chartExpenseTotal) / chartIncomeTotal) * 1000) / 10
      : null;

  // Chronological ledger rows
  const rows: SpendingReportRow[] = [...inRange]
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
    .map((tx) => {
      const curr = normalizeCurrency(tx.accountCurrency, defaultCurrency);
      const kind: SpendingReportRow['kind'] =
        tx.type === 'income'
          ? isRefund(tx)
            ? 'refund'
            : 'income'
          : tx.type === 'transfer'
            ? 'transfer'
            : 'expense';

      const catName =
        kind === 'transfer'
          ? 'Transfer'
          : sanitizePdfText(tx.categoryName || 'Uncategorized');
      const catColor =
        kind === 'transfer'
          ? '#64748B'
          : resolveCategoryColor(
              tx.categoryId,
              catName,
              tx.categoryColor,
              input.categoryColors,
              assignedColors
            );

      return {
        id: tx.id,
        date: tx.date,
        dateShort: formatUtcDate(tx.date, { month: 'short', day: 'numeric' }),
        description: sanitizePdfText(tx.description || catName || 'Transaction'),
        subtext: buildRowSubtext(tx, curr),
        categoryName: catName,
        categoryColor: catColor,
        accountName: sanitizePdfText(tx.accountName || '-'),
        kind,
        amount: Math.round(tx.amount),
        currency: curr,
      };
    });

  const periodLabel =
    input.period === 'weekly'
      ? `${formatUtcDate(range.from, {
          month: 'short',
          day: 'numeric',
        })} - ${formatUtcDate(range.to, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })}`
      : formatUtcDate(range.from, {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        });

  const generatedDate = input.generatedAt ?? new Date();
  const generatedLabel = sanitizePdfText(
    generatedDate.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  );

  const filename =
    input.period === 'weekly'
      ? `peeko-weekly-report-${range.from}_to_${range.to}.pdf`
      : `peeko-daily-report-${range.from}.pdf`;

  return {
    period: input.period,
    selectedDate: validDate,
    from: range.from,
    to: range.to,
    title: input.period === 'weekly' ? 'Weekly Spending Report' : 'Daily Spending Report',
    periodLabel,
    generatedLabel,
    ownerName: input.ownerName?.trim() ? sanitizePdfText(input.ownerName) : null,
    filename,
    defaultCurrency,
    chartCurrency,
    hasOtherCurrencies,
    expenseTotals,
    incomeTotals,
    refundTotals,
    netTotals,
    transactionCount: inRange.length,
    expenseCount,
    incomeCount,
    refundCount,
    transferCount,
    savingsRatePct,
    averageDailyExpense,
    activeSpendDays,
    topCategory,
    largestExpense,
    categoryBars,
    donutSlices,
    dailySeries,
    cashflowBars,
    rows,
  };
}
