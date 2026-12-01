import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  buildDriveMultipartBody,
  createServiceAccountJwt,
  parseGoogleDriveSecret,
  serializeGoogleDriveSecret,
  signOAuthStateToken,
  verifyOAuthStateToken,
} from '../google-drive';

describe('Google Drive sync utilities', () => {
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
});
