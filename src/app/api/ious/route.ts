import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady, getUserActiveProfileId } from '@/db';
import { ious } from '@/db/schema';
import { validateOwnedReferences } from '@/lib/auth/ownership';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { lockRefundLinks, RefundLinkError, validateRefundLinks } from '@/lib/finance/refund-links';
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
    const user = await requireUser(req);
    await ensureDbReady();
    const sp = req.nextUrl.searchParams;
    const profileId = sp.get('profileId');
    const parsedProfile = profileId ? parseInt(profileId, 10) : NaN;

    const rows =
      profileId && profileId !== 'all' && Number.isFinite(parsedProfile) && parsedProfile > 0
        ? await db
            .select()
            .from(ious)
            .where(and(eq(ious.userId, user.id), eq(ious.profileId, parsedProfile)))
            .orderBy(desc(ious.createdAt))
        : await db
            .select()
            .from(ious)
            .where(eq(ious.userId, user.id))
            .orderBy(desc(ious.createdAt));

    return NextResponse.json({
      ious: rows,
      summary: computeIouSummary(rows),
    });
  } catch (err) {
    return handleApiError(err, 'GET /api/ious', 'Failed to load IOUs');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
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
    const refErr = await validateOwnedReferences(user.id, {
      transactionId: d.transactionId ?? null,
    });
    if (refErr) {
      return NextResponse.json({ error: refErr }, { status: 404 });
    }

    const effectiveProfileId = d.profileId ?? (await getUserActiveProfileId(user.id));
    const settledAmount = Math.min(d.amount, d.settledAmount);
    const status = deriveIouStatus(d.amount, settledAmount);
    const nowIso = new Date().toISOString();

    const created = await db.transaction(async (tx) => {
      await lockRefundLinks(tx, user.id);
      const [created] = await tx
        .insert(ious)
        .values({
          userId: user.id,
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
      if (d.transactionId) await validateRefundLinks(tx, user.id);
      return created;
    });

    return NextResponse.json({ iou: created }, { status: 201 });
  } catch (err) {
    if (err instanceof RefundLinkError) return NextResponse.json({ error: err.message }, { status: 409 });
    return handleApiError(err, 'POST /api/ious', 'Failed to create IOU');
  }
}
