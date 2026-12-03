'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bug, CheckCircle2, ChevronDown, ChevronUp, ExternalLink, X } from 'lucide-react';
import { APP_VERSION } from '@/lib/app/releases';
import { fetchJson, queryKeys } from '@/lib/query/keys';
import { useFinance } from './FinanceContext';
import { FileDropzone, FormField, RadixSelect } from './form';
import { AnimatedModal, MotionButton } from './MotionPrimitives';

interface UserBugReportItem {
  id: number;
  title: string;
  category: string;
  severity: string;
  description: string;
  pagePath: string;
  appVersion: string;
  status: string;
  adminNotes: string;
  hasScreenshot: boolean;
  createdAt: string;
}

const STATUS_BADGES: Record<string, string> = {
  open: 'bg-ny-pink-soft text-ny-pink-text',
  in_progress: 'bg-ny-ink text-ny-milk dark:bg-ny-guava dark:text-ny-ink',
  resolved: 'bg-ny-mint-soft text-ny-mint-text',
  closed: 'bg-ny-track text-ny-muted',
};

export function BugReportModal() {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { user, isBugReportOpen, closeBugReport } = useFinance();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<'bug' | 'ui' | 'performance' | 'feature'>('bug');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [description, setDescription] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const myReportsQuery = useQuery({
    queryKey: queryKeys.bugReports,
    queryFn: () => fetchJson<{ reports: UserBugReportItem[] }>('/api/bug-reports'),
    enabled: Boolean(user && isBugReportOpen),
  });

  const reports = myReportsQuery.data?.reports ?? [];
  const viewportLabel =
    typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '';

  function handleClose() {
    setFeedback(null);
    closeBugReport();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;

    setSubmitting(true);
    setFeedback(null);

    try {
      const fd = new FormData();
      fd.set('title', title.trim());
      fd.set('category', category);
      fd.set('severity', severity);
      fd.set('description', description.trim());
      fd.set('pagePath', pathname || '/');
      fd.set('viewport', viewportLabel);
      fd.set('appVersion', APP_VERSION);
      if (screenshotFile) {
        fd.set('screenshot', screenshotFile);
      }

      const res = await fetch('/api/bug-reports', {
        method: 'POST',
        body: fd,
      });

      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({ ok: false, text: json.error || 'Could not submit bug report.' });
        return;
      }

      setTitle('');
      setCategory('bug');
      setSeverity('medium');
      setDescription('');
      setScreenshotFile(null);
      setFeedback({ ok: true, text: 'Bug report sent! Thank you for helping improve Peeko.' });
      setHistoryOpen(true);
      await queryClient.invalidateQueries({ queryKey: queryKeys.bugReports });
      await queryClient.invalidateQueries({ queryKey: ['adminBugReports'] });
    } catch {
      setFeedback({ ok: false, text: 'Network error while submitting bug report.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatedModal open={isBugReportOpen} onClose={handleClose} maxWidthClass="max-w-lg">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-pink-soft text-ny-pink-text">
            <Bug className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-ny-text">Report a Bug</h2>
            <p className="text-xs text-ny-muted">
              Send an issue or UI glitch directly to the Peeko admin team.
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close bug report modal"
          onClick={handleClose}
          className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField label="Summary / Title" required>
          <input
            type="text"
            required
            minLength={3}
            maxLength={150}
            placeholder="e.g., Chart overlaps label on 360px phone screen"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
          />
        </FormField>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
          <FormField label="Category">
            <RadixSelect
              size="sm"
              value={category}
              onValueChange={(v) =>
                setCategory(v as 'bug' | 'ui' | 'performance' | 'feature')
              }
              options={[
                { value: 'bug', label: 'Bug / Crash' },
                { value: 'ui', label: 'Mobile / UI Issue' },
                { value: 'performance', label: 'Slow / Performance' },
                { value: 'feature', label: 'Feedback / Request' },
              ]}
            />
          </FormField>

          <FormField label="Severity">
            <RadixSelect
              size="sm"
              value={severity}
              onValueChange={(v) =>
                setSeverity(v as 'low' | 'medium' | 'high' | 'critical')
              }
              options={[
                { value: 'low', label: 'Low — Minor glitch' },
                { value: 'medium', label: 'Medium — Noticeable' },
                { value: 'high', label: 'High — Blocks workflow' },
                { value: 'critical', label: 'Critical — App unusable' },
              ]}
            />
          </FormField>
        </div>

        <FormField label="What happened & how to reproduce?" required>
          <textarea
            required
            minLength={5}
            maxLength={4000}
            rows={4}
            placeholder="Describe what you expected vs. what happened..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card p-3 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
          />
        </FormField>

        <FormField
          label="Screenshot (optional)"
          hint="PNG, JPEG, WebP, or GIF up to 5 MB"
        >
          <FileDropzone
            accept="image/png,image/jpeg,image/webp,image/gif"
            onFileSelect={(f) => setScreenshotFile(f)}
            selectedFileName={screenshotFile?.name || null}
            label="Tap or drop a screenshot here"
            hint="Helps us spot visual and mobile bugs quickly"
          />
          {screenshotFile && (
            <button
              type="button"
              onClick={() => setScreenshotFile(null)}
              className="mt-1.5 text-xs font-semibold text-ny-pink-text hover:underline"
            >
              Remove selected screenshot
            </button>
          )}
        </FormField>

        <div className="rounded-[14px] border border-ny-line bg-ny-bg/60 px-3 py-2 text-[11px] text-ny-muted">
          Included diagnostics: Page <code>{pathname || '/'}</code>
          {viewportLabel ? (
            <>
              {' '}
              · Screen <code>{viewportLabel}</code>
            </>
          ) : null}{' '}
          · App <code>v{APP_VERSION}</code>
        </div>

        {feedback && (
          <div
            role="status"
            className={`flex items-center gap-2 rounded-[14px] px-3 py-2 text-xs font-semibold ${
              feedback.ok
                ? 'bg-ny-mint-soft text-ny-mint-text'
                : 'bg-ny-pink-soft text-ny-pink-text'
            }`}
          >
            {feedback.ok && <CheckCircle2 className="h-4 w-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="sticky -bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex flex-col-reverse gap-2 border-t border-ny-line bg-ny-card/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-xs sm:-bottom-4 sm:-mx-6 sm:flex-row sm:justify-end sm:px-6 sm:pb-4">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-10 rounded-full border-[1.5px] border-ny-field bg-ny-card px-4 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
          >
            Close
          </button>
          <MotionButton
            type="submit"
            disabled={submitting}
            className="ny-press min-h-10 rounded-full bg-ny-guava px-5 py-2 text-xs font-bold text-ny-ink disabled:opacity-60"
          >
            {submitting ? 'Sending...' : 'Submit Bug Report'}
          </MotionButton>
        </div>
      </form>

      {reports.length > 0 && (
        <div className="mt-5 border-t border-ny-line pt-4">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            className="flex min-h-10 w-full items-center justify-between text-xs font-bold text-ny-text"
          >
            <span>My Submitted Reports ({reports.length})</span>
            {historyOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {historyOpen && (
            <div className="mt-2 space-y-2">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-[16px] border border-ny-line bg-ny-bg/60 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-semibold text-ny-text">
                      #{rep.id} {rep.title}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        STATUS_BADGES[rep.status] || STATUS_BADGES.open
                      }`}
                    >
                      {rep.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-ny-muted">
                    {new Date(rep.createdAt).toLocaleString()} · {rep.severity} · {rep.pagePath || '/'}
                  </div>
                  {rep.adminNotes && (
                    <div className="mt-2 rounded-[12px] border border-ny-line bg-ny-card p-2 text-[11px] text-ny-text">
                      <span className="font-bold">Admin note:</span> {rep.adminNotes}
                    </div>
                  )}
                  {rep.hasScreenshot && (
                    <a
                      href={`/api/bug-reports/${rep.id}/screenshot`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-ny-pink-text hover:underline"
                    >
                      View screenshot
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </AnimatedModal>
  );
}
