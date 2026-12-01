import { describe, expect, it } from 'vitest';
import {
  calculateTransferCreditMinor,
  convertMinorCurrency,
  convertToBaseMinor,
  formatMoney,
  fromMinor,
  resolveTransactionCurrency,
  toMinor,
} from '../currency';
import { calculateSafeToSpend } from '../safe-to-spend';
import {
  calculateAmortizationSchedule,
  compareDebtStrategies,
  simulateDebtPayoff,
} from '../loans';
import {
  calculateBudgetSplit,
  calculateCreditUtilization,
  calculateDTI,
  calculateEmergencyFundRunway,
  calculateGoalProgress,
  calculateNetWorth,
  calculatePortfolioSummary,
  calculateSavingsRate,
} from '../metrics';
import { generateTransactionsCsv, parseCsv } from '../csv';
import { parseOfx, parseQif } from '../statement-parsers';
import { forecastCashFlow } from '../forecast';
import { detectSubscriptionAnomalies } from '../subscriptions';
import { simulateFinancialScenario } from '../scenario';

describe('currency helpers', () => {
  it('converts decimal values to minor units without IEEE-754 drift', () => {
    expect(toMinor('19.99')).toBe(1999);
    expect(toMinor(19.99)).toBe(1999);
    expect(toMinor('1,250.5')).toBe(125050);
    expect(toMinor('-42.10')).toBe(-4210);
    expect(toMinor('10.125')).toBe(1013);
    expect(fromMinor(1999)).toBe(19.99);
  });

  it('formats USD and IDR cleanly', () => {
    expect(formatMoney(125050, 'USD')).toBe('$1,250.50');
    expect(formatMoney(-5000, 'USD')).toBe('-$50.00');
    expect(formatMoney(5000, 'USD', { signed: true })).toBe('+$50.00');
    const idr = formatMoney(150000000, 'IDR');
    expect(idr).toContain('1.500.000');
  });

  it('resolves transaction currency from account -> entry -> workspace fallback', () => {
    expect(
      resolveTransactionCurrency({
        accountCurrency: 'usd',
        entryCurrency: 'EUR',
        workspaceCurrency: 'IDR',
      })
    ).toBe('USD');
    expect(
      resolveTransactionCurrency({
        accountCurrency: '',
        entryCurrency: 'eur',
        workspaceCurrency: 'IDR',
      })
    ).toBe('EUR');
    expect(
      resolveTransactionCurrency({
        accountCurrency: null,
        entryCurrency: undefined,
        workspaceCurrency: 'idr',
      })
    ).toBe('IDR');
  });

  it('converts cross-currency transfer amounts accurately in integer minor units', () => {
    const fxRates = { USD: 1, IDR: 0.0000625 };

    expect(convertMinorCurrency(toMinor(100), 'USD', 'IDR', fxRates)).toBe(160000000);
    expect(convertMinorCurrency(160000000, 'IDR', 'USD', fxRates)).toBe(10000);

    expect(
      calculateTransferCreditMinor({
        amountMinor: toMinor(100),
        fromCurrency: 'USD',
        toCurrency: 'USD',
        fxRates,
      })
    ).toEqual({
      convertedMinor: 10000,
      usedFxRate: false,
      rateMissing: false,
    });

    expect(
      calculateTransferCreditMinor({
        amountMinor: toMinor(100),
        fromCurrency: 'USD',
        toCurrency: 'IDR',
        fxRates,
      })
    ).toEqual({
      convertedMinor: 160000000,
      usedFxRate: true,
      rateMissing: false,
    });

    expect(
      calculateTransferCreditMinor({
        amountMinor: 160000000,
        fromCurrency: 'IDR',
        toCurrency: 'USD',
        fxRates,
      })
    ).toEqual({
      convertedMinor: 10000,
      usedFxRate: true,
      rateMissing: false,
    });

    expect(
      calculateTransferCreditMinor({
        amountMinor: toMinor(100),
        fromCurrency: 'USD',
        toCurrency: 'EUR',
        fxRates: { USD: 1 },
      })
    ).toEqual({
      convertedMinor: 10000,
      usedFxRate: false,
      rateMissing: true,
    });
  });
});

describe('safe-to-spend calculation', () => {
  it('computes healthy monthly, weekly, and daily safe-to-spend allowances', () => {
    const res = calculateSafeToSpend({
      monthlyIncome: toMinor(6000),
      fixedBills: toMinor(2000),
      minimumLoanPayments: toMinor(500),
      savingsTargets: toMinor(1000),
      spentSoFar: toMinor(500),
      daysRemainingInMonth: 20,
    });

    expect(res.monthlyDiscretionaryBudget).toBe(toMinor(2500));
    expect(res.remainingMonthly).toBe(toMinor(2000));
    expect(res.remainingDaily).toBe(toMinor(100));
    expect(res.status).toBe('healthy');
  });

  it('flags overspent when discretionary spending exceeds discretionary budget', () => {
    const res = calculateSafeToSpend({
      monthlyIncome: toMinor(4000),
      fixedBills: toMinor(2500),
      minimumLoanPayments: toMinor(500),
      savingsTargets: toMinor(500),
      spentSoFar: toMinor(750),
      daysRemainingInMonth: 10,
    });

    expect(res.remainingMonthly).toBe(toMinor(-250));
    expect(res.remainingDaily).toBe(toMinor(-25));
    expect(res.status).toBe('overspent');
  });

  it('flags tight when remaining is under 20% of budget', () => {
    const res = calculateSafeToSpend({
      monthlyIncome: toMinor(5000),
      fixedBills: toMinor(2500),
      minimumLoanPayments: toMinor(500),
      savingsTargets: toMinor(1000),
      spentSoFar: toMinor(900),
      daysRemainingInMonth: 5,
    });

    expect(res.remainingMonthly).toBe(toMinor(100));
    expect(res.status).toBe('tight');
  });
});

describe('loan amortization and avalanche vs snowball', () => {
  it('handles 0% APR loans accurately', () => {
    const res = calculateAmortizationSchedule({
      currentBalance: toMinor(1200),
      apr: 0,
      minimumPayment: toMinor(100),
      startDate: '2026-01',
    });

    expect(res.neverPaysOff).toBe(false);
    expect(res.monthsToPayoff).toBe(12);
    expect(res.totalInterestRemaining).toBe(0);
    expect(res.projectedPayoffDate).toBe('2027-01');
  });

  it('guards against negative amortization without hanging', () => {
    const res = calculateAmortizationSchedule({
      currentBalance: toMinor(10000),
      apr: 24, // 2% per month = $200 first month interest
      minimumPayment: toMinor(150),
      startDate: '2026-01',
    });

    expect(res.neverPaysOff).toBe(true);
    expect(res.schedule).toHaveLength(0);
  });

  it('ensures avalanche saves equal or more interest than snowball and both beat baseline', () => {
    const loans = [
      { id: 1, name: 'High APR Card', currentBalance: toMinor(5000), apr: 22.0, minimumPayment: toMinor(150) },
      { id: 2, name: 'Small Personal', currentBalance: toMinor(1500), apr: 7.0, minimumPayment: toMinor(75) },
      { id: 3, name: 'Auto Loan', currentBalance: toMinor(12000), apr: 5.5, minimumPayment: toMinor(300) },
    ];

    const comparison = compareDebtStrategies(loans, toMinor(200), '2026-01');
    expect(comparison.avalanche.neverPaysOff).toBe(false);
    expect(comparison.snowball.neverPaysOff).toBe(false);
    expect(comparison.avalanche.totalInterestPaid).toBeLessThanOrEqual(
      comparison.snowball.totalInterestPaid
    );
    expect(comparison.avalanche.totalInterestPaid).toBeLessThan(
      comparison.baseline.totalInterestPaid
    );
    expect(comparison.avalancheSavings.monthsSaved).toBeGreaterThan(0);

    // Snowball targets smallest balance (id 2) first
    const snowballFirstPaidOff = simulateDebtPayoff(loans, toMinor(200), 'snowball', '2026-01')
      .payoffOrder[0];
    expect(snowballFirstPaidOff.loanId).toBe(2);
  });
});

describe('financial health metrics', () => {
  it('computes DTI bands correctly', () => {
    expect(calculateDTI(toMinor(500), toMinor(5000))).toEqual({ ratioPct: 10, band: 'excellent' });
    expect(calculateDTI(toMinor(1400), toMinor(5000))).toEqual({ ratioPct: 28, band: 'good' });
    expect(calculateDTI(toMinor(2000), toMinor(5000))).toEqual({ ratioPct: 40, band: 'caution' });
    expect(calculateDTI(toMinor(2500), toMinor(5000))).toEqual({ ratioPct: 50, band: 'high' });
  });

  it('computes emergency fund runway and shortfall', () => {
    const runway = calculateEmergencyFundRunway(toMinor(12000), toMinor(3000), 6);
    expect(runway.monthsCovered).toBe(4);
    expect(runway.targetAmount).toBe(toMinor(18000));
    expect(runway.shortfall).toBe(toMinor(6000));
    expect(runway.status).toBe('building');
  });

  it('computes net worth, savings rate, goal progress, and 50/30/20 split', () => {
    const nw = calculateNetWorth(
      [
        { type: 'checking', balance: toMinor(5000), isLiquid: true },
        { type: 'savings', balance: toMinor(15000), isLiquid: true },
        { type: 'investment', balance: toMinor(25000), isLiquid: false },
        { type: 'credit_card', balance: toMinor(1500) },
      ],
      [{ currentBalance: toMinor(10000) }]
    );

    expect(nw.totalAssets).toBe(toMinor(45000));
    expect(nw.totalLiabilities).toBe(toMinor(11500));
    expect(nw.netWorth).toBe(toMinor(33500));
    expect(nw.liquidSavings).toBe(toMinor(20000));

    expect(calculateSavingsRate(toMinor(5000), toMinor(3500))).toBe(30);

    const goal = calculateGoalProgress(
      {
        targetAmount: toMinor(6000),
        currentAmount: toMinor(2000),
        targetDate: '2027-04-01',
        monthlyContribution: toMinor(1000),
      },
      new Date('2026-12-01')
    );
    expect(goal.remainingAmount).toBe(toMinor(4000));
    expect(goal.monthsRemaining).toBe(4);
    expect(goal.requiredMonthlyContribution).toBe(toMinor(1000));
    expect(goal.onTrack).toBe(true);

    const split = calculateBudgetSplit(toMinor(5000), toMinor(2500), toMinor(1500), toMinor(1000));
    expect(split.needs.actualPct).toBe(50);
    expect(split.wants.actualPct).toBe(30);
    expect(split.savings.actualPct).toBe(20);
  });
});

describe('RFC-4180 CSV parser and generator', () => {
  it('handles quoted commas, escaped quotes, and CRLF', () => {
    const csv = 'Date,Description,Amount\r\n2026-11-01,"Coffee, ""Espresso"" Bar",-5.75\r\n2026-11-02,Salary,3200.00';
    const parsed = parseCsv(csv);
    expect(parsed.headers).toEqual(['Date', 'Description', 'Amount']);
    expect(parsed.rows).toEqual([
      ['2026-11-01', 'Coffee, "Espresso" Bar', '-5.75'],
      ['2026-11-02', 'Salary', '3200.00'],
    ]);

    const exported = generateTransactionsCsv([
      {
        date: '2026-11-01',
        description: 'Coffee, "Espresso" Bar',
        type: 'expense',
        amountMajor: '5.75',
        category: 'Dining Out',
        account: 'Checking',
        tags: 'coffee',
        notes: '',
      },
    ]);
    expect(exported).toContain('"Coffee, ""Espresso"" Bar"');
  });
});

describe('Phase 1 & 2 modules: multi-currency, parsers, utilization, portfolio, forecast, anomalies, scenario', () => {
  it('converts multi-currency account balances into base Net Worth', () => {
    const fx = { USD: 1, EUR: 1.1 };
    expect(convertToBaseMinor(toMinor(100), 'EUR', 'USD', fx)).toBe(toMinor(110));

    const nw = calculateNetWorth(
      [
        { type: 'checking', balance: toMinor(1000), currency: 'USD', isLiquid: true },
        { type: 'savings', balance: toMinor(500), currency: 'EUR', isLiquid: true },
      ],
      [],
      'USD',
      fx
    );
    expect(nw.totalAssets).toBe(toMinor(1550));
    expect(nw.liquidSavings).toBe(toMinor(1550));
  });

  it('parses OFX and QIF bank statements accurately', () => {
    const ofx = `<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261115120000<TRNAMT>-45.20<NAME>Whole Foods<MEMO>Groceries</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261101<TRNAMT>3000.00<NAME>Payroll</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
    const ofxRows = parseOfx(ofx);
    expect(ofxRows).toHaveLength(2);
    expect(ofxRows[0]).toEqual({
      date: '2026-11-15',
      description: 'Whole Foods — Groceries',
      amount: 4520,
      type: 'expense',
    });
    expect(ofxRows[1].type).toBe('income');

    const qif = `!Type:Bank\nD11/20/2026\nT-18.50\nPCoffee Shop\nMLatte\n^\nD11/22/2026\nT500.00\nPClient Deposit\n^\n`;
    const qifRows = parseQif(qif);
    expect(qifRows).toHaveLength(2);
    expect(qifRows[0]).toEqual({
      date: '2026-11-20',
      description: 'Coffee Shop — Latte',
      amount: 1850,
      type: 'expense',
    });
    expect(qifRows[1].type).toBe('income');
  });

  it('computes credit card utilization bands and investment portfolio allocation drift', () => {
    const util = calculateCreditUtilization([
      { id: 1, name: 'Card A', type: 'credit_card', balance: toMinor(1500), creditLimit: toMinor(4000) },
      { id: 2, name: 'Card B', type: 'credit_card', balance: toMinor(800), creditLimit: toMinor(1000) },
    ]);
    expect(util.cards[0].status).toBe('warning'); // 37.5%
    expect(util.cards[1].status).toBe('critical'); // 80%
    expect(util.overallPct).toBe(46);

    const pf = calculatePortfolioSummary([
      { assetClass: 'etf', costBasis: toMinor(8000), marketValue: toMinor(9000), targetAllocationPct: 80 },
      { assetClass: 'bond', costBasis: toMinor(1000), marketValue: toMinor(1000), targetAllocationPct: 20 },
    ]);
    expect(pf.totalMarketValue).toBe(toMinor(10000));
    expect(pf.unrealizedGain).toBe(toMinor(1000));
    expect(pf.allocationByClass[0].driftPct).toBe(10); // 90% vs 80%
  });

  it('forecasts multi-month cash flow including loan payoff drop-off', () => {
    const fc = forecastCashFlow({
      startingLiquidBalance: toMinor(5000),
      recurringItems: [
        { amount: toMinor(4000), type: 'income', frequency: 'monthly', isActive: true },
        { amount: toMinor(2500), type: 'expense', frequency: 'monthly', isActive: true },
      ],
      activeLoans: [
        { id: 1, name: 'Short Loan', currentBalance: toMinor(400), apr: 0, minimumPayment: toMinor(200) },
      ],
      monthlyGoalContributions: toMinor(500),
      months: 4,
      startMonth: '2026-11',
    });
    expect(fc.points).toHaveLength(4);
    expect(fc.points[0].projectedLoanPayments).toBe(toMinor(200));
    expect(fc.points[2].projectedLoanPayments).toBe(0); // paid off after 2 months
    expect(fc.negativeMonthsCount).toBe(0);
  });

  it('detects subscription price hikes and duplicate charges', () => {
    const report = detectSubscriptionAnomalies(
      [
        { date: '2026-08-05', amount: toMinor(15), type: 'expense', description: 'Cloud Box' },
        { date: '2026-09-05', amount: toMinor(15), type: 'expense', description: 'Cloud Box' },
        { date: '2026-10-05', amount: toMinor(20), type: 'expense', description: 'Cloud Box' },
        { date: '2026-11-05', amount: toMinor(20), type: 'expense', description: 'Cloud Box' },
        { date: '2026-11-10', amount: toMinor(12), type: 'expense', description: 'Music App' },
        { date: '2026-11-11', amount: toMinor(12), type: 'expense', description: 'Music App' },
      ],
      [{ amount: toMinor(20), type: 'expense', frequency: 'monthly', isActive: true }]
    );
    expect(report.priceHikes).toHaveLength(1);
    expect(report.priceHikes[0].increaseAmount).toBe(toMinor(5));
    expect(report.duplicateCharges).toHaveLength(1);
    expect(report.duplicateCharges[0].occurrences).toBe(2);
  });

  it('simulates what-if scenario changes deterministically', () => {
    const res = simulateFinancialScenario(
      {
        monthlyIncome: toMinor(6000),
        fixedBills: toMinor(2000),
        minimumLoanPayments: toMinor(500),
        savingsTargets: toMinor(800),
        discretionarySpent: toMinor(600),
        liquidSavings: toMinor(12000),
        essentialMonthlyExpenses: toMinor(2500),
        emergencyTargetMonths: 6,
        daysRemainingInMonth: 10,
        loans: [{ id: 1, name: 'Auto', currentBalance: toMinor(6000), apr: 6, minimumPayment: toMinor(500) }],
      },
      {
        incomeChangePct: 10,
        extraMonthlySavings: toMinor(200),
        extraMonthlyDebt: toMinor(300),
        additionalMonthlyExpense: 0,
        newLoanAmount: 0,
        newLoanApr: 0,
        newLoanTermMonths: 12,
      }
    );
    expect(res.simulated.monthlyIncome).toBe(toMinor(6600));
    expect(res.simulated.debtPayoffMonths).toBeLessThan(res.baseline.debtPayoffMonths);
    expect(res.simulated.debtTotalInterest).toBeLessThan(res.baseline.debtTotalInterest);
  });
});
