import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'finsight_session';

const SECRET_PREFIX = 'enc:v1:';
const FALLBACK_DEV_KEY = 'finsight-local-dev-encryption-key-change-in-prod';

export interface EncryptedBackupEnvelope {
  encrypted: true;
  algorithm: 'aes-256-gcm';
  kdf: 'scrypt';
  salt: string; // hex
  iv: string; // hex
  authTag: string; // hex
  ciphertext: string; // base64
  exportedAt: string;
}

function getMasterSecretKey(): Buffer {
  const raw =
    process.env.APP_ENCRYPTION_KEY?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    FALLBACK_DEV_KEY;
  return crypto.scryptSync(raw, 'finsight-secret-v1', 32);
}

export function getAuthSecret(): string {
  return (
    process.env.AUTH_SECRET?.trim() ||
    process.env.APP_ENCRYPTION_KEY?.trim() ||
    process.env.GOOGLE_CLIENT_SECRET?.trim() ||
    FALLBACK_DEV_KEY
  );
}

/**
 * Encrypts sensitive strings stored in PostgreSQL using AES-256-GCM.
 */
export function encryptSecret(plaintext: string): string {
  if (!plaintext) return '';
  if (plaintext.startsWith(SECRET_PREFIX)) return plaintext;

  const key = getMasterSecretKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${SECRET_PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts AES-256-GCM encrypted secrets; returns legacy plaintext values unchanged if unprefixed.
 */
export function decryptSecret(stored: string): string {
  if (!stored) return '';
  if (!stored.startsWith(SECRET_PREFIX)) return stored;

  const body = stored.slice(SECRET_PREFIX.length);
  const parts = body.split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted secret.');
  }
  const [ivHex, tagHex, cipherB64] = parts;
  const key = getMasterSecretKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherB64, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function signHmacToken<T extends object>(payload: T, secret = getAuthSecret()): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyHmacToken<T extends object>(
  token: string | undefined,
  secret = getAuthSecret()
): T | null {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function encryptBackupJson(plaintextJson: string, passphrase: string): EncryptedBackupEnvelope {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Passphrase must be at least 4 characters long.');
  }
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(passphrase, salt, 32);

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintextJson, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    encrypted: true,
    algorithm: 'aes-256-gcm',
    kdf: 'scrypt',
    salt: salt.toString('hex'),
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex'),
    ciphertext: encrypted.toString('base64'),
    exportedAt: new Date().toISOString(),
  };
}

export function decryptBackupJson(envelope: EncryptedBackupEnvelope, passphrase: string): string {
  if (!envelope?.encrypted || envelope.algorithm !== 'aes-256-gcm') {
    throw new Error('Unsupported encrypted backup format.');
  }
  if (!passphrase) {
    throw new Error('Passphrase is required to decrypt this backup.');
  }

  const salt = Buffer.from(envelope.salt, 'hex');
  const iv = Buffer.from(envelope.iv, 'hex');
  const authTag = Buffer.from(envelope.authTag, 'hex');
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
  const key = crypto.scryptSync(passphrase, salt, 32);

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}
