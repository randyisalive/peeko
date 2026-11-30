import { describe, expect, it } from 'vitest';
import {
  decryptBackupJson,
  encryptBackupJson,
  hashPin,
  signSessionToken,
  verifyPin,
  verifySessionToken,
} from '../crypto';

describe('security crypto helpers', () => {
  it('hashes and verifies PINs with timing-safe comparison', () => {
    const hashed = hashPin('2468');
    expect(verifyPin('2468', hashed)).toBe(true);
    expect(verifyPin('1234', hashed)).toBe(false);
    expect(verifyPin('2468', 'malformed')).toBe(false);
  });

  it('signs and validates HMAC session tokens', () => {
    const secret = 'super-secret-hex-key';
    const token = signSessionToken(secret, 60);
    expect(verifySessionToken(token, secret)).toBe(true);
    expect(verifySessionToken(token, 'wrong-secret')).toBe(false);
    expect(verifySessionToken('invalid.token', secret)).toBe(false);
  });

  it('encrypts and decrypts backups with AES-256-GCM and rejects tampering/wrong passphrases', () => {
    const payload = JSON.stringify({ schemaVersion: 2, data: { accounts: [{ name: 'Checking' }] } });
    const envelope = encryptBackupJson(payload, 'my-strong-passphrase');
    expect(envelope.encrypted).toBe(true);

    const decrypted = decryptBackupJson(envelope, 'my-strong-passphrase');
    expect(decrypted).toBe(payload);

    expect(() => decryptBackupJson(envelope, 'wrong-passphrase')).toThrow();
    const tampered = { ...envelope, ciphertext: Buffer.from('corrupted').toString('base64') };
    expect(() => decryptBackupJson(tampered, 'my-strong-passphrase')).toThrow();
  });
});
