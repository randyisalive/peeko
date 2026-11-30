import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { settings } from '@/db/schema';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/security/crypto';

export async function GET(req: NextRequest) {
  try {
    await ensureDbReady();
    const [row] = await db.select().from(settings).where(eq(settings.id, 1));
    if (!row?.lockEnabled) {
      return NextResponse.json({ lockEnabled: false, unlocked: true });
    }
    const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    const unlocked = verifySessionToken(token, row.lockSecret);
    return NextResponse.json({ lockEnabled: true, unlocked });
  } catch (err) {
    console.error('GET /api/auth/status error:', err);
    return NextResponse.json({ lockEnabled: false, unlocked: true });
  }
}
