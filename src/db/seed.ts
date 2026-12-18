import { and, eq } from 'drizzle-orm';
import {
  db,
  DEFAULT_CATEGORIES,
  DEFAULT_FX_RATES,
  ensureDbReady,
  provisionNewUser,
} from './index';
import {
  accounts,
  aiReports,
  alertDismissals,
  alertRules,
  attachments,
  categories,
  categorizationRules,
  categoryBudgetOverrides,
  csvPresets,
  fxRates,
  holdings,
  ious,
  loans,
  monthlyPlans,
  netWorthSnapshots,
  recurringTransactions,
  savingsGoals,
  statementReviews,
  transactions,
  transactionSplits,
} from './schema';
import { calculateNetWorth } from '@/lib/finance/metrics';

function formatYmd(year: number, monthIndex0: number, day: number): string {
  const maxDay = new Date(year, monthIndex0 + 1, 0).getDate();
  const clampedDay = Math.min(Math.max(1, day), maxDay);
  const d = new Date(year, monthIndex0, clampedDay);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function formatYm(year: number, monthIndex0: number): string {
  const d = new Date(year, monthIndex0, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export async function resetAllData(userId: string): Promise<void> {
  await ensureDbReady();
  await provisionNewUser(userId);

  await db.delete(attachments).where(eq(attachments.userId, userId));
  await db.delete(transactionSplits).where(eq(transactionSplits.userId, userId));
  await db.delete(transactions).where(eq(transactions.userId, userId));
  await db.delete(statementReviews).where(eq(statementReviews.userId, userId));
  await db.delete(holdings).where(eq(holdings.userId, userId));
  await db.delete(recurringTransactions).where(eq(recurringTransactions.userId, userId));
  await db.delete(categorizationRules).where(eq(categorizationRules.userId, userId));
  await db.delete(ious).where(eq(ious.userId, userId));
  await db.delete(loans).where(eq(loans.userId, userId));
  await db.delete(savingsGoals).where(eq(savingsGoals.userId, userId));
  await db.delete(accounts).where(eq(accounts.userId, userId));
  await db.delete(categoryBudgetOverrides).where(eq(categoryBudgetOverrides.userId, userId));
  await db.delete(monthlyPlans).where(eq(monthlyPlans.userId, userId));
  await db.delete(alertRules).where(eq(alertRules.userId, userId));
  await db.delete(alertDismissals).where(eq(alertDismissals.userId, userId));
  await db.delete(csvPresets).where(eq(csvPresets.userId, userId));
  await db.delete(netWorthSnapshots).where(eq(netWorthSnapshots.userId, userId));
  await db.delete(aiReports).where(eq(aiReports.userId, userId));

  const existingCats = await db.select().from(categories).where(eq(categories.userId, userId));
  if (existingCats.length === 0) {
    await db.insert(categories).values(DEFAULT_CATEGORIES.map((c) => ({ ...c, userId })));
  } else {
    for (const def of DEFAULT_CATEGORIES) {
      const match = existingCats.find((c) => c.name === def.name);
      if (match) {
        await db
          .update(categories)
          .set({ monthlyBudget: 0 })
          .where(and(eq(categories.id, match.id), eq(categories.userId, userId)));
      }
    }
  }
}

export async function loadSampleData(userId: string): Promise<void> {
  await resetAllData(userId);
  const { activeProfileId: profileId } = await provisionNewUser(userId);

  const now = new Date();
  const nowIso = now.toISOString();
  const baseYear = now.getFullYear();
  const baseMonth0 = now.getMonth();

  // Ensure default FX rates
  await db
    .insert(fxRates)
    .values(
      DEFAULT_FX_RATES.map((fx) => ({
        userId,
        currency: fx.currency,
        rateToBase: fx.rateToBase,
        updatedAt: nowIso,
      }))
    )
    .onConflictDoNothing();

  // Ensure default categories exist with realistic budgets
  const existingCats = await db.select().from(categories).where(eq(categories.userId, userId));
  const catMap = new Map<string, number>();

  for (const def of DEFAULT_CATEGORIES) {
    const existing = existingCats.find((c) => c.name === def.name);
    if (existing) {
      await db
        .update(categories)
        .set({
          type: def.type,
          bucket: def.bucket,
          isFixed: def.isFixed,
          monthlyBudget: def.monthlyBudget,
          color: def.color,
          icon: def.icon,
        })
        .where(and(eq(categories.id, existing.id), eq(categories.userId, userId)));
      catMap.set(def.name, existing.id);
    } else {
      const [inserted] = await db
        .insert(categories)
        .values({ ...def, userId })
        .returning();
      catMap.set(def.name, inserted.id);
    }
  }

  // Accounts (amounts in minor units)
  const [checkingAcc] = await db
    .insert(accounts)
    .values({
      userId,
      profileId,
      name: 'Main Checking',
      type: 'checking',
      balance: 485000,
      currency: 'USD',
      creditLimit: 0,
      isLiquid: true,
      institution: 'Ally Bank',
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .returning();

  const [savingsAcc] = await db
    .insert(accounts)
    .values({
      userId,
      profileId,
      name: 'High-Yield Savings',
      type: 'savings',
      balance: 1450000,
      currency: 'USD',
      creditLimit: 0,
      isLiquid: true,
      institution: 'Marcus',
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .returning();

  const [cashAcc] = await db
    .insert(accounts)
    .values({
      userId,
      profileId,
      name: 'Cash Wallet',
      type: 'cash',
      balance: 32000,
      currency: 'USD',
      creditLimit: 0,
      isLiquid: true,
      institution: 'Wallet',
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .returning();

  const [eurTravelAcc] = await db
    .insert(accounts)
    .values({
      userId,
      profileId,
      name: 'Euro Travel Reserve',
      type: 'savings',
      balance: 85000,
      currency: 'EUR',
      creditLimit: 0,
      isLiquid: true,
      institution: 'Wise',
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .returning();

  const [investAcc] = await db
    .insert(accounts)
    .values({
      userId,
      profileId,
      name: 'Index Fund Portfolio',
      type: 'investment',
      balance: 2640000,
      currency: 'USD',
      creditLimit: 0,
      isLiquid: false,
      institution: 'Vanguard',
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .returning();

  const [creditCardAcc] = await db
    .insert(accounts)
    .values({
      userId,
      profileId,
      name: 'Rewards Credit Card',
      type: 'credit_card',
      balance: 94000,
      currency: 'USD',
      creditLimit: 500000,
      statementClosingDay: 22,
      paymentDueDay: 15,
      isLiquid: false,
      institution: 'Chase',
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .returning();

  await db.insert(holdings).values([
    {
      userId,
      accountId: investAcc.id,
      symbol: 'VTI',
      name: 'Vanguard Total Stock Market ETF',
      assetClass: 'etf',
      quantity: 54,
      costBasis: 1320000,
      marketValue: 1584000,
      targetAllocationPct: 60,
      currency: 'USD',
      updatedAt: nowIso,
    },
    {
      userId,
      accountId: investAcc.id,
      symbol: 'VXUS',
      name: 'Vanguard Total International ETF',
      assetClass: 'etf',
      quantity: 82,
      costBasis: 480000,
      marketValue: 528000,
      targetAllocationPct: 20,
      currency: 'USD',
      updatedAt: nowIso,
    },
    {
      userId,
      accountId: investAcc.id,
      symbol: 'BND',
      name: 'Vanguard Total Bond Market ETF',
      assetClass: 'bond',
      quantity: 50,
      costBasis: 390000,
      marketValue: 372000,
      targetAllocationPct: 15,
      currency: 'USD',
      updatedAt: nowIso,
    },
    {
      userId,
      accountId: investAcc.id,
      symbol: 'BTC',
      name: 'Bitcoin Cold Reserve',
      assetClass: 'crypto',
      quantity: 0.018,
      costBasis: 110000,
      marketValue: 156000,
      targetAllocationPct: 5,
      currency: 'USD',
      updatedAt: nowIso,
    },
  ]);

  await db.insert(csvPresets).values({
    userId,
    name: 'Standard Bank Export (Date, Desc, Amount)',
    dateCol: 0,
    descCol: 1,
    amountCol: 2,
    createdAt: nowIso,
  });

  const [autoLoan] = await db
    .insert(loans)
    .values({
      userId,
      profileId,
      name: 'Honda Civic Auto Loan',
      lender: 'Capital One Auto',
      loanType: 'auto',
      originalPrincipal: 2100000,
      currentBalance: 1420000,
      apr: 6.5,
      minimumPayment: 38000,
      dueDay: 18,
      termMonths: 60,
      startDate: formatYmd(baseYear - 1, baseMonth0, 18),
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .returning();

  const [studentLoan] = await db
    .insert(loans)
    .values({
      userId,
      profileId,
      name: 'Federal Student Loan',
      lender: 'Nelnet',
      loanType: 'student',
      originalPrincipal: 2400000,
      currentBalance: 1850000,
      apr: 4.8,
      minimumPayment: 26000,
      dueDay: 24,
      termMonths: 120,
      startDate: formatYmd(baseYear - 2, baseMonth0, 24),
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .returning();

  const [ccLoan] = await db
    .insert(loans)
    .values({
      userId,
      profileId,
      name: 'Carryover Credit Balance',
      lender: 'Citibank',
      loanType: 'credit_card',
      originalPrincipal: 450000,
      currentBalance: 340000,
      apr: 19.9,
      minimumPayment: 12000,
      dueDay: 27,
      termMonths: 36,
      startDate: formatYmd(baseYear, baseMonth0 - 6, 27),
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .returning();

  const [emergencyGoal] = await db
    .insert(savingsGoals)
    .values({
      userId,
      profileId,
      name: '6-Month Emergency Fund',
      targetAmount: 1800000,
      currentAmount: 1450000,
      targetDate: formatYmd(baseYear + 1, baseMonth0, 1),
      monthlyContribution: 40000,
      category: 'emergency',
      priority: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .returning();

  const [vacationGoal] = await db
    .insert(savingsGoals)
    .values({
      userId,
      profileId,
      name: 'Japan Autumn Trip',
      targetAmount: 450000,
      currentAmount: 180000,
      targetDate: formatYmd(baseYear + 1, (baseMonth0 + 9) % 12, 1),
      monthlyContribution: 30000,
      category: 'sinking_fund',
      priority: 2,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .returning();

  await db.insert(savingsGoals).values({
    userId,
    profileId,
    name: 'Workstation Upgrade',
    targetAmount: 200000,
    currentAmount: 65000,
    targetDate: formatYmd(baseYear + 1, (baseMonth0 + 4) % 12, 1),
    monthlyContribution: 15000,
    category: 'purchase',
    priority: 3,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const twoDaysAgo = new Date(now.getTime() - 2 * 86400000).toISOString().slice(0, 10);

  await db.insert(recurringTransactions).values([
    {
      userId,
      name: 'Primary Tech Salary',
      amount: 580000,
      type: 'income',
      frequency: 'monthly',
      dayOfMonth: 1,
      nextDueDate: formatYmd(baseYear, baseMonth0 + 1, 1),
      categoryId: catMap.get('Salary & Income') ?? null,
      accountId: checkingAcc.id,
      autoPost: true,
      isActive: true,
      profileId,
      isPrimaryIncome: true,
      createdAt: nowIso,
    },
    {
      userId,
      name: 'Apartment Rent',
      amount: 165000,
      type: 'expense',
      frequency: 'monthly',
      dayOfMonth: 1,
      nextDueDate: formatYmd(baseYear, baseMonth0 + 1, 1),
      categoryId: catMap.get('Housing & Rent') ?? null,
      accountId: checkingAcc.id,
      autoPost: true,
      isActive: true,
      profileId,
      isPrimaryIncome: true,
      createdAt: nowIso,
    },
    {
      userId,
      name: 'Electric & Water Utilities',
      amount: 14500,
      type: 'expense',
      frequency: 'monthly',
      dayOfMonth: 12,
      nextDueDate: formatYmd(baseYear, baseMonth0 + (now.getDate() > 12 ? 1 : 0), 12),
      categoryId: catMap.get('Utilities & Internet') ?? null,
      accountId: checkingAcc.id,
      autoPost: false,
      isActive: true,
      createdAt: nowIso,
    },
    {
      userId,
      name: 'Fiber Internet & Mobile',
      amount: 9500,
      type: 'expense',
      frequency: 'monthly',
      dayOfMonth: 16,
      nextDueDate: twoDaysAgo,
      categoryId: catMap.get('Utilities & Internet') ?? null,
      accountId: creditCardAcc.id,
      autoPost: false,
      isActive: true,
      createdAt: nowIso,
    },
    {
      userId,
      name: 'Health & Auto Insurance',
      amount: 18000,
      type: 'expense',
      frequency: 'monthly',
      dayOfMonth: 20,
      nextDueDate: formatYmd(baseYear, baseMonth0 + (now.getDate() > 20 ? 1 : 0), 20),
      categoryId: catMap.get('Insurance & Healthcare') ?? null,
      accountId: checkingAcc.id,
      autoPost: false,
      isActive: true,
      createdAt: nowIso,
    },
    {
      userId,
      name: 'Streaming & Cloud Bundle',
      amount: 4800,
      type: 'expense',
      frequency: 'monthly',
      dayOfMonth: 22,
      nextDueDate: formatYmd(baseYear, baseMonth0 + (now.getDate() > 22 ? 1 : 0), 22),
      categoryId: catMap.get('Entertainment & Subscriptions') ?? null,
      accountId: creditCardAcc.id,
      autoPost: false,
      isActive: true,
      createdAt: nowIso,
    },
    {
      userId,
      name: 'Gym Membership',
      amount: 5500,
      type: 'expense',
      frequency: 'monthly',
      dayOfMonth: 25,
      nextDueDate: formatYmd(baseYear, baseMonth0 + (now.getDate() > 25 ? 1 : 0), 25),
      categoryId: catMap.get('Entertainment & Subscriptions') ?? null,
      accountId: creditCardAcc.id,
      autoPost: false,
      isActive: true,
      createdAt: nowIso,
    },
  ]);

  const txRows: Array<typeof transactions.$inferInsert> = [];

  for (let offset = -5; offset <= 0; offset++) {
    const m0 = baseMonth0 + offset;
    const isCurrentMonth = offset === 0;

    txRows.push({
      userId,
      profileId,
      date: formatYmd(baseYear, m0, 1),
      amount: 580000,
      type: 'income',
      description: 'Monthly Salary Deposit',
      notes: 'Net paycheck after tax',
      tags: JSON.stringify(['salary', 'primary']),
      isTaxDeductible: false,
      categoryId: catMap.get('Salary & Income') ?? null,
      accountId: checkingAcc.id,
      toAccountId: null,
      loanId: null,
      goalId: null,
      recurringId: null,
      createdAt: nowIso,
    });

    if (offset % 2 === 0) {
      txRows.push({
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 14),
        amount: isCurrentMonth ? 65000 : 45000,
        type: 'income',
        description: 'UI Consulting Side Project',
        notes: '',
        tags: JSON.stringify(['freelance']),
        isTaxDeductible: false,
        categoryId: catMap.get('Freelance & Side Income') ?? null,
        accountId: checkingAcc.id,
        toAccountId: null,
        loanId: null,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      });
    }

    txRows.push(
      {
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 1),
        amount: 165000,
        type: 'expense',
        description: 'Apartment Rent',
        notes: '',
        tags: JSON.stringify(['fixed', 'housing']),
        isTaxDeductible: false,
        categoryId: catMap.get('Housing & Rent') ?? null,
        accountId: checkingAcc.id,
        toAccountId: null,
        loanId: null,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      },
      {
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 12),
        amount: 14200 + (offset + 5) * 300,
        type: 'expense',
        description: 'Electric & Water Bill',
        notes: '',
        tags: JSON.stringify(['fixed', 'utilities']),
        isTaxDeductible: false,
        categoryId: catMap.get('Utilities & Internet') ?? null,
        accountId: checkingAcc.id,
        toAccountId: null,
        loanId: null,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      },
      {
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 16),
        amount: 9500,
        type: 'expense',
        description: 'Fiber Internet & Mobile Plan',
        notes: '',
        tags: JSON.stringify(['fixed']),
        isTaxDeductible: true,
        categoryId: catMap.get('Utilities & Internet') ?? null,
        accountId: creditCardAcc.id,
        toAccountId: null,
        loanId: null,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      },
      {
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 20),
        amount: 18000,
        type: 'expense',
        description: 'Health & Auto Insurance',
        notes: '',
        tags: JSON.stringify(['fixed', 'insurance']),
        isTaxDeductible: true,
        categoryId: catMap.get('Insurance & Healthcare') ?? null,
        accountId: checkingAcc.id,
        toAccountId: null,
        loanId: null,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      }
    );

    const groceryAmounts = isCurrentMonth ? [16500, 17200] : [15500, 16800, 14200];
    groceryAmounts.forEach((amt, idx) => {
      txRows.push({
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 4 + idx * 8),
        amount: amt,
        type: 'expense',
        description: idx === 1 ? 'Trader Joes Weekly Run' : 'Whole Foods Groceries',
        notes: '',
        tags: JSON.stringify(['groceries']),
        isTaxDeductible: false,
        categoryId: catMap.get('Groceries') ?? null,
        accountId: creditCardAcc.id,
        toAccountId: null,
        loanId: null,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      });
    });

    const diningItems = isCurrentMonth
      ? [
          { day: 3, desc: 'Artisan Coffee & Pastries', amt: 2400 },
          { day: 7, desc: 'Friday Sushi Dinner', amt: 8600 },
          { day: 11, desc: 'Thai Takeout', amt: 4800 },
          { day: 15, desc: 'Weekend Brunch with Friends', amt: 7400 },
          { day: 21, desc: 'Steakhouse Team Dinner', amt: 10400 },
        ]
      : [
          { day: 5, desc: 'Neighborhood Bistro', amt: 6400 },
          { day: 13, desc: 'Coffee & Bakery', amt: 2200 },
          { day: 22, desc: 'Ramen Night', amt: 4500 },
        ];

    for (const d of diningItems) {
      txRows.push({
        userId,
        profileId,
        date: formatYmd(baseYear, m0, d.day),
        amount: d.amt,
        type: 'expense',
        description: d.desc,
        notes: '',
        tags: JSON.stringify(['dining']),
        isTaxDeductible: false,
        categoryId: catMap.get('Dining & Coffee') ?? null,
        accountId: creditCardAcc.id,
        toAccountId: null,
        loanId: null,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      });
    }

    txRows.push(
      {
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 6),
        amount: 5800,
        type: 'expense',
        description: 'Shell Fuel Station',
        notes: '',
        tags: JSON.stringify(['transport', 'gas']),
        isTaxDeductible: false,
        categoryId: catMap.get('Transportation') ?? null,
        accountId: creditCardAcc.id,
        toAccountId: null,
        loanId: null,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      },
      {
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 17),
        amount: 6200,
        type: 'expense',
        description: 'Fuel & City Parking',
        notes: '',
        tags: JSON.stringify(['transport']),
        isTaxDeductible: false,
        categoryId: catMap.get('Transportation') ?? null,
        accountId: cashAcc.id,
        toAccountId: null,
        loanId: null,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      }
    );

    txRows.push(
      {
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 9),
        amount: offset >= -1 ? 4800 : 3800,
        type: 'expense',
        description: 'Streaming & Cloud Bundle',
        notes: '',
        tags: JSON.stringify(['subscription']),
        isTaxDeductible: false,
        categoryId: catMap.get('Entertainment & Subscriptions') ?? null,
        accountId: creditCardAcc.id,
        toAccountId: null,
        loanId: null,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      },
      {
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 10),
        amount: 5500,
        type: 'expense',
        description: 'Gym Membership',
        notes: '',
        tags: JSON.stringify(['subscription', 'fitness']),
        isTaxDeductible: false,
        categoryId: catMap.get('Entertainment & Subscriptions') ?? null,
        accountId: creditCardAcc.id,
        toAccountId: null,
        loanId: null,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      },
      {
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 19),
        amount: isCurrentMonth ? 6200 : 11500,
        type: 'expense',
        description: isCurrentMonth
          ? 'Desk Monitor Stand (Consulting)'
          : 'Home Goods & Apparel',
        notes: '',
        tags: JSON.stringify(['shopping']),
        isTaxDeductible: isCurrentMonth,
        categoryId: catMap.get('Shopping & Lifestyle') ?? null,
        accountId: creditCardAcc.id,
        toAccountId: null,
        loanId: null,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      }
    );

    txRows.push(
      {
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 18),
        amount: 38000,
        type: 'expense',
        description: 'Honda Civic Auto Loan Payment',
        notes: 'Monthly auto installment',
        tags: JSON.stringify(['loan', 'auto']),
        isTaxDeductible: false,
        categoryId: catMap.get('Loan Payment') ?? null,
        accountId: checkingAcc.id,
        toAccountId: null,
        loanId: autoLoan.id,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      },
      {
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 24),
        amount: 26000,
        type: 'expense',
        description: 'Federal Student Loan Payment',
        notes: '',
        tags: JSON.stringify(['loan', 'student']),
        isTaxDeductible: true,
        categoryId: catMap.get('Loan Payment') ?? null,
        accountId: checkingAcc.id,
        toAccountId: null,
        loanId: studentLoan.id,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      },
      {
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 27),
        amount: 12000,
        type: 'expense',
        description: 'Credit Card Carryover Payment',
        notes: '',
        tags: JSON.stringify(['loan', 'credit']),
        isTaxDeductible: false,
        categoryId: catMap.get('Loan Payment') ?? null,
        accountId: checkingAcc.id,
        toAccountId: null,
        loanId: ccLoan.id,
        goalId: null,
        recurringId: null,
        createdAt: nowIso,
      }
    );

    txRows.push(
      {
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 5),
        amount: 40000,
        type: 'transfer',
        description: 'Emergency Fund Transfer',
        notes: 'Automated monthly emergency reserve',
        tags: JSON.stringify(['savings', 'emergency']),
        isTaxDeductible: false,
        categoryId: catMap.get('Savings & Investments') ?? null,
        accountId: checkingAcc.id,
        toAccountId: savingsAcc.id,
        loanId: null,
        goalId: emergencyGoal.id,
        recurringId: null,
        createdAt: nowIso,
      },
      {
        userId,
        profileId,
        date: formatYmd(baseYear, m0, 5),
        amount: 30000,
        type: 'transfer',
        description: 'Japan Trip Sinking Fund',
        notes: '',
        tags: JSON.stringify(['savings', 'travel']),
        isTaxDeductible: false,
        categoryId: catMap.get('Savings & Investments') ?? null,
        accountId: checkingAcc.id,
        toAccountId: savingsAcc.id,
        loanId: null,
        goalId: vacationGoal.id,
        recurringId: null,
        createdAt: nowIso,
      }
    );
  }

  await db.insert(transactions).values(txRows);

  const [splitParent] = await db
    .insert(transactions)
    .values({
      userId,
      profileId,
      date: formatYmd(baseYear, baseMonth0, 20),
      amount: 22800,
      type: 'expense',
      description: 'Target Superstore Split Run',
      notes: 'Groceries + household goods',
      tags: JSON.stringify(['split']),
      isTaxDeductible: false,
      categoryId: catMap.get('Groceries') ?? null,
      accountId: creditCardAcc.id,
      toAccountId: null,
      loanId: null,
      goalId: null,
      recurringId: null,
      createdAt: nowIso,
    })
    .returning();

  await db.insert(transactionSplits).values([
    {
      userId,
      transactionId: splitParent.id,
      categoryId: catMap.get('Groceries') ?? null,
      amount: 14800,
      note: 'Weekly pantry & produce',
    },
    {
      userId,
      transactionId: splitParent.id,
      categoryId: catMap.get('Shopping & Lifestyle') ?? null,
      amount: 8000,
      note: 'Kitchen essentials & home supplies',
    },
  ]);

  const fxMap = new Map(DEFAULT_FX_RATES.map((r) => [r.currency, r.rateToBase]));
  const liveNw = calculateNetWorth(
    [checkingAcc, savingsAcc, cashAcc, eurTravelAcc, investAcc, creditCardAcc],
    [autoLoan, studentLoan, ccLoan],
    'USD',
    fxMap
  );

  const snapshotRows: Array<typeof netWorthSnapshots.$inferInsert> = [];
  for (let offset = -5; offset <= 0; offset++) {
    const stepFromCurrent = -offset;
    const assets = liveNw.totalAssets - stepFromCurrent * 115000;
    const liabilities = liveNw.totalLiabilities + stepFromCurrent * 68000;
    snapshotRows.push({
      userId,
      month: formatYm(baseYear, baseMonth0 + offset),
      totalAssets: assets,
      totalLiabilities: liabilities,
      netWorth: assets - liabilities,
      createdAt: nowIso,
    });
  }
  await db.insert(netWorthSnapshots).values(snapshotRows);
}
