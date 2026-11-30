import { NextRequest, NextResponse } from 'next/server';
import { asc } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { netWorthSnapshots } from '@/db/schema';
import { syncCurrentNetWorthSnapshot } from '@/lib/finance/ledger';

export async function GET() {
  try {
    await ensureDbReady();
    await syncCurrentNetWorthSnapshot();
    const snapshots = await db
      .select()
      .from(netWorthSnapshots)
      .orderBy(asc(netWorthSnapshots.month));
    return NextResponse.json({ snapshots });
  } catch (err) {
    console.error('GET /api/snapshots error:', err);
    return NextResponse.json({ error: 'Failed to load snapshots' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureDbReady();
    const body = (await req.json().catch(() => ({}))) as { month?: string };
    await syncCurrentNetWorthSnapshot(body.month);
    const snapshots = await db
      .select()
      .from(netWorthSnapshots)
      .orderBy(asc(netWorthSnapshots.month));
    return NextResponse.json({ ok: true, snapshots }, { status: 201 });
  } catch (err) {
    console.error('POST /api/snapshots error:', err);
    return NextResponse.json({ error: 'Failed to record snapshot' }, { status: 500 });
  }
}
