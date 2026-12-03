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
  submitted: 'bg-ny-pink-soft text-ny-pink-text',
  under_review: 'bg-ny-track text-ny-text',
  planned: 'bg-ny-ink text-ny-milk dark:bg-ny-guava dark:text-ny-ink',
  shipped: 'bg-ny-mint-soft text-ny-mint-text',
  declined: 'bg-ny-track text-ny-muted',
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
        text: 'Feature request saved! Thank you for shaping the next Peeko update.',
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
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-mint-soft text-ny-mint-text">
            <Lightbulb className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-ny-text">Request a Feature</h2>
            <p className="text-xs text-ny-muted">
              Tell us what would make Peeko more useful for your next update.
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close feature request modal"
          onClick={handleClose}
          className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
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
            className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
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
                { value: 'ai_coach', label: 'Peeko Assistant' },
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
            className="w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card p-3 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
          />
        </FormField>

        <div className="rounded-[14px] border border-ny-line bg-ny-bg/60 px-3 py-2 text-[11px] text-ny-muted">
          Context: Page <code>{pathname || '/'}</code> · App <code>v{APP_VERSION}</code>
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
            {submitting ? 'Submitting...' : 'Submit Feature Request'}
          </MotionButton>
        </div>
      </form>

      {requests.length > 0 && (
        <div className="mt-5 border-t border-ny-line pt-4">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            className="flex min-h-10 w-full items-center justify-between text-xs font-bold text-ny-text"
          >
            <span>My Feature Requests ({requests.length})</span>
            {historyOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {historyOpen && (
            <div className="mt-2 space-y-2">
              {requests.map((item) => (
                <div
                  key={item.id}
                  className="rounded-[16px] border border-ny-line bg-ny-bg/60 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-semibold text-ny-text">
                      #{item.id} {item.title}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        STATUS_BADGES[item.status] || STATUS_BADGES.submitted
                      }`}
                    >
                      {item.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-ny-muted">
                    {new Date(item.createdAt).toLocaleString()} · {item.area.replace('_', ' ')} ·{' '}
                    {item.priority.replace('_', ' ')}
                  </div>
                  {item.adminNotes && (
                    <div className="mt-2 rounded-[12px] border border-ny-line bg-ny-card p-2 text-[11px] text-ny-text">
                      <span className="font-bold">Admin note:</span> {item.adminNotes}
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
