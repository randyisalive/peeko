import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { csvPresets } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';

const createPresetSchema = z.object({
  name: z.string().min(1).max(100),
  dateCol: z.number().int().min(0).max(50),
  descCol: z.number().int().min(0).max(50),
  amountCol: z.number().int().min(0).max(50),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const rows = await db
      .select()
      .from(csvPresets)
      .where(eq(csvPresets.userId, user.id))
      .orderBy(asc(csvPresets.name));
    return NextResponse.json({ presets: rows });
  } catch (err) {
    return handleApiError(err, 'GET /api/csv-presets', 'Failed to load CSV presets');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json();
    const parsed = createPresetSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid CSV preset' }, { status: 400 });
    }
    const [created] = await db
      .insert(csvPresets)
      .values({
        userId: user.id,
        name: parsed.data.name.trim(),
        dateCol: parsed.data.dateCol,
        descCol: parsed.data.descCol,
        amountCol: parsed.data.amountCol,
        createdAt: new Date().toISOString(),
      })
      .returning();
    return NextResponse.json({ preset: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err, 'POST /api/csv-presets', 'Failed to save CSV preset');
  }
}
