'use client';

import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Sparkles, X } from 'lucide-react';
import {
  APP_VERSION,
  LATEST_RELEASE,
  RELEASES,
  type ReleaseNote,
} from '@/lib/app/releases';
import { queryKeys } from '@/lib/query/keys';
import { useFinance, type AppSettings } from './FinanceContext';
import { AnimatedModal, MotionButton } from './MotionPrimitives';

type ReleaseCopy = Pick<ReleaseNote, 'title' | 'summary' | 'highlights'>;

function getReleaseCopy(release: ReleaseNote, isAdmin: boolean): ReleaseCopy {
  return isAdmin ? release : release.userCopy;
}

export function UpdateNoticeBanner() {
  const { settings, openChangelog, user } = useFinance();
  const queryClient = useQueryClient();
  const [dismissing, setDismissing] = useState(false);
  const latestReleaseCopy = getReleaseCopy(LATEST_RELEASE, user?.isAdmin === true);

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
      className="mb-4 flex flex-col gap-3 rounded-[22px] border border-ny-line bg-ny-card p-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-4"
    >
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-guava text-ny-ink">
          <Sparkles className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-ny-guava px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-ny-ink uppercase">
              v{LATEST_RELEASE.version}
            </span>
            <h2 className="font-display text-sm font-semibold text-ny-text">
              What&apos;s New: {latestReleaseCopy.title}
            </h2>
          </div>
          <p className="mt-1 text-xs text-ny-muted">
            {latestReleaseCopy.summary}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <MotionButton
          type="button"
          onClick={openChangelog}
          className="ny-press inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ny-ink px-4 py-2 text-xs font-bold text-ny-milk dark:bg-ny-guava dark:text-ny-ink"
        >
          {user?.isAdmin ? 'View Release Notes' : "See what's new"}
        </MotionButton>
        <MotionButton
          type="button"
          disabled={dismissing}
          onClick={() => void handleDismiss()}
          className="inline-flex min-h-10 items-center gap-1 rounded-full border-[1.5px] border-ny-field bg-ny-card px-3.5 py-2 text-xs font-bold text-ny-muted transition-colors hover:border-ny-ink hover:text-ny-text disabled:opacity-60"
        >
          <X className="h-3.5 w-3.5" />
          Dismiss
        </MotionButton>
      </div>
    </div>
  );
}

export function ChangelogModal() {
  const { isChangelogOpen, closeChangelog, settings, user } = useFinance();
  const queryClient = useQueryClient();
  const isAdmin = user?.isAdmin === true;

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
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-pink-soft text-ny-pink-text">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-ny-text">
              {isAdmin ? 'Release Notes' : "What's New"}
            </h2>
            <p className="text-xs text-ny-muted">
              Current version: v{APP_VERSION}
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label={isAdmin ? 'Close release notes' : "Close what's new"}
          onClick={() => void handleAcknowledgeAndClose()}
          className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="space-y-4">
        {RELEASES.filter((release) => release.version !== '1.9.1').map((release, idx) => (
          <ReleaseCard key={release.version} release={release} index={idx} isAdmin={isAdmin} />
        ))}
      </div>

      <div className="mt-5 flex justify-end">
        <MotionButton
          type="button"
          onClick={() => void handleAcknowledgeAndClose()}
          className="ny-press min-h-10 rounded-full bg-ny-guava px-5 py-2 text-xs font-bold text-ny-ink"
        >
          Got it
        </MotionButton>
      </div>
    </AnimatedModal>
  );
}

function ReleaseCard({
  release,
  index,
  isAdmin,
}: {
  release: ReleaseNote;
  index: number;
  isAdmin: boolean;
}) {
  const copy = getReleaseCopy(release, isAdmin);

  return (
    <div className="rounded-[20px] border border-ny-line bg-ny-bg/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
              index === 0
                ? 'bg-ny-guava text-ny-ink'
                : 'bg-ny-track text-ny-muted'
            }`}
          >
            v{release.version}
          </span>
          {index === 0 && (
            <span className="rounded-full bg-ny-mint-soft px-2.5 py-0.5 text-[10px] font-bold text-ny-mint-text">
              Latest
            </span>
          )}
        </div>
        <span className="text-[11px] font-medium text-ny-muted">{release.date}</span>
      </div>
      <h3 className="mt-2 font-display text-sm font-semibold text-ny-text">
        {copy.title}
      </h3>
      <p className="mt-1 text-xs text-ny-muted">{copy.summary}</p>
      <ul className="mt-2.5 space-y-1.5">
        {copy.highlights.map((item) => (
          <li
            key={item}
            className="flex items-start gap-2 text-xs text-ny-text"
          >
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ny-mint-text" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
