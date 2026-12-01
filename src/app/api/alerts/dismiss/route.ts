import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { alertDismissals } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';

const dismissSchema = z.object({
  alertKey: z.string().min(1).max(250).optional(),
  resetAll: z.boolean().optional().default(false),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const json = await req.json().catch(() => ({}));
    const parsed = dismissSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid dismiss payload' }, { status: 400 });
    }

    if (parsed.data.resetAll) {
      await db.delete(alertDismissals).where(eq(alertDismissals.userId, user.id));
      return NextResponse.json({ ok: true, reset: true });
    }

    if (!parsed.data.alertKey) {
      return NextResponse.json({ error: 'alertKey is required' }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    await db
      .insert(alertDismissals)
      .values({
        userId: user.id,
        alertKey: parsed.data.alertKey,
        dismissedAt: nowIso,
      })
      .onConflictDoUpdate({
        target: [alertDismissals.userId, alertDismissals.alertKey],
        set: { dismissedAt: nowIso },
      });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, 'POST /api/alerts/dismiss', 'Failed to dismiss alert');
  }
}
