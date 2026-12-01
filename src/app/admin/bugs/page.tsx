'use client';

import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bot,
  Bug,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Lightbulb,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance } from '@/components/FinanceContext';
import { AnimatedModal, MotionButton } from '@/components/MotionPrimitives';
import { FormField, RadixSelect } from '@/components/form';
import type { FeatureInsights } from '@/lib/app/feedback-export';
import { fetchJson, queryKeys } from '@/lib/query/keys';

interface AdminBugReport {
  id: number;
  userId: string;
  reporterEmail: string;
  reporterName: string;
  title: string;
  category: string;
  severity: string;
  description: string;
  pagePath: string;
  appVersion: string;
  viewport: string;
  userAgent: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  adminNotes: string;
  hasScreenshot: boolean;
  screenshotFileName: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AdminFeatureRequest {
  id: number;
  userId: string;
  requesterEmail: string;
  requesterName: string;
  title: string;
  area: string;
  priority: 'nice_to_have' | 'important' | 'must_have';
  useCase: string;
  pagePath: string;
  appVersion: string;
  status: 'submitted' | 'under_review' | 'planned' | 'shipped' | 'declined';
  adminNotes: string;
  createdAt: string;
  updatedAt: string;
}

interface BugCounts {
  all: number;
  open: number;
  in_progress: number;
  resolved: number;
  closed: number;
}

const BUG_SEVERITY_COLORS: Record<string, string> = {
  low: 'bg-ny-track text-ny-muted',
  medium: 'bg-ny-ink text-ny-milk dark:bg-ny-guava dark:text-ny-ink',
  high: 'bg-ny-pink-soft text-ny-pink-text',
  critical: 'bg-ny-guava text-ny-ink',
};

const BUG_STATUS_COLORS: Record<string, string> = {
  open: 'bg-ny-pink-soft text-ny-pink-text',
  in_progress: 'bg-ny-ink text-ny-milk dark:bg-ny-guava dark:text-ny-ink',
  resolved: 'bg-ny-mint-soft text-ny-mint-text',
  closed: 'bg-ny-track text-ny-muted',
};

const FEATURE_PRIORITY_COLORS: Record<string, string> = {
  nice_to_have: 'bg-ny-track text-ny-muted',
  important: 'bg-ny-ink text-ny-milk dark:bg-ny-guava dark:text-ny-ink',
  must_have: 'bg-ny-pink-soft text-ny-pink-text',
};

const FEATURE_STATUS_COLORS: Record<string, string> = {
  submitted: 'bg-ny-pink-soft text-ny-pink-text',
  under_review: 'bg-ny-track text-ny-text',
  planned: 'bg-ny-ink text-ny-milk dark:bg-ny-guava dark:text-ny-ink',
  shipped: 'bg-ny-mint-soft text-ny-mint-text',
  declined: 'bg-ny-track text-ny-muted',
};

function AdminBugReportCard({
  report,
  onSave,
  onDelete,
  onPreviewScreenshot,
}: {
  report: AdminBugReport;
  onSave: (id: number, status: AdminBugReport['status'], adminNotes: string) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onPreviewScreenshot: (reportId: number, title: string) => void;
}) {
  const [status, setStatus] = useState<AdminBugReport['status']>(report.status);
  const [notes, setNotes] = useState(report.adminNotes || '');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setStatus(report.status);
    setNotes(report.adminNotes || '');
  }, [report.status, report.adminNotes]);

  async function handleSave() {
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSave(report.id, status, notes);
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-[22px] border border-ny-line bg-ny-card p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-ny-muted">#{report.id}</span>
            <h3 className="font-display text-sm font-semibold text-ny-text">
              {report.title}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                BUG_SEVERITY_COLORS[report.severity] || BUG_SEVERITY_COLORS.medium
              }`}
            >
              {report.severity}
            </span>
            <span className="rounded-full bg-ny-track px-2.5 py-0.5 text-[10px] font-bold uppercase text-ny-muted">
              {report.category}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                BUG_STATUS_COLORS[report.status] || BUG_STATUS_COLORS.open
              }`}
            >
              {report.status.replace('_', ' ')}
            </span>
          </div>
        </div>

        <div className="shrink-0 text-[11px] text-ny-muted sm:text-right">
          <div>{new Date(report.createdAt).toLocaleString()}</div>
          <div className="truncate font-semibold text-ny-text">
            {report.reporterName ? `${report.reporterName} · ` : ''}
            {report.reporterEmail}
          </div>
        </div>
      </div>

      <p className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-ny-text">
        {report.description}
      </p>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 rounded-[14px] bg-ny-bg/60 px-3 py-2 text-[11px] text-ny-muted">
        <span>
          Route: <code>{report.pagePath || '/'}</code>
        </span>
        {report.viewport && (
          <span>
            Viewport: <code>{report.viewport}</code>
          </span>
        )}
        {report.appVersion && (
          <span>
            Version: <code>v{report.appVersion}</code>
          </span>
        )}
        {report.userAgent && <span className="max-w-full truncate">UA: {report.userAgent}</span>}
      </div>

      {report.hasScreenshot && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onPreviewScreenshot(report.id, report.title)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-ny-blush bg-ny-pink-soft px-3.5 py-2 text-xs font-bold text-ny-pink-text transition-colors hover:opacity-90"
          >
            Preview Screenshot ({report.screenshotFileName || 'image'})
          </button>
          <a
            href={`/api/bug-reports/${report.id}/screenshot`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-10 items-center gap-1 rounded-full border-[1.5px] border-ny-field bg-ny-card px-3.5 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
          >
            Open Raw
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-ny-line pt-4 sm:grid-cols-[180px_1fr]">
        <FormField label="Status">
          <RadixSelect
            size="sm"
            ariaLabel={`Status for bug #${report.id}`}
            value={status}
            onValueChange={(v) => setStatus(v as AdminBugReport['status'])}
            options={[
              { value: 'open', label: 'Open' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'resolved', label: 'Resolved' },
              { value: 'closed', label: 'Closed' },
            ]}
          />
        </FormField>

        <FormField label="Admin Notes">
          <textarea
            rows={2}
            placeholder="Add triage notes or resolution details visible to the reporter..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
          />
        </FormField>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-ny-mint-text">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Saved update
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex min-h-10 items-center gap-1 rounded-full border-[1.5px] border-ny-blush px-3.5 py-2 text-xs font-bold text-ny-pink-text transition-colors hover:bg-ny-pink-soft"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void onDelete(report.id)}
                className="min-h-10 rounded-full bg-ny-guava px-3.5 py-2 text-xs font-bold text-ny-ink"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-10 rounded-full border-[1.5px] border-ny-field bg-ny-card px-3.5 py-2 text-xs font-bold text-ny-text"
              >
                Cancel
              </button>
            </div>
          )}

          <MotionButton
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="ny-press min-h-10 rounded-full bg-ny-guava px-4 py-2 text-xs font-bold text-ny-ink disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </MotionButton>
        </div>
      </div>
    </div>
  );
}

function AdminFeatureRequestCard({
  item,
  onSave,
  onDelete,
}: {
  item: AdminFeatureRequest;
  onSave: (
    id: number,
    status: AdminFeatureRequest['status'],
    adminNotes: string
  ) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}) {
  const [status, setStatus] = useState<AdminFeatureRequest['status']>(item.status);
  const [notes, setNotes] = useState(item.adminNotes || '');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setStatus(item.status);
    setNotes(item.adminNotes || '');
  }, [item.status, item.adminNotes]);

  async function handleSave() {
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSave(item.id, status, notes);
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-[22px] border border-ny-line bg-ny-card p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-ny-muted">#{item.id}</span>
            <h3 className="font-display text-sm font-semibold text-ny-text">{item.title}</h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                FEATURE_PRIORITY_COLORS[item.priority] || FEATURE_PRIORITY_COLORS.nice_to_have
              }`}
            >
              {item.priority.replace('_', ' ')}
            </span>
            <span className="rounded-full bg-ny-track px-2.5 py-0.5 text-[10px] font-bold uppercase text-ny-muted">
              {item.area.replace('_', ' ')}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                FEATURE_STATUS_COLORS[item.status] || FEATURE_STATUS_COLORS.submitted
              }`}
            >
              {item.status.replace('_', ' ')}
            </span>
          </div>
        </div>

        <div className="shrink-0 text-[11px] text-ny-muted sm:text-right">
          <div>{new Date(item.createdAt).toLocaleString()}</div>
          <div className="truncate font-semibold text-ny-text">
            {item.requesterName ? `${item.requesterName} · ` : ''}
            {item.requesterEmail}
          </div>
        </div>
      </div>

      <p className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-ny-text">
        {item.useCase}
      </p>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 rounded-[14px] bg-ny-bg/60 px-3 py-2 text-[11px] text-ny-muted">
        <span>
          Route: <code>{item.pagePath || '/'}</code>
        </span>
        {item.appVersion && (
          <span>
            Version: <code>v{item.appVersion}</code>
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-ny-line pt-4 sm:grid-cols-[180px_1fr]">
        <FormField label="Status">
          <RadixSelect
            size="sm"
            ariaLabel={`Status for feature #${item.id}`}
            value={status}
            onValueChange={(v) => setStatus(v as AdminFeatureRequest['status'])}
            options={[
              { value: 'submitted', label: 'Submitted' },
              { value: 'under_review', label: 'Under Review' },
              { value: 'planned', label: 'Planned' },
              { value: 'shipped', label: 'Shipped' },
              { value: 'declined', label: 'Declined' },
            ]}
          />
        </FormField>

        <FormField label="Admin Notes">
          <textarea
            rows={2}
            placeholder="Add roadmap notes or target release visible to the requester..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
          />
        </FormField>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-ny-mint-text">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Saved feature update
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex min-h-10 items-center gap-1 rounded-full border-[1.5px] border-ny-blush px-3.5 py-2 text-xs font-bold text-ny-pink-text transition-colors hover:bg-ny-pink-soft"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void onDelete(item.id)}
                className="min-h-10 rounded-full bg-ny-guava px-3.5 py-2 text-xs font-bold text-ny-ink"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-10 rounded-full border-[1.5px] border-ny-field bg-ny-card px-3.5 py-2 text-xs font-bold text-ny-text"
              >
                Cancel
              </button>
            </div>
          )}

          <MotionButton
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="ny-press min-h-10 rounded-full bg-ny-guava px-4 py-2 text-xs font-bold text-ny-ink disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </MotionButton>
        </div>
      </div>
    </div>
  );
}

export default function AdminBugsPage() {
  const { user } = useFinance();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'bugs' | 'features'>('bugs');
  const [bugStatusFilter, setBugStatusFilter] = useState<
    'all' | 'open' | 'in_progress' | 'resolved' | 'closed'
  >('all');
  const [featureStatusFilter, setFeatureStatusFilter] = useState<
    'all' | 'submitted' | 'under_review' | 'planned' | 'shipped' | 'declined'
  >('all');
  const [featureAreaFilter, setFeatureAreaFilter] = useState<string>('all');
  const [exportScope, setExportScope] = useState<'all' | 'bugs' | 'features'>('all');
  const [copyingMd, setCopyingMd] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const [preview, setPreview] = useState<{ id: number; title: string } | null>(null);

  const bugsQuery = useQuery({
    queryKey: queryKeys.adminBugReports(bugStatusFilter),
    queryFn: () =>
      fetchJson<{ reports: AdminBugReport[]; counts: BugCounts }>(
        `/api/admin/bug-reports?status=${encodeURIComponent(bugStatusFilter)}`
      ),
    enabled: Boolean(user?.isAdmin),
  });

  const featuresQuery = useQuery({
    queryKey: queryKeys.adminFeatureRequests(featureStatusFilter, featureAreaFilter),
    queryFn: () =>
      fetchJson<{ requests: AdminFeatureRequest[]; insights: FeatureInsights }>(
        `/api/admin/feature-requests?status=${encodeURIComponent(featureStatusFilter)}&area=${encodeURIComponent(featureAreaFilter)}`
      ),
    enabled: Boolean(user?.isAdmin),
  });

  if (!user?.isAdmin) {
    return (
      <div className="mx-auto max-w-xl rounded-[22px] border border-ny-blush bg-ny-card p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[16px] bg-ny-pink-soft text-ny-pink-text">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-3 font-display text-lg font-semibold text-ny-text">Admin Access Required</h1>
        <p className="mt-1 text-xs text-ny-muted">
          Only accounts listed in the server <code>ADMIN_EMAILS</code> allowlist can access the Admin
          Feedback &amp; Insights Inbox.
        </p>
      </div>
    );
  }

  const bugReports = bugsQuery.data?.reports ?? [];
  const bugCounts = bugsQuery.data?.counts ?? {
    all: 0,
    open: 0,
    in_progress: 0,
    resolved: 0,
    closed: 0,
  };

  const featureRequests = featuresQuery.data?.requests ?? [];
  const featureInsights = featuresQuery.data?.insights ?? {
    total: 0,
    countsByStatus: { all: 0, submitted: 0, under_review: 0, planned: 0, shipped: 0, declined: 0 },
    countsByArea: {},
    countsByPriority: { nice_to_have: 0, important: 0, must_have: 0 },
    topAreas: [],
  };

  async function handleSaveBug(id: number, status: AdminBugReport['status'], adminNotes: string) {
    const res = await fetch(`/api/admin/bug-reports/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, adminNotes }),
    });
    if (res.ok) {
      await queryClient.invalidateQueries({ queryKey: ['adminBugReports'] });
      await queryClient.invalidateQueries({ queryKey: queryKeys.bugReports });
    }
  }

  async function handleDeleteBug(id: number) {
    const res = await fetch(`/api/admin/bug-reports/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await queryClient.invalidateQueries({ queryKey: ['adminBugReports'] });
      await queryClient.invalidateQueries({ queryKey: queryKeys.bugReports });
    }
  }

  async function handleSaveFeature(
    id: number,
    status: AdminFeatureRequest['status'],
    adminNotes: string
  ) {
    const res = await fetch(`/api/admin/feature-requests/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, adminNotes }),
    });
    if (res.ok) {
      await queryClient.invalidateQueries({ queryKey: ['adminFeatureRequests'] });
      await queryClient.invalidateQueries({ queryKey: queryKeys.featureRequests });
    }
  }

  async function handleDeleteFeature(id: number) {
    const res = await fetch(`/api/admin/feature-requests/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await queryClient.invalidateQueries({ queryKey: ['adminFeatureRequests'] });
      await queryClient.invalidateQueries({ queryKey: queryKeys.featureRequests });
    }
  }

  function buildExportUrl(format: 'md' | 'json', download = false): string {
    const sp = new URLSearchParams({ type: exportScope, format });
    if (exportScope === 'bugs' && bugStatusFilter !== 'all') {
      sp.set('status', bugStatusFilter);
    } else if (exportScope === 'features') {
      if (featureStatusFilter !== 'all') sp.set('status', featureStatusFilter);
      if (featureAreaFilter !== 'all') sp.set('area', featureAreaFilter);
    }
    if (download) sp.set('download', '1');
    return `/api/admin/feedback/export?${sp.toString()}`;
  }

  async function handleCopyForAi() {
    setCopyingMd(true);
    try {
      const res = await fetch(buildExportUrl('md', false), { cache: 'no-store' });
      if (!res.ok) return;
      const md = await res.text();
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 2500);
    } finally {
      setCopyingMd(false);
    }
  }

  const bugFilterTabs: Array<{ key: typeof bugStatusFilter; label: string; count: number }> = [
    { key: 'all', label: 'All', count: bugCounts.all },
    { key: 'open', label: 'Open', count: bugCounts.open },
    { key: 'in_progress', label: 'In Progress', count: bugCounts.in_progress },
    { key: 'resolved', label: 'Resolved', count: bugCounts.resolved },
    { key: 'closed', label: 'Closed', count: bugCounts.closed },
  ];

  const featureFilterTabs: Array<{ key: typeof featureStatusFilter; label: string; count: number }> =
    [
      { key: 'all', label: 'All', count: featureInsights.countsByStatus.all },
      { key: 'submitted', label: 'Submitted', count: featureInsights.countsByStatus.submitted },
      {
        key: 'under_review',
        label: 'Under Review',
        count: featureInsights.countsByStatus.under_review,
      },
      { key: 'planned', label: 'Planned', count: featureInsights.countsByStatus.planned },
      { key: 'shipped', label: 'Shipped', count: featureInsights.countsByStatus.shipped },
      { key: 'declined', label: 'Declined', count: featureInsights.countsByStatus.declined },
    ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-[30px] font-semibold tracking-tight text-ny-text">
              Admin Feedback &amp; Insights Inbox
            </h1>
            <p className="text-sm text-ny-muted">
              Triage bug reports, spot what features users want next, and export AI-ready context.
            </p>
          </div>

          <MotionButton
            type="button"
            onClick={() => {
              void bugsQuery.refetch();
              void featuresQuery.refetch();
            }}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 self-start rounded-full border-[1.5px] border-ny-field bg-ny-card px-4 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                bugsQuery.isFetching || featuresQuery.isFetching ? 'animate-spin' : ''
              }`}
            />
            Refresh
          </MotionButton>
        </div>

        {/* AI Agent Export Bar */}
        <div className="flex flex-col gap-3 rounded-[22px] border border-ny-line bg-ny-card p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-ink text-ny-milk dark:bg-ny-guava dark:text-ny-ink">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <div className="font-display text-xs font-semibold text-ny-text">
                Export Bug &amp; Feature Reports for AI Agent
              </div>
              <div className="text-[11px] text-ny-muted">
                Copy structured Markdown or download `.md` / `.json` to hand directly to your coding agent.
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-44">
              <RadixSelect
                size="sm"
                ariaLabel="Export feedback scope"
                value={exportScope}
                onValueChange={(v) => setExportScope(v as 'all' | 'bugs' | 'features')}
                options={[
                  { value: 'all', label: 'All (Bugs + Features)' },
                  { value: 'bugs', label: 'Bug Reports Only' },
                  { value: 'features', label: 'Feature Requests Only' },
                ]}
              />
            </div>

            <MotionButton
              type="button"
              disabled={copyingMd}
              onClick={() => void handleCopyForAi()}
              className="ny-press inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ny-guava px-4 py-2 text-xs font-bold text-ny-ink disabled:opacity-60"
            >
              {copiedMd ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Copied for AI Agent
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Markdown
                </>
              )}
            </MotionButton>

            <a
              href={buildExportUrl('md', true)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border-[1.5px] border-ny-field bg-ny-card px-3.5 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
            >
              <Download className="h-3.5 w-3.5" />
              Export .md
            </a>

            <a
              href={buildExportUrl('json', true)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border-[1.5px] border-ny-field bg-ny-card px-3.5 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
            >
              <Download className="h-3.5 w-3.5" />
              Export .json
            </a>
          </div>
        </div>
      </div>

      {/* Primary Section Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-ny-line pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('bugs')}
          className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
            activeTab === 'bugs'
              ? 'bg-ny-ink text-ny-milk dark:bg-ny-guava dark:text-ny-ink'
              : 'border-[1.5px] border-ny-field bg-ny-card text-ny-text hover:border-ny-ink'
          }`}
        >
          <Bug className="h-4 w-4" />
          <span>Bug Reports</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] ${
              activeTab === 'bugs'
                ? 'bg-ny-guava text-ny-ink dark:bg-ny-ink dark:text-ny-milk'
                : 'bg-ny-track text-ny-muted'
            }`}
          >
            {bugCounts.all}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('features')}
          className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
            activeTab === 'features'
              ? 'bg-ny-ink text-ny-milk dark:bg-ny-guava dark:text-ny-ink'
              : 'border-[1.5px] border-ny-field bg-ny-card text-ny-text hover:border-ny-ink'
          }`}
        >
          <Lightbulb className="h-4 w-4" />
          <span>Feature Requests</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] ${
              activeTab === 'features'
                ? 'bg-ny-guava text-ny-ink dark:bg-ny-ink dark:text-ny-milk'
                : 'bg-ny-track text-ny-muted'
            }`}
          >
            {featureInsights.total}
          </span>
        </button>
      </div>

      {activeTab === 'bugs' ? (
        <>
          <div className="flex flex-wrap gap-2">
            {bugFilterTabs.map((tab) => {
              const active = bugStatusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setBugStatusFilter(tab.key)}
                  className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-ny-guava text-ny-ink'
                      : 'border-[1.5px] border-ny-field bg-ny-card text-ny-text hover:border-ny-ink'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      active
                        ? 'bg-ny-ink/15 text-ny-ink'
                        : 'bg-ny-track text-ny-muted'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {bugsQuery.isLoading ? (
            <div className="space-y-3">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-36 animate-pulse rounded-[22px] bg-ny-track"
                />
              ))}
            </div>
          ) : bugReports.length === 0 ? (
            <div className="rounded-[22px] border border-dashed border-ny-field bg-ny-card p-8 text-center">
              <Bug className="mx-auto h-8 w-8 text-ny-muted" />
              <h2 className="mt-2 font-display text-sm font-semibold text-ny-text">No bug reports in this view</h2>
              <p className="mt-1 text-xs text-ny-muted">
                Reports submitted via &ldquo;Report Bug&rdquo; will appear here for triage.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {bugReports.map((report) => (
                <AdminBugReportCard
                  key={report.id}
                  report={report}
                  onSave={handleSaveBug}
                  onDelete={handleDeleteBug}
                  onPreviewScreenshot={(id, title) => setPreview({ id, title })}
                />
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          {/* Product Insights Summary */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-[22px] border border-ny-line bg-ny-card p-4">
              <div className="text-xs font-semibold text-ny-muted">
                Total Feature Ideas
              </div>
              <div className="mt-1 font-display text-2xl font-semibold text-ny-text">{featureInsights.total}</div>
              <div className="mt-0.5 text-[11px] text-ny-muted">
                {featureInsights.countsByStatus.planned} planned ·{' '}
                {featureInsights.countsByStatus.shipped} shipped
              </div>
            </div>

            <div className="rounded-[22px] border border-ny-line bg-ny-card p-4">
              <div className="text-xs font-semibold text-ny-muted">
                High-Demand Priority
              </div>
              <div className="mt-1 font-display text-2xl font-semibold text-ny-pink-text">
                {featureInsights.countsByPriority.must_have}
              </div>
              <div className="mt-0.5 text-[11px] text-ny-muted">
                Must-have · {featureInsights.countsByPriority.important} important
              </div>
            </div>

            <div className="rounded-[22px] border border-ny-line bg-ny-card p-4">
              <div className="text-xs font-semibold text-ny-muted">
                Top Requested Areas
              </div>
              {featureInsights.topAreas.length === 0 ? (
                <div className="mt-2 text-xs text-ny-muted">No requests yet</div>
              ) : (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {featureInsights.topAreas.slice(0, 4).map((entry) => (
                    <span
                      key={entry.area}
                      className="rounded-full bg-ny-pink-soft px-2.5 py-0.5 text-[11px] font-bold text-ny-pink-text"
                    >
                      {entry.area.replace('_', ' ')} ({entry.count})
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {featureFilterTabs.map((tab) => {
                const active = featureStatusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFeatureStatusFilter(tab.key)}
                    className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-colors ${
                      active
                        ? 'bg-ny-guava text-ny-ink'
                        : 'border-[1.5px] border-ny-field bg-ny-card text-ny-text hover:border-ny-ink'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                        active
                          ? 'bg-ny-ink/15 text-ny-ink'
                          : 'bg-ny-track text-ny-muted'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="w-full sm:w-52">
              <RadixSelect
                size="sm"
                ariaLabel="Filter feature requests by area"
                value={featureAreaFilter}
                onValueChange={setFeatureAreaFilter}
                options={[
                  { value: 'all', label: 'All Product Areas' },
                  { value: 'general', label: 'General Workspace' },
                  { value: 'budgeting', label: 'Budgets & Safe-to-Spend' },
                  { value: 'transactions', label: 'Transactions & Imports' },
                  { value: 'analytics', label: 'Analytics & Net Worth' },
                  { value: 'ai_coach', label: 'AI Money Coach' },
                  { value: 'mobile', label: 'Mobile Experience' },
                  { value: 'integrations', label: 'Backups & Integrations' },
                ]}
              />
            </div>
          </div>

          {featuresQuery.isLoading ? (
            <div className="space-y-3">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-36 animate-pulse rounded-[22px] bg-ny-track"
                />
              ))}
            </div>
          ) : featureRequests.length === 0 ? (
            <div className="rounded-[22px] border border-dashed border-ny-field bg-ny-card p-8 text-center">
              <Lightbulb className="mx-auto h-8 w-8 text-ny-muted" />
              <h2 className="mt-2 font-display text-sm font-semibold text-ny-text">No feature requests in this view</h2>
              <p className="mt-1 text-xs text-ny-muted">
                User suggestions submitted via &ldquo;Feature Idea&rdquo; will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {featureRequests.map((item) => (
                <AdminFeatureRequestCard
                  key={item.id}
                  item={item}
                  onSave={handleSaveFeature}
                  onDelete={handleDeleteFeature}
                />
              ))}
            </div>
          )}
        </>
      )}

      <AnimatedModal open={Boolean(preview)} onClose={() => setPreview(null)} maxWidthClass="max-w-2xl">
        {preview && (
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="truncate font-display text-base font-semibold text-ny-text">
                Screenshot: #{preview.id} {preview.title}
              </h2>
              <button
                type="button"
                aria-label="Close screenshot preview"
                onClick={() => setPreview(null)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={`/api/bug-reports/${preview.id}/screenshot`}
              alt={`Screenshot for bug #${preview.id}`}
              className="max-h-[70dvh] w-full rounded-[16px] border border-ny-line object-contain"
            />
          </div>
        )}
      </AnimatedModal>
    </div>
  );
}
