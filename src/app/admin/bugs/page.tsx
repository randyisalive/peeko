'use client';

import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bug,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance } from '@/components/FinanceContext';
import { AnimatedModal, MotionButton } from '@/components/MotionPrimitives';
import { FormField, RadixSelect } from '@/components/form';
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

interface BugCounts {
  all: number;
  open: number;
  in_progress: number;
  resolved: number;
  closed: number;
}

const SEVERITY_COLORS: Record<string, string> = {
  low: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  medium: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  high: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  critical: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
};

const STATUS_COLORS: Record<string, string> = {
  open: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  in_progress: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  resolved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  closed: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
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
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-slate-400">#{report.id}</span>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {report.title}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                SEVERITY_COLORS[report.severity] || SEVERITY_COLORS.medium
              }`}
            >
              {report.severity}
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {report.category}
            </span>
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                STATUS_COLORS[report.status] || STATUS_COLORS.open
              }`}
            >
              {report.status.replace('_', ' ')}
            </span>
          </div>
        </div>

        <div className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400 sm:text-right">
          <div>{new Date(report.createdAt).toLocaleString()}</div>
          <div className="truncate font-medium text-slate-700 dark:text-slate-200">
            {report.reporterName ? `${report.reporterName} · ` : ''}
            {report.reporterEmail}
          </div>
        </div>
      </div>

      <p className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-200">
        {report.description}
      </p>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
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
        {report.userAgent && <span className="truncate max-w-full">UA: {report.userAgent}</span>}
      </div>

      {report.hasScreenshot && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onPreviewScreenshot(report.id, report.title)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 sm:min-h-9"
          >
            Preview Screenshot ({report.screenshotFileName || 'image'})
          </button>
          <a
            href={`/api/bug-reports/${report.id}/screenshot`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 sm:min-h-9"
          >
            Open Raw
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 dark:border-slate-800 sm:grid-cols-[180px_1fr]">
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
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
          />
        </FormField>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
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
              className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-rose-200 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/50 sm:min-h-9"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void onDelete(report.id)}
                className="min-h-11 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500 sm:min-h-9"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-11 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300 sm:min-h-9"
              >
                Cancel
              </button>
            </div>
          )}

          <MotionButton
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="min-h-11 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-60 sm:min-h-9"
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
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'in_progress' | 'resolved' | 'closed'>('all');
  const [preview, setPreview] = useState<{ id: number; title: string } | null>(null);

  const bugsQuery = useQuery({
    queryKey: queryKeys.adminBugReports(statusFilter),
    queryFn: () =>
      fetchJson<{ reports: AdminBugReport[]; counts: BugCounts }>(
        `/api/admin/bug-reports?status=${encodeURIComponent(statusFilter)}`
      ),
    enabled: Boolean(user?.isAdmin),
  });

  if (!user?.isAdmin) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-xs dark:border-rose-900/60 dark:bg-slate-900">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-3 text-lg font-bold">Admin Access Required</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Only accounts listed in the server <code>ADMIN_EMAILS</code> allowlist can access the Admin Bug Reports Inbox.
        </p>
      </div>
    );
  }

  const reports = bugsQuery.data?.reports ?? [];
  const counts = bugsQuery.data?.counts ?? {
    all: 0,
    open: 0,
    in_progress: 0,
    resolved: 0,
    closed: 0,
  };

  async function handleSaveReport(
    id: number,
    status: AdminBugReport['status'],
    adminNotes: string
  ) {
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

  async function handleDeleteReport(id: number) {
    const res = await fetch(`/api/admin/bug-reports/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await queryClient.invalidateQueries({ queryKey: ['adminBugReports'] });
      await queryClient.invalidateQueries({ queryKey: queryKeys.bugReports });
    }
  }

  const filterTabs: Array<{ key: typeof statusFilter; label: string; count: number }> = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'open', label: 'Open', count: counts.open },
    { key: 'in_progress', label: 'In Progress', count: counts.in_progress },
    { key: 'resolved', label: 'Resolved', count: counts.resolved },
    { key: 'closed', label: 'Closed', count: counts.closed },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Admin Bug Reports Inbox</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Review incoming issues submitted by FinSight users, inspect screenshots, and update resolution status.
          </p>
        </div>

        <MotionButton
          type="button"
          onClick={() => void bugsQuery.refetch()}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:min-h-10"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${bugsQuery.isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </MotionButton>
      </div>

      <div className="flex flex-wrap gap-2">
        {filterTabs.map((tab) => {
          const active = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:min-h-9 ${
                active
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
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
            <div key={n} className="h-36 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
          <Bug className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-2 text-sm font-semibold">No bug reports in this view</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Reports submitted via &ldquo;Report Bug&rdquo; will appear here for triage.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reports.map((report) => (
            <AdminBugReportCard
              key={report.id}
              report={report}
              onSave={handleSaveReport}
              onDelete={handleDeleteReport}
              onPreviewScreenshot={(id, title) => setPreview({ id, title })}
            />
          ))}
        </div>
      )}

      <AnimatedModal open={Boolean(preview)} onClose={() => setPreview(null)} maxWidthClass="max-w-2xl">
        {preview && (
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="truncate text-base font-semibold">
                Screenshot: #{preview.id} {preview.title}
              </h2>
              <button
                type="button"
                aria-label="Close screenshot preview"
                onClick={() => setPreview(null)}
                className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={`/api/bug-reports/${preview.id}/screenshot`}
              alt={`Screenshot for bug #${preview.id}`}
              className="max-h-[70dvh] w-full rounded-xl border border-slate-200 object-contain dark:border-slate-800"
            />
          </div>
        )}
      </AnimatedModal>
    </div>
  );
}
