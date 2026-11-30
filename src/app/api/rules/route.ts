import { NextRequest, NextResponse } from 'next/server';
import { asc } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categorizationRules } from '@/db/schema';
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

export async function GET() {
  try {
    await ensureDbReady();
    const rows = await db
      .select()
      .from(categorizationRules)
      .orderBy(asc(categorizationRules.priority), asc(categorizationRules.id));

    return NextResponse.json({
      rules: rows.map((r) => ({
        ...r,
        tags: parseRuleTags(r.tags),
      })),
    });
  } catch (err) {
    console.error('GET /api/rules error:', err);
    return NextResponse.json({ error: 'Failed to load categorization rules' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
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
    const [created] = await db
      .insert(categorizationRules)
      .values({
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
    console.error('POST /api/rules error:', err);
    return NextResponse.json({ error: 'Failed to create rule' }, { status: 500 });
  }
}
