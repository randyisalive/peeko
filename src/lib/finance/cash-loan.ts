export type CashLoanInterestMethod = 'annuity' | 'flat';

export interface CashLoanQuoteInput {
  principalMinor: number;
  annualRatePct: number;
  termMonths: number;
  adminFeeMinor?: number;
  method?: CashLoanInterestMethod;
  startMonth?: string; // YYYY-MM
}

export interface CashLoanScheduleRow {
  month: number;
  date: string; // YYYY-MM
  beginningBalanceMinor: number;
  paymentMinor: number;
  interestMinor: number;
  principalMinor: number;
  endingBalanceMinor: number;
}

export interface CashLoanQuote {
  principalMinor: number;
  adminFeeMinor: number;
  netCashMinor: number;
  annualRatePct: number;
  termMonths: number;
  method: CashLoanInterestMethod;
  monthlyInstallmentMinor: number;
  totalInterestMinor: number;
  totalRepaymentMinor: number;
  totalCostOfBorrowingMinor: number;
  effectiveAnnualRatePct: number | null;
  schedule: CashLoanScheduleRow[];
  payoffMonth: string | null;
  neverPaysOff: boolean;
}

export type CashLoanAffordabilityStatus = 'affordable' | 'tight' | 'not_affordable';

export interface CashLoanAffordabilityPlanInput {
  monthlyIncomeMinor: number;
  fixedBillsMinor: number;
  existingLoanMinimumsMinor: number;
  savingsTargetsMinor: number;
  bufferMinor?: number;
  extraSavingsMinor?: number;
  extraDebtMinor?: number;
  minimumLivingBufferMinor?: number;
  maxDtiPct?: number;
  daysRemainingInMonth?: number;
}

export interface CashLoanSalaryAllocation {
  monthlyIncomeMinor: number;
  fixedBillsMinor: number;
  existingLoansMinor: number;
  newLoanMinor: number;
  savingsAndBufferMinor: number;
  maxSpendingAfterMinor: number;
}

export interface CashLoanAffordabilityResult {
  status: CashLoanAffordabilityStatus;
  monthlyIncomeMinor: number;
  newInstallmentMinor: number;
  dtiBeforePct: number;
  dtiAfterPct: number;
  maxSpendingBeforeMinor: number;
  maxSpendingAfterMinor: number;
  dailySafeToSpendAfterMinor: number;
  daysRemainingInMonth: number;
  goalsStillFit: boolean;
  salaryAllocation: CashLoanSalaryAllocation;
  warnings: string[];
}

export type CashLoanBindingConstraint = 'dti' | 'cash_flow' | 'none';

export interface CashLoanTermScenario {
  termMonths: number;
  maxAffordableInstallmentMinor: number;
  maxAffordablePrincipalMinor: number;
  totalInterestAtMaxMinor: number;
  totalRepaymentAtMaxMinor: number;
  bindingConstraint: CashLoanBindingConstraint;
}

export interface MaxAffordableCashLoanInput {
  monthlyPlan: CashLoanAffordabilityPlanInput;
  termMonths: number;
  annualRatePct: number;
  method?: CashLoanInterestMethod;
  adminFeeMinor?: number;
  maxDtiPct?: number;
  minimumLivingBufferMinor?: number;
}

export interface MaxAffordableCashLoanResult {
  maxAffordableInstallmentMinor: number;
  maxAffordablePrincipalMinor: number;
  bindingConstraint: CashLoanBindingConstraint;
  scenarioTable: CashLoanTermScenario[];
}

const MAX_TERM_MONTHS = 600;
const HARD_DTI_CAP_PCT = 43;
const DEFAULT_DAYS_REMAINING = 30;

function addMonthsToYearMonth(startYearMonth: string, offset: number): string {
  const [yStr, mStr] = startYearMonth.split('-');
  const y = parseInt(yStr, 10) || new Date().getFullYear();
  const m = parseInt(mStr, 10) || new Date().getMonth() + 1;
  const totalMonths = y * 12 + (m - 1) + offset;
  const outYear = Math.floor(totalMonths / 12);
  const outMonth = (totalMonths % 12) + 1;
  return `${outYear}-${String(outMonth).padStart(2, '0')}`;
}

function getCurrentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function clampTerm(termMonths: number): number {
  if (!Number.isFinite(termMonths)) return 1;
  return Math.min(MAX_TERM_MONTHS, Math.max(1, Math.round(termMonths)));
}

function normalizeMethod(method?: CashLoanInterestMethod): CashLoanInterestMethod {
  return method === 'flat' ? 'flat' : 'annuity';
}

function normalizeRate(annualRatePct: number): number {
  return Number.isFinite(annualRatePct) ? Math.max(0, annualRatePct) : 0;
}

function computeEffectiveAnnualRatePct(
  netCashMinor: number,
  payments: number[]
): number | null {
  if (netCashMinor <= 0 || payments.length === 0) return null;
  const totalPayments = payments.reduce((sum, p) => sum + p, 0);
  if (totalPayments <= netCashMinor) return 0;

  const npv = (monthlyRate: number) => {
    let value = 0;
    for (let i = 0; i < payments.length; i++) {
      value += payments[i] / Math.pow(1 + monthlyRate, i + 1);
    }
    return value - netCashMinor;
  };

  let low = 0;
  let high = 10; // 1000% monthly is a safe upper bound for bisection
  if (npv(low) <= 0) return 0;
  for (let i = 0; i < 80; i++) {
    const mid = (low + high) / 2;
    if (npv(mid) > 0) low = mid;
    else high = mid;
  }
  const monthlyRate = (low + high) / 2;
  return round1(((Math.pow(1 + monthlyRate, 12) - 1) * 100) * 10) / 10;
}

function emptyQuote(
  fee: number,
  annualRatePct: number,
  termMonths: number,
  method: CashLoanInterestMethod
): CashLoanQuote {
  return {
    principalMinor: 0,
    adminFeeMinor: fee,
    netCashMinor: 0,
    annualRatePct,
    termMonths,
    method,
    monthlyInstallmentMinor: 0,
    totalInterestMinor: 0,
    totalRepaymentMinor: 0,
    totalCostOfBorrowingMinor: 0,
    effectiveAnnualRatePct: null,
    schedule: [],
    payoffMonth: null,
    neverPaysOff: false,
  };
}

/**
 * Calculates a cash loan quote for either reducing-balance annuity interest or flat interest.
 * All monetary amounts are integer minor units.
 */
export function calculateCashLoanQuote(input: CashLoanQuoteInput): CashLoanQuote {
  const principalMinor = Math.max(0, Math.round(input.principalMinor || 0));
  const adminFeeMinor = Math.max(0, Math.round(input.adminFeeMinor || 0));
  const annualRatePct = normalizeRate(input.annualRatePct);
  const termMonths = clampTerm(input.termMonths);
  const method = normalizeMethod(input.method);
  const startMonth = /^\d{4}-\d{2}$/.test(input.startMonth ?? '')
    ? (input.startMonth as string)
    : getCurrentYearMonth();

  if (principalMinor <= 0) {
    return emptyQuote(adminFeeMinor, annualRatePct, termMonths, method);
  }

  const netCashMinor = Math.max(0, principalMinor - adminFeeMinor);
  const schedule: CashLoanScheduleRow[] = [];
  let balance = principalMinor;
  let totalInterestMinor = 0;
  let totalPaymentsMinor = 0;
  let monthlyInstallmentMinor = 0;
  let neverPaysOff = false;

  if (method === 'flat') {
    const totalFlatInterest = Math.round(
      principalMinor * (annualRatePct / 100) * (termMonths / 12)
    );
    monthlyInstallmentMinor = Math.ceil((principalMinor + totalFlatInterest) / termMonths);
    const baseInterest = Math.floor(totalFlatInterest / termMonths);
    const interestRemainder = totalFlatInterest - baseInterest * termMonths;

    for (let month = 1; month <= termMonths && balance > 0; month++) {
      const beginningBalance = balance;
      const interest = baseInterest + (month <= interestRemainder ? 1 : 0);
      const due = beginningBalance + interest;
      const isFinalMonth = month === termMonths;
      const payment = isFinalMonth
        ? due
        : Math.min(due, Math.max(monthlyInstallmentMinor, interest + 1));
      const principalPart = Math.max(0, Math.min(beginningBalance, payment - interest));
      const endingBalance = Math.max(0, beginningBalance - principalPart);

      totalInterestMinor += interest;
      totalPaymentsMinor += payment;
      balance = endingBalance;

      schedule.push({
        month,
        date: addMonthsToYearMonth(startMonth, month),
        beginningBalanceMinor: beginningBalance,
        paymentMinor: payment,
        interestMinor: interest,
        principalMinor: principalPart,
        endingBalanceMinor: endingBalance,
      });

      if (endingBalance === 0) break;
    }
  } else {
    const monthlyRate = annualRatePct / 100 / 12;
    if (monthlyRate === 0) {
      monthlyInstallmentMinor = Math.ceil(principalMinor / termMonths);
    } else {
      const factor = Math.pow(1 + monthlyRate, termMonths);
      const rawPayment =
        (principalMinor * monthlyRate * factor) / Math.max(Number.EPSILON, factor - 1);
      const firstMonthInterest = Math.round(principalMinor * monthlyRate);
      monthlyInstallmentMinor = Math.max(Math.ceil(rawPayment), firstMonthInterest + 1);
    }

    for (let month = 1; month <= termMonths && balance > 0; month++) {
      const beginningBalance = balance;
      const interest = monthlyRate === 0 ? 0 : Math.round(beginningBalance * monthlyRate);
      const due = beginningBalance + interest;
      const isFinalMonth = month === termMonths;
      const payment = isFinalMonth ? due : Math.min(due, monthlyInstallmentMinor);
      const principalPart = Math.max(0, Math.min(beginningBalance, payment - interest));
      const endingBalance = Math.max(0, beginningBalance - principalPart);

      totalInterestMinor += interest;
      totalPaymentsMinor += payment;
      balance = endingBalance;

      schedule.push({
        month,
        date: addMonthsToYearMonth(startMonth, month),
        beginningBalanceMinor: beginningBalance,
        paymentMinor: payment,
        interestMinor: interest,
        principalMinor: principalPart,
        endingBalanceMinor: endingBalance,
      });

      if (endingBalance === 0) break;
    }
  }

  if (balance > 0) {
    neverPaysOff = true;
  }

  const effectiveAnnualRatePct = neverPaysOff
    ? null
    : computeEffectiveAnnualRatePct(
        netCashMinor,
        schedule.map((row) => row.paymentMinor)
      );

  return {
    principalMinor,
    adminFeeMinor,
    netCashMinor,
    annualRatePct,
    termMonths,
    method,
    monthlyInstallmentMinor,
    totalInterestMinor,
    totalRepaymentMinor: totalPaymentsMinor,
    totalCostOfBorrowingMinor: Math.max(0, totalPaymentsMinor - netCashMinor),
    effectiveAnnualRatePct,
    schedule,
    payoffMonth: schedule.length > 0 ? schedule[schedule.length - 1].date : null,
    neverPaysOff,
  };
}

function normalizeAffordabilityPlan(plan: CashLoanAffordabilityPlanInput): {
  income: number;
  fixedBills: number;
  existingLoans: number;
  savingsAndBuffer: number;
  minLivingBuffer: number;
  maxDtiPct: number;
  daysRemainingInMonth: number;
} {
  const income = Math.max(0, Math.round(plan.monthlyIncomeMinor || 0));
  const fixedBills = Math.max(0, Math.round(plan.fixedBillsMinor || 0));
  const existingLoans =
    Math.max(0, Math.round(plan.existingLoanMinimumsMinor || 0)) +
    Math.max(0, Math.round(plan.extraDebtMinor || 0));
  const savingsAndBuffer =
    Math.max(0, Math.round(plan.savingsTargetsMinor || 0)) +
    Math.max(0, Math.round(plan.bufferMinor || 0)) +
    Math.max(0, Math.round(plan.extraSavingsMinor || 0));
  const minLivingBuffer = Math.max(0, Math.round(plan.minimumLivingBufferMinor || 0));
  const rawDti = Number.isFinite(plan.maxDtiPct) ? (plan.maxDtiPct as number) : 35;
  const maxDtiPct = Math.min(100, Math.max(1, rawDti));
  const daysRemainingInMonth = Math.max(
    1,
    Math.round(plan.daysRemainingInMonth || DEFAULT_DAYS_REMAINING)
  );

  return {
    income,
    fixedBills,
    existingLoans,
    savingsAndBuffer,
    minLivingBuffer,
    maxDtiPct,
    daysRemainingInMonth,
  };
}

/**
 * Evaluates whether a cash loan installment is affordable from monthly income after
 * fixed bills, existing loans, savings/buffer targets, and a minimum living buffer.
 */
export function evaluateCashLoanAffordability(params: {
  quote: CashLoanQuote;
  monthlyPlan: CashLoanAffordabilityPlanInput;
}): CashLoanAffordabilityResult {
  const { quote } = params;
  const plan = normalizeAffordabilityPlan(params.monthlyPlan);
  const installment = Math.max(0, Math.round(quote.monthlyInstallmentMinor));

  const maxSpendingBeforeMinor =
    plan.income - plan.fixedBills - plan.existingLoans - plan.savingsAndBuffer;
  const maxSpendingAfterMinor = maxSpendingBeforeMinor - installment;

  const dtiBeforePct =
    plan.income > 0
      ? round1((plan.existingLoans / plan.income) * 100)
      : plan.existingLoans > 0
        ? 100
        : 0;
  const dtiAfterPct =
    plan.income > 0
      ? round1(((plan.existingLoans + installment) / plan.income) * 100)
      : plan.existingLoans + installment > 0
        ? 100
        : 0;

  let status: CashLoanAffordabilityStatus = 'affordable';
  if (
    plan.income <= 0 ||
    maxSpendingAfterMinor < 0 ||
    dtiAfterPct > HARD_DTI_CAP_PCT
  ) {
    status = 'not_affordable';
  } else if (
    dtiAfterPct > plan.maxDtiPct ||
    maxSpendingAfterMinor < plan.minLivingBuffer
  ) {
    status = 'tight';
  }

  const warnings: string[] = [];
  if (plan.income <= 0) {
    warnings.push('No monthly income is planned yet.');
  }
  if (maxSpendingAfterMinor < 0) {
    warnings.push('The new installment exceeds your remaining Max Spending.');
  } else if (maxSpendingAfterMinor < plan.minLivingBuffer) {
    warnings.push('Max Spending after this loan falls below your minimum living buffer.');
  }
  if (dtiAfterPct > HARD_DTI_CAP_PCT) {
    warnings.push('Debt-to-income ratio would exceed the 43% hard cap.');
  } else if (dtiAfterPct > plan.maxDtiPct) {
    warnings.push(`Debt-to-income ratio would exceed your ${plan.maxDtiPct}% target.`);
  }
  if (quote.netCashMinor <= 0 && quote.principalMinor > 0) {
    warnings.push('Admin fees consume the entire loan principal.');
  } else if (quote.adminFeeMinor > quote.principalMinor * 0.05) {
    warnings.push('Admin fee is more than 5% of the loan principal.');
  }
  if (quote.totalInterestMinor > quote.principalMinor * 0.5) {
    warnings.push('Total interest is high relative to the loan principal.');
  }
  if (quote.neverPaysOff) {
    warnings.push('This installment does not cover interest, so the loan never pays off.');
  }

  return {
    status,
    monthlyIncomeMinor: plan.income,
    newInstallmentMinor: installment,
    dtiBeforePct,
    dtiAfterPct,
    maxSpendingBeforeMinor,
    maxSpendingAfterMinor,
    dailySafeToSpendAfterMinor: Math.trunc(
      maxSpendingAfterMinor / plan.daysRemainingInMonth
    ),
    daysRemainingInMonth: plan.daysRemainingInMonth,
    goalsStillFit: maxSpendingAfterMinor >= 0,
    salaryAllocation: {
      monthlyIncomeMinor: plan.income,
      fixedBillsMinor: plan.fixedBills,
      existingLoansMinor: plan.existingLoans,
      newLoanMinor: installment,
      savingsAndBufferMinor: plan.savingsAndBuffer,
      maxSpendingAfterMinor,
    },
    warnings,
  };
}

function maxAffordablePrincipalForInstallment(params: {
  maxInstallmentMinor: number;
  termMonths: number;
  annualRatePct: number;
  method: CashLoanInterestMethod;
  adminFeeMinor: number;
  startMonth: string;
}): CashLoanQuote | null {
  const {
    maxInstallmentMinor,
    termMonths,
    annualRatePct,
    method,
    adminFeeMinor,
    startMonth,
  } = params;
  if (maxInstallmentMinor <= 0) return null;

  const upperBound = Math.max(0, Math.floor(maxInstallmentMinor * termMonths));
  if (upperBound <= 0) return null;

  let low = 0;
  let high = upperBound;
  let bestQuote: CashLoanQuote | null = null;

  // Find the largest principal whose installment still fits the safe budget.
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (mid === 0) {
      low = 1;
      continue;
    }
    const quote = calculateCashLoanQuote({
      principalMinor: mid,
      annualRatePct,
      termMonths,
      adminFeeMinor,
      method,
      startMonth,
    });
    if (
      !quote.neverPaysOff &&
      quote.monthlyInstallmentMinor <= maxInstallmentMinor &&
      quote.schedule.length > 0
    ) {
      bestQuote = quote;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return bestQuote;
}

function computeSafeInstallment(plan: CashLoanAffordabilityPlanInput): {
  normalized: ReturnType<typeof normalizeAffordabilityPlan>;
  maxInstallmentMinor: number;
  bindingConstraint: CashLoanBindingConstraint;
} {
  const normalized = normalizeAffordabilityPlan(plan);
  const maxSpendingBefore =
    normalized.income -
    normalized.fixedBills -
    normalized.existingLoans -
    normalized.savingsAndBuffer;
  const maxByDti = Math.floor(
    (normalized.income * normalized.maxDtiPct) / 100 - normalized.existingLoans
  );
  const maxByCashFlow = maxSpendingBefore - normalized.minLivingBuffer;
  const maxInstallmentMinor = Math.max(0, Math.min(maxByDti, maxByCashFlow));

  let bindingConstraint: CashLoanBindingConstraint = 'none';
  if (maxInstallmentMinor > 0) {
    bindingConstraint = maxByDti <= maxByCashFlow ? 'dti' : 'cash_flow';
  }

  return { normalized, maxInstallmentMinor, bindingConstraint };
}

/**
 * Finds the largest safe cash loan principal for the selected term and returns
 * a comparison table for common terms (6/12/18/24/36 months).
 */
export function calculateMaxAffordableCashLoan(
  input: MaxAffordableCashLoanInput
): MaxAffordableCashLoanResult {
  const startMonth = getCurrentYearMonth();
  const method = normalizeMethod(input.method);
  const annualRatePct = normalizeRate(input.annualRatePct);
  const adminFeeMinor = Math.max(0, Math.round(input.adminFeeMinor || 0));
  const termMonths = clampTerm(input.termMonths);

  const planForMax: CashLoanAffordabilityPlanInput = {
    ...input.monthlyPlan,
    maxDtiPct: input.maxDtiPct ?? input.monthlyPlan.maxDtiPct,
    minimumLivingBufferMinor:
      input.minimumLivingBufferMinor ?? input.monthlyPlan.minimumLivingBufferMinor,
  };
  const { maxInstallmentMinor, bindingConstraint } = computeSafeInstallment(planForMax);

  const quoteForTerm = (term: number) =>
    maxAffordablePrincipalForInstallment({
      maxInstallmentMinor,
      termMonths: term,
      annualRatePct,
      method,
      adminFeeMinor,
      startMonth,
    });

  const chosenQuote = quoteForTerm(termMonths);
  const scenarioTerms = [6, 12, 18, 24, 36];
  if (!scenarioTerms.includes(termMonths)) {
    scenarioTerms.push(termMonths);
    scenarioTerms.sort((a, b) => a - b);
  }

  const scenarioTable: CashLoanTermScenario[] = scenarioTerms.map((term) => {
    const quote = term === termMonths ? chosenQuote : quoteForTerm(term);
    return {
      termMonths: term,
      maxAffordableInstallmentMinor: maxInstallmentMinor,
      maxAffordablePrincipalMinor: quote?.principalMinor ?? 0,
      totalInterestAtMaxMinor: quote?.totalInterestMinor ?? 0,
      totalRepaymentAtMaxMinor: quote?.totalRepaymentMinor ?? 0,
      bindingConstraint,
    };
  });

  return {
    maxAffordableInstallmentMinor: maxInstallmentMinor,
    maxAffordablePrincipalMinor: chosenQuote?.principalMinor ?? 0,
    bindingConstraint,
    scenarioTable,
  };
}
