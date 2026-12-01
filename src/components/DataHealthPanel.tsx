'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  BellRing,
  CheckCircle2,
  Database,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import type { DataHealthReport } from '@/lib/finance/data-health';
import { fetchJson, queryKeys } from '@/lib/query/keys';
import { useFinance } from './FinanceContext';
import { FormField, PasswordInput, RadixSelect, RadixSwitch } from './form';
import { MotionButton } from './MotionPrimitives';

interface WebhookTargetRow {
  id: number;
  name: string;
  provider: 'ntfy' | 'gotify' | 'generic';
  url: string;
  hasToken: boolean;
  isEnabled: boolean;
  lastSentAt: string | null;
  lastStatus: string;
  lastError: string;
}

export function DataHealthPanel() {
  const { activeProfileId } = useFinance();
  const queryClient = useQueryClient();

  const [maintBusy, setMaintBusy] = useState(false);
  const [maintMsg, setMaintMsg] = useState<string | null>(null);

  const [whName, setWhName] = useState('');
  const [whProvider, setWhProvider] = useState<'ntfy' | 'gotify' | 'generic'>('ntfy');
  const [whUrl, setWhUrl] = useState('');
  const [whToken, setWhToken] = useState('');
  const [whEnabled, setWhEnabled] = useState(false);
  const [whError, setWhError] = useState<string | null>(null);
  const [whStatus, setWhStatus] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<number | null>(null);

  const { data: healthData, isLoading: healthLoading } = useQuery({
    queryKey: queryKeys.dataHealth(activeProfileId),
    queryFn: () =>
      fetchJson<{ report: DataHealthReport }>(
        `/api/data-health?profileId=${activeProfileId}`
      ),
  });

  const { data: whData } = useQuery({
    queryKey: queryKeys.webhooks,
    queryFn: () => fetchJson<{ webhooks: WebhookTargetRow[] }>('/api/webhooks'),
  });

  const report = healthData?.report;
  const webhooks = whData?.webhooks ?? [];

  async function handleMaintenance() {
    setMaintBusy(true);
    setMaintMsg(null);
    try {
      const res = await fetch('/api/data-health/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'all' }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        integrityResult?: string;
        vacuumRan?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setMaintMsg(json.error || 'Database maintenance failed.');
        return;
      }
      setMaintMsg(json.integrityResult || 'PostgreSQL connection healthy & user ledger verified.');
      await queryClient.invalidateQueries({ queryKey: queryKeys.dataHealth(activeProfileId) });
    } finally {
      setMaintBusy(false);
    }
  }

  async function handleAddWebhook(e: React.FormEvent) {
    e.preventDefault();
    setWhError(null);
    setWhStatus(null);
    const res = await fetch('/api/webhooks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: whName.trim(),
        provider: whProvider,
        url: whUrl.trim(),
        token: whToken.trim(),
        isEnabled: whEnabled,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setWhError(json.error || 'Failed to add webhook.');
      return;
    }
    setWhName('');
    setWhUrl('');
    setWhToken('');
    setWhEnabled(false);
    setWhStatus('Webhook saved.');
    await queryClient.invalidateQueries({ queryKey: queryKeys.webhooks });
  }

  async function handleToggleWebhook(w: WebhookTargetRow, nextEnabled: boolean) {
    await fetch(`/api/webhooks/${w.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isEnabled: nextEnabled }),
    });
    await queryClient.invalidateQueries({ queryKey: queryKeys.webhooks });
  }

  async function handleTestWebhook(id: number) {
    setTestingId(id);
    setWhError(null);
    setWhStatus(null);
    try {
      const res = await fetch(`/api/webhooks/${id}/test`, { method: 'POST' });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setWhError(json.error || 'Test webhook delivery failed.');
      } else {
        setWhStatus('Test alert delivered.');
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.webhooks });
    } finally {
      setTestingId(null);
    }
  }

  async function handleDeleteWebhook(id: number) {
    await fetch(`/api/webhooks/${id}`, { method: 'DELETE' });
    await queryClient.invalidateQueries({ queryKey: queryKeys.webhooks });
  }

  return (
    <div className="space-y-6">
      {/* Data Health Check */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 shrink-0 text-emerald-500" />
            <div>
              <h2 className="text-base font-semibold">Data Health &amp; Database Check</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Spot uncategorized items, orphaned transfer legs, stale FX rates, and verify database integrity.
              </p>
            </div>
          </div>

          <MotionButton
            type="button"
            disabled={maintBusy}
            onClick={() => void handleMaintenance()}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
          >
            <Database className="h-3.5 w-3.5" />
            {maintBusy ? 'Checking...' : 'Run Database Health Check'}
          </MotionButton>
        </div>

        {maintMsg && (
          <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
            {maintMsg}
          </div>
        )}

        {healthLoading || !report ? (
          <div className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Uncategorized Items
                </span>
                {report.uncategorizedCount === 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-amber-500" />
                )}
              </div>
              <div className="mt-1 text-xl font-bold">{report.uncategorizedCount}</div>
              <Link
                href="/transactions"
                className="mt-1 inline-block text-[11px] font-semibold text-sky-600 hover:underline dark:text-sky-400"
              >
                Review in Spending →
              </Link>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Orphaned Transfers
                </span>
                {report.orphanedTransferCount === 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-rose-500" />
                )}
              </div>
              <div className="mt-1 text-xl font-bold">{report.orphanedTransferCount}</div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Missing source or destination account
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Stale FX Rates (&gt;30d)
                </span>
                {report.staleFxCount === 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-amber-500" />
                )}
              </div>
              <div className="mt-1 text-xl font-bold">{report.staleFxCount}</div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {report.staleFxCount > 0
                  ? report.staleFxCurrencies.map((c) => c.currency).join(', ')
                  : 'All exchange rates up to date'}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Opt-In Self-Hosted Webhook Notifications */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="flex items-center gap-2">
          <BellRing className="h-5 w-5 shrink-0 text-amber-500" />
          <div>
            <h2 className="text-base font-semibold">Self-Hosted Alert Webhooks (Opt-In)</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Disabled by default. Optionally send alert digests to ntfy, Gotify, or a generic LAN webhook.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddWebhook} className="grid gap-3 sm:grid-cols-2 sm:items-end">
          <FormField label="Target Name" required>
            <input
              type="text"
              required
              placeholder="e.g., Home ntfy"
              value={whName}
              onChange={(e) => setWhName(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
            />
          </FormField>

          <FormField label="Provider">
            <RadixSelect
              value={whProvider}
              onValueChange={(v) => setWhProvider(v as 'ntfy' | 'gotify' | 'generic')}
              options={[
                { value: 'ntfy', label: 'ntfy' },
                { value: 'gotify', label: 'Gotify' },
                { value: 'generic', label: 'Generic JSON Webhook' },
              ]}
            />
          </FormField>

          <FormField label="Webhook URL" required className="sm:col-span-2">
            <input
              type="url"
              required
              placeholder="e.g., http://ntfy.local/finsight"
              value={whUrl}
              onChange={(e) => setWhUrl(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-base text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
            />
          </FormField>

          <FormField label="Access Token (optional)">
            <PasswordInput
              placeholder="Bearer or Gotify app token"
              value={whToken}
              onChange={setWhToken}
            />
          </FormField>

          <div className="flex min-h-11 items-center rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1 dark:border-slate-800 dark:bg-slate-800/40">
            <RadixSwitch
              accent="sky"
              checked={whEnabled}
              onCheckedChange={setWhEnabled}
              label="Enable notifications for this target"
              className="w-full"
            />
          </div>

          <div className="sm:col-span-2">
            <MotionButton
              type="submit"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Webhook Target
            </MotionButton>
          </div>
        </form>

        {whError && (
          <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
            {whError}
          </div>
        )}
        {whStatus && (
          <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
            {whStatus}
          </div>
        )}

        {webhooks.length > 0 && (
          <div className="space-y-2">
            {webhooks.map((w) => (
              <div
                key={w.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                    <span>{w.name}</span>
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] uppercase dark:bg-slate-700">
                      {w.provider}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        w.isEnabled
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {w.isEnabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                  <div className="mt-0.5 break-all text-[11px] text-slate-500 dark:text-slate-400">
                    {w.url} · Last: {w.lastStatus}
                    {w.lastError ? ` (${w.lastError})` : ''}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <RadixSwitch
                    accent="sky"
                    checked={w.isEnabled}
                    onCheckedChange={(v) => void handleToggleWebhook(w, v)}
                    label="Enabled"
                  />
                  <MotionButton
                    type="button"
                    disabled={testingId === w.id || !w.isEnabled}
                    onClick={() => void handleTestWebhook(w.id)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Send className="h-3 w-3" />
                    {testingId === w.id ? 'Sending...' : 'Test'}
                  </MotionButton>
                  <button
                    type="button"
                    aria-label={`Delete webhook ${w.name}`}
                    onClick={() => void handleDeleteWebhook(w.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
