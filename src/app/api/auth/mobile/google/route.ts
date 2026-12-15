import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  buildMobileSessionResponse,
  getAllowedGoogleClientIds,
  upsertGoogleUserAndProvision,
  verifyGoogleIdToken,
} from '@/lib/auth/mobile';
import {
  createSession,
  handleApiError,
  InactiveAccountError,
  SESSION_TTL_SECONDS,
} from '@/lib/auth/session';

const mobileGoogleSchema = z.object({
  idToken: z.string().min(10),
});

export async function POST(req: NextRequest) {
  try {
    if (getAllowedGoogleClientIds().length === 0) {
      return NextResponse.json(
        { error: 'Google sign-in is not configured on this server.' },
        { status: 503 }
      );
    }

    const json = await req.json().catch(() => null);
    const parsed = mobileGoogleSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'A valid Google idToken is required.' },
        { status: 400 }
      );
    }

    let profile;
    try {
      profile = await verifyGoogleIdToken(parsed.data.idToken);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Invalid Google ID token.' },
        { status: 401 }
      );
    }

    const authUser = await upsertGoogleUserAndProvision(profile);
    const rawToken = await createSession(
      authUser.id,
      req.headers.get('user-agent') || 'peeko-mobile'
    );

    return buildMobileSessionResponse(authUser, rawToken, SESSION_TTL_SECONDS);
  } catch (err) {
    if (err instanceof InactiveAccountError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return handleApiError(err, 'POST /api/auth/mobile/google', 'Failed to sign in with Google');
  }
}
