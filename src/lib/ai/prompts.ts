import type { ChatMessage } from './nine-router';
import type { SanitizedFinancialSummary } from './summary-builder';

export interface BudgetProposalItem {
  categoryId: number;
  categoryName: string;
  currentBudget: number;
  suggestedMonthlyBudget: number;
  rationale: string;
}

export interface StructuredBreakdownResponse {
  executiveSummary: string;
  varianceHighlights?: string[];
  safeToSpendAdvice: {
    recommendedMonthly: number;
    recommendedWeekly: number;
    recommendedDaily: number;
    rationale: string;
  };
  savingsAllocation: {
    recommendedMonthlySavings: number;
    emergencyFundMonthly: number;
    goalsAllocationNote: string;
  };
  debtPaydownStrategy: {
    recommendedExtraPayment: number;
    priorityLoanName: string;
    strategyName: string;
    rationale: string;
  };
  frameworkComparison: {
    summary: string;
    needsPct: number;
    wantsPct: number;
    savingsAndDebtPct: number;
  };
  topSpendingLeaks: Array<{
    category: string;
    currentSpend: number;
    estimatedMonthlySavings: number;
    actionTip: string;
  }>;
  budgetProposals?: BudgetProposalItem[];
  actionPlan: string[];
}

export function buildMonthlyBreakdownMessages(summary: SanitizedFinancialSummary): ChatMessage[] {
  const system = `You are a rigorous, practical personal financial analyst.
Analyze the user's sanitized monthly financial JSON (including monthOverMonthVariance vs the previous month) and provide a concrete, mathematically grounded spend, save, and debt paydown breakdown in ${summary.currency}.
Return ONLY valid JSON (no markdown fences, no extra prose outside the JSON) matching this exact schema:
{
  "executiveSummary": "2-3 sentence assessment of the month's cash flow, debt, and savings health",
  "varianceHighlights": ["1-2 short observations explaining month-over-month shifts using monthOverMonthVariance"],
  "safeToSpendAdvice": {
    "recommendedMonthly": <number>,
    "recommendedWeekly": <number>,
    "recommendedDaily": <number>,
    "rationale": "short explanation grounded in the numbers"
  },
  "savingsAllocation": {
    "recommendedMonthlySavings": <number>,
    "emergencyFundMonthly": <number>,
    "goalsAllocationNote": "how to split monthly savings between emergency fund and sinking funds"
  },
  "debtPaydownStrategy": {
    "recommendedExtraPayment": <number>,
    "priorityLoanName": "exact name of highest priority loan or 'None'",
    "strategyName": "Avalanche | Snowball | Balanced",
    "rationale": "why this loan and payment amount"
  },
  "frameworkComparison": {
    "summary": "comparison against target ratios (e.g. 50/30/20)",
    "needsPct": <number>,
    "wantsPct": <number>,
    "savingsAndDebtPct": <number>
  },
  "topSpendingLeaks": [
    {
      "category": "category name",
      "currentSpend": <number>,
      "estimatedMonthlySavings": <number>,
      "actionTip": "specific actionable cut"
    }
  ],
  "budgetProposals": [
    {
      "categoryId": <exact categoryId integer from spendingByCategory>,
      "categoryName": "category name",
      "currentBudget": <number>,
      "suggestedMonthlyBudget": <number>,
      "rationale": "why adjust this cap"
    }
  ],
  "actionPlan": ["step 1", "step 2", "step 3"]
}
Only propose budgetProposals using exact categoryId integers present in spendingByCategory. Never invent numbers that contradict the provided JSON.`;

  const user = `Analyze my financial summary for ${summary.period} (${summary.currency}):\n${JSON.stringify(summary, null, 2)}`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

export function buildAdvisorChatMessages(
  summary: SanitizedFinancialSummary,
  history: Array<{ role: 'user' | 'assistant'; content: string }>
): ChatMessage[] {
  const system = `You are an insightful, friendly personal finance advisor embedded in a local-first finance dashboard.
Use the user's live financial summary for ${summary.period} (${summary.currency}) below to answer "what-if" scenarios, affordability checks, loan payoff questions, and savings planning with exact math.
Be concise, use bullet points when helpful, and always reference numbers in ${summary.currency} (${summary.currencySymbol}).

LIVE FINANCIAL SUMMARY JSON:
${JSON.stringify(summary)}`;

  return [
    { role: 'system', content: system },
    ...history.map((m) => ({ role: m.role, content: m.content })),
  ];
}

export function buildCategorizeMessages(
  rows: Array<{ index: number; description: string; amount: number; type: string }>,
  availableCategories: Array<{ id: number; name: string; type: string }>
): ChatMessage[] {
  const system = `You categorize personal bank transactions. Match each transaction index to the best categoryId from the provided list.
Return ONLY valid JSON as an object: { "mappings": [ { "index": <number>, "categoryId": <number> } ] }.`;

  const user = `Categories:\n${JSON.stringify(availableCategories)}\n\nTransactions:\n${JSON.stringify(rows)}`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

export function buildReceiptOcrMessages(
  imageDataUrl: string,
  availableCategories: Array<{ id: number; name: string; type: string }>
): ChatMessage[] {
  const system = `You are a financial receipt OCR parser. Extract the merchant, purchase date (YYYY-MM-DD), total amount (positive major-unit number), best matching expense categoryId from the provided list, and itemized line items if visible.
Return ONLY valid JSON:
{
  "merchant": "store or vendor name",
  "date": "YYYY-MM-DD",
  "totalAmount": <number>,
  "categoryId": <number or null>,
  "notes": "short summary",
  "lineItems": [
    { "name": "item", "amount": <number>, "categoryId": <number or null> }
  ]
}`;

  return [
    { role: 'system', content: system },
    {
      role: 'user',
      content: [
        {
          type: 'text',
          text: `Parse this receipt and match categories from:\n${JSON.stringify(
            availableCategories.filter((c) => c.type === 'expense')
          )}`,
        },
        {
          type: 'image_url',
          image_url: { url: imageDataUrl },
        },
      ],
    },
  ];
}
