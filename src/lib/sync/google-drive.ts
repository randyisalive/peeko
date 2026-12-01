import crypto from 'node:crypto';

export type GoogleDriveCredentials =
  | {
      mode: 'oauth';
      refreshToken: string;
      accountEmail?: string;
      backupPassphrase?: string;
    }
  | {
      mode: 'service_account';
      clientEmail: string;
      privateKey: string;
      backupPassphrase?: string;
    };

export interface GoogleOAuthPendingState {
  nonce: string;
  userId?: string;
  name: string;
  folderId: string;
  encryptBackup: boolean;
  schedule: 'manual' | 'daily' | 'weekly';
  backupPassphrase: string;
  exp: number;
}

export const GDRIVE_OAUTH_COOKIE = 'finsight_gdrive_oauth';

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const UPLOAD_ENDPOINT =
  'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink&supportsAllDrives=true';

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

/**
 * Extracts a Google Drive folder ID from either a raw folder ID or a full Drive folder URL.
 */
export function normalizeGoogleDriveFolderId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const candidateUrl = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.startsWith('drive.google.com/')
      ? `https://${trimmed}`
      : null;

  if (candidateUrl || trimmed.includes('drive.google.com')) {
    try {
      const parsed = new URL(candidateUrl ?? `https://${trimmed.replace(/^\/+/, '')}`);
      if (parsed.hostname.endsWith('drive.google.com')) {
        const folderMatch = parsed.pathname.match(/\/folders\/([a-zA-Z0-9_-]+)/);
        if (folderMatch?.[1]) {
          return folderMatch[1].slice(0, 300);
        }
        const idParam = parsed.searchParams.get('id')?.trim();
        if (idParam) {
          return idParam.slice(0, 300);
        }
      }
    } catch {
      // Fall back to trimmed value if URL parsing fails
    }
  }

  return trimmed.slice(0, 300);
}

/**
 * Resolves the Google Drive OAuth callback URI without letting a login-only
 * GOOGLE_REDIRECT_URI override the Drive sync callback path.
 */
export function resolveGoogleDriveRedirectUri(origin: string): string {
  const explicitDriveUri = process.env.GOOGLE_DRIVE_REDIRECT_URI?.trim();
  if (explicitDriveUri) {
    return explicitDriveUri;
  }

  const sharedUri = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (sharedUri && sharedUri.includes('/api/sync/google-drive/callback')) {
    return sharedUri;
  }

  return `${origin.replace(/\/+$/, '')}/api/sync/google-drive/callback`;
}

export function buildGoogleDriveAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  loginHint?: string;
}): string {
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', params.clientId);
  authUrl.searchParams.set('redirect_uri', params.redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', DRIVE_SCOPE);
  authUrl.searchParams.set('access_type', 'offline');
  authUrl.searchParams.set('prompt', 'consent select_account');
  authUrl.searchParams.set('include_granted_scopes', 'true');
  authUrl.searchParams.set('state', params.state);
  if (params.loginHint?.trim()) {
    authUrl.searchParams.set('login_hint', params.loginHint.trim());
  }
  return authUrl.toString();
}

/**
 * Parses either a normalized GoogleDriveCredentials JSON string or a raw
 * Google Cloud Service Account JSON key file into typed credentials.
 */
export function parseGoogleDriveSecret(
  raw: string,
  backupPassphrase?: string
): GoogleDriveCredentials {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Google Drive credentials must be valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid Google Drive credentials format.');
  }

  const obj = parsed as Record<string, unknown>;
  const cleanPassphrase =
    backupPassphrase && backupPassphrase.trim().length > 0
      ? backupPassphrase.trim()
      : typeof obj.backupPassphrase === 'string' && obj.backupPassphrase.trim().length > 0
        ? obj.backupPassphrase.trim()
        : undefined;

  if (obj.mode === 'oauth') {
    const refreshToken = typeof obj.refreshToken === 'string' ? obj.refreshToken.trim() : '';
    if (!refreshToken) {
      throw new Error('Google Drive OAuth credentials require a refreshToken.');
    }
    const accountEmail =
      typeof obj.accountEmail === 'string' && obj.accountEmail.trim()
        ? obj.accountEmail.trim()
        : undefined;
    return {
      mode: 'oauth',
      refreshToken,
      ...(accountEmail ? { accountEmail } : {}),
      ...(cleanPassphrase ? { backupPassphrase: cleanPassphrase } : {}),
    };
  }

  // Accept either normalized { mode: 'service_account', clientEmail, privateKey }
  // or raw Google Cloud JSON { type: 'service_account', client_email, private_key }
  const rawEmail =
    typeof obj.clientEmail === 'string'
      ? obj.clientEmail
      : typeof obj.client_email === 'string'
        ? obj.client_email
        : '';
  const rawKey =
    typeof obj.privateKey === 'string'
      ? obj.privateKey
      : typeof obj.private_key === 'string'
        ? obj.private_key
        : '';

  const clientEmail = rawEmail.trim();
  const privateKey = rawKey.replace(/\\n/g, '\n').trim();

  if (!clientEmail || !privateKey) {
    throw new Error(
      'Service Account JSON must include client_email and private_key.'
    );
  }

  return {
    mode: 'service_account',
    clientEmail,
    privateKey,
    ...(cleanPassphrase ? { backupPassphrase: cleanPassphrase } : {}),
  };
}

export function serializeGoogleDriveSecret(creds: GoogleDriveCredentials): string {
  return JSON.stringify(creds);
}

/**
 * Creates a signed RS256 JWT assertion for Google Service Account OAuth2 exchange.
 */
export function createServiceAccountJwt(
  clientEmail: string,
  privateKey: string,
  nowSec = Math.floor(Date.now() / 1000)
): string {
  const header = Buffer.from(
    JSON.stringify({ alg: 'RS256', typ: 'JWT' }),
    'utf8'
  ).toString('base64url');
  const claims = Buffer.from(
    JSON.stringify({
      iss: clientEmail,
      scope: DRIVE_SCOPE,
      aud: TOKEN_ENDPOINT,
      iat: nowSec,
      exp: nowSec + 3600,
    }),
    'utf8'
  ).toString('base64url');

  const signingInput = `${header}.${claims}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(privateKey).toString('base64url');

  return `${signingInput}.${signature}`;
}

export async function fetchGoogleDriveAccessToken(
  creds: GoogleDriveCredentials
): Promise<string> {
  const bodyParams = new URLSearchParams();

  if (creds.mode === 'oauth') {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      throw new Error(
        'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set to use Google Drive OAuth.'
      );
    }
    bodyParams.set('client_id', clientId);
    bodyParams.set('client_secret', clientSecret);
    bodyParams.set('refresh_token', creds.refreshToken);
    bodyParams.set('grant_type', 'refresh_token');
  } else {
    const assertion = createServiceAccountJwt(creds.clientEmail, creds.privateKey);
    bodyParams.set('grant_type', 'urn:ietf:params:oauth:grant-type:jwt-bearer');
    bodyParams.set('assertion', assertion);
  }

  const res = await fetch(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: bodyParams.toString(),
  });

  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !json.access_token) {
    throw new Error(
      json.error_description || json.error || `Google token exchange failed (${res.status})`
    );
  }

  return json.access_token;
}

/**
 * Builds an RFC-2387 multipart/related request body for Google Drive v3 upload.
 */
export function buildDriveMultipartBody(params: {
  fileName: string;
  mimeType: string;
  folderId?: string;
  content: string;
  boundary?: string;
}): { contentType: string; body: string } {
  const boundary = params.boundary || `finsight_${crypto.randomUUID().replace(/-/g, '')}`;
  const cleanFolder = params.folderId?.trim();
  const metadata: Record<string, unknown> = {
    name: params.fileName,
    mimeType: params.mimeType,
  };
  if (cleanFolder) {
    metadata.parents = [cleanFolder];
  }

  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${params.mimeType}`,
    '',
    params.content,
    `--${boundary}--`,
    '',
  ].join('\r\n');

  return {
    contentType: `multipart/related; boundary=${boundary}`,
    body,
  };
}

export async function uploadToGoogleDrive(params: {
  creds: GoogleDriveCredentials;
  folderId?: string;
  fileName: string;
  body: string;
}): Promise<{ fileId: string; webViewLink?: string }> {
  const accessToken = await fetchGoogleDriveAccessToken(params.creds);
  const multipart = buildDriveMultipartBody({
    fileName: params.fileName,
    mimeType: 'application/json',
    folderId: params.folderId,
    content: params.body,
  });

  const res = await fetch(UPLOAD_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': multipart.contentType,
    },
    body: multipart.body,
  });

  const json = (await res.json().catch(() => ({}))) as {
    id?: string;
    webViewLink?: string;
    error?: { message?: string };
  };

  if (!res.ok || !json.id) {
    throw new Error(
      json.error?.message || `Google Drive upload failed (${res.status})`
    );
  }

  return {
    fileId: json.id,
    webViewLink: json.webViewLink,
  };
}

export function signOAuthStateToken(
  state: GoogleOAuthPendingState,
  secret: string
): string {
  const payload = Buffer.from(JSON.stringify(state), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyOAuthStateToken(
  token: string | undefined,
  secret: string
): GoogleOAuthPendingState | null {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as GoogleOAuthPendingState;
    if (
      !parsed ||
      typeof parsed.nonce !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
