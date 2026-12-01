import crypto from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildDriveMultipartBody,
  buildGoogleDriveAuthUrl,
  createServiceAccountJwt,
  normalizeGoogleDriveFolderId,
  parseGoogleDriveSecret,
  resolveGoogleDriveRedirectUri,
  serializeGoogleDriveSecret,
  signOAuthStateToken,
  verifyOAuthStateToken,
} from '../google-drive';

describe('Google Drive sync utilities', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('parses OAuth and raw Service Account JSON credentials cleanly', () => {
    const oauth = parseGoogleDriveSecret(
      JSON.stringify({ mode: 'oauth', refreshToken: '1//abc-refresh', accountEmail: 'user@gmail.com' }),
      'my-secret-pass'
    );
    expect(oauth).toEqual({
      mode: 'oauth',
      refreshToken: '1//abc-refresh',
      accountEmail: 'user@gmail.com',
      backupPassphrase: 'my-secret-pass',
    });

    const rawSa = JSON.stringify({
      type: 'service_account',
      client_email: 'finsight-bot@proj.iam.gserviceaccount.com',
      private_key: '-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n',
    });
    const sa = parseGoogleDriveSecret(rawSa, 'pass1234');
    expect(sa.mode).toBe('service_account');
    if (sa.mode === 'service_account') {
      expect(sa.clientEmail).toBe('finsight-bot@proj.iam.gserviceaccount.com');
      expect(sa.privateKey).toContain('\nABC\n');
      expect(sa.backupPassphrase).toBe('pass1234');
    }

    const roundTrip = parseGoogleDriveSecret(serializeGoogleDriveSecret(sa));
    expect(roundTrip).toEqual(sa);

    expect(() => parseGoogleDriveSecret('not json')).toThrow();
    expect(() => parseGoogleDriveSecret(JSON.stringify({ mode: 'oauth' }))).toThrow();
    expect(() => parseGoogleDriveSecret(JSON.stringify({ client_email: 'a@b.com' }))).toThrow();
  });

  it('creates a verifiable RS256 Service Account JWT assertion', () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    const nowSec = 1_796_000_000;
    const jwt = createServiceAccountJwt(
      'backup@proj.iam.gserviceaccount.com',
      privateKey,
      nowSec
    );
    const parts = jwt.split('.');
    expect(parts).toHaveLength(3);

    const [headerB64, claimsB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg: string;
      typ: string;
    };
    const claims = JSON.parse(Buffer.from(claimsB64, 'base64url').toString('utf8')) as {
      iss: string;
      scope: string;
      aud: string;
      iat: number;
      exp: number;
    };

    expect(header).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(claims.iss).toBe('backup@proj.iam.gserviceaccount.com');
    expect(claims.scope).toBe('https://www.googleapis.com/auth/drive.file');
    expect(claims.iat).toBe(nowSec);
    expect(claims.exp).toBe(nowSec + 3600);

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${claimsB64}`);
    verifier.end();
    expect(verifier.verify(publicKey, Buffer.from(sigB64, 'base64url'))).toBe(true);
  });

  it('builds RFC-2387 multipart/related payload with optional parent folderId', () => {
    const withFolder = buildDriveMultipartBody({
      fileName: 'finsight-backup.enc.json',
      mimeType: 'application/json',
      folderId: 'folder_123',
      content: '{"encrypted":true}',
      boundary: 'test_boundary',
    });

    expect(withFolder.contentType).toBe('multipart/related; boundary=test_boundary');
    expect(withFolder.body).toContain('--test_boundary\r\n');
    expect(withFolder.body).toContain('"name":"finsight-backup.enc.json"');
    expect(withFolder.body).toContain('"parents":["folder_123"]');
    expect(withFolder.body).toContain('{"encrypted":true}');
    expect(withFolder.body).toContain('--test_boundary--');

    const rootUpload = buildDriveMultipartBody({
      fileName: 'finsight-backup.json',
      mimeType: 'application/json',
      content: '{"ok":1}',
      boundary: 'b2',
    });
    expect(rootUpload.body).not.toContain('"parents"');
  });

  it('signs and verifies OAuth state tokens with timing-safe HMAC', () => {
    const secret = 'test-hmac-secret-123';
    const state = {
      nonce: 'abc123',
      name: 'Google Drive',
      folderId: 'folder-id',
      encryptBackup: true,
      schedule: 'daily' as const,
      backupPassphrase: 'pass',
      exp: Math.floor(Date.now() / 1000) + 300,
    };
    const token = signOAuthStateToken(state, secret);
    expect(verifyOAuthStateToken(token, secret)).toEqual(state);
    expect(verifyOAuthStateToken(token, 'wrong-secret')).toBeNull();
    expect(verifyOAuthStateToken(`${token}tamper`, secret)).toBeNull();
  });

  it('normalizes raw Google Drive folder IDs and full folder URLs', () => {
    expect(normalizeGoogleDriveFolderId('  1AbCdefGhIjKlMnOpQrStUvWxYz  ')).toBe(
      '1AbCdefGhIjKlMnOpQrStUvWxYz'
    );
    expect(
      normalizeGoogleDriveFolderId(
        'https://drive.google.com/drive/folders/1AbC_def-123?usp=sharing'
      )
    ).toBe('1AbC_def-123');
    expect(
      normalizeGoogleDriveFolderId(
        'https://drive.google.com/drive/u/0/folders/1AbC_def-456?usp=drive_link'
      )
    ).toBe('1AbC_def-456');
    expect(
      normalizeGoogleDriveFolderId('https://drive.google.com/open?id=1AbC_def-789')
    ).toBe('1AbC_def-789');
  });

  it('resolves Google Drive redirect URI safely without login callback interference', () => {
    vi.stubEnv('GOOGLE_DRIVE_REDIRECT_URI', '');
    vi.stubEnv('GOOGLE_REDIRECT_URI', '');
    expect(resolveGoogleDriveRedirectUri('https://fin.example.com')).toBe(
      'https://fin.example.com/api/sync/google-drive/callback'
    );

    vi.stubEnv('GOOGLE_REDIRECT_URI', 'https://fin.example.com/api/auth/google/callback');
    expect(resolveGoogleDriveRedirectUri('https://fin.example.com')).toBe(
      'https://fin.example.com/api/sync/google-drive/callback'
    );

    vi.stubEnv(
      'GOOGLE_REDIRECT_URI',
      'https://fin.example.com/api/sync/google-drive/callback'
    );
    expect(resolveGoogleDriveRedirectUri('http://localhost:3000')).toBe(
      'https://fin.example.com/api/sync/google-drive/callback'
    );

    vi.stubEnv(
      'GOOGLE_DRIVE_REDIRECT_URI',
      'https://drive-cb.example.com/api/sync/google-drive/callback'
    );
    expect(resolveGoogleDriveRedirectUri('https://fin.example.com')).toBe(
      'https://drive-cb.example.com/api/sync/google-drive/callback'
    );
  });

  it('builds Google Drive OAuth authorization URL with offline consent and drive.file scope', () => {
    const authUrl = new URL(
      buildGoogleDriveAuthUrl({
        clientId: 'client-123.apps.googleusercontent.com',
        redirectUri: 'https://fin.example.com/api/sync/google-drive/callback',
        state: 'nonce-abc',
        loginHint: 'user@example.com',
      })
    );
    expect(authUrl.origin).toBe('https://accounts.google.com');
    expect(authUrl.pathname).toBe('/o/oauth2/v2/auth');
    expect(authUrl.searchParams.get('client_id')).toBe('client-123.apps.googleusercontent.com');
    expect(authUrl.searchParams.get('redirect_uri')).toBe(
      'https://fin.example.com/api/sync/google-drive/callback'
    );
    expect(authUrl.searchParams.get('response_type')).toBe('code');
    expect(authUrl.searchParams.get('scope')).toBe('https://www.googleapis.com/auth/drive.file');
    expect(authUrl.searchParams.get('access_type')).toBe('offline');
    expect(authUrl.searchParams.get('prompt')).toBe('consent select_account');
    expect(authUrl.searchParams.get('include_granted_scopes')).toBe('true');
    expect(authUrl.searchParams.get('state')).toBe('nonce-abc');
    expect(authUrl.searchParams.get('login_hint')).toBe('user@example.com');
  });
});
