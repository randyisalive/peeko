import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categorizationRules } from '@/db/schema';
import { validateOwnedReferences } from '@/lib/auth/ownership';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { parseRuleTags } from '@/lib/finance/rules';

const createRuleSchema = z.object({
  pattern: z.string().min(1).max(120),
  matchType: z.enum(['contains', 'starts_with', 'exact']).optional().default('contains'),
  txType: z.enum(['any', 'expense', 'income']).optional().default('any'),
  categoryId: z.number().int().positive().nullable().optional(),
  accountId: z.number().int().positive().nullable().optional(),
  tags: z.array(z.string().max(40)).optional().default([]),
  priority: z.number().int().min(1).max(999).optional().default(100),
  isActive: z.boolean().optional().default(true),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const rows = await db
      .select()
      .from(categorizationRules)
      .where(eq(categorizationRules.userId, user.id))
      .orderBy(asc(categorizationRules.priority), asc(categorizationRules.id));

    return NextResponse.json({
      rules: rows.map((r) => ({
        ...r,
        tags: parseRuleTags(r.tags),
      })),
    });
  } catch (err) {
    return handleApiError(err, 'GET /api/rules', 'Failed to load categorization rules');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = createRuleSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid rule payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const refErr = await validateOwnedReferences(user.id, {
      categoryId: d.categoryId ?? null,
      accountId: d.accountId ?? null,
    });
    if (refErr) {
      return NextResponse.json({ error: refErr }, { status: 404 });
    }

    const [created] = await db
      .insert(categorizationRules)
      .values({
        userId: user.id,
        pattern: d.pattern.trim(),
        matchType: d.matchType,
        txType: d.txType,
        categoryId: d.categoryId ?? null,
        accountId: d.accountId ?? null,
        tags: JSON.stringify(d.tags.map((t) => t.trim()).filter(Boolean)),
        priority: d.priority,
        isActive: d.isActive,
        createdAt: new Date().toISOString(),
      })
      .returning();

    return NextResponse.json(
      { rule: { ...created, tags: parseRuleTags(created.tags) } },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, 'POST /api/rules', 'Failed to create rule');
  }
}
