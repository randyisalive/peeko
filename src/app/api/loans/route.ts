import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, isNotNull, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady, getUserActiveProfileId } from '@/db';
import { accounts, loans, settings, transactions } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { resolveBaseCurrencyEffectMinor } from '@/lib/finance/currency';
import { getFxRatesMap, syncCurrentNetWorthSnapshot } from '@/lib/finance/ledger';
import { calculateAmortizationSchedule, calculateLoanPaidOffPct } from '@/lib/finance/loans';

const createLoanSchema = z.object({
  name: z.string().min(1).max(120),
  lender: z.string().max(120).optional().default(''),
  loanType: z
    .enum(['mortgage', 'auto', 'personal', 'cash', 'student', 'credit_card', 'informal', 'other'])
    .default('personal'),
  originalPrincipal: z.number().int().positive(),
  currentBalance: z.number().int().min(0),
  apr: z.number().min(0).max(100),
  minimumPayment: z.number().int().min(0),
  dueDay: z.number().int().min(1).max(31).default(15),
  termMonths: z.number().int().min(1).max(600).default(36),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  profileId: z.number().int().positive().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const rawProfile = req.nextUrl.searchParams.get('profileId');
    const [cfg] = await db.select().from(settings).where(eq(settings.userId, user.id));
    const baseCurrency = cfg?.currency || 'USD';

    let rows = await db
      .select()
      .from(loans)
      .where(eq(loans.userId, user.id))
      .orderBy(desc(loans.apr));

    if (rawProfile !== 'all' && rawProfile !== '0') {
      let filterProfileId: number | null = null;
      if (rawProfile) {
        const parsed = parseInt(rawProfile, 10);
        if (Number.isFinite(parsed) && parsed > 0) filterProfileId = parsed;
      } else if (cfg && cfg.activeProfileId > 0) {
        filterProfileId = cfg.activeProfileId;
      }
      if (filterProfileId !== null) {
        rows = rows.filter((l) => l.profileId === filterProfileId);
      }
    }

    const linkedPaidByLoanId = new Map<number, number>();
    if (rows.length > 0) {
      const [linkedTxs, userAccounts, fxMap] = await Promise.all([
        db
          .select({
            loanId: transactions.loanId,
            accountId: transactions.accountId,
            amount: transactions.amount,
            type: transactions.type,
          })
          .from(transactions)
          .where(
            and(
              eq(transactions.userId, user.id),
              isNull(transactions.deletedAt),
              isNotNull(transactions.loanId)
            )
          ),
        db
          .select({ id: accounts.id, currency: accounts.currency })
          .from(accounts)
          .where(eq(accounts.userId, user.id)),
        getFxRatesMap(user.id),
      ]);

      const accountCurrencyById = new Map(userAccounts.map((a) => [a.id, a.currency]));
      for (const tx of linkedTxs) {
        if (tx.loanId == null || tx.type === 'income') continue;
        const accCurrency = tx.accountId ? (accountCurrencyById.get(tx.accountId) ?? baseCurrency) : baseCurrency;
        const effectMinor = resolveBaseCurrencyEffectMinor({
          amountMinor: Math.abs(tx.amount),
          accountCurrency: accCurrency,
          baseCurrency,
          fxRates: fxMap,
        });
        linkedPaidByLoanId.set(tx.loanId, (linkedPaidByLoanId.get(tx.loanId) ?? 0) + effectMinor);
      }
    }

    const enriched = rows.map((loan) => {
      const amort = calculateAmortizationSchedule({
        currentBalance: loan.currentBalance,
        apr: loan.apr,
        minimumPayment: loan.minimumPayment,
      });
      return {
        ...loan,
        monthsToPayoff: amort.monthsToPayoff,
        totalInterestRemaining: amort.totalInterestRemaining,
        projectedPayoffDate: amort.projectedPayoffDate,
        neverPaysOff: amort.neverPaysOff,
        paidOffPct: calculateLoanPaidOffPct({
          originalPrincipal: loan.originalPrincipal,
          currentBalance: loan.currentBalance,
          linkedPaymentsTotal: linkedPaidByLoanId.get(loan.id) ?? 0,
        }),
      };
    });

    return NextResponse.json({ loans: enriched });
  } catch (err) {
    return handleApiError(err, 'GET /api/loans', 'Failed to load loans');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = createLoanSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid loan payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const effectiveProfileId = d.profileId ?? (await getUserActiveProfileId(user.id));
    const nowIso = new Date().toISOString();
    const [created] = await db
      .insert(loans)
      .values({
        userId: user.id,
        name: d.name.trim(),
        lender: d.lender.trim(),
        loanType: d.loanType,
        originalPrincipal: d.originalPrincipal,
        currentBalance: d.currentBalance,
        apr: d.apr,
        minimumPayment: d.minimumPayment,
        dueDay: d.dueDay,
        termMonths: d.termMonths,
        startDate: d.startDate,
        isActive: d.currentBalance > 0,
        profileId: effectiveProfileId,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .returning();

    await syncCurrentNetWorthSnapshot(user.id);
    return NextResponse.json({ loan: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err, 'POST /api/loans', 'Failed to create loan');
  }
}
