import { NextRequest, NextResponse } from 'next/server';
import { getRequestOrigin } from '@/lib/auth/google';
import { handleApiError, requireUser } from '@/lib/auth/session';
import { isGoogleOAuthConfigured, resolveGoogleDriveRedirectUri } from '@/lib/sync/google-drive';

export async function GET(req: NextRequest) {
  try {
    await requireUser(req);
    const redirectUri = resolveGoogleDriveRedirectUri(getRequestOrigin(req));

    return NextResponse.json({
      oauthConfigured: isGoogleOAuthConfigured(),
      redirectUri,
    });
  } catch (err) {
    return handleApiError(
      err,
      'GET /api/sync/google-drive/status',
      'Failed to check Google Drive OAuth status'
    );
  }
}
