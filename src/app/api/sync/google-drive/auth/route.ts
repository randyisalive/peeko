import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestOrigin } from '@/lib/auth/google';
import { handleApiError, isHttpsRequest, requireUser } from '@/lib/auth/session';
import { getAuthSecret } from '@/lib/security/crypto';
import {
  GDRIVE_OAUTH_COOKIE,
  isGoogleOAuthConfigured,
  signOAuthStateToken,
} from '@/lib/sync/google-drive';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const origin = getRequestOrigin(req);

    if (!isGoogleOAuthConfigured()) {
      return NextResponse.redirect(
        new URL(
          '/settings?gdrive_error=Set+GOOGLE_CLIENT_ID+and+GOOGLE_CLIENT_SECRET+in+your+environment+first.',
          origin
        )
      );
    }

    const sp = req.nextUrl.searchParams;
    const name = (sp.get('name') || 'Google Drive').trim().slice(0, 100) || 'Google Drive';
    const folderId = (sp.get('folderId') || '').trim().slice(0, 300);
    const encryptBackup = sp.get('encryptBackup') !== '0';
    const scheduleRaw = sp.get('schedule');
    const schedule: 'manual' | 'daily' | 'weekly' =
      scheduleRaw === 'daily' || scheduleRaw === 'weekly' ? scheduleRaw : 'manual';
    const backupPassphrase = (sp.get('passphrase') || '').trim().slice(0, 300);

    if (encryptBackup && backupPassphrase.length < 4) {
      return NextResponse.redirect(
        new URL(
          '/settings?gdrive_error=Enter+a+backup+password+(min+4+chars)+before+connecting+Google+Drive.',
          origin
        )
      );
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

    const redirectUri =
      process.env.GOOGLE_REDIRECT_URI?.trim() || `${origin}/api/sync/google-drive/callback`;

    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', process.env.GOOGLE_CLIENT_ID!.trim());
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'https://www.googleapis.com/auth/drive.file');
    authUrl.searchParams.set('access_type', 'offline');
    authUrl.searchParams.set('prompt', 'consent');
    authUrl.searchParams.set('state', nonce);

    const res = NextResponse.redirect(authUrl.toString());
    res.cookies.set(GDRIVE_OAUTH_COOKIE, stateToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttpsRequest(req),
      path: '/api/sync/google-drive',
      maxAge: 600,
    });
    return res;
  } catch (err) {
    return handleApiError(
      err,
      'GET /api/sync/google-drive/auth',
      'Failed to start Google Drive OAuth'
    );
  }
}
