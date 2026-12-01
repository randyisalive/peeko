import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDbReady } from '@/db';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { restoreTransactionsByIds } from '@/lib/finance/trash';

const restoreSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(200),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await ensureDbReady();
    const body = await req.json();
    const parsed = restoreSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid restore payload' }, { status: 400 });
    }

    const result = await restoreTransactionsByIds(user.id, parsed.data.ids);
    return NextResponse.json({
      ok: true,
      restoredCount: result.restoredIds.length,
      restoredIds: result.restoredIds,
    });
  } catch (err) {
    return handleApiError(
      err,
      'POST /api/transactions/trash/restore',
      'Failed to restore transactions'
    );
  }
}
