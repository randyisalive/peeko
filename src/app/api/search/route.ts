import { NextRequest, NextResponse } from 'next/server';
import { desc, like, or } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { accounts, ious, loans, savingsGoals, transactions } from '@/db/schema';

export async function GET(req: NextRequest) {
  try {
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
          or(
            like(transactions.description, pat),
            like(transactions.tags, pat),
            like(transactions.notes, pat)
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
        .where(or(like(accounts.name, pat), like(accounts.institution, pat)))
        .limit(5),
      db
        .select({
          id: loans.id,
          name: loans.name,
          lender: loans.lender,
          currentBalance: loans.currentBalance,
        })
        .from(loans)
        .where(or(like(loans.name, pat), like(loans.lender, pat)))
        .limit(5),
      db
        .select({
          id: savingsGoals.id,
          name: savingsGoals.name,
          currentAmount: savingsGoals.currentAmount,
          targetAmount: savingsGoals.targetAmount,
        })
        .from(savingsGoals)
        .where(like(savingsGoals.name, pat))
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
        .where(or(like(ious.personName, pat), like(ious.description, pat)))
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
    console.error('GET /api/search error:', err);
    return NextResponse.json({ error: 'Search failed' }, { status: 500 });
  }
}
