import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { syncTargets } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { runSyncToTarget } from '@/lib/sync/backup-sync';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const { id } = await context.params;
    const targetId = parseInt(id, 10);
    if (!Number.isFinite(targetId)) {
      return NextResponse.json({ error: 'Invalid sync target ID' }, { status: 400 });
    }

    const [target] = await db
      .select()
      .from(syncTargets)
      .where(and(eq(syncTargets.id, targetId), eq(syncTargets.userId, user.id)));
    if (!target) {
      return NextResponse.json({ error: 'Sync target not found' }, { status: 404 });
    }

    const body = (await req.json().catch(() => ({}))) as { passphrase?: string };
    const nowIso = new Date().toISOString();

    try {
      const result = await runSyncToTarget(target, body.passphrase);
      await db
        .update(syncTargets)
        .set({ lastSyncedAt: nowIso, lastStatus: 'ok', lastError: '' })
        .where(and(eq(syncTargets.id, target.id), eq(syncTargets.userId, user.id)));

      return NextResponse.json({ ok: true, syncedAt: nowIso, ...result });
    } catch (syncErr) {
      const msg = syncErr instanceof Error ? syncErr.message : 'Sync failed';
      await db
        .update(syncTargets)
        .set({ lastSyncedAt: nowIso, lastStatus: 'error', lastError: msg })
        .where(and(eq(syncTargets.id, target.id), eq(syncTargets.userId, user.id)));
      return NextResponse.json({ error: msg }, { status: 502 });
    }
  } catch (err) {
    return handleApiError(err, 'POST /api/sync/[id]/run', 'Failed to execute sync');
  }
}
