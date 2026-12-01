import { NextRequest, NextResponse } from 'next/server';
import { db, ensureDbReady } from '@/db';
import { syncTargets } from '@/db/schema';
import { getRequestOrigin } from '@/lib/auth/google';
import { isUnauthorizedError, requireUser } from '@/lib/auth/session';
import { encryptSecret, getAuthSecret } from '@/lib/security/crypto';
import {
  GDRIVE_OAUTH_COOKIE,
  isGoogleOAuthConfigured,
  resolveGoogleDriveRedirectUri,
  serializeGoogleDriveSecret,
  verifyOAuthStateToken,
} from '@/lib/sync/google-drive';

function clearOAuthCookie(res: NextResponse): void {
  res.cookies.delete(GDRIVE_OAUTH_COOKIE);
  res.cookies.set(GDRIVE_OAUTH_COOKIE, '', {
    path: '/api/sync/google-drive',
    maxAge: 0,
  });
}

function redirectWithError(origin: string, message: string): NextResponse {
  const url = new URL('/settings', origin);
  url.searchParams.set('gdrive_error', message);
  const res = NextResponse.redirect(url);
  clearOAuthCookie(res);
  return res;
}

export async function GET(req: NextRequest) {
  const origin = getRequestOrigin(req);

  try {
    const user = await requireUser(req);
    await ensureDbReady();

    if (!isGoogleOAuthConfigured()) {
      return redirectWithError(origin, 'Google Drive OAuth environment variables are missing.');
    }

    const sp = req.nextUrl.searchParams;
    const oauthError = sp.get('error');
    if (oauthError) {
      return redirectWithError(origin, `Google sign-in canceled or denied (${oauthError}).`);
    }

    const code = sp.get('code');
    const stateNonce = sp.get('state');
    const cookieToken = req.cookies.get(GDRIVE_OAUTH_COOKIE)?.value;
    const pending = verifyOAuthStateToken(cookieToken, getAuthSecret());

    if (
      !code ||
      !stateNonce ||
      !pending ||
      pending.nonce !== stateNonce ||
      pending.userId !== user.id
    ) {
      return redirectWithError(
        origin,
        'Invalid or expired Google Drive OAuth session. Please try again.'
      );
    }

    const redirectUri = resolveGoogleDriveRedirectUri(origin);

    const tokenBody = new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
      client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenBody.toString(),
    });

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      refresh_token?: string;
      error_description?: string;
      error?: string;
    };

    if (!tokenRes.ok) {
      return redirectWithError(
        origin,
        tokenJson.error_description || tokenJson.error || 'Failed to exchange Google OAuth code.'
      );
    }

    if (!tokenJson.refresh_token) {
      return redirectWithError(
        origin,
        'Google did not return a refresh token. Remove NabungYuk access in your Google Account permissions and reconnect.'
      );
    }

    const serializedSecret = serializeGoogleDriveSecret({
      mode: 'oauth',
      refreshToken: tokenJson.refresh_token,
      accountEmail: user.email,
      ...(pending.backupPassphrase ? { backupPassphrase: pending.backupPassphrase } : {}),
    });

    await db.insert(syncTargets).values({
      userId: user.id,
      name: pending.name,
      targetType: 'google_drive',
      endpointUrl: 'https://www.googleapis.com/drive/v3',
      bucketOrPath: pending.folderId,
      username: user.email,
      secret: encryptSecret(serializedSecret),
      encryptBackup: pending.encryptBackup,
      schedule: pending.schedule,
      lastSyncedAt: null,
      lastStatus: 'never',
      lastError: '',
      createdAt: new Date().toISOString(),
    });

    const successUrl = new URL('/settings', origin);
    successUrl.searchParams.set('gdrive', 'connected');
    const res = NextResponse.redirect(successUrl);
    clearOAuthCookie(res);
    return res;
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.redirect(new URL('/login?error=session_expired&next=%2Fsettings', origin));
    }
    console.error('GET /api/sync/google-drive/callback error:', err);
    return redirectWithError(
      origin,
      err instanceof Error ? err.message : 'Failed to connect Google Drive. Please try again.'
    );
  }
}
