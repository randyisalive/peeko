import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, ilike, isNull, or } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { accounts, ious, loans, savingsGoals, transactions } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const q = (req.nextUrl.searchParams.get('q') ?? '').trim();
    if (!q) {
      return NextResponse.json({
        transactions: [],
        accounts: [],
        loans: [],
        goals: [],
        ious: [],
      });
    }

    const pat = `%${q}%`;
    const [txRows, accRows, loanRows, goalRows, iouRows] = await Promise.all([
      db
        .select({
          id: transactions.id,
          date: transactions.date,
          description: transactions.description,
          amount: transactions.amount,
          type: transactions.type,
        })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, user.id),
            isNull(transactions.deletedAt),
            or(
              ilike(transactions.description, pat),
              ilike(transactions.tags, pat),
              ilike(transactions.notes, pat)
            )
          )
        )
        .orderBy(desc(transactions.date))
        .limit(5),
      db
        .select({
          id: accounts.id,
          name: accounts.name,
          type: accounts.type,
          balance: accounts.balance,
          currency: accounts.currency,
        })
        .from(accounts)
        .where(
          and(
            eq(accounts.userId, user.id),
            or(ilike(accounts.name, pat), ilike(accounts.institution, pat))
          )
        )
        .limit(5),
      db
        .select({
          id: loans.id,
          name: loans.name,
          lender: loans.lender,
          currentBalance: loans.currentBalance,
        })
        .from(loans)
        .where(
          and(
            eq(loans.userId, user.id),
            or(ilike(loans.name, pat), ilike(loans.lender, pat))
          )
        )
        .limit(5),
      db
        .select({
          id: savingsGoals.id,
          name: savingsGoals.name,
          currentAmount: savingsGoals.currentAmount,
          targetAmount: savingsGoals.targetAmount,
        })
        .from(savingsGoals)
        .where(and(eq(savingsGoals.userId, user.id), ilike(savingsGoals.name, pat)))
        .limit(5),
      db
        .select({
          id: ious.id,
          personName: ious.personName,
          description: ious.description,
          amount: ious.amount,
          settledAmount: ious.settledAmount,
          direction: ious.direction,
          status: ious.status,
        })
        .from(ious)
        .where(
          and(
            eq(ious.userId, user.id),
            or(ilike(ious.personName, pat), ilike(ious.description, pat))
          )
        )
        .limit(5),
    ]);

    return NextResponse.json({
      transactions: txRows,
      accounts: accRows,
      loans: loanRows,
      goals: goalRows,
      ious: iouRows,
    });
  } catch (err) {
    return handleApiError(err, 'GET /api/search', 'Search failed');
  }
}
