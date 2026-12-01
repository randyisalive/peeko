'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Contrast, ShieldCheck, Sun } from 'lucide-react';
import { useFinance } from '@/components/FinanceContext';
import { MotionButton } from '@/components/MotionPrimitives';
import { EyeLogo, HeroEye } from '@/components/ny/EyeLogo';
import { useGlobalBurst } from '@/components/ny/BurstProvider';
import { sanitizeNextPath } from '@/lib/auth/client-utils';

const ERROR_MESSAGES: Record<string, string> = {
  oauth_denied: 'Google sign-in was canceled. Click Continue with Google to try again.',
  oauth_failed: 'Google authentication failed or expired. Please try signing in again.',
  unverified_email: 'Your Google account must have a verified email address to sign in.',
  not_configured:
    'Google Login is not configured on this server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
  session_expired: 'Your session expired. Please sign in again.',
};

function LoginCard() {
  const searchParams = useSearchParams();
  const { resolvedTheme, toggleTheme } = useFinance();
  const burst = useGlobalBurst();
  const [signingIn, setSigningIn] = useState(false);

  const errorCode = searchParams.get('error');
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const loginHref =
    nextPath && nextPath !== '/'
      ? `/api/auth/google?next=${encodeURIComponent(nextPath)}`
      : '/api/auth/google';
  const errorMessage = errorCode ? ERROR_MESSAGES[errorCode] || ERROR_MESSAGES.oauth_failed : null;

  return (
    <div className="relative grid min-h-dvh w-full overflow-x-clip bg-ny-bg text-ny-text lg:grid-cols-2">
      {/* Theme Toggle */}
      <div className="absolute top-4 right-4 z-20 sm:top-6 sm:right-6">
        <MotionButton
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle light or dark mode"
          className="flex h-10 w-10 items-center justify-center rounded-full border-[1.5px] border-ny-field bg-ny-card text-ny-text shadow-xs transition-colors hover:border-ny-ink"
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="h-4 w-4 text-ny-mint" />
          ) : (
            <Contrast className="h-4 w-4" />
          )}
        </MotionButton>
      </div>

      {/* Left Guava Brand Hero */}
      <section className="relative flex flex-col justify-between bg-ny-guava px-6 py-8 text-ny-ink sm:px-10 sm:py-10 lg:px-12 lg:py-12">
        <div className="flex items-center gap-2.5">
          <EyeLogo size={36} variant="mark" />
          <span className="font-display text-xl font-semibold tracking-tight text-ny-ink">
            NabungYuk
          </span>
        </div>

        <div className="my-8 flex flex-col items-start gap-6 lg:my-0">
          <div className="rounded-full bg-ny-milk/90 px-3.5 py-1 text-xs font-bold tracking-wide text-ny-ink">
            Safe-to-spend clarity
          </div>
          <HeroEye size={210} variant="guava" follow className="max-w-full" />
          <div className="max-w-md space-y-3">
            <h2 className="font-display text-3xl leading-[1.12] font-semibold tracking-tight text-ny-ink sm:text-[42px]">
              Know what&apos;s left to spend.
            </h2>
            <p className="text-sm leading-relaxed font-medium text-ny-ink/85 sm:text-base">
              Bills covered, goals funded, loans tracked — see your true daily allowance before every swipe.
            </p>
          </div>
        </div>

        <div className="text-xs font-semibold text-ny-ink/75">
          Private ledger per account · Built for everyday money clarity
        </div>
      </section>

      {/* Right Sign-In Card Panel */}
      <section className="flex items-center justify-center bg-ny-bg px-4 py-10 sm:px-8 lg:px-12">
        <div className="ny-rise w-full max-w-md rounded-[26px] border border-ny-line bg-ny-card p-6 shadow-(--ny-shadow-card) sm:p-9">
          <div className="flex items-center gap-3">
            <EyeLogo size={42} variant="tile" />
            <span className="font-display text-lg font-semibold text-ny-text">NabungYuk</span>
          </div>

          <h1 className="mt-6 font-display text-2xl font-semibold tracking-tight text-ny-text sm:text-[28px]">
            Sign in to NabungYuk
          </h1>
          <p className="mt-2 text-sm text-ny-muted">
            Your personal workspace for tracking spending, bills, loans, savings goals, and net worth.
          </p>

          {errorMessage && (
            <div
              role="alert"
              className="mt-5 rounded-[16px] border border-ny-blush bg-ny-pink-soft px-4 py-3 text-xs font-semibold text-ny-pink-text"
            >
              {errorMessage}
            </div>
          )}

          <div className="mt-6">
            <a
              href={loginHref}
              onClick={(e) => {
                burst(e);
                setSigningIn(true);
              }}
              className="ny-press flex min-h-12 w-full items-center justify-center gap-3 rounded-full border-[1.5px] border-ny-field bg-ny-card px-5 py-3 text-sm font-bold text-ny-text transition-colors hover:border-ny-ink"
            >
              {signingIn ? (
                <>
                  <span className="ny-spinner text-ny-guava" aria-hidden="true" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </>
              )}
            </a>
          </div>

          <div className="mt-6 flex items-start gap-2.5 rounded-[16px] border border-ny-line bg-ny-bg/70 p-3.5 text-xs text-ny-muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ny-mint-text" />
            <span>
              Each Google account gets an isolated financial ledger. Only your basic profile (name and verified email) is used for sign-in.
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-ny-bg">
          <span className="ny-spinner h-7 w-7 text-ny-guava" aria-label="Loading" />
        </div>
      }
    >
      <LoginCard />
    </Suspense>
  );
}
