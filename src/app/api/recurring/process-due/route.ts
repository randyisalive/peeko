import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { processAutoPostRecurring } from '@/lib/finance/ledger';

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const res = await processAutoPostRecurring(user.id);
    return NextResponse.json(res);
  } catch (err) {
    return handleApiError(
      err,
      'POST /api/recurring/process-due',
      'Failed to process due recurring transactions'
    );
  }
}
