import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { runDueScheduledSyncs } from '@/lib/sync/scheduler';

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const summary = await runDueScheduledSyncs(user.id);
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    return handleApiError(err, 'POST /api/sync/check-due', 'Failed to check scheduled backups');
  }
}
