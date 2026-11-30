import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { settings } from '@/db/schema';
import { hashPin, SESSION_COOKIE_NAME, signSessionToken, verifyPin } from '@/lib/security/crypto';

const setupSchema = z.object({
  enable: z.boolean(),
  pin: z.string().min(4).max(64).optional(),
  currentPin: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    await ensureDbReady();
    const json = await req.json();
    const parsed = setupSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'PIN/passphrase must be at least 4 characters.' },
        { status: 400 }
      );
    }

    const [row] = await db.select().from(settings).where(eq(settings.id, 1));
    if (row.lockEnabled) {
      if (!parsed.data.currentPin || !verifyPin(parsed.data.currentPin, row.lockHash)) {
        return NextResponse.json(
          { error: 'Current PIN/passphrase is incorrect.' },
          { status: 403 }
        );
      }
    }

    const nowIso = new Date().toISOString();
    if (parsed.data.enable) {
      if (!parsed.data.pin) {
        return NextResponse.json({ error: 'New PIN/passphrase is required.' }, { status: 400 });
      }
      const nextHash = hashPin(parsed.data.pin);
      await db
        .update(settings)
        .set({ lockEnabled: true, lockHash: nextHash, updatedAt: nowIso })
        .where(eq(settings.id, 1));

      const token = signSessionToken(row.lockSecret);
      const res = NextResponse.json({ ok: true, lockEnabled: true, unlocked: true });
      res.cookies.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 7 * 86400,
      });
      return res;
    } else {
      await db
        .update(settings)
        .set({ lockEnabled: false, lockHash: '', updatedAt: nowIso })
        .where(eq(settings.id, 1));
      const res = NextResponse.json({ ok: true, lockEnabled: false, unlocked: true });
      res.cookies.delete(SESSION_COOKIE_NAME);
      return res;
    }
  } catch (err) {
    console.error('POST /api/auth/setup error:', err);
    return NextResponse.json({ error: 'Failed to update lock settings' }, { status: 500 });
  }
}
