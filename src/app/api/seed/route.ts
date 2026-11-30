import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { loadSampleData, resetAllData } from '@/db/seed';

const seedSchema = z.object({
  action: z.enum(['load_sample', 'reset']),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = seedSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

    if (parsed.data.action === 'load_sample') {
      await loadSampleData();
      return NextResponse.json({ ok: true, action: 'load_sample' });
    } else {
      await resetAllData();
      return NextResponse.json({ ok: true, action: 'reset' });
    }
  } catch (err) {
    console.error('POST /api/seed error:', err);
    return NextResponse.json({ error: 'Failed to seed/reset data' }, { status: 500 });
  }
}
