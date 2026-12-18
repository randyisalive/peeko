import { describe, expect, it } from 'vitest';
import {
  calculateCashLoanQuote,
  calculateMaxAffordableCashLoan,
  evaluateCashLoanAffordability,
  type CashLoanAffordabilityPlanInput,
} from '../cash-loan';

const BASE_PLAN: CashLoanAffordabilityPlanInput = {
  monthlyIncomeMinor: 1_000_000,
  fixedBillsMinor: 200_000,
  existingLoanMinimumsMinor: 100_000,
  savingsTargetsMinor: 100_000,
  bufferMinor: 50_000,
  minimumLivingBufferMinor: 0,
  maxDtiPct: 35,
  daysRemainingInMonth: 30,
};

describe('cash-loan: quote calculation', () => {
  it('calculates a 0% annuity loan exactly', () => {
    const quote = calculateCashLoanQuote({
      principalMinor: 1_200_000,
      annualRatePct: 0,
      termMonths: 12,
      method: 'annuity',
      startMonth: '2026-01',
    });

    expect(quote.netCashMinor).toBe(1_200_000);
    expect(quote.monthlyInstallmentMinor).toBe(100_000);
    expect(quote.totalInterestMinor).toBe(0);
    expect(quote.totalRepaymentMinor).toBe(1_200_000);
    expect(quote.totalCostOfBorrowingMinor).toBe(0);
    expect(quote.effectiveAnnualRatePct).toBe(0);
    expect(quote.schedule).toHaveLength(12);
    expect(quote.schedule[0].date).toBe('2026-02');
    expect(quote.schedule[11].date).toBe('2027-01');
    expect(quote.schedule[11].endingBalanceMinor).toBe(0);
    expect(quote.payoffMonth).toBe('2027-01');
    expect(quote.neverPaysOff).toBe(false);
  });

  it('calculates a normal annuity loan with interest and reconciles totals', () => {
    const quote = calculateCashLoanQuote({
      principalMinor: 1_200_000,
      annualRatePct: 12,
      termMonths: 12,
      method: 'annuity',
      startMonth: '2026-01',
    });

    expect(quote.monthlyInstallmentMinor).toBeGreaterThan(100_000);
    expect(quote.totalInterestMinor).toBeGreaterThan(0);
    expect(quote.schedule).toHaveLength(12);
    expect(quote.schedule[11].endingBalanceMinor).toBe(0);
    const sumPayments = quote.schedule.reduce((s, r) => s + r.paymentMinor, 0);
    const sumInterest = quote.schedule.reduce((s, r) => s + r.interestMinor, 0);
    expect(quote.totalRepaymentMinor).toBe(sumPayments);
    expect(quote.totalInterestMinor).toBe(sumInterest);
    expect(quote.totalRepaymentMinor).toBe(1_200_000 + quote.totalInterestMinor);
    expect(quote.totalCostOfBorrowingMinor).toBe(quote.totalInterestMinor);
    expect(quote.neverPaysOff).toBe(false);
    expect(quote.effectiveAnnualRatePct).not.toBeNull();
    expect(quote.effectiveAnnualRatePct!).toBeGreaterThan(12);
  });

  it('calculates a flat-rate loan correctly', () => {
    const quote = calculateCashLoanQuote({
      principalMinor: 1_200_000,
      annualRatePct: 12,
      termMonths: 12,
      method: 'flat',
      startMonth: '2026-01',
    });

    // 12% flat for 1 year = 144,000 total interest
    expect(quote.totalInterestMinor).toBe(144_000);
    expect(quote.monthlyInstallmentMinor).toBe(112_000);
    expect(quote.totalRepaymentMinor).toBe(1_344_000);
    expect(quote.schedule).toHaveLength(12);
    expect(quote.schedule[11].endingBalanceMinor).toBe(0);
    expect(quote.effectiveAnnualRatePct!).toBeGreaterThan(12);
  });

  it('deducts admin fees from net cash and includes them in borrowing cost', () => {
    const quote = calculateCashLoanQuote({
      principalMinor: 1_200_000,
      annualRatePct: 0,
      termMonths: 12,
      adminFeeMinor: 36_000,
      method: 'annuity',
      startMonth: '2026-01',
    });

    expect(quote.netCashMinor).toBe(1_164_000);
    expect(quote.totalRepaymentMinor).toBe(1_200_000);
    expect(quote.totalCostOfBorrowingMinor).toBe(36_000);
    expect(quote.effectiveAnnualRatePct!).toBeGreaterThan(0);
  });

  it('handles 1-month and 60-month terms without negative-amortization drift', () => {
    const shortQuote = calculateCashLoanQuote({
      principalMinor: 500_000,
      annualRatePct: 18,
      termMonths: 1,
      method: 'annuity',
    });
    expect(shortQuote.schedule).toHaveLength(1);
    expect(shortQuote.schedule[0].endingBalanceMinor).toBe(0);
    expect(shortQuote.neverPaysOff).toBe(false);

    const longQuote = calculateCashLoanQuote({
      principalMinor: 5_000_000,
      annualRatePct: 18,
      termMonths: 60,
      method: 'annuity',
    });
    expect(longQuote.schedule).toHaveLength(60);
    expect(longQuote.schedule[59].endingBalanceMinor).toBe(0);
    expect(longQuote.neverPaysOff).toBe(false);
    expect(longQuote.monthlyInstallmentMinor).toBeGreaterThan(0);
  });

  it('returns an empty quote for zero or invalid principal', () => {
    const quote = calculateCashLoanQuote({
      principalMinor: 0,
      annualRatePct: 12,
      termMonths: 12,
    });
    expect(quote.netCashMinor).toBe(0);
    expect(quote.monthlyInstallmentMinor).toBe(0);
    expect(quote.schedule).toHaveLength(0);
    expect(quote.neverPaysOff).toBe(false);
  });
});

describe('cash-loan: affordability evaluation', () => {
  it('evaluates an affordable loan and salary allocation', () => {
    const quote = calculateCashLoanQuote({
      principalMinor: 1_800_000,
      annualRatePct: 0,
      termMonths: 12,
      method: 'annuity',
    });
    // $150,000/mo installment on a plan with $550,000 Max Spending before the loan
    const result = evaluateCashLoanAffordability({ quote, monthlyPlan: BASE_PLAN });

    expect(result.maxSpendingBeforeMinor).toBe(550_000);
    expect(result.maxSpendingAfterMinor).toBe(400_000);
    expect(result.dtiBeforePct).toBe(10);
    expect(result.dtiAfterPct).toBe(25);
    expect(result.status).toBe('affordable');
    expect(result.dailySafeToSpendAfterMinor).toBe(13_333);
    expect(result.goalsStillFit).toBe(true);
    expect(result.warnings).toHaveLength(0);
    expect(result.salaryAllocation).toEqual({
      monthlyIncomeMinor: 1_000_000,
      fixedBillsMinor: 200_000,
      existingLoansMinor: 100_000,
      newLoanMinor: 150_000,
      savingsAndBufferMinor: 150_000,
      maxSpendingAfterMinor: 400_000,
    });
  });

  it('marks a loan as tight when DTI exceeds the target or Max Spending drops below the living buffer', () => {
    const quote = calculateCashLoanQuote({
      principalMinor: 3_600_000,
      annualRatePct: 0,
      termMonths: 12,
      method: 'annuity',
    });
    // $300,000/mo installment => DTI 40% (>35%, <=43%)
    const dtiTight = evaluateCashLoanAffordability({ quote, monthlyPlan: BASE_PLAN });
    expect(dtiTight.dtiAfterPct).toBe(40);
    expect(dtiTight.status).toBe('tight');
    expect(dtiTight.warnings.some((w) => w.includes('35%'))).toBe(true);

    const livingTight = evaluateCashLoanAffordability({
      quote,
      monthlyPlan: { ...BASE_PLAN, minimumLivingBufferMinor: 300_000 },
    });
    expect(livingTight.maxSpendingAfterMinor).toBe(250_000);
    expect(livingTight.status).toBe('tight');
  });

  it('marks a loan as not affordable when the installment exceeds Max Spending or DTI > 43%', () => {
    const quote = calculateCashLoanQuote({
      principalMinor: 6_000_000,
      annualRatePct: 0,
      termMonths: 12,
      method: 'annuity',
    });
    // $500,000/mo installment => after = 50,000 but DTI = 60% > 43%
    const result = evaluateCashLoanAffordability({ quote, monthlyPlan: BASE_PLAN });
    expect(result.maxSpendingAfterMinor).toBe(50_000);
    expect(result.status).toBe('not_affordable');
    expect(result.warnings.some((w) => w.includes('43%'))).toBe(true);

    const noIncome = evaluateCashLoanAffordability({
      quote,
      monthlyPlan: { ...BASE_PLAN, monthlyIncomeMinor: 0 },
    });
    expect(noIncome.status).toBe('not_affordable');
    expect(noIncome.warnings.some((w) => w.includes('income'))).toBe(true);
  });
});

describe('cash-loan: max affordable loan', () => {
  it('caps by DTI when the 35% DTI limit is the tighter constraint', () => {
    const max = calculateMaxAffordableCashLoan({
      monthlyPlan: {
        ...BASE_PLAN,
        // Make Max Spending very large so DTI binds first
        fixedBillsMinor: 0,
        existingLoanMinimumsMinor: 100_000,
        savingsTargetsMinor: 0,
        bufferMinor: 0,
      },
      termMonths: 12,
      annualRatePct: 0,
      method: 'annuity',
    });

    const expectedMaxInstallment = Math.floor(1_000_000 * 0.35 - 100_000); // 250,000
    expect(max.maxAffordableInstallmentMinor).toBe(expectedMaxInstallment);
    expect(max.bindingConstraint).toBe('dti');
    expect(max.maxAffordablePrincipalMinor).toBe(3_000_000);
    expect(max.scenarioTable.map((s) => s.termMonths)).toEqual([6, 12, 18, 24, 36]);
    expect(max.scenarioTable).toHaveLength(5);

    const quoteAtMax = calculateCashLoanQuote({
      principalMinor: max.maxAffordablePrincipalMinor,
      annualRatePct: 0,
      termMonths: 12,
    });
    expect(quoteAtMax.monthlyInstallmentMinor).toBeLessThanOrEqual(expectedMaxInstallment);
    const quoteAboveMax = calculateCashLoanQuote({
      principalMinor: max.maxAffordablePrincipalMinor + 1_000,
      annualRatePct: 0,
      termMonths: 12,
    });
    expect(quoteAboveMax.monthlyInstallmentMinor).toBeGreaterThan(expectedMaxInstallment);
  });

  it('caps by cash flow when the living buffer makes cash flow the tighter constraint', () => {
    const max = calculateMaxAffordableCashLoan({
      monthlyPlan: {
        ...BASE_PLAN,
        minimumLivingBufferMinor: 400_000,
        maxDtiPct: 60,
      },
      termMonths: 12,
      annualRatePct: 0,
      method: 'annuity',
    });

    // Max Spending before = 550,000; minus 400,000 living buffer = 150,000
    expect(max.maxAffordableInstallmentMinor).toBe(150_000);
    expect(max.bindingConstraint).toBe('cash_flow');
    expect(max.maxAffordablePrincipalMinor).toBe(1_800_000);
  });

  it('supports flat-rate max principal inversion and never exceeds the safe installment', () => {
    const max = calculateMaxAffordableCashLoan({
      monthlyPlan: BASE_PLAN,
      termMonths: 12,
      annualRatePct: 12,
      method: 'flat',
    });

    expect(max.bindingConstraint).toBe('dti');
    expect(max.maxAffordableInstallmentMinor).toBe(250_000);
    expect(max.maxAffordablePrincipalMinor).toBeGreaterThan(0);

    const quote = calculateCashLoanQuote({
      principalMinor: max.maxAffordablePrincipalMinor,
      annualRatePct: 12,
      termMonths: 12,
      method: 'flat',
    });
    expect(quote.monthlyInstallmentMinor).toBeLessThanOrEqual(250_000);
  });

  it('returns zero max principal when there is no room in the budget', () => {
    const max = calculateMaxAffordableCashLoan({
      monthlyPlan: {
        ...BASE_PLAN,
        minimumLivingBufferMinor: 1_000_000,
      },
      termMonths: 12,
      annualRatePct: 12,
      method: 'annuity',
    });

    expect(max.maxAffordableInstallmentMinor).toBe(0);
    expect(max.maxAffordablePrincipalMinor).toBe(0);
    expect(max.bindingConstraint).toBe('none');
    expect(max.scenarioTable.every((s) => s.maxAffordablePrincipalMinor === 0)).toBe(true);
  });
});
