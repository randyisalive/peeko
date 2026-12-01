import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { loadSampleData, resetAllData } from '@/db/seed';
import { handleApiError, requireUser } from '@/lib/auth/session';

const seedSchema = z.object({
  action: z.enum(['load_sample', 'reset']),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const json = await req.json();
    const parsed = seedSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

    if (parsed.data.action === 'load_sample') {
      await loadSampleData(user.id);
      return NextResponse.json({ ok: true, action: 'load_sample' });
    } else {
      await resetAllData(user.id);
      return NextResponse.json({ ok: true, action: 'reset' });
    }
  } catch (err) {
    return handleApiError(err, 'POST /api/seed', 'Failed to seed/reset data');
  }
}
