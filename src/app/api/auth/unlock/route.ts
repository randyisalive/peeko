import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { settings } from '@/db/schema';
import { SESSION_COOKIE_NAME, signSessionToken, verifyPin } from '@/lib/security/crypto';

const unlockSchema = z.object({
  pin: z.string().min(1).max(64),
});

export async function POST(req: NextRequest) {
  try {
    await ensureDbReady();
    const json = await req.json();
    const parsed = unlockSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'PIN/passphrase required' }, { status: 400 });
    }

    const [row] = await db.select().from(settings).where(eq(settings.id, 1));
    if (!row.lockEnabled) {
      return NextResponse.json({ ok: true, unlocked: true });
    }

    if (!verifyPin(parsed.data.pin, row.lockHash)) {
      return NextResponse.json({ error: 'Incorrect PIN or passphrase.' }, { status: 401 });
    }

    const token = signSessionToken(row.lockSecret);
    const res = NextResponse.json({ ok: true, unlocked: true });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 86400,
    });
    return res;
  } catch (err) {
    console.error('POST /api/auth/unlock error:', err);
    return NextResponse.json({ error: 'Failed to unlock session' }, { status: 500 });
  }
}
