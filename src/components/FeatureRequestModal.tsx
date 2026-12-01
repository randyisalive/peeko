'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ChevronDown, ChevronUp, Lightbulb, X } from 'lucide-react';
import { APP_VERSION } from '@/lib/app/releases';
import { fetchJson, queryKeys } from '@/lib/query/keys';
import { useFinance } from './FinanceContext';
import { FormField, RadixSelect } from './form';
import { AnimatedModal, MotionButton } from './MotionPrimitives';

interface UserFeatureRequestItem {
  id: number;
  title: string;
  area: string;
  priority: string;
  useCase: string;
  pagePath: string;
  appVersion: string;
  status: string;
  adminNotes: string;
  createdAt: string;
}

const STATUS_BADGES: Record<string, string> = {
  submitted: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  under_review: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  planned: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300',
  shipped: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  declined: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

export function FeatureRequestModal() {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { user, isFeatureRequestOpen, closeFeatureRequest } = useFinance();

  const [title, setTitle] = useState('');
  const [area, setArea] = useState<
    'budgeting' | 'transactions' | 'analytics' | 'ai_coach' | 'mobile' | 'integrations' | 'general'
  >('general');
  const [priority, setPriority] = useState<'nice_to_have' | 'important' | 'must_have'>('important');
  const [useCase, setUseCase] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const myRequestsQuery = useQuery({
    queryKey: queryKeys.featureRequests,
    queryFn: () => fetchJson<{ requests: UserFeatureRequestItem[] }>('/api/feature-requests'),
    enabled: Boolean(user && isFeatureRequestOpen),
  });

  const requests = myRequestsQuery.data?.requests ?? [];

  function handleClose() {
    setFeedback(null);
    closeFeatureRequest();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !useCase.trim()) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/feature-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          area,
          priority,
          useCase: useCase.trim(),
          pagePath: pathname || '/',
          appVersion: APP_VERSION,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({ ok: false, text: json.error || 'Could not submit feature request.' });
        return;
      }

      setTitle('');
      setArea('general');
      setPriority('important');
      setUseCase('');
      setFeedback({
        ok: true,
        text: 'Feature request saved! Thank you for shaping the next FinSight update.',
      });
      setHistoryOpen(true);
      await queryClient.invalidateQueries({ queryKey: queryKeys.featureRequests });
      await queryClient.invalidateQueries({ queryKey: ['adminFeatureRequests'] });
    } catch {
      setFeedback({ ok: false, text: 'Network error while submitting feature request.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatedModal open={isFeatureRequestOpen} onClose={handleClose} maxWidthClass="max-w-lg">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400">
            <Lightbulb className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-lg font-semibold">Request a Feature</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tell us what would make FinSight more useful for your next update.
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close feature request modal"
          onClick={handleClose}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField label="Feature Idea" required>
          <input
            type="text"
            required
            minLength={3}
            maxLength={150}
            placeholder="e.g., Split shared expenses automatically by percentage"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
          />
        </FormField>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
          <FormField label="Product Area">
            <RadixSelect
              size="sm"
              value={area}
              onValueChange={(v) =>
                setArea(
                  v as
                    | 'budgeting'
                    | 'transactions'
                    | 'analytics'
                    | 'ai_coach'
                    | 'mobile'
                    | 'integrations'
                    | 'general'
                )
              }
              options={[
                { value: 'general', label: 'General Workspace' },
                { value: 'budgeting', label: 'Budgets & Safe-to-Spend' },
                { value: 'transactions', label: 'Transactions & Imports' },
                { value: 'analytics', label: 'Analytics & Net Worth' },
                { value: 'ai_coach', label: 'AI Money Coach' },
                { value: 'mobile', label: 'Mobile Experience' },
                { value: 'integrations', label: 'Backups & Integrations' },
              ]}
            />
          </FormField>

          <FormField label="Importance">
            <RadixSelect
              size="sm"
              value={priority}
              onValueChange={(v) =>
                setPriority(v as 'nice_to_have' | 'important' | 'must_have')
              }
              options={[
                { value: 'nice_to_have', label: 'Nice to Have' },
                { value: 'important', label: 'Important' },
                { value: 'must_have', label: 'Must Have' },
              ]}
            />
          </FormField>
        </div>

        <FormField label="What problem would this solve?" required>
          <textarea
            required
            minLength={5}
            maxLength={4000}
            rows={4}
            placeholder="Describe how you'd use this and why it helps your workflow..."
            value={useCase}
            onChange={(e) => setUseCase(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white p-3 text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
          />
        </FormField>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
          Context: Page <code>{pathname || '/'}</code> · App <code>v{APP_VERSION}</code>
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
            className="min-h-11 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-60 sm:min-h-10"
          >
            {submitting ? 'Submitting...' : 'Submit Feature Request'}
          </MotionButton>
        </div>
      </form>

      {requests.length > 0 && (
        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            className="flex min-h-11 w-full items-center justify-between text-xs font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <span>My Feature Requests ({requests.length})</span>
            {historyOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {historyOpen && (
            <div className="mt-2 space-y-2">
              {requests.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      #{item.id} {item.title}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        STATUS_BADGES[item.status] || STATUS_BADGES.submitted
                      }`}
                    >
                      {item.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {new Date(item.createdAt).toLocaleString()} · {item.area.replace('_', ' ')} ·{' '}
                    {item.priority.replace('_', ' ')}
                  </div>
                  {item.adminNotes && (
                    <div className="mt-2 rounded-lg bg-white p-2 text-[11px] text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <span className="font-semibold">Admin note:</span> {item.adminNotes}
                    </div>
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
