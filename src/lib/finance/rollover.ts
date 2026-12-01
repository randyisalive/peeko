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

function readOptionalBudget(
  source: Record<number, number> | Map<number, number> | undefined,
  id: number
): number | undefined {
  if (!source) return undefined;
  return source instanceof Map ? source.get(id) : source[id];
}

export interface BudgetRolloverOptions {
  prevMonthBudgetsByCat?: Record<number, number> | Map<number, number>;
  currMonthBudgetsByCat?: Record<number, number> | Map<number, number>;
}

/**
 * Computes monthly budget carry-over from previous month unused allowance (clamped at 0),
 * supporting per-month budget overrides for both previous and current months.
 */
export function calculateBudgetRollovers(
  categories: RolloverCategoryLike[],
  prevMonthSpentByCat: Record<number, number> | Map<number, number>,
  currentMonthSpentByCat: Record<number, number> | Map<number, number>,
  options?: BudgetRolloverOptions
): Map<number, CategoryRolloverStatus> {
  const result = new Map<number, CategoryRolloverStatus>();

  for (const cat of categories) {
    const prevSpent = readSpent(prevMonthSpentByCat, cat.id);
    const currentSpent = readSpent(currentMonthSpentByCat, cat.id);
    const prevBudget = readOptionalBudget(options?.prevMonthBudgetsByCat, cat.id) ?? cat.monthlyBudget;
    const currBudget = readOptionalBudget(options?.currMonthBudgetsByCat, cat.id) ?? cat.monthlyBudget;
    const carryOverMinor =
      cat.rolloverEnabled && prevBudget > 0
        ? Math.max(0, prevBudget - prevSpent)
        : 0;
    const effectiveBudgetMinor = currBudget + carryOverMinor;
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
