export interface RolloverCategoryLike {
  id: number;
  monthlyBudget: number;
  rolloverEnabled: boolean;
}

export interface CategoryRolloverStatus {
  carryOverMinor: number;
  effectiveBudgetMinor: number;
  currentSpentMinor: number;
  remainingMinor: number;
}

export interface PaycheckAllocationInput {
  paycheckMinor: number;
  fixedBillsMinor: number;
  loanMinsMinor: number;
  savingsTargetsMinor: number;
}

export interface PaycheckAllocationResult {
  paycheckMinor: number;
  bills: number;
  loans: number;
  savings: number;
  totalAllocated: number;
  freeToSpend: number;
  isDeficit: boolean;
}

function readSpent(
  source: Record<number, number> | Map<number, number>,
  id: number
): number {
  if (source instanceof Map) return source.get(id) ?? 0;
  return source[id] ?? 0;
}

/**
 * Computes monthly budget carry-over from previous month unused allowance (clamped at 0).
 */
export function calculateBudgetRollovers(
  categories: RolloverCategoryLike[],
  prevMonthSpentByCat: Record<number, number> | Map<number, number>,
  currentMonthSpentByCat: Record<number, number> | Map<number, number>
): Map<number, CategoryRolloverStatus> {
  const result = new Map<number, CategoryRolloverStatus>();

  for (const cat of categories) {
    const prevSpent = readSpent(prevMonthSpentByCat, cat.id);
    const currentSpent = readSpent(currentMonthSpentByCat, cat.id);
    const carryOverMinor =
      cat.rolloverEnabled && cat.monthlyBudget > 0
        ? Math.max(0, cat.monthlyBudget - prevSpent)
        : 0;
    const effectiveBudgetMinor = cat.monthlyBudget + carryOverMinor;
    const remainingMinor = effectiveBudgetMinor - currentSpent;

    result.set(cat.id, {
      carryOverMinor,
      effectiveBudgetMinor,
      currentSpentMinor: currentSpent,
      remainingMinor,
    });
  }

  return result;
}

/**
 * Divides a paycheck amount into fixed bills, loan minimums, savings plan, and free-to-spend balance.
 */
export function calculatePaycheckAllocation(
  input: PaycheckAllocationInput
): PaycheckAllocationResult {
  const bills = Math.max(0, Math.round(input.fixedBillsMinor));
  const loans = Math.max(0, Math.round(input.loanMinsMinor));
  const savings = Math.max(0, Math.round(input.savingsTargetsMinor));
  const paycheckMinor = Math.max(0, Math.round(input.paycheckMinor));
  const totalAllocated = bills + loans + savings;
  const freeToSpend = paycheckMinor - totalAllocated;

  return {
    paycheckMinor,
    bills,
    loans,
    savings,
    totalAllocated,
    freeToSpend,
    isDeficit: freeToSpend < 0,
  };
}
