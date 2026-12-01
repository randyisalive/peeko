export interface CategoryBudgetBaseline {
  id: number;
  monthlyBudget: number;
}

export interface ResolvedCategoryBudget {
  baseBudgetMinor: number;
  overrideBudgetMinor: number | null;
  effectiveBaseBudgetMinor: number;
  isOverridden: boolean;
}

/**
 * Shifts a YYYY-MM month string by `delta` calendar months.
 */
export function shiftYearMonth(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split('-');
  const y = parseInt(yStr, 10) || new Date().getFullYear();
  const m = parseInt(mStr, 10) || new Date().getMonth() + 1;
  const total = y * 12 + (m - 1) + delta;
  const ny = Math.floor(total / 12);
  const nm = (((total % 12) + 12) % 12) + 1;
  return `${ny}-${String(nm).padStart(2, '0')}`;
}

/**
 * Resolves a single category's effective monthly budget in integer minor units,
 * preferring an explicit monthly override when present.
 */
export function resolveEffectiveCategoryBudget(
  baseBudgetMinor: number,
  overrideAmountMinor?: number | null
): number {
  if (overrideAmountMinor !== undefined && overrideAmountMinor !== null && Number.isFinite(overrideAmountMinor)) {
    return Math.max(0, Math.round(overrideAmountMinor));
  }
  return Math.max(0, Math.round(baseBudgetMinor));
}

/**
 * Resolves baseline vs. overridden budgets for every category in a given month.
 */
export function resolveMonthlyCategoryBudgets(
  categories: CategoryBudgetBaseline[],
  overridesByCat: Record<number, number> | Map<number, number>
): Map<number, ResolvedCategoryBudget> {
  const result = new Map<number, ResolvedCategoryBudget>();
  for (const cat of categories) {
    const rawOverride =
      overridesByCat instanceof Map ? overridesByCat.get(cat.id) : overridesByCat[cat.id];
    const hasOverride = rawOverride !== undefined && rawOverride !== null && Number.isFinite(rawOverride);
    const baseBudgetMinor = Math.max(0, Math.round(cat.monthlyBudget));
    const overrideBudgetMinor = hasOverride ? Math.max(0, Math.round(rawOverride)) : null;
    result.set(cat.id, {
      baseBudgetMinor,
      overrideBudgetMinor,
      effectiveBaseBudgetMinor: overrideBudgetMinor ?? baseBudgetMinor,
      isOverridden: hasOverride,
    });
  }
  return result;
}
