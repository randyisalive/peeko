import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { ious, settings } from '@/db/schema';
import { computeIouSummary, deriveIouStatus } from '@/lib/finance/ious';

const createIouSchema = z.object({
  personName: z.string().min(1).max(100),
  direction: z.enum(['owed_to_me', 'i_owe']).default('owed_to_me'),
  amount: z.number().int().positive(),
  settledAmount: z.number().int().min(0).optional().default(0),
  description: z.string().min(1).max(200),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  transactionId: z.number().int().positive().nullable().optional(),
  profileId: z.number().int().positive().optional(),
});

export async function GET(req: NextRequest) {
  try {
    await ensureDbReady();
    const sp = req.nextUrl.searchParams;
    const profileId = sp.get('profileId');

    const rows =
      profileId && profileId !== 'all' && Number.isFinite(parseInt(profileId, 10)) && parseInt(profileId, 10) > 0
        ? await db
            .select()
            .from(ious)
            .where(eq(ious.profileId, parseInt(profileId, 10)))
            .orderBy(desc(ious.createdAt))
        : await db.select().from(ious).orderBy(desc(ious.createdAt));

    return NextResponse.json({
      ious: rows,
      summary: computeIouSummary(rows),
    });
  } catch (err) {
    console.error('GET /api/ious error:', err);
    return NextResponse.json({ error: 'Failed to load IOUs' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureDbReady();
    const json = await req.json();
    const parsed = createIouSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid IOU payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const [cfg] = await db.select().from(settings).where(eq(settings.id, 1));
    const effectiveProfileId = d.profileId ?? (cfg?.activeProfileId && cfg.activeProfileId > 0 ? cfg.activeProfileId : 1);
    const settledAmount = Math.min(d.amount, d.settledAmount);
    const status = deriveIouStatus(d.amount, settledAmount);
    const nowIso = new Date().toISOString();

    const [created] = await db
      .insert(ious)
      .values({
        personName: d.personName.trim(),
        direction: d.direction,
        amount: d.amount,
        settledAmount,
        description: d.description.trim(),
        dueDate: d.dueDate ?? null,
        status,
        transactionId: d.transactionId ?? null,
        profileId: effectiveProfileId,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .returning();

    return NextResponse.json({ iou: created }, { status: 201 });
  } catch (err) {
    console.error('POST /api/ious error:', err);
    return NextResponse.json({ error: 'Failed to create IOU' }, { status: 500 });
  }
}
