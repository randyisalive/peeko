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
  open: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  in_progress: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  resolved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  closed: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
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
      setFeedback({ ok: true, text: 'Bug report sent! Thank you for helping improve FinSight.' });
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
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400">
            <Bug className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-lg font-semibold">Report a Bug</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Send an issue or UI glitch directly to the FinSight admin team.
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close bug report modal"
          onClick={handleClose}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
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
            className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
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
            className="w-full rounded-xl border border-slate-200 bg-white p-3 text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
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
              className="mt-1.5 text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
            >
              Remove selected screenshot
            </button>
          )}
        </FormField>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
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
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
              feedback.ok
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
            }`}
          >
            {feedback.ok && <CheckCircle2 className="h-4 w-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-11 rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 sm:min-h-10"
          >
            Close
          </button>
          <MotionButton
            type="submit"
            disabled={submitting}
            className="min-h-11 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60 sm:min-h-10"
          >
            {submitting ? 'Sending...' : 'Submit Bug Report'}
          </MotionButton>
        </div>
      </form>

      {reports.length > 0 && (
        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            className="flex min-h-11 w-full items-center justify-between text-xs font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <span>My Submitted Reports ({reports.length})</span>
            {historyOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {historyOpen && (
            <div className="mt-2 space-y-2">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      #{rep.id} {rep.title}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        STATUS_BADGES[rep.status] || STATUS_BADGES.open
                      }`}
                    >
                      {rep.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {new Date(rep.createdAt).toLocaleString()} · {rep.severity} · {rep.pagePath || '/'}
                  </div>
                  {rep.adminNotes && (
                    <div className="mt-2 rounded-lg bg-white p-2 text-[11px] text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <span className="font-semibold">Admin note:</span> {rep.adminNotes}
                    </div>
                  )}
                  {rep.hasScreenshot && (
                    <a
                      href={`/api/bug-reports/${rep.id}/screenshot`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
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
