import { NextResponse } from 'next/server';
import { runDueScheduledSyncs } from '@/lib/sync/scheduler';

export async function POST() {
  try {
    const summary = await runDueScheduledSyncs();
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    console.error('POST /api/sync/check-due error:', err);
    return NextResponse.json({ error: 'Failed to check scheduled backups' }, { status: 500 });
  }
}
