import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categories } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';

const patchSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  bucket: z.enum(['needs', 'wants', 'savings', 'debt', 'income']).optional(),
  isFixed: z.boolean().optional(),
  monthlyBudget: z.number().int().min(0).optional(),
  rolloverEnabled: z.boolean().optional(),
  color: z.string().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const catId = parseInt(id, 10);
    if (!Number.isFinite(catId)) {
      return NextResponse.json({ error: 'Invalid category ID' }, { status: 400 });
    }
    const json = await req.json();
    const parsed = patchSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid category update' }, { status: 400 });
    }

    const [updated] = await db
      .update(categories)
      .set(parsed.data)
      .where(and(eq(categories.id, catId), eq(categories.userId, user.id)))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 });
    }
    return NextResponse.json({ category: updated });
  } catch (err) {
    return handleApiError(err, 'PATCH /api/categories/[id]', 'Failed to update category');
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
    const catId = parseInt(id, 10);
    if (!Number.isFinite(catId)) {
      return NextResponse.json({ error: 'Invalid category ID' }, { status: 400 });
    }
    const deleted = await db
      .delete(categories)
      .where(and(eq(categories.id, catId), eq(categories.userId, user.id)))
      .returning({ id: categories.id });
    if (deleted.length === 0) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/categories/[id]', 'Failed to delete category');
  }
}
