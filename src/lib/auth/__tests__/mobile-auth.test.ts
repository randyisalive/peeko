import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import {
  generatePkcePair,
  signLoginOAuthState,
  verifyLoginOAuthState,
} from '../google';
import {
  consumeMobileAuthCode,
  issueMobileAuthCode,
  validateMobileRedirectUri,
} from '../mobile';
import { extractBearerToken } from '../session';

describe('mobile Bearer auth, redirect URI allowlist, and PKCE exchange codes', () => {
  it('extracts valid Bearer tokens case-insensitively and rejects malformed/other schemes', () => {
    const validReq = new NextRequest('http://localhost:3000/api/auth/me', {
      headers: { Authorization: 'Bearer abc123._~+/=-' },
    });
    expect(extractBearerToken(validReq)).toBe('abc123._~+/=-');

    const lowerReq = new NextRequest('http://localhost:3000/api/auth/me', {
      headers: { authorization: 'bearer   token-xyz_987 ' },
    });
    expect(extractBearerToken(lowerReq)).toBe('token-xyz_987');

    const basicReq = new NextRequest('http://localhost:3000/api/auth/me', {
      headers: { Authorization: 'Basic dXNlcjpwYXNz' },
    });
    expect(extractBearerToken(basicReq)).toBeUndefined();

    const emptyReq = new NextRequest('http://localhost:3000/api/auth/me', {
      headers: { Authorization: 'Bearer   ' },
    });
    expect(extractBearerToken(emptyReq)).toBeUndefined();

    const spacedTokenReq = new NextRequest('http://localhost:3000/api/auth/me', {
      headers: { Authorization: 'Bearer tok1 tok2' },
    });
    expect(extractBearerToken(spacedTokenReq)).toBeUndefined();
  });

  it('validates mobile redirect URIs against allowed schemes and blocks unsafe URIs', () => {
    expect(
      validateMobileRedirectUri('peeko://auth/callback', { nodeEnv: 'production' })
    ).toBe('peeko://auth/callback');

    expect(
      validateMobileRedirectUri('exp://192.168.1.5:8081/--/auth', { nodeEnv: 'development' })
    ).toBe('exp://192.168.1.5:8081/--/auth');

    expect(
      validateMobileRedirectUri('exp://192.168.1.5:8081/--/auth', { nodeEnv: 'production' })
    ).toBeNull();

    expect(
      validateMobileRedirectUri('mypeeko://callback', {
        nodeEnv: 'production',
        extraSchemes: 'mypeeko, custom-app',
      })
    ).toBe('mypeeko://callback');

    // Explicitly blocked schemes even if someone passes them in extraSchemes
    expect(
      validateMobileRedirectUri('https://evil.com/cb', {
        nodeEnv: 'development',
        extraSchemes: 'https,http,javascript,data',
      })
    ).toBeNull();
    expect(validateMobileRedirectUri('http://localhost:3000/cb', { nodeEnv: 'development' })).toBeNull();
    expect(validateMobileRedirectUri('javascript:alert(1)', { nodeEnv: 'development' })).toBeNull();
    expect(validateMobileRedirectUri('data:text/html,hi', { nodeEnv: 'development' })).toBeNull();

    // Fragments and unknown schemes rejected
    expect(validateMobileRedirectUri('peeko://auth/callback#frag')).toBeNull();
    expect(validateMobileRedirectUri('peeko://auth/callback#')).toBeNull();
    expect(validateMobileRedirectUri('unknownapp://auth/callback')).toBeNull();
  });

  it('issues single-use PKCE-bound exchange codes and rejects wrong verifiers, replays, and expired codes', () => {
    const secret = 'mobile-test-secret-123456';
    const { codeVerifier, codeChallenge } = generatePkcePair();
    const otherPair = generatePkcePair();

    const code = issueMobileAuthCode(
      { userId: 'user-123', codeChallenge, ttlSeconds: 120 },
      secret
    );

    // Wrong verifier fails without consuming the code
    expect(
      consumeMobileAuthCode({ code, codeVerifier: otherPair.codeVerifier }, secret)
    ).toBeNull();

    // Wrong secret fails
    expect(
      consumeMobileAuthCode({ code, codeVerifier }, 'wrong-secret')
    ).toBeNull();

    // Correct verifier succeeds once
    expect(consumeMobileAuthCode({ code, codeVerifier }, secret)).toEqual({
      userId: 'user-123',
    });

    // Replay fails
    expect(consumeMobileAuthCode({ code, codeVerifier }, secret)).toBeNull();

    // Expired code fails
    const expiredCode = issueMobileAuthCode(
      { userId: 'user-123', codeChallenge, ttlSeconds: -5 },
      secret
    );
    expect(consumeMobileAuthCode({ code: expiredCode, codeVerifier }, secret)).toBeNull();
  });

  it('preserves valid mobile OAuth state and rejects tampered or disallowed mobile redirect URIs', () => {
    const secret = 'oauth-mobile-secret-123456';
    const { codeChallenge } = generatePkcePair();

    const validState = signLoginOAuthState(
      {
        state: 'state-abc',
        codeVerifier: 'web-verifier',
        nextPath: '/',
        exp: Math.floor(Date.now() / 1000) + 300,
        mobile: {
          redirectUri: 'peeko://auth/callback',
          codeChallenge,
        },
      },
      secret
    );

    const decoded = verifyLoginOAuthState(validState, secret);
    expect(decoded?.mobile).toEqual({
      redirectUri: 'peeko://auth/callback',
      codeChallenge,
    });

    const badRedirectState = signLoginOAuthState(
      {
        state: 'state-abc',
        codeVerifier: 'web-verifier',
        nextPath: '/',
        exp: Math.floor(Date.now() / 1000) + 300,
        mobile: {
          redirectUri: 'https://evil.example/steal',
          codeChallenge,
        },
      },
      secret
    );
    expect(verifyLoginOAuthState(badRedirectState, secret)).toBeNull();

    const badChallengeState = signLoginOAuthState(
      {
        state: 'state-abc',
        codeVerifier: 'web-verifier',
        nextPath: '/',
        exp: Math.floor(Date.now() / 1000) + 300,
        mobile: {
          redirectUri: 'peeko://auth/callback',
          codeChallenge: 'too-short',
        },
      },
      secret
    );
    expect(verifyLoginOAuthState(badChallengeState, secret)).toBeNull();
  });
});
