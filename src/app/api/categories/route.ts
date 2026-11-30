import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { categories } from '@/db/schema';

const createCategorySchema = z.object({
  name: z.string().min(1).max(80),
  type: z.enum(['expense', 'income']),
  bucket: z.enum(['needs', 'wants', 'savings', 'debt', 'income']),
  isFixed: z.boolean().optional().default(false),
  monthlyBudget: z.number().int().min(0).optional().default(0),
  color: z.string().optional().default('#0ea5e9'),
  icon: z.string().optional().default('tag'),
});

export async function GET() {
  try {
    await ensureDbReady();
    const rows = await db.select().from(categories);
    return NextResponse.json({ categories: rows });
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
