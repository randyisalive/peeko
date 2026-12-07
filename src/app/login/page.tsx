'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Contrast, Play, ShieldCheck, Sun } from 'lucide-react';
import { useFinance } from '@/components/FinanceContext';
import { MotionButton } from '@/components/MotionPrimitives';
import { PeekoMascot } from '@/components/ny/PeekoMascot';
import { Wordmark } from '@/components/ny/Wordmark';
import { useGlobalBurst } from '@/components/ny/BurstProvider';
import { sanitizeNextPath } from '@/lib/auth/client-utils';

const ERROR_MESSAGES: Record<string, string> = {
  oauth_denied: 'Google sign-in was canceled. Click Continue with Google to try again.',
  oauth_failed: 'Google authentication failed or expired. Please try signing in again.',
  unverified_email: 'Your Google account must have a verified email address to sign in.',
  account_inactive: 'Your account is inactive. Contact an administrator to restore access.',
  not_configured:
    'Google Login is not configured on this server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
  session_expired: 'Your session expired. Please sign in again.',
};

function LoginCard() {
  const searchParams = useSearchParams();
  const { resolvedTheme, toggleTheme } = useFinance();
  const burst = useGlobalBurst();
  const [signingIn, setSigningIn] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [devAdminLoading, setDevAdminLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const autoDemoStartedRef = useRef(false);

  const errorCode = searchParams.get('error');
  const wantsDemo = searchParams.get('demo') === '1';
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const loginHref =
    nextPath && nextPath !== '/'
      ? `/api/auth/google?next=${encodeURIComponent(nextPath)}`
      : '/api/auth/google';
  const errorMessage =
    demoError || (errorCode ? ERROR_MESSAGES[errorCode] || ERROR_MESSAGES.oauth_failed : null);

  const handleTryDemo = useCallback(async () => {
    if (signingIn || demoLoading) return;
    setDemoError(null);
    setDemoLoading(true);
    try {
      const res = await fetch('/api/auth/demo', { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setDemoError(data.error || 'Could not start demo mode. Please try again.');
        setDemoLoading(false);
        return;
      }
      window.location.assign(nextPath && nextPath !== '/' ? nextPath : '/');
    } catch {
      setDemoError('Could not start demo mode. Please try again.');
      setDemoLoading(false);
    }
  }, [demoLoading, nextPath, signingIn]);

  const handleDevAdminLogin = useCallback(async () => {
    if (signingIn || demoLoading || devAdminLoading) return;
    setDemoError(null);
    setDevAdminLoading(true);
    try {
      const res = await fetch('/api/auth/dev-admin', { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setDemoError(data.error || 'Could not sign in as admin. Please try again.');
        setDevAdminLoading(false);
        return;
      }
      window.location.assign(nextPath && nextPath !== '/' ? nextPath : '/');
    } catch {
      setDemoError('Could not sign in as admin. Please try again.');
      setDevAdminLoading(false);
    }
  }, [demoLoading, devAdminLoading, nextPath, signingIn]);

  useEffect(() => {
    if (wantsDemo && !autoDemoStartedRef.current) {
      autoDemoStartedRef.current = true;
      void handleTryDemo();
    }
  }, [handleTryDemo, wantsDemo]);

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
      <section className="relative order-2 flex flex-col justify-between bg-ny-guava px-6 py-8 text-ny-ink sm:px-10 sm:py-10 lg:order-1 lg:px-12 lg:py-12">
        <div className="flex items-center gap-2.5">
          <PeekoMascot variant="icon" size={38} rimTone="guava" />
          <span className="text-xl text-ny-ink">
            <Wordmark tone="plain" />
          </span>
        </div>

        <div className="my-8 flex flex-col items-start gap-6 lg:my-0">
          <div className="rounded-full bg-ny-milk/90 px-3.5 py-1 text-xs font-bold tracking-wide text-ny-ink">
            Safe-to-spend clarity
          </div>
          <div className="w-full max-w-xs rounded-[24px] bg-ny-milk p-3 pt-16 shadow-(--ny-shadow-card)">
            <div className="relative rounded-[18px] bg-ny-ink px-4 py-3.5 text-ny-milk">
              <PeekoMascot variant="stage" perched mood="curious" width={128} pawStroke="#1F1B3A" />
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-ny-sidebar-text">
                <span>Safe to spend today</span>
                <span className="rounded-full bg-ny-mint px-2.5 py-0.5 text-[10px] font-bold text-ny-ink">
                  On Track
                </span>
              </div>
              <div className="mt-1 font-display text-xl font-semibold text-ny-milk">
                Bills &amp; goals covered
              </div>
            </div>
          </div>
          <div className="max-w-md space-y-3">
            <h2 className="font-display text-3xl leading-[1.12] font-semibold tracking-tight text-ny-ink sm:text-[42px]">
              Know what&apos;s left to spend.
            </h2>
            <p className="text-sm leading-relaxed font-medium text-ny-ink/85 sm:text-base">
              Peek at your money, stress-free. Bills covered, goals funded, loans tracked — see your true daily allowance before every swipe.
            </p>
          </div>
        </div>

        <div className="text-xs font-semibold text-ny-ink/75">
          Private ledger per account · Small peeks, calm money
        </div>
      </section>

      {/* Right Sign-In Card Panel */}
      <section className="order-1 flex items-center justify-center bg-ny-bg px-4 pt-16 pb-10 sm:px-8 lg:order-2 lg:py-12">
        <div className="ny-rise w-full max-w-md rounded-[26px] border border-ny-line bg-ny-card p-6 shadow-(--ny-shadow-card) sm:p-9">
          <div className="flex items-center gap-3">
            <PeekoMascot variant="icon" size={42} rimTone="card" />
            <span className="text-lg text-ny-text">
              <Wordmark tone="onLight" />
            </span>
          </div>

          <h1 className="mt-6 font-display text-2xl font-semibold tracking-tight text-ny-text sm:text-[28px]">
            Sign in to Peeko
          </h1>
          <p className="mt-2 text-sm text-ny-muted">
            Take a quick peek at spending, bills, loans, savings goals, and net worth — all in one friendly workspace.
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

            <div className="my-4 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-ny-muted">
              <span className="h-px flex-1 bg-ny-line" />
              <span>or</span>
              <span className="h-px flex-1 bg-ny-line" />
            </div>

            <MotionButton
              type="button"
              disabled={signingIn || demoLoading || devAdminLoading}
              onClick={(e) => {
                burst(e);
                void handleTryDemo();
              }}
              className="ny-press flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full border-[1.5px] border-ny-guava/40 bg-ny-pink-soft/75 px-5 py-3 text-sm font-bold text-ny-pink-text transition-colors hover:border-ny-guava hover:bg-ny-pink-soft disabled:opacity-60"
            >
              {demoLoading ? (
                <>
                  <span className="ny-spinner text-ny-guava" aria-hidden="true" />
                  <span>Preparing demo sandbox...</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 shrink-0" />
                  <span>Try Demo Account (No Sign-In)</span>
                </>
              )}
            </MotionButton>

            {process.env.NODE_ENV === 'development' && (
              <MotionButton
                type="button"
                disabled={signingIn || demoLoading || devAdminLoading}
                onClick={(e) => {
                  burst(e);
                  void handleDevAdminLogin();
                }}
                className="ny-press mt-3 flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full bg-ny-ink px-5 py-3 text-sm font-bold text-ny-milk transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {devAdminLoading ? (
                  <>
                    <span className="ny-spinner text-ny-guava" aria-hidden="true" />
                    <span>Signing in as admin...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>Login as Admin (Development)</span>
                  </>
                )}
              </MotionButton>
            )}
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
