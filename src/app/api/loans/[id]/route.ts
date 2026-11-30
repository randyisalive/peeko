import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { loans } from '@/db/schema';
import { syncCurrentNetWorthSnapshot } from '@/lib/finance/ledger';

const patchLoanSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  lender: z.string().max(120).optional(),
  loanType: z
    .enum(['mortgage', 'auto', 'personal', 'student', 'credit_card', 'informal', 'other'])
    .optional(),
  originalPrincipal: z.number().int().positive().optional(),
  currentBalance: z.number().int().min(0).optional(),
  apr: z.number().min(0).max(100).optional(),
  minimumPayment: z.number().int().min(0).optional(),
  dueDay: z.number().int().min(1).max(31).optional(),
  termMonths: z.number().int().min(1).max(600).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const loanId = parseInt(id, 10);
    if (!Number.isFinite(loanId)) {
      return NextResponse.json({ error: 'Invalid loan ID' }, { status: 400 });
    }

    const json = await req.json();
    const parsed = patchLoanSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid loan update' }, { status: 400 });
    }

    const d = parsed.data;
    const updateValues: Record<string, unknown> = {
      ...d,
      updatedAt: new Date().toISOString(),
    };
    if (d.currentBalance !== undefined && d.isActive === undefined) {
      updateValues.isActive = d.currentBalance > 0;
    }

    const [updated] = await db
      .update(loans)
      .set(updateValues)
      .where(eq(loans.id, loanId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Loan not found' }, { status: 404 });
    }
    await syncCurrentNetWorthSnapshot();
    return NextResponse.json({ loan: updated });
  } catch (err) {
    console.error('PATCH /api/loans/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update loan' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const loanId = parseInt(id, 10);
    if (!Number.isFinite(loanId)) {
      return NextResponse.json({ error: 'Invalid loan ID' }, { status: 400 });
    }
    await db.delete(loans).where(eq(loans.id, loanId));
    await syncCurrentNetWorthSnapshot();
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('DELETE /api/loans/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete loan' }, { status: 500 });
  }
}
