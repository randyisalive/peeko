import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady } from '@/db';
import { users } from '@/db/schema';
import { buildMobileSessionResponse, consumeMobileAuthCode } from '@/lib/auth/mobile';
import {
  createSession,
  handleApiError,
  SESSION_TTL_SECONDS,
} from '@/lib/auth/session';

const exchangeSchema = z.object({
  code: z.string().min(1),
  codeVerifier: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json().catch(() => null);
    const parsed = exchangeSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Authorization code and PKCE codeVerifier are required.' },
        { status: 400 }
      );
    }

    const consumed = consumeMobileAuthCode({
      code: parsed.data.code,
      codeVerifier: parsed.data.codeVerifier,
    });
    if (!consumed) {
      return NextResponse.json(
        { error: 'Invalid or expired authorization code.' },
        { status: 401 }
      );
    }

    await ensureDbReady();
    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        avatarUrl: users.avatarUrl,
        isActive: users.isActive,
      })
      .from(users)
      .where(eq(users.id, consumed.userId));

    if (!user) {
      return NextResponse.json({ error: 'Account not found.' }, { status: 401 });
    }
    if (!user.isActive) {
      return NextResponse.json({ error: 'This account is inactive.' }, { status: 403 });
    }

    const rawToken = await createSession(
      user.id,
      req.headers.get('user-agent') || 'peeko-mobile'
    );

    return buildMobileSessionResponse(
      {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
      },
      rawToken,
      SESSION_TTL_SECONDS
    );
  } catch (err) {
    return handleApiError(err, 'POST /api/auth/mobile/exchange', 'Failed to exchange mobile auth code');
  }
}
