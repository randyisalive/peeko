'use client';

import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Sparkles, X } from 'lucide-react';
import { APP_VERSION, LATEST_RELEASE, RELEASES } from '@/lib/app/releases';
import { queryKeys } from '@/lib/query/keys';
import { useFinance, type AppSettings } from './FinanceContext';
import { AnimatedModal, MotionButton } from './MotionPrimitives';

export function UpdateNoticeBanner() {
  const { settings, openChangelog } = useFinance();
  const queryClient = useQueryClient();
  const [dismissing, setDismissing] = useState(false);

  if (!settings || settings.lastSeenVersion === APP_VERSION) {
    return null;
  }

  async function handleDismiss() {
    setDismissing(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lastSeenVersion: APP_VERSION }),
      });
      if (res.ok) {
        const json = (await res.json()) as { settings: AppSettings };
        queryClient.setQueryData(queryKeys.settings, json);
      }
    } finally {
      setDismissing(false);
    }
  }

  return (
    <div
      role="status"
      data-testid="update-notice-banner"
      className="mb-4 flex flex-col gap-3 rounded-2xl border border-sky-200 bg-gradient-to-r from-sky-50 via-white to-indigo-50 p-3.5 shadow-xs dark:border-sky-900/70 dark:from-sky-950/60 dark:via-slate-900 dark:to-indigo-950/50 sm:flex-row sm:items-center sm:justify-between sm:p-4"
    >
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white shadow-xs">
          <Sparkles className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-sky-600 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
              v{LATEST_RELEASE.version}
            </span>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              What&apos;s New: {LATEST_RELEASE.title}
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {LATEST_RELEASE.summary}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <MotionButton
          type="button"
          onClick={openChangelog}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-50 dark:border-sky-800 dark:bg-slate-800 dark:text-sky-300 dark:hover:bg-slate-700 sm:min-h-9"
        >
          View Details
        </MotionButton>
        <MotionButton
          type="button"
          disabled={dismissing}
          onClick={() => void handleDismiss()}
          className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-60 sm:min-h-9"
        >
          <X className="h-3.5 w-3.5" />
          Dismiss
        </MotionButton>
      </div>
    </div>
  );
}

export function ChangelogModal() {
  const { isChangelogOpen, closeChangelog, settings } = useFinance();
  const queryClient = useQueryClient();

  async function handleAcknowledgeAndClose() {
    if (settings && settings.lastSeenVersion !== APP_VERSION) {
      try {
        const res = await fetch('/api/settings', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lastSeenVersion: APP_VERSION }),
        });
        if (res.ok) {
          const json = (await res.json()) as { settings: AppSettings };
          queryClient.setQueryData(queryKeys.settings, json);
        }
      } catch {
        // Ignore network errors while closing changelog modal
      }
    }
    closeChangelog();
  }

  return (
    <AnimatedModal open={isChangelogOpen} onClose={() => void handleAcknowledgeAndClose()} maxWidthClass="max-w-lg">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-950 dark:text-sky-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-lg font-semibold">Release Notes</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Current version: v{APP_VERSION}
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close release notes"
          onClick={() => void handleAcknowledgeAndClose()}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="space-y-4">
        {RELEASES.map((release, idx) => (
          <div
            key={release.version}
            className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                    idx === 0
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                  }`}
                >
                  v{release.version}
                </span>
                {idx === 0 && (
                  <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    Latest
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">{release.date}</span>
            </div>
            <h3 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
              {release.title}
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{release.summary}</p>
            <ul className="mt-2.5 space-y-1.5">
              {release.highlights.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200"
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="mt-5 flex justify-end">
        <MotionButton
          type="button"
          onClick={() => void handleAcknowledgeAndClose()}
          className="min-h-11 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 sm:min-h-10"
        >
          Got it
        </MotionButton>
      </div>
    </AnimatedModal>
  );
}
