import { NextRequest, NextResponse } from 'next/server';
import { asc } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { csvPresets } from '@/db/schema';

const createPresetSchema = z.object({
  name: z.string().min(1).max(100),
  dateCol: z.number().int().min(0).max(50),
  descCol: z.number().int().min(0).max(50),
  amountCol: z.number().int().min(0).max(50),
});

export async function GET() {
  try {
    await ensureDbReady();
    const rows = await db.select().from(csvPresets).orderBy(asc(csvPresets.name));
    return NextResponse.json({ presets: rows });
  } catch (err) {
    console.error('GET /api/csv-presets error:', err);
    return NextResponse.json({ error: 'Failed to load CSV presets' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureDbReady();
    const json = await req.json();
    const parsed = createPresetSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid CSV preset' }, { status: 400 });
    }
    const [created] = await db
      .insert(csvPresets)
      .values({
        name: parsed.data.name.trim(),
        dateCol: parsed.data.dateCol,
        descCol: parsed.data.descCol,
        amountCol: parsed.data.amountCol,
        createdAt: new Date().toISOString(),
      })
      .returning();
    return NextResponse.json({ preset: created }, { status: 201 });
  } catch (err) {
    console.error('POST /api/csv-presets error:', err);
    return NextResponse.json({ error: 'Failed to save CSV preset' }, { status: 500 });
  }
}
