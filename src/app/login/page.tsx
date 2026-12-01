'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Moon, ShieldCheck, Sun, Wallet } from 'lucide-react';
import { useFinance } from '@/components/FinanceContext';
import { MotionButton } from '@/components/MotionPrimitives';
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

  const errorCode = searchParams.get('error');
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const loginHref =
    nextPath && nextPath !== '/'
      ? `/api/auth/google?next=${encodeURIComponent(nextPath)}`
      : '/api/auth/google';
  const errorMessage = errorCode ? ERROR_MESSAGES[errorCode] || ERROR_MESSAGES.oauth_failed : null;

  return (
    <div className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-x-clip bg-slate-50 px-4 py-8 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
        <MotionButton
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle light or dark mode"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </MotionButton>
      </div>

      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/50 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/40 sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-600 text-white shadow-md shadow-sky-600/20">
          <Wallet className="h-7 w-7" />
        </div>

        <h1 className="mt-5 text-center text-2xl font-bold tracking-tight">
          Sign in to FinSight
        </h1>
        <p className="mt-2 text-center text-sm text-slate-500 dark:text-slate-400">
          Your personal workspace for tracking spending, bills, loans, savings goals, and net worth.
        </p>

        {errorMessage && (
          <div
            role="alert"
            className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/60 dark:text-rose-300"
          >
            {errorMessage}
          </div>
        )}

        <div className="mt-6">
          <a
            href={loginHref}
            className="flex min-h-12 w-full items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow-xs transition hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:border-slate-600 dark:hover:bg-slate-700/80"
          >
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
          </a>
        </div>

        <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          <span>
            Each Google account gets an isolated financial ledger. Only your basic profile (name and verified email) is used for sign-in.
          </span>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-[#090d16]">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-sky-600 border-t-transparent" />
        </div>
      }
    >
      <LoginCard />
    </Suspense>
  );
}
