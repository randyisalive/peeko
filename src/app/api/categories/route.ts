import { NextRequest, NextResponse } from 'next/server';
import { like, or } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categories, transactions, transactionSplits } from '@/db/schema';
import { calculateBudgetRollovers } from '@/lib/finance/rollover';

const createCategorySchema = z.object({
  name: z.string().min(1).max(80),
  type: z.enum(['expense', 'income']),
  bucket: z.enum(['needs', 'wants', 'savings', 'debt', 'income']),
  isFixed: z.boolean().optional().default(false),
  monthlyBudget: z.number().int().min(0).optional().default(0),
  rolloverEnabled: z.boolean().optional().default(false),
  color: z.string().optional().default('#0ea5e9'),
  icon: z.string().optional().default('tag'),
});

function shiftMonthStr(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split('-');
  const y = parseInt(yStr, 10) || new Date().getFullYear();
  const m = parseInt(mStr, 10) || new Date().getMonth() + 1;
  const total = y * 12 + (m - 1) + delta;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, '0')}`;
}

export async function GET(req: NextRequest) {
  try {
    await ensureDbReady();
    const month = req.nextUrl.searchParams.get('month');
    const rows = await db.select().from(categories);

    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json({ categories: rows });
    }

    const prevMonth = shiftMonthStr(month, -1);
    const [txRows, splitRows] = await Promise.all([
      db
        .select()
        .from(transactions)
        .where(or(like(transactions.date, `${month}%`), like(transactions.date, `${prevMonth}%`))),
      db.select().from(transactionSplits),
    ]);

    const splitsByTx = new Map<number, typeof splitRows>();
    for (const sp of splitRows) {
      const list = splitsByTx.get(sp.transactionId) ?? [];
      list.push(sp);
      splitsByTx.set(sp.transactionId, list);
    }

    const prevSpend = new Map<number, number>();
    const currSpend = new Map<number, number>();

    for (const tx of txRows) {
      if (tx.type !== 'expense') continue;
      const targetMap = tx.date.startsWith(month) ? currSpend : prevSpend;
      const splits = splitsByTx.get(tx.id);
      if (splits && splits.length > 0 && !tx.loanId) {
        for (const sp of splits) {
          if (sp.categoryId) {
            targetMap.set(sp.categoryId, (targetMap.get(sp.categoryId) ?? 0) + sp.amount);
          }
        }
      } else if (tx.categoryId) {
        targetMap.set(tx.categoryId, (targetMap.get(tx.categoryId) ?? 0) + tx.amount);
      }
    }

    const rollovers = calculateBudgetRollovers(rows, prevSpend, currSpend);
    return NextResponse.json({
      categories: rows.map((cat) => {
        const st = rollovers.get(cat.id);
        return {
          ...cat,
          carryOverMinor: st?.carryOverMinor ?? 0,
          effectiveBudgetMinor: st?.effectiveBudgetMinor ?? cat.monthlyBudget,
        };
      }),
    });
  } catch (err) {
    console.error('GET /api/categories error:', err);
    return NextResponse.json({ error: 'Failed to load categories' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureDbReady();
    const json = await req.json();
    const parsed = createCategorySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid category payload' }, { status: 400 });
    }
    const [created] = await db.insert(categories).values(parsed.data).returning();
    return NextResponse.json({ category: created }, { status: 201 });
  } catch (err) {
    console.error('POST /api/categories error:', err);
    return NextResponse.json({ error: 'Failed to create category' }, { status: 500 });
  }
}
