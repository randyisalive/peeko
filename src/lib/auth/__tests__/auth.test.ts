import { describe, expect, it } from 'vitest';
import {
  buildGoogleLoginUrl,
  generatePkcePair,
  sanitizeNextPath,
  signLoginOAuthState,
  verifyLoginOAuthState,
} from '../google';
import { hashSessionToken } from '../session';

describe('Google OAuth & session security helpers', () => {
  it('generates valid S256 PKCE verifier/challenge pairs and authorize URL', () => {
    const { codeVerifier, codeChallenge } = generatePkcePair();
    expect(codeVerifier.length).toBeGreaterThanOrEqual(40);
    expect(codeChallenge).not.toBe(codeVerifier);
    expect(codeChallenge).toMatch(/^[A-Za-z0-9_-]+$/);

    const urlStr = buildGoogleLoginUrl({
      origin: 'https://budggetingyuk.my.id',
      state: 'state-123',
      codeChallenge,
      clientId: 'client-id-abc',
    });
    const url = new URL(urlStr);
    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://budggetingyuk.my.id/api/auth/google/callback'
    );
    expect(url.searchParams.get('scope')).toBe('openid email profile');
    expect(url.searchParams.get('code_challenge')).toBe(codeChallenge);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
  });

  it('signs, verifies, and rejects expired or tampered OAuth state tokens', () => {
    const secret = 'test-auth-secret-123456';
    const valid = signLoginOAuthState(
      {
        state: 'nonce-1',
        codeVerifier: 'verifier-1',
        nextPath: '/transactions',
        exp: Math.floor(Date.now() / 1000) + 300,
      },
      secret
    );
    const decoded = verifyLoginOAuthState(valid, secret);
    expect(decoded?.state).toBe('nonce-1');
    expect(decoded?.nextPath).toBe('/transactions');

    expect(verifyLoginOAuthState(valid, 'wrong-secret')).toBeNull();

    const expired = signLoginOAuthState(
      {
        state: 'nonce-2',
        codeVerifier: 'verifier-2',
        nextPath: '/',
        exp: Math.floor(Date.now() / 1000) - 10,
      },
      secret
    );
    expect(verifyLoginOAuthState(expired, secret)).toBeNull();
  });

  it('sanitizes redirect next paths against open redirects', () => {
    expect(sanitizeNextPath('/transactions?month=2026-12')).toBe('/transactions?month=2026-12');
    expect(sanitizeNextPath('https://evil.com')).toBe('/');
    expect(sanitizeNextPath('//evil.com')).toBe('/');
    expect(sanitizeNextPath('/\\evil.com')).toBe('/');
    expect(sanitizeNextPath('/login')).toBe('/');
    expect(sanitizeNextPath(null)).toBe('/');
  });

  it('hashes session tokens deterministically to 64-char SHA-256 hex', () => {
    const hash1 = hashSessionToken('sample-raw-token');
    const hash2 = hashSessionToken('sample-raw-token');
    const hash3 = hashSessionToken('different-token');
    expect(hash1).toHaveLength(64);
    expect(hash1).toBe(hash2);
    expect(hash1).not.toBe(hash3);
  });
});
