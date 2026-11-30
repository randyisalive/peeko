import { simulateDebtPayoff, type LoanInput } from './loans';
import { calculateDTI, calculateEmergencyFundRunway, calculateSavingsRate, type DtiBand } from './metrics';
import { calculateSafeToSpend } from './safe-to-spend';

export interface ScenarioBaseline {
  monthlyIncome: number;
  fixedBills: number;
  minimumLoanPayments: number;
  savingsTargets: number;
  discretionarySpent: number;
  liquidSavings: number;
  essentialMonthlyExpenses: number;
  emergencyTargetMonths: number;
  daysRemainingInMonth: number;
  loans: LoanInput[];
}

export interface ScenarioAdjustments {
  incomeChangePct: number; // e.g. -20 to +100
  extraMonthlySavings: number; // minor units
  extraMonthlyDebt: number; // minor units
  additionalMonthlyExpense: number; // minor units
  newLoanAmount: number; // minor units
  newLoanApr: number; // %
  newLoanTermMonths: number; // months
}

export interface ScenarioMetricsSnapshot {
  monthlyIncome: number;
  safeToSpendMonthly: number;
  safeToSpendDaily: number;
  savingsRatePct: number;
  dtiPct: number;
  dtiBand: DtiBand;
  emergencyRunwayMonths: number;
  debtPayoffMonths: number;
  debtTotalInterest: number;
  newLoanMonthlyPayment: number;
}

export function calculateMonthlyLoanPmt(principal: number, apr: number, termMonths: number): number {
  const p = Math.max(0, Math.round(principal));
  const n = Math.max(1, Math.round(termMonths));
  if (p === 0) return 0;
  const r = Math.max(0, apr) / 100 / 12;
  if (r === 0) return Math.ceil(p / n);
  const factor = Math.pow(1 + r, n);
  return Math.round((p * (r * factor)) / (factor - 1));
}

export function simulateFinancialScenario(
  baseline: ScenarioBaseline,
  adjustments: ScenarioAdjustments
): {
  baseline: ScenarioMetricsSnapshot;
  simulated: ScenarioMetricsSnapshot;
  deltas: {
    safeToSpendMonthly: number;
    savingsRatePct: number;
    dtiPct: number;
    emergencyRunwayMonths: number;
    debtPayoffMonths: number;
    debtTotalInterest: number;
  };
} {
  const baseSafe = calculateSafeToSpend({
    monthlyIncome: baseline.monthlyIncome,
    fixedBills: baseline.fixedBills,
    minimumLoanPayments: baseline.minimumLoanPayments,
    savingsTargets: baseline.savingsTargets,
    spentSoFar: baseline.discretionarySpent,
    daysRemainingInMonth: baseline.daysRemainingInMonth,
  });
  const baseOutflow =
    baseline.fixedBills + baseline.minimumLoanPayments + baseline.discretionarySpent;
  const baseSavingsRate = calculateSavingsRate(baseline.monthlyIncome, baseOutflow);
  const baseDti = calculateDTI(baseline.minimumLoanPayments, baseline.monthlyIncome);
  const baseEf = calculateEmergencyFundRunway(
    baseline.liquidSavings,
    baseline.essentialMonthlyExpenses,
    baseline.emergencyTargetMonths
  );
  const baseDebt = simulateDebtPayoff(baseline.loans, 0, 'avalanche');

  const baselineSnapshot: ScenarioMetricsSnapshot = {
    monthlyIncome: baseline.monthlyIncome,
    safeToSpendMonthly: baseSafe.remainingMonthly,
    safeToSpendDaily: baseSafe.remainingDaily,
    savingsRatePct: baseSavingsRate,
    dtiPct: baseDti.ratioPct,
    dtiBand: baseDti.band,
    emergencyRunwayMonths: baseEf.monthsCovered,
    debtPayoffMonths: baseDebt.monthsToPayoff,
    debtTotalInterest: baseDebt.totalInterestPaid,
    newLoanMonthlyPayment: 0,
  };

  // Simulated
  const simIncome = Math.max(
    0,
    Math.round(baseline.monthlyIncome * (1 + adjustments.incomeChangePct / 100))
  );
  const newLoanPmt = calculateMonthlyLoanPmt(
    adjustments.newLoanAmount,
    adjustments.newLoanApr,
    adjustments.newLoanTermMonths
  );
  const simFixed = baseline.fixedBills + Math.max(0, Math.round(adjustments.additionalMonthlyExpense));
  const simLoanMinimums = baseline.minimumLoanPayments + newLoanPmt;
  const simSavingsTargets = baseline.savingsTargets + Math.max(0, Math.round(adjustments.extraMonthlySavings));
  const simExtraDebt = Math.max(0, Math.round(adjustments.extraMonthlyDebt));

  const simSafe = calculateSafeToSpend({
    monthlyIncome: simIncome,
    fixedBills: simFixed,
    minimumLoanPayments: simLoanMinimums + simExtraDebt,
    savingsTargets: simSavingsTargets,
    spentSoFar: baseline.discretionarySpent,
    daysRemainingInMonth: baseline.daysRemainingInMonth,
  });

  const simOutflow = simFixed + simLoanMinimums + simExtraDebt + baseline.discretionarySpent;
  const simSavingsRate = calculateSavingsRate(simIncome, simOutflow);
  const simDti = calculateDTI(simLoanMinimums, simIncome);
  const simEssential =
    baseline.essentialMonthlyExpenses +
    Math.max(0, Math.round(adjustments.additionalMonthlyExpense)) +
    newLoanPmt;
  const simEf = calculateEmergencyFundRunway(
    baseline.liquidSavings + Math.max(0, Math.round(adjustments.extraMonthlySavings)) * 3,
    simEssential,
    baseline.emergencyTargetMonths
  );

  const simLoans: LoanInput[] = [...baseline.loans];
  if (adjustments.newLoanAmount > 0 && newLoanPmt > 0) {
    simLoans.push({
      id: 99999,
      name: 'Hypothetical Loan',
      currentBalance: Math.round(adjustments.newLoanAmount),
      apr: Math.max(0, adjustments.newLoanApr),
      minimumPayment: newLoanPmt,
    });
  }
  const simDebt = simulateDebtPayoff(
    simLoans,
    simExtraDebt,
    simExtraDebt > 0 ? 'avalanche' : 'baseline'
  );

  const simulatedSnapshot: ScenarioMetricsSnapshot = {
    monthlyIncome: simIncome,
    safeToSpendMonthly: simSafe.remainingMonthly,
    safeToSpendDaily: simSafe.remainingDaily,
    savingsRatePct: simSavingsRate,
    dtiPct: simDti.ratioPct,
    dtiBand: simDti.band,
    emergencyRunwayMonths: simEf.monthsCovered,
    debtPayoffMonths: simDebt.monthsToPayoff,
    debtTotalInterest: simDebt.totalInterestPaid,
    newLoanMonthlyPayment: newLoanPmt,
  };

  return {
    baseline: baselineSnapshot,
    simulated: simulatedSnapshot,
    deltas: {
      safeToSpendMonthly: simulatedSnapshot.safeToSpendMonthly - baselineSnapshot.safeToSpendMonthly,
      savingsRatePct: Math.round((simulatedSnapshot.savingsRatePct - baselineSnapshot.savingsRatePct) * 10) / 10,
      dtiPct: Math.round((simulatedSnapshot.dtiPct - baselineSnapshot.dtiPct) * 10) / 10,
      emergencyRunwayMonths:
        Math.round((simulatedSnapshot.emergencyRunwayMonths - baselineSnapshot.emergencyRunwayMonths) * 10) / 10,
      debtPayoffMonths: simulatedSnapshot.debtPayoffMonths - baselineSnapshot.debtPayoffMonths,
      debtTotalInterest: simulatedSnapshot.debtTotalInterest - baselineSnapshot.debtTotalInterest,
    },
  };
}
