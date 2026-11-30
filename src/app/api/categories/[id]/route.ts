import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categories } from '@/db/schema';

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
      .where(eq(categories.id, catId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 });
    }
    return NextResponse.json({ category: updated });
  } catch (err) {
    console.error('PATCH /api/categories/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update category' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbReady();
    const { id } = await context.params;
    const catId = parseInt(id, 10);
    if (!Number.isFinite(catId)) {
      return NextResponse.json({ error: 'Invalid category ID' }, { status: 400 });
    }
    await db.delete(categories).where(eq(categories.id, catId));
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('DELETE /api/categories/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete category' }, { status: 500 });
  }
}
