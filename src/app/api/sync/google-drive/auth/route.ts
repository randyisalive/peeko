import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { isDemoUser } from '@/lib/auth/demo';
import { getRequestOrigin } from '@/lib/auth/google';
import {
  handleApiError,
  isHttpsRequest,
  isUnauthorizedError,
  requireUser,
  type AuthUser,
} from '@/lib/auth/session';
import { getAuthSecret } from '@/lib/security/crypto';
import {
  buildGoogleDriveAuthUrl,
  GDRIVE_OAUTH_COOKIE,
  isGoogleOAuthConfigured,
  normalizeGoogleDriveFolderId,
  resolveGoogleDriveRedirectUri,
  signOAuthStateToken,
} from '@/lib/sync/google-drive';

const authPostSchema = z.object({
  name: z.string().max(100).optional().default('Google Drive'),
  folderId: z.string().max(300).optional().default(''),
  encryptBackup: z.boolean().optional().default(true),
  schedule: z.enum(['manual', 'daily', 'weekly']).optional().default('manual'),
  passphrase: z.string().max(300).optional().default(''),
});

interface DriveOAuthInput {
  name: string;
  folderId: string;
  encryptBackup: boolean;
  schedule: 'manual' | 'daily' | 'weekly';
  passphrase: string;
}

function buildSettingsErrorRedirect(origin: string, message: string): NextResponse {
  const url = new URL('/settings', origin);
  url.searchParams.set('gdrive_error', message);
  return NextResponse.redirect(url);
}

function prepareDriveOAuthSession(
  req: NextRequest,
  user: AuthUser,
  input: DriveOAuthInput
): { error: string } | { authUrl: string; stateToken: string } {
  if (isDemoUser(user)) {
    return {
      error:
        'Google Drive backup sync is disabled in Demo Mode. Sign in with Google to connect cloud backups.',
    };
  }
  const origin = getRequestOrigin(req);
  const name = (input.name || 'Google Drive').trim().slice(0, 100) || 'Google Drive';
  const folderId = normalizeGoogleDriveFolderId(input.folderId || '');
  const encryptBackup = Boolean(input.encryptBackup);
  const schedule: 'manual' | 'daily' | 'weekly' =
    input.schedule === 'daily' || input.schedule === 'weekly' ? input.schedule : 'manual';
  const backupPassphrase = (input.passphrase || '').trim().slice(0, 300);

  if (encryptBackup && backupPassphrase.length < 4) {
    return {
      error: 'Enter a backup password (min 4 chars) before connecting Google Drive.',
    };
  }

  const nonce = crypto.randomBytes(16).toString('hex');
  const stateToken = signOAuthStateToken(
    {
      nonce,
      userId: user.id,
      name,
      folderId,
      encryptBackup,
      schedule,
      backupPassphrase,
      exp: Math.floor(Date.now() / 1000) + 600,
    },
    getAuthSecret()
  );

  const redirectUri = resolveGoogleDriveRedirectUri(origin);
  const authUrl = buildGoogleDriveAuthUrl({
    clientId: process.env.GOOGLE_CLIENT_ID!.trim(),
    redirectUri,
    state: nonce,
    loginHint: user.email,
  });

  return { authUrl, stateToken };
}

function attachOAuthCookie(res: NextResponse, req: NextRequest, stateToken: string): void {
  res.cookies.set(GDRIVE_OAUTH_COOKIE, stateToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    path: '/api/sync/google-drive',
    maxAge: 600,
  });
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);

    if (!isGoogleOAuthConfigured()) {
      return NextResponse.json(
        {
          error:
            'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your environment first.',
        },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = authPostSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid Google Drive connection parameters.' },
        { status: 400 }
      );
    }

    const prepared = prepareDriveOAuthSession(req, user, parsed.data);
    if ('error' in prepared) {
      return NextResponse.json({ error: prepared.error }, { status: 400 });
    }

    const res = NextResponse.json({ ok: true, authUrl: prepared.authUrl });
    attachOAuthCookie(res, req, prepared.stateToken);
    return res;
  } catch (err) {
    return handleApiError(
      err,
      'POST /api/sync/google-drive/auth',
      'Failed to start Google Drive OAuth'
    );
  }
}

export async function GET(req: NextRequest) {
  const origin = getRequestOrigin(req);
  try {
    const user = await requireUser(req);

    if (!isGoogleOAuthConfigured()) {
      return buildSettingsErrorRedirect(
        origin,
        'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your environment first.'
      );
    }

    const sp = req.nextUrl.searchParams;
    const scheduleRaw = sp.get('schedule');
    const prepared = prepareDriveOAuthSession(req, user, {
      name: sp.get('name') || 'Google Drive',
      folderId: sp.get('folderId') || '',
      encryptBackup: sp.get('encryptBackup') !== '0',
      schedule:
        scheduleRaw === 'daily' || scheduleRaw === 'weekly' ? scheduleRaw : 'manual',
      passphrase: sp.get('passphrase') || '',
    });

    if ('error' in prepared) {
      return buildSettingsErrorRedirect(origin, prepared.error);
    }

    const res = NextResponse.redirect(prepared.authUrl);
    attachOAuthCookie(res, req, prepared.stateToken);
    return res;
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.redirect(new URL('/login?next=%2Fsettings', origin));
    }
    console.error('GET /api/sync/google-drive/auth error:', err);
    return buildSettingsErrorRedirect(
      origin,
      err instanceof Error ? err.message : 'Failed to start Google Drive OAuth.'
    );
  }
}
