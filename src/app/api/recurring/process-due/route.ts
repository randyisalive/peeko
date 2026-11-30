import { NextResponse } from 'next/server';
import { ensureDbReady } from '@/db';
import { processAutoPostRecurring } from '@/lib/finance/ledger';

export async function POST() {
  try {
    await ensureDbReady();
    const res = await processAutoPostRecurring();
    return NextResponse.json(res);
  } catch (err) {
    console.error('POST /api/recurring/process-due error:', err);
    return NextResponse.json({ error: 'Failed to process due recurring transactions' }, { status: 500 });
  }
}
