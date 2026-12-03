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
      <div className="space-y-4 rounded-[22px] border border-ny-line bg-ny-card p-5 shadow-(--ny-shadow-card) sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-mint-soft text-ny-mint-text">
              <Activity className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-ny-text">Data Health &amp; Database Check</h2>
              <p className="text-xs text-ny-muted">
                Spot uncategorized items, orphaned transfer legs, stale FX rates, and verify database integrity.
              </p>
            </div>
          </div>

          <MotionButton
            type="button"
            disabled={maintBusy}
            onClick={() => void handleMaintenance()}
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 self-start rounded-full border-[1.5px] border-ny-mint bg-ny-mint-soft px-4 py-1.5 text-xs font-bold text-ny-mint-text transition-colors hover:bg-ny-mint hover:text-ny-ink disabled:opacity-50 sm:self-auto"
          >
            <Database className="h-3.5 w-3.5" />
            {maintBusy ? 'Checking...' : 'Run Database Health Check'}
          </MotionButton>
        </div>

        {maintMsg && (
          <div className="rounded-[14px] bg-ny-mint-soft px-3 py-2 text-xs font-semibold text-ny-mint-text">
            {maintMsg}
          </div>
        )}

        {healthLoading || !report ? (
          <div className="h-24 animate-pulse rounded-[16px] bg-ny-track" />
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-[18px] border border-ny-line bg-ny-bg/60 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ny-muted">
                  Uncategorized Items
                </span>
                {report.uncategorizedCount === 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-ny-mint-text" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-ny-pink-text" />
                )}
              </div>
              <div className="mt-1 font-display text-2xl font-semibold tabular-nums text-ny-text">{report.uncategorizedCount}</div>
              <Link
                href="/transactions"
                className="mt-1 inline-block text-[11px] font-bold text-ny-pink-text hover:underline"
              >
                Review in Spending →
              </Link>
            </div>

            <div className="rounded-[18px] border border-ny-line bg-ny-bg/60 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ny-muted">
                  Orphaned Transfers
                </span>
                {report.orphanedTransferCount === 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-ny-mint-text" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-ny-pink-text" />
                )}
              </div>
              <div className="mt-1 font-display text-2xl font-semibold tabular-nums text-ny-text">{report.orphanedTransferCount}</div>
              <p className="mt-1 text-[11px] text-ny-muted">
                Missing source or destination account
              </p>
            </div>

            <div className="rounded-[18px] border border-ny-line bg-ny-bg/60 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ny-muted">
                  Stale FX Rates (&gt;30d)
                </span>
                {report.staleFxCount === 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-ny-mint-text" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-ny-pink-text" />
                )}
              </div>
              <div className="mt-1 font-display text-2xl font-semibold tabular-nums text-ny-text">{report.staleFxCount}</div>
              <p className="mt-1 text-[11px] text-ny-muted">
                {report.staleFxCount > 0
                  ? report.staleFxCurrencies.map((c) => c.currency).join(', ')
                  : 'All exchange rates up to date'}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Opt-In Self-Hosted Webhook Notifications */}
      <div className="space-y-4 rounded-[22px] border border-ny-line bg-ny-card p-5 shadow-(--ny-shadow-card) sm:p-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-pink-soft text-ny-pink-text">
            <BellRing className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-ny-text">Self-Hosted Alert Webhooks (Opt-In)</h2>
            <p className="text-xs text-ny-muted">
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
              className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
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
              placeholder="e.g., http://ntfy.local/peeko"
              value={whUrl}
              onChange={(e) => setWhUrl(e.target.value)}
              className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 font-mono text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
            />
          </FormField>

          <FormField label="Access Token (optional)">
            <PasswordInput
              placeholder="Bearer or Gotify app token"
              value={whToken}
              onChange={setWhToken}
            />
          </FormField>

          <div className="flex min-h-11 items-center rounded-[14px] border border-ny-line bg-ny-bg/60 px-3 py-1">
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
              className="ny-press inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ny-guava px-4 py-2 text-xs font-bold text-ny-ink"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Webhook Target
            </MotionButton>
          </div>
        </form>

        {whError && (
          <div className="rounded-[14px] bg-ny-pink-soft px-3 py-2 text-xs font-semibold text-ny-pink-text">
            {whError}
          </div>
        )}
        {whStatus && (
          <div className="rounded-[14px] bg-ny-mint-soft px-3 py-2 text-xs font-semibold text-ny-mint-text">
            {whStatus}
          </div>
        )}

        {webhooks.length > 0 && (
          <div className="space-y-2">
            {webhooks.map((w) => (
              <div
                key={w.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-ny-line bg-ny-bg/60 p-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 font-bold text-ny-text">
                    <span>{w.name}</span>
                    <span className="rounded-full bg-ny-track px-2 py-0.5 text-[10px] font-bold text-ny-muted uppercase">
                      {w.provider}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        w.isEnabled
                          ? 'bg-ny-mint-soft text-ny-mint-text'
                          : 'bg-ny-track text-ny-muted'
                      }`}
                    >
                      {w.isEnabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                  <div className="mt-0.5 break-all text-[11px] text-ny-muted">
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
                    className="inline-flex min-h-10 items-center gap-1 rounded-full border-[1.5px] border-ny-field bg-ny-card px-3 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink disabled:opacity-50"
                  >
                    <Send className="h-3 w-3" />
                    {testingId === w.id ? 'Sending...' : 'Test'}
                  </MotionButton>
                  <button
                    type="button"
                    aria-label={`Delete webhook ${w.name}`}
                    onClick={() => void handleDeleteWebhook(w.id)}
                    className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text"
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
