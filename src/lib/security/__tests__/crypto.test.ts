import { describe, expect, it } from 'vitest';
import {
  decryptBackupJson,
  decryptSecret,
  encryptBackupJson,
  encryptSecret,
  signHmacToken,
  verifyHmacToken,
} from '../crypto';

describe('security crypto helpers', () => {
  it('encrypts and decrypts secrets with AES-256-GCM and leaves unprefixed legacy text intact', () => {
    const raw = 'sk-test-api-key-12345';
    const encrypted = encryptSecret(raw);
    expect(encrypted.startsWith('enc:v1:')).toBe(true);
    expect(encrypted).not.toContain(raw);
    expect(decryptSecret(encrypted)).toBe(raw);
    expect(decryptSecret('legacy-plaintext')).toBe('legacy-plaintext');
    expect(encryptSecret('')).toBe('');
    expect(decryptSecret('')).toBe('');
  });

  it('signs and validates HMAC payload tokens', () => {
    const secret = 'super-secret-hex-key';
    const token = signHmacToken({ sub: 'user-1', exp: 9999999999 }, secret);
    const parsed = verifyHmacToken<{ sub: string; exp: number }>(token, secret);
    expect(parsed?.sub).toBe('user-1');
    expect(verifyHmacToken(token, 'wrong-secret')).toBeNull();
    expect(verifyHmacToken('invalid.token', secret)).toBeNull();
  });

  it('encrypts and decrypts backups with AES-256-GCM and rejects tampering/wrong passphrases', () => {
    const payload = JSON.stringify({ schemaVersion: 4, data: { accounts: [{ name: 'Checking' }] } });
    const envelope = encryptBackupJson(payload, 'my-strong-passphrase');
    expect(envelope.encrypted).toBe(true);

    const decrypted = decryptBackupJson(envelope, 'my-strong-passphrase');
    expect(decrypted).toBe(payload);

    expect(() => decryptBackupJson(envelope, 'wrong-passphrase')).toThrow();
    const tampered = { ...envelope, ciphertext: Buffer.from('corrupted').toString('base64') };
    expect(() => decryptBackupJson(tampered, 'my-strong-passphrase')).toThrow();
  });
});
