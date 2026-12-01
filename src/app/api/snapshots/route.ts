import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { netWorthSnapshots } from '@/db/schema';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { syncCurrentNetWorthSnapshot } from '@/lib/finance/ledger';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    await syncCurrentNetWorthSnapshot(user.id);
    const snapshots = await db
      .select()
      .from(netWorthSnapshots)
      .where(eq(netWorthSnapshots.userId, user.id))
      .orderBy(asc(netWorthSnapshots.month));
    return NextResponse.json({ snapshots });
  } catch (err) {
    return handleApiError(err, 'GET /api/snapshots', 'Failed to load snapshots');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const body = (await req.json().catch(() => ({}))) as { month?: string };
    await syncCurrentNetWorthSnapshot(user.id, body.month);
    const snapshots = await db
      .select()
      .from(netWorthSnapshots)
      .where(eq(netWorthSnapshots.userId, user.id))
      .orderBy(asc(netWorthSnapshots.month));
    return NextResponse.json({ ok: true, snapshots }, { status: 201 });
  } catch (err) {
    return handleApiError(err, 'POST /api/snapshots', 'Failed to record snapshot');
  }
}
