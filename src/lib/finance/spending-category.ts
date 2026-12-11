type CategoryPart = { categoryId: number | null; amount: number };

export function spendingCategoryParts<T extends CategoryPart, S extends CategoryPart>(
  transaction: T,
  splits: readonly S[],
  category: string
): readonly (T | S)[] {
  const parts = splits.length ? splits : [transaction];
  if (category === 'all') return parts;
  const id = category === 'uncategorized' ? null : Number(category);
  return parts.filter((part) => part.categoryId === id);
}
