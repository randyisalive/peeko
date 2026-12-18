import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { loans } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { syncCurrentNetWorthSnapshot } from '@/lib/finance/ledger';

const patchLoanSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  lender: z.string().max(120).optional(),
  loanType: z
    .enum(['mortgage', 'auto', 'personal', 'cash', 'student', 'credit_card', 'informal', 'other'])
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
    const user = await requireUser(req);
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
      .where(and(eq(loans.id, loanId), eq(loans.userId, user.id)))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Loan not found' }, { status: 404 });
    }
    await syncCurrentNetWorthSnapshot(user.id);
    return NextResponse.json({ loan: updated });
  } catch (err) {
    return handleApiError(err, 'PATCH /api/loans/[id]', 'Failed to update loan');
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const loanId = parseInt(id, 10);
    if (!Number.isFinite(loanId)) {
      return NextResponse.json({ error: 'Invalid loan ID' }, { status: 400 });
    }
    const deleted = await db
      .delete(loans)
      .where(and(eq(loans.id, loanId), eq(loans.userId, user.id)))
      .returning({ id: loans.id });
    if (deleted.length === 0) {
      return NextResponse.json({ error: 'Loan not found' }, { status: 404 });
    }
    await syncCurrentNetWorthSnapshot(user.id);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/loans/[id]', 'Failed to delete loan');
  }
}
