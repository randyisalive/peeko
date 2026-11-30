import { describe, expect, it } from 'vitest';
import {
  advanceRecurringDueDate,
  computeNextDynamicDueDate,
  formatRecurringRuleLabel,
  getLastCalendarDayOfMonth,
  getWorkingDaysBeforeNextMonth,
  previewUpcomingRecurringDates,
} from '../recurring-dates';

describe('dynamic recurring payment dates', () => {
  it('computes 2 working days before next month across weekend boundaries', () => {
    // Nov 30, 2026 is Monday -> Mon (1), Sun/Sat skipped, Fri Nov 27 (2)
    expect(getWorkingDaysBeforeNextMonth(2026, 11, 2)).toBe('2026-11-27');
    // Dec 31, 2026 is Thursday -> Thu (1), Wed Dec 30 (2)
    expect(getWorkingDaysBeforeNextMonth(2026, 12, 2)).toBe('2026-12-30');
    // Jan 31, 2027 is Sunday -> Fri Jan 29 (1), Thu Jan 28 (2)
    expect(getWorkingDaysBeforeNextMonth(2027, 1, 2)).toBe('2027-01-28');
    // Feb 29, 2028 is Tuesday -> Tue (1), Mon Feb 28 (2)
    expect(getWorkingDaysBeforeNextMonth(2028, 2, 2)).toBe('2028-02-28');
  });

  it('computes 1 working day before next month and last calendar day including leap years', () => {
    expect(getWorkingDaysBeforeNextMonth(2027, 1, 1)).toBe('2027-01-29');
    expect(getLastCalendarDayOfMonth(2026, 2)).toBe('2026-02-28');
    expect(getLastCalendarDayOfMonth(2028, 2)).toBe('2028-02-29');
  });

  it('picks current or next month dynamically based on reference date', () => {
    expect(
      computeNextDynamicDueDate('working_days_before_month_end', '2026-11-15', 2)
    ).toBe('2026-11-27');
    expect(
      computeNextDynamicDueDate('working_days_before_month_end', '2026-11-28', 2)
    ).toBe('2026-12-30');
  });

  it('advances monthly salary across year rollover and builds previews', () => {
    expect(
      advanceRecurringDueDate(
        '2026-12-30',
        'monthly',
        'working_days_before_month_end',
        2
      )
    ).toBe('2027-01-28');

    expect(
      previewUpcomingRecurringDates('working_days_before_month_end', 2, 3, '2026-11-20')
    ).toEqual(['2026-11-27', '2026-12-30', '2027-01-28']);

    expect(formatRecurringRuleLabel('working_days_before_month_end', 2)).toBe(
      '2 working days before next month'
    );
    expect(formatRecurringRuleLabel('working_days_before_month_end', 1)).toBe(
      'Last working day of month'
    );
    expect(formatRecurringRuleLabel('last_day_of_month', 2)).toBe('Last day of month');
    expect(formatRecurringRuleLabel('fixed_day', 2)).toBeNull();
  });
});
