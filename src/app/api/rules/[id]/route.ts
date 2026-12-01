import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categorizationRules } from '@/db/schema';
import { validateOwnedReferences } from '@/lib/auth/ownership';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { parseRuleTags } from '@/lib/finance/rules';

const patchRuleSchema = z.object({
  pattern: z.string().min(1).max(120).optional(),
  matchType: z.enum(['contains', 'starts_with', 'exact']).optional(),
  txType: z.enum(['any', 'expense', 'income']).optional(),
  categoryId: z.number().int().positive().nullable().optional(),
  accountId: z.number().int().positive().nullable().optional(),
  tags: z.array(z.string().max(40)).optional(),
  priority: z.number().int().min(1).max(999).optional(),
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
    const ruleId = parseInt(id, 10);
    if (!Number.isFinite(ruleId)) {
      return NextResponse.json({ error: 'Invalid rule ID' }, { status: 400 });
    }

    const json = await req.json();
    const parsed = patchRuleSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid rule update' }, { status: 400 });
    }

    const d = parsed.data;
    const refErr = await validateOwnedReferences(user.id, {
      categoryId: d.categoryId,
      accountId: d.accountId,
    });
    if (refErr) {
      return NextResponse.json({ error: refErr }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};
    if (d.pattern !== undefined) updateData.pattern = d.pattern.trim();
    if (d.matchType !== undefined) updateData.matchType = d.matchType;
    if (d.txType !== undefined) updateData.txType = d.txType;
    if (d.categoryId !== undefined) updateData.categoryId = d.categoryId;
    if (d.accountId !== undefined) updateData.accountId = d.accountId;
    if (d.tags !== undefined) {
      updateData.tags = JSON.stringify(d.tags.map((t) => t.trim()).filter(Boolean));
    }
    if (d.priority !== undefined) updateData.priority = d.priority;
    if (d.isActive !== undefined) updateData.isActive = d.isActive;

    const [updated] = await db
      .update(categorizationRules)
      .set(updateData)
      .where(and(eq(categorizationRules.id, ruleId), eq(categorizationRules.userId, user.id)))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Rule not found' }, { status: 404 });
    }

    return NextResponse.json({
      rule: { ...updated, tags: parseRuleTags(updated.tags) },
    });
  } catch (err) {
    return handleApiError(err, 'PATCH /api/rules/[id]', 'Failed to update rule');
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
    const ruleId = parseInt(id, 10);
    if (!Number.isFinite(ruleId)) {
      return NextResponse.json({ error: 'Invalid rule ID' }, { status: 400 });
    }

    const deleted = await db
      .delete(categorizationRules)
      .where(and(eq(categorizationRules.id, ruleId), eq(categorizationRules.userId, user.id)))
      .returning({ id: categorizationRules.id });
    if (deleted.length === 0) {
      return NextResponse.json({ error: 'Rule not found' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, 'DELETE /api/rules/[id]', 'Failed to delete rule');
  }
}
