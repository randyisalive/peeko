export type RecurringDateRule =
  | 'fixed_day'
  | 'working_days_before_month_end'
  | 'last_day_of_month';

const DAY_MS = 24 * 60 * 60 * 1000;

function formatUtcIsoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function parseIsoParts(dateStr: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) {
    const now = new Date();
    return {
      year: now.getUTCFullYear(),
      month: now.getUTCMonth() + 1,
      day: now.getUTCDate(),
    };
  }
  return {
    year: parseInt(m[1], 10),
    month: parseInt(m[2], 10),
    day: parseInt(m[3], 10),
  };
}

function addMonthsYm(year: number, month1Based: number, delta: number): { year: number; month: number } {
  const total = year * 12 + (month1Based - 1) + delta;
  return {
    year: Math.floor(total / 12),
    month: (((total % 12) + 12) % 12) + 1,
  };
}

/**
 * Computes the date N working days (Mon-Fri) before the 1st day of the following month.
 * E.g. workingDaysBefore=1 returns the last weekday of the month;
 * workingDaysBefore=2 returns the 2nd-to-last weekday of the month.
 */
export function getWorkingDaysBeforeNextMonth(
  year: number,
  month1Based: number,
  workingDaysBefore = 2
): string {
  const targetCount = Math.max(1, Math.min(10, Math.round(workingDaysBefore)));
  // In JS Date.UTC(year, monthIndex, 1), passing month1Based (1..12) yields the 1st of next month.
  let cursorMs = Date.UTC(year, month1Based, 1);
  let counted = 0;

  while (counted < targetCount) {
    cursorMs -= DAY_MS;
    const dow = new Date(cursorMs).getUTCDay();
    if (dow !== 0 && dow !== 6) {
      counted += 1;
    }
  }

  return formatUtcIsoDate(cursorMs);
}

/**
 * Returns the last calendar day of `(year, month1Based)` in YYYY-MM-DD format.
 */
export function getLastCalendarDayOfMonth(year: number, month1Based: number): string {
  const lastDayMs = Date.UTC(year, month1Based, 0);
  return formatUtcIsoDate(lastDayMs);
}

/**
 * Computes the next dynamic due date on or after `referenceDateStr`.
 */
export function computeNextDynamicDueDate(
  dateRule: RecurringDateRule,
  referenceDateStr: string,
  businessDayOffset = 2
): string {
  const { year, month } = parseIsoParts(referenceDateStr);
  if (dateRule === 'fixed_day') {
    return referenceDateStr;
  }

  const candidateThisMonth =
    dateRule === 'working_days_before_month_end'
      ? getWorkingDaysBeforeNextMonth(year, month, businessDayOffset)
      : getLastCalendarDayOfMonth(year, month);

  if (candidateThisMonth >= referenceDateStr) {
    return candidateThisMonth;
  }

  const next = addMonthsYm(year, month, 1);
  return dateRule === 'working_days_before_month_end'
    ? getWorkingDaysBeforeNextMonth(next.year, next.month, businessDayOffset)
    : getLastCalendarDayOfMonth(next.year, next.month);
}

/**
 * Advances a recurring schedule due date cleanly, honoring dynamic monthly payday rules.
 */
export function advanceRecurringDueDate(
  dateStr: string,
  frequency: string,
  dateRule: RecurringDateRule = 'fixed_day',
  businessDayOffset = 2
): string {
  const { year, month, day } = parseIsoParts(dateStr);

  if (frequency === 'monthly' && dateRule === 'working_days_before_month_end') {
    const next = addMonthsYm(year, month, 1);
    return getWorkingDaysBeforeNextMonth(next.year, next.month, businessDayOffset);
  }

  if (frequency === 'monthly' && dateRule === 'last_day_of_month') {
    const next = addMonthsYm(year, month, 1);
    return getLastCalendarDayOfMonth(next.year, next.month);
  }

  const dt = new Date(Date.UTC(year, month - 1, day));
  if (frequency === 'weekly') dt.setUTCDate(dt.getUTCDate() + 7);
  else if (frequency === 'biweekly') dt.setUTCDate(dt.getUTCDate() + 14);
  else if (frequency === 'yearly') dt.setUTCFullYear(dt.getUTCFullYear() + 1);
  else dt.setUTCMonth(dt.getUTCMonth() + 1);

  return dt.toISOString().slice(0, 10);
}

/**
 * Returns the next `count` monthly occurrence dates for live UI preview.
 */
export function previewUpcomingRecurringDates(
  dateRule: RecurringDateRule,
  businessDayOffset: number,
  count = 3,
  referenceDateStr = new Date().toISOString().slice(0, 10)
): string[] {
  if (dateRule === 'fixed_day') return [];
  const results: string[] = [];
  let current = computeNextDynamicDueDate(dateRule, referenceDateStr, businessDayOffset);
  for (let i = 0; i < count; i++) {
    results.push(current);
    current = advanceRecurringDueDate(current, 'monthly', dateRule, businessDayOffset);
  }
  return results;
}

export function formatRecurringRuleLabel(
  dateRule?: string | null,
  businessDayOffset?: number | null
): string | null {
  if (dateRule === 'working_days_before_month_end') {
    const n = businessDayOffset && businessDayOffset >= 1 ? businessDayOffset : 2;
    return n === 1
      ? 'Last working day of month'
      : `${n} working days before next month`;
  }
  if (dateRule === 'last_day_of_month') {
    return 'Last day of month';
  }
  return null;
}
