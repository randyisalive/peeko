import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categories } from '@/db/schema';
import { callNineRouterChat, extractJsonFromLlmText } from '@/lib/ai/nine-router';
import {
  buildMonthlyBudgetSuggestionMessages,
  type BudgetSuggestionCategory,
} from '@/lib/ai/prompts';
import { buildFinancialSummaryForMonth } from '@/lib/ai/summary-builder';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { fromMinor, getCurrencyConfig } from '@/lib/finance/currency';

const requestSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
});

const responseSchema = z.object({
  suggestions: z.array(
    z.object({
      categoryId: z.number().int().positive(),
      suggestedMonthlyBudget: z.number().nonnegative().max(Number.MAX_SAFE_INTEGER / 100 - 1).nullable(),
    })
  ),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const parsedRequest = requestSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsedRequest.success) {
      return NextResponse.json({ error: 'Invalid budget suggestion request' }, { status: 400 });
    }

    const [{ summary, previousCategorySpending }, categoryRows] = await Promise.all([
      buildFinancialSummaryForMonth(user.id, parsedRequest.data.month),
      db.select().from(categories).where(eq(categories.userId, user.id)),
    ]);
    const expenseCategories = categoryRows.filter((category) => category.type === 'expense');
    const spendingById = new Map(
      summary.spendingByCategory.map((category) => [category.categoryId, category])
    );
    const budgetCategories: BudgetSuggestionCategory[] = expenseCategories.map((category) => ({
      categoryId: category.id,
      categoryName: category.name,
      bucket: category.bucket,
      isFixed: category.isFixed,
      currentBudget: fromMinor(category.monthlyBudget),
      spentThisMonth: spendingById.get(category.id)?.spent ?? 0,
      spentLastMonth: previousCategorySpending.get(category.id) ?? 0,
    }));

    const hasIncome =
      summary.cashFlow.projectedMonthlyIncome > 0 ||
      summary.monthOverMonthVariance.previousIncome > 0;
    const hasSpending = (category: BudgetSuggestionCategory) =>
      category.spentThisMonth > 0 || category.spentLastMonth > 0;
    const eligible = budgetCategories.filter(
      (category) => hasIncome || hasSpending(category) || category.currentBudget > 0
    );
    const amounts = new Map<number, number | null>();

    if (eligible.length > 0) {
      const aiRes = await callNineRouterChat({
        userId: user.id,
        messages: buildMonthlyBudgetSuggestionMessages(summary, eligible),
        task: 'reasoning',
        usageTask: 'breakdown',
        temperature: 0.2,
      });
      if (!aiRes.ok) {
        return NextResponse.json({ error: aiRes.error }, { status: 502 });
      }

      const validated = responseSchema.safeParse(extractJsonFromLlmText(aiRes.content));
      if (!validated.success) {
        return NextResponse.json(
          { error: 'AI returned invalid budget suggestions. Please try again.' },
          { status: 502 }
        );
      }

      for (const suggestion of validated.data.suggestions) {
        amounts.set(suggestion.categoryId, suggestion.suggestedMonthlyBudget);
      }
      if (
        validated.data.suggestions.length !== eligible.length ||
        eligible.some((category) => !amounts.has(category.categoryId))
      ) {
        return NextResponse.json(
          { error: 'AI returned incomplete budget suggestions. Please try again.' },
          { status: 502 }
        );
      }
    }

    const fractionDigits = getCurrencyConfig(summary.currency).fractionDigits;
    const scale = 10 ** fractionDigits;
    const suggestions = budgetCategories.map((category) => {
      const amount = amounts.get(category.categoryId);
      const rounded = Math.round((amount ?? 0) * scale) / scale;
      let rationale: string;
      if (!amounts.has(category.categoryId)) {
        rationale = 'Add income, record an expense, or set a starting limit to get a suggestion.';
      } else if (rounded <= 0) {
        rationale = 'AI could not suggest a limit from the available data. You can enter one manually.';
      } else if (category.spentThisMonth > 0 && category.spentLastMonth > 0) {
        rationale = 'Uses this category’s spending from the selected month and the prior month.';
      } else if (category.spentLastMonth > 0) {
        rationale = 'Uses this category’s spending from the prior month.';
      } else if (category.spentThisMonth > 0) {
        rationale = 'Uses this category’s spending for the selected month.';
      } else if (category.currentBudget > 0) {
        rationale = 'Uses your saved limit as a starting point.';
      } else {
        rationale = 'Starter estimate based on your income. Review it for this category before saving.';
      }

      return {
        categoryId: category.categoryId,
        suggestedMonthlyBudget: rounded > 0 ? rounded : null,
        rationale,
      };
    });

    return NextResponse.json({ month: summary.period, currency: summary.currency, suggestions });
  } catch (err) {
    return handleApiError(
      err,
      'POST /api/ai/budget-suggestions',
      'Failed to generate monthly budget suggestions'
    );
  }
}
