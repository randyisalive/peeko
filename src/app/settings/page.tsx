'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bug,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Copy,
  Download,
  Info,
  Lightbulb,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { APP_VERSION, getSupportEmail } from '@/lib/app/releases';
import { useFinance } from '@/components/FinanceContext';
import { DataHealthPanel } from '@/components/DataHealthPanel';
import { MotionButton } from '@/components/MotionPrimitives';
import {
  FileDropzone,
  FormField,
  PasswordInput,
  PercentInput,
  RadixSegmentedControl,
  RadixSelect,
  RadixSwitch,
} from '@/components/form';
import { CURRENCIES } from '@/lib/finance/currency';
import { fetchJson, queryKeys } from '@/lib/query/keys';

interface SyncTargetItem {
  id: number;
  name: string;
  targetType: 'webdav' | 's3' | 'google_drive';
  endpointUrl: string;
  bucketOrPath: string;
  username: string;
  hasSecret: boolean;
  encryptBackup: boolean;
  schedule: string;
  lastSyncedAt: string | null;
  lastStatus: string;
  lastError: string;
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const {
    user,
    signOut,
    settings,
    refreshSettings,
    refreshRouterHealth,
    setThemePreference,
    bumpDataVersion,
    openOnboarding,
    openBugReport,
    openFeatureRequest,
    openChangelog,
  } = useFinance();

  const [currency, setCurrency] = useState('USD');
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>('system');
  const [efMonths, setEfMonths] = useState(6);
  const [needsPct, setNeedsPct] = useState(50);
  const [wantsPct, setWantsPct] = useState(30);
  const [savingsPct, setSavingsPct] = useState(20);

  const [baseUrl, setBaseUrl] = useState('http://localhost:20128/v1');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [fastModel, setFastModel] = useState('');
  const [reasoningModel, setReasoningModel] = useState('');
  const [visionModel, setVisionModel] = useState('');
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [seedBusy, setSeedBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [includeAttachments, setIncludeAttachments] = useState(false);
  const [selectedBackupFile, setSelectedBackupFile] = useState<string | null>(null);

  // Sync Target state
  const { data: syncData } = useQuery({
    queryKey: queryKeys.syncTargets,
    queryFn: () => fetchJson<{ targets: SyncTargetItem[] }>('/api/sync'),
  });
  const syncTargets = syncData?.targets ?? [];

  const [syncName, setSyncName] = useState('');
  const [syncType, setSyncType] = useState<'webdav' | 's3' | 'google_drive'>('google_drive');
  const [syncEndpoint, setSyncEndpoint] = useState('');
  const [syncPath, setSyncPath] = useState('');
  const [syncUser, setSyncUser] = useState('');
  const [syncSecret, setSyncSecret] = useState('');
  const [syncEncrypt, setSyncEncrypt] = useState(true);
  const [syncSchedule, setSyncSchedule] = useState<'manual' | 'daily' | 'weekly'>('manual');
  const [gdriveMode, setGdriveMode] = useState<'oauth' | 'service_account'>('oauth');
  const [gdrivePassphrase, setGdrivePassphrase] = useState('');
  const [connectingGdrive, setConnectingGdrive] = useState(false);
  const [copiedGdriveRedirect, setCopiedGdriveRedirect] = useState(false);
  const [syncMsg, setSyncMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const syncSectionRef = useRef<HTMLElement | null>(null);
  const [runningSyncId, setRunningSyncId] = useState<number | null>(null);
  const [checkingDueSync, setCheckingDueSync] = useState(false);
  const [showAdvancedAi, setShowAdvancedAi] = useState(false);
  const [copiedSupportEmail, setCopiedSupportEmail] = useState(false);
  const supportEmail = getSupportEmail();

  async function handleCopySupportEmail() {
    try {
      await navigator.clipboard.writeText(supportEmail);
      setCopiedSupportEmail(true);
      setTimeout(() => setCopiedSupportEmail(false), 2000);
    } catch {
      // Fallback ignored if clipboard permissions unavailable
    }
  }

  async function handleCopyGdriveRedirect(uri: string) {
    try {
      await navigator.clipboard.writeText(uri);
      setCopiedGdriveRedirect(true);
      setTimeout(() => setCopiedGdriveRedirect(false), 2000);
    } catch {
      // Fallback ignored if clipboard permissions unavailable
    }
  }

  const {
    data: gdriveStatus,
    isLoading: gdriveStatusLoading,
    isError: gdriveStatusError,
  } = useQuery({
    queryKey: ['gdriveStatus'] as const,
    queryFn: () =>
      fetchJson<{ oauthConfigured: boolean; redirectUri: string }>(
        '/api/sync/google-drive/status'
      ),
    enabled: syncType === 'google_drive',
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const gdrive = sp.get('gdrive');
    const gdriveErr = sp.get('gdrive_error');
    if (gdrive === 'connected') {
      setSyncMsg({ ok: true, text: 'Google Drive connected and added as a backup destination.' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.syncTargets });
      window.history.replaceState({}, '', '/settings');
      syncSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (gdriveErr) {
      setSyncMsg({ ok: false, text: gdriveErr });
      window.history.replaceState({}, '', '/settings');
      syncSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [queryClient]);

  useEffect(() => {
    if (!settings) return;
    setCurrency(settings.currency);
    setTheme(settings.theme);
    setEfMonths(settings.emergencyFundTargetMonths);
    setNeedsPct(settings.needsTargetPct);
    setWantsPct(settings.wantsTargetPct);
    setSavingsPct(settings.savingsTargetPct);
    setBaseUrl(settings.nineRouterBaseUrl);
    setApiKey(settings.hasApiKey ? settings.maskedApiKey : '');
    setModel(settings.nineRouterModel);
    setFastModel(settings.nineRouterFastModel || '');
    setReasoningModel(settings.nineRouterReasoningModel || '');
    setVisionModel(settings.nineRouterVisionModel || '');
  }, [settings]);

  async function handleTestConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/ai/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseUrl, apiKey }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        models?: Array<{ id: string }>;
        latencyMs?: number;
        error?: string;
      };
      if (json.ok) {
        const ids = (json.models || []).map((m) => m.id);
        setAvailableModels(ids);
        if (!model && ids.length > 0) setModel(ids[0]);
        setTestResult({
          ok: true,
          message: `Connected in ${json.latencyMs ?? 0}ms! Found ${ids.length} model(s)/combo(s).`,
        });
      } else {
        setTestResult({
          ok: false,
          message: json.error || 'Could not connect to 9Router.',
        });
      }
      await refreshRouterHealth();
    } finally {
      setTesting(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currency,
          theme,
          emergencyFundTargetMonths: efMonths,
          needsTargetPct: needsPct,
          wantsTargetPct: wantsPct,
          savingsTargetPct: savingsPct,
          nineRouterBaseUrl: baseUrl,
          nineRouterApiKey: apiKey,
          nineRouterModel: model,
          nineRouterFastModel: fastModel,
          nineRouterReasoningModel: reasoningModel,
          nineRouterVisionModel: visionModel,
        }),
      });
      if (res.ok) {
        await setThemePreference(theme);
        await refreshSettings();
        await refreshRouterHealth();
        bumpDataVersion();
        setSavedMsg('Settings saved.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleResetAllData() {
    setSeedBusy(true);
    setSavedMsg(null);
    try {
      const res = await fetch('/api/seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset' }),
      });
      if (res.ok) {
        bumpDataVersion();
        setConfirmReset(false);
        setSavedMsg('All financial data has been reset.');
      }
    } finally {
      setSeedBusy(false);
    }
  }

  async function handleExportBackup() {
    setSavedMsg(null);
    const res = await fetch('/api/backup/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        passphrase: backupPassphrase.trim(),
        includeAttachments,
      }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setSavedMsg(err.error || 'Failed to export backup.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateTag = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = backupPassphrase.trim()
      ? `finsight-backup-${dateTag}.enc.json`
      : `finsight-backup-${dateTag}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleRestoreBackupFile(file: File) {
    setSelectedBackupFile(file.name);
    setRestoring(true);
    setSavedMsg(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          backup: parsed,
          passphrase: backupPassphrase.trim(),
        }),
      });
      if (res.ok) {
        await refreshSettings();
        bumpDataVersion();
        setSavedMsg('Backup restored successfully.');
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setSavedMsg(err.error || 'Failed to restore backup.');
      }
    } catch {
      setSavedMsg('Invalid backup JSON file.');
    } finally {
      setRestoring(false);
    }
  }

  async function handleAddSyncTarget(e: React.FormEvent) {
    e.preventDefault();
    setSyncMsg(null);
    if (syncType === 'google_drive' && gdriveMode === 'oauth') {
      await handleConnectGoogleDriveOAuth();
      return;
    }
    if (!syncName.trim()) return;
    if (syncType !== 'google_drive' && !syncPath.trim()) return;

    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: syncName.trim(),
        targetType: syncType,
        endpointUrl: syncEndpoint.trim(),
        bucketOrPath: syncPath.trim(),
        username: syncUser.trim(),
        secret: syncSecret.trim(),
        backupPassphrase: syncType === 'google_drive' ? gdrivePassphrase.trim() : '',
        encryptBackup: syncEncrypt,
        schedule: syncSchedule,
      }),
    });
    if (res.ok) {
      setSyncName('');
      setSyncEndpoint('');
      setSyncUser('');
      setSyncSecret('');
      setGdrivePassphrase('');
      setSyncSchedule('manual');
      setSyncMsg({ ok: true, text: 'Backup destination added.' });
      await queryClient.invalidateQueries({ queryKey: queryKeys.syncTargets });
    } else {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setSyncMsg({ ok: false, text: err.error || 'Failed to add backup destination.' });
    }
  }

  async function handleConnectGoogleDriveOAuth() {
    setSyncMsg(null);
    if (syncEncrypt && gdrivePassphrase.trim().length < 4) {
      setSyncMsg({
        ok: false,
        text: 'Enter a backup password (min 4 characters) or turn off backup lock first.',
      });
      return;
    }
    setConnectingGdrive(true);
    let navigating = false;
    try {
      const res = await fetch('/api/sync/google-drive/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: syncName.trim() || 'Google Drive',
          folderId: syncPath.trim(),
          encryptBackup: syncEncrypt,
          schedule: syncSchedule,
          passphrase: gdrivePassphrase.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        authUrl?: string;
        error?: string;
      };
      if (!res.ok || !json.authUrl) {
        setSyncMsg({
          ok: false,
          text: json.error || 'Could not start Google Drive connection. Please try again.',
        });
        return;
      }
      navigating = true;
      window.location.assign(json.authUrl);
    } catch {
      setSyncMsg({
        ok: false,
        text: 'Network error while starting Google Drive connection.',
      });
    } finally {
      if (!navigating) {
        setConnectingGdrive(false);
      }
    }
  }

  async function handleChangeSyncSchedule(
    id: number,
    schedule: 'manual' | 'daily' | 'weekly'
  ) {
    await fetch(`/api/sync/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ schedule }),
    });
    await queryClient.invalidateQueries({ queryKey: queryKeys.syncTargets });
  }

  async function handleCheckDueSync() {
    setCheckingDueSync(true);
    setSavedMsg(null);
    try {
      const res = await fetch('/api/sync/check-due', { method: 'POST' });
      const json = (await res.json()) as {
        checked?: number;
        ran?: number;
        error?: string;
      };
      if (res.ok) {
        setSavedMsg(
          `Checked ${json.checked ?? 0} destination(s); ran ${json.ran ?? 0} due backup(s).`
        );
      } else {
        setSavedMsg(json.error || 'Could not check scheduled backups.');
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.syncTargets });
    } finally {
      setCheckingDueSync(false);
    }
  }

  async function handleRunSync(id: number) {
    setRunningSyncId(id);
    setSavedMsg(null);
    try {
      const res = await fetch(`/api/sync/${id}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passphrase: backupPassphrase.trim() || undefined }),
      });
      const json = (await res.json()) as { ok?: boolean; location?: string; error?: string };
      if (res.ok) {
        setSavedMsg(`Synced backup to ${json.location}`);
      } else {
        setSavedMsg(json.error || 'Sync failed.');
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.syncTargets });
    } finally {
      setRunningSyncId(null);
    }
  }

  async function handleDeleteSync(id: number) {
    await fetch(`/api/sync/${id}`, { method: 'DELETE' });
    await queryClient.invalidateQueries({ queryKey: queryKeys.syncTargets });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Choose your currency and theme, connect your AI assistant, set an app lock, and back up your data.
        </p>
      </div>

      <AnimatePresence>
        {savedMsg && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          >
            <CheckCircle2 className="h-4 w-4" />
            {savedMsg}
          </motion.div>
        )}
      </AnimatePresence>

      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* General Preferences */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <h2 className="text-base font-semibold">Currency, Theme &amp; Money Goals</h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-3 sm:items-end">
            <FormField label="Currency">
              <RadixSelect
                value={currency}
                onValueChange={setCurrency}
                options={Object.values(CURRENCIES).map((c) => ({
                  value: c.code,
                  label: `${c.code} (${c.symbol}) — ${c.name}`,
                }))}
              />
            </FormField>

            <FormField label="Theme">
              <RadixSegmentedControl
                layoutId="settings-theme-seg"
                fullWidth
                value={theme}
                onValueChange={setTheme}
                options={[
                  { value: 'system', label: 'System' },
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' },
                ]}
              />
            </FormField>

            <FormField label="Emergency Backup Goal (Months)">
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={36}
                value={efMonths}
                onChange={(e) => setEfMonths(Number(e.target.value))}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base tabular-nums text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
              />
            </FormField>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3 sm:items-end">
            <FormField label="Essentials Goal (%)">
              <PercentInput
                value={String(needsPct)}
                onChange={(v) => setNeedsPct(Math.min(100, parseInt(v || '0', 10) || 0))}
              />
            </FormField>
            <FormField label="Fun & Extras Goal (%)">
              <PercentInput
                value={String(wantsPct)}
                onChange={(v) => setWantsPct(Math.min(100, parseInt(v || '0', 10) || 0))}
              />
            </FormField>
            <FormField label="Savings & Debt Goal (%)">
              <PercentInput
                value={String(savingsPct)}
                onChange={(v) => setSavingsPct(Math.min(100, parseInt(v || '0', 10) || 0))}
              />
            </FormField>
          </div>
        </div>

        {/* AI Connection (9Router) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">AI Connection (9Router)</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Connect your local 9Router AI service to unlock money checkups, chat, auto-sorting, and receipt scanning.
              </p>
            </div>
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/70"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${testing ? 'animate-spin' : ''}`} />
              {testing ? 'Testing...' : 'Test Connection'}
            </button>
          </div>

          {testResult && (
            <div
              className={`mt-4 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                testResult.ok
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
              }`}
            >
              {testResult.ok ? <Wifi className="h-4 w-4 shrink-0" /> : <WifiOff className="h-4 w-4 shrink-0" />}
              <span className="min-w-0 break-words">{testResult.message}</span>
            </div>
          )}

          <div className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
              <FormField label="Server URL" required>
                <input
                  type="url"
                  required
                  placeholder="http://localhost:20128/v1"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
                />
              </FormField>
              <FormField label="API Key (optional)">
                <PasswordInput
                  placeholder="Paste API key if needed"
                  value={apiKey}
                  onChange={setApiKey}
                />
              </FormField>
            </div>

            {availableModels.length > 0 && (
              <FormField label="Choose an Available AI Model">
                <RadixSelect
                  value={availableModels.includes(model) ? model : ''}
                  onValueChange={(val) => {
                    if (val) setModel(val);
                  }}
                  placeholder="Select a model..."
                  options={[
                    { value: '', label: 'Select a model...' },
                    ...availableModels.map((m) => ({ value: m, label: m })),
                  ]}
                />
              </FormField>
            )}

            <FormField label="Default AI Model">
              <input
                type="text"
                placeholder="e.g., combo-smart"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
              />
            </FormField>

            <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowAdvancedAi((v) => !v)}
                className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              >
                {showAdvancedAi ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
                Advanced AI model settings
              </button>

              {showAdvancedAi && (
                <div className="mt-3 grid gap-3 sm:grid-cols-3 sm:items-end">
                  <FormField label="Quick Model (for sorting transactions)">
                    <input
                      type="text"
                      placeholder="Uses default model"
                      value={fastModel}
                      onChange={(e) => setFastModel(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
                    />
                  </FormField>
                  <FormField label="Smart Model (for checkups & chat)">
                    <input
                      type="text"
                      placeholder="Uses default model"
                      value={reasoningModel}
                      onChange={(e) => setReasoningModel(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
                    />
                  </FormField>
                  <FormField label="Photo Model (for scanning receipts)">
                    <input
                      type="text"
                      placeholder="Uses default model"
                      value={visionModel}
                      onChange={(e) => setVisionModel(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
                    />
                  </FormField>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <MotionButton
            type="submit"
            disabled={saving}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-60 sm:w-auto"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </MotionButton>
        </div>
      </form>

      {/* Account & Session */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <UserCheck className="h-5 w-5 shrink-0 text-sky-500" />
            <div>
              <h2 className="text-base font-semibold">Account &amp; Session</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Your financial ledger is private and tied to your Google account.
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            Signed in with Google
          </span>
        </div>

        {user && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex min-w-0 items-center gap-3">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  referrerPolicy="no-referrer"
                  className="h-10 w-10 shrink-0 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-600 text-sm font-bold text-white">
                  {(user.name || user.email).charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {user.name}
                </div>
                <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {user.email}
                </div>
              </div>
            </div>

            <MotionButton
              type="button"
              onClick={() => void signOut()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/80"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </MotionButton>
          </div>
        )}
      </div>

      {/* Backups & Sample Data */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div>
          <h2 className="text-base font-semibold">Backups &amp; Sample Data</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Add an optional password to lock your backup file so nobody else can read it.
          </p>
        </div>

        <FormField label="Backup Password (optional)">
          <PasswordInput
            placeholder="Optional backup password (at least 4 characters)"
            value={backupPassphrase}
            onChange={setBackupPassphrase}
          />
        </FormField>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
          <RadixSwitch
            accent="sky"
            checked={includeAttachments}
            onCheckedChange={setIncludeAttachments}
            label="Include receipt attachments in backup"
            description="Embeds local receipt photos and PDFs inside the backup file (increases file size)"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <MotionButton
            type="button"
            onClick={handleExportBackup}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-4 w-4" />
            {backupPassphrase.trim() ? 'Download Locked Backup' : 'Download Backup'}
          </MotionButton>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/80"
            >
              <Trash2 className="h-4 w-4" />
              Clear All Data
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={seedBusy}
                onClick={handleResetAllData}
                className="min-h-10 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Yes, Erase Everything
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-10 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        <FormField label="Restore from Backup">
          <FileDropzone
            accept=".json,application/json"
            onFileSelect={handleRestoreBackupFile}
            selectedFileName={selectedBackupFile}
            busy={restoring}
            busyLabel="Restoring backup..."
            label="Drop or tap to restore a backup file"
            hint="Accepts .json or password-locked .enc.json files"
          />
        </FormField>
      </div>

      {/* Guided Setup */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 shrink-0 text-sky-500" />
            <div>
              <h2 className="text-base font-semibold">Guided Setup</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Re-run the 3-step setup wizard to adjust your starter accounts or budget template.
              </p>
            </div>
          </div>
          <MotionButton
            type="button"
            onClick={openOnboarding}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Run 1-Minute Setup Wizard
          </MotionButton>
        </div>
      </div>

      {/* Auto-Backup Folders & Cloud Sync */}
      <section
        ref={syncSectionRef}
        className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CloudUpload className="h-5 w-5 shrink-0 text-indigo-500" />
            <div>
              <h2 className="text-base font-semibold">Auto-Backup Folders &amp; Cloud Sync</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Save backup copies to a synced folder on your computer or your own cloud storage (WebDAV or S3).
              </p>
            </div>
          </div>
          {syncTargets.length > 0 && (
            <MotionButton
              type="button"
              disabled={checkingDueSync}
              onClick={() => void handleCheckDueSync()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingDueSync ? 'animate-spin' : ''}`} />
              {checkingDueSync ? 'Running...' : 'Run Due Backups Now'}
            </MotionButton>
          )}
        </div>

        <form onSubmit={handleAddSyncTarget} className="mt-4 grid gap-3 sm:grid-cols-2 sm:items-end">
          <FormField label="Backup Name" required={syncType !== 'google_drive' || gdriveMode === 'service_account'}>
            <input
              type="text"
              required={syncType !== 'google_drive' || gdriveMode === 'service_account'}
              placeholder={syncType === 'google_drive' ? 'e.g., My Google Drive' : 'e.g., Cloud Backup'}
              value={syncName}
              onChange={(e) => setSyncName(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
            />
          </FormField>
          <FormField label="Storage Type">
            <RadixSelect
              value={syncType}
              onValueChange={(v) => {
                const next = v as 'webdav' | 's3' | 'google_drive';
                setSyncType(next);
                setSyncMsg(null);
              }}
              options={[
                { value: 'google_drive', label: 'Google Drive (Cloud Auto-Backup)' },
                { value: 'webdav', label: 'WebDAV (Nextcloud / OwnCloud)' },
                { value: 's3', label: 'S3 Cloud Storage (MinIO / R2)' },
              ]}
            />
          </FormField>

          {syncType === 'google_drive' ? (
            <>
              <div className="sm:col-span-2">
                <RadixSegmentedControl
                  layoutId="gdrive-auth-mode"
                  size="sm"
                  ariaLabel="Google Drive authentication method"
                  value={gdriveMode}
                  onValueChange={(v) => setGdriveMode(v as 'oauth' | 'service_account')}
                  options={[
                    { value: 'oauth', label: 'OAuth Sign-In' },
                    { value: 'service_account', label: 'Service Account JSON' },
                  ]}
                />
              </div>

              {gdriveMode === 'oauth' && (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300 sm:col-span-2">
                  {gdriveStatusLoading ? (
                    <p className="text-slate-500 dark:text-slate-400">
                      Checking Google Drive OAuth configuration...
                    </p>
                  ) : gdriveStatusError ? (
                    <p className="font-semibold text-rose-600 dark:text-rose-400">
                      Could not check Google Drive OAuth status. Refresh the page or use Service Account JSON.
                    </p>
                  ) : gdriveStatus?.oauthConfigured ? (
                    <p>
                      Google OAuth is ready. Clicking <strong>Connect Google Drive</strong> grants
                      access only to backup files created by FinSight (<code>drive.file</code> scope).
                    </p>
                  ) : (
                    <p className="font-semibold text-amber-700 dark:text-amber-300">
                      Add <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> to your <code>.env</code> to enable browser sign-in (or switch to Service Account JSON).
                    </p>
                  )}

                  {gdriveStatus?.redirectUri && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white/80 px-2.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-900/60">
                      <div className="min-w-0 flex-1">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          Authorized redirect URI:{' '}
                        </span>
                        <code className="break-all text-slate-800 dark:text-slate-200">
                          {gdriveStatus.redirectUri}
                        </code>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyGdriveRedirect(gdriveStatus.redirectUri)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Copy className="h-3 w-3" />
                        {copiedGdriveRedirect ? 'Copied' : 'Copy URI'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <FormField
                label="Google Drive Folder ID (optional)"
                hint={
                  gdriveMode === 'service_account'
                    ? 'Required for Service Accounts: share a Drive folder with the service account email as Editor and paste its ID.'
                    : 'Leave blank to save in Drive root, or paste the folder ID from its URL.'
                }
                className="sm:col-span-2"
              >
                <input
                  type="text"
                  placeholder="e.g., 1AbCdefGhIjKlMnOpQrStUvWxYz"
                  value={syncPath}
                  onChange={(e) => setSyncPath(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
                />
              </FormField>

              {gdriveMode === 'service_account' && (
                <FormField
                  label="Service Account JSON Key"
                  required
                  className="sm:col-span-2"
                >
                  <textarea
                    required
                    rows={4}
                    placeholder='{"type":"service_account","client_email":"...","private_key":"..."}'
                    value={syncSecret}
                    onChange={(e) => setSyncSecret(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
                  />
                </FormField>
              )}

              <FormField label="Backup Password (if locked)">
                <PasswordInput
                  placeholder="Min 4 chars to encrypt backups"
                  value={gdrivePassphrase}
                  onChange={setGdrivePassphrase}
                />
              </FormField>

              <div className="flex items-end">
                <div className="flex min-h-11 w-full items-center rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1 dark:border-slate-800 dark:bg-slate-800/40">
                  <RadixSwitch
                    accent="indigo"
                    checked={syncEncrypt}
                    onCheckedChange={setSyncEncrypt}
                    label="Lock backup with password"
                    className="w-full"
                  />
                </div>
              </div>

              <FormField label="Auto-Backup Schedule" className="sm:col-span-2">
                <RadixSelect
                  value={syncSchedule}
                  onValueChange={(v) => setSyncSchedule(v as 'manual' | 'daily' | 'weekly')}
                  options={[
                    { value: 'manual', label: 'Manual only' },
                    { value: 'daily', label: 'Automatic — Daily (runs in background)' },
                    { value: 'weekly', label: 'Automatic — Weekly (runs in background)' },
                  ]}
                />
              </FormField>

              <div className="sm:col-span-2">
                {gdriveMode === 'oauth' ? (
                  <MotionButton
                    type="submit"
                    disabled={
                      connectingGdrive || gdriveStatusLoading || !gdriveStatus?.oauthConfigured
                    }
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    <CloudUpload className="h-3.5 w-3.5" />
                    {connectingGdrive ? 'Connecting...' : 'Connect Google Drive'}
                  </MotionButton>
                ) : (
                  <MotionButton
                    type="submit"
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Google Drive Destination
                  </MotionButton>
                )}
              </div>
            </>
          ) : (
            <>
              <FormField label="Server Address" required className="sm:col-span-2">
                <input
                  type="url"
                  required
                  placeholder="e.g., https://nas.local/remote.php/dav/files/user"
                  value={syncEndpoint}
                  onChange={(e) => setSyncEndpoint(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
                />
              </FormField>

              <FormField
                label={syncType === 's3' ? 'Bucket Name' : 'Remote Folder (optional)'}
                required={syncType === 's3'}
              >
                <input
                  type="text"
                  required={syncType === 's3'}
                  placeholder={syncType === 's3' ? 'Bucket name' : 'Remote folder'}
                  value={syncPath}
                  onChange={(e) => setSyncPath(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
                />
              </FormField>

              <FormField label={syncType === 's3' ? 'Access Key ID' : 'Username (optional)'}>
                <input
                  type="text"
                  placeholder={syncType === 's3' ? 'Access Key ID' : 'Username'}
                  value={syncUser}
                  onChange={(e) => setSyncUser(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
                />
              </FormField>

              <FormField
                label={syncType === 's3' ? 'Secret Access Key' : 'Password'}
              >
                <PasswordInput
                  placeholder="Optional secret or password"
                  value={syncSecret}
                  onChange={setSyncSecret}
                />
              </FormField>

              <div className="flex items-end">
                <div className="flex min-h-11 w-full items-center rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1 dark:border-slate-800 dark:bg-slate-800/40">
                  <RadixSwitch
                    accent="indigo"
                    checked={syncEncrypt}
                    onCheckedChange={setSyncEncrypt}
                    label="Lock backup with password"
                    className="w-full"
                  />
                </div>
              </div>

              <FormField label="Auto-Backup Schedule" className="sm:col-span-2">
                <RadixSelect
                  value={syncSchedule}
                  onValueChange={(v) => setSyncSchedule(v as 'manual' | 'daily' | 'weekly')}
                  options={[
                    { value: 'manual', label: 'Manual only' },
                    { value: 'daily', label: 'Automatic — Daily (runs in background)' },
                    { value: 'weekly', label: 'Automatic — Weekly (runs in background)' },
                  ]}
                />
              </FormField>

              <div className="sm:col-span-2">
                <MotionButton
                  type="submit"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Backup Destination
                </MotionButton>
              </div>
            </>
          )}
        </form>

        {syncMsg && (
          <div
            className={`mt-3 rounded-xl px-3 py-2 text-xs font-medium ${
              syncMsg.ok
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
            }`}
          >
            {syncMsg.text}
          </div>
        )}

        {syncTargets.length > 0 && (
          <div className="mt-4 space-y-2">
            {syncTargets.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/60"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                    <span>{t.name}</span>
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] uppercase dark:bg-slate-700">
                      {t.targetType.replace('_', ' ')}
                    </span>
                    {t.encryptBackup && (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                        Password Locked
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 break-all text-[11px] text-slate-500 dark:text-slate-400">
                    {t.endpointUrl ? `${t.endpointUrl} / ` : ''}
                    {t.bucketOrPath} · Last: {t.lastStatus}{' '}
                    {t.lastSyncedAt ? `(${new Date(t.lastSyncedAt).toLocaleString()})` : ''}
                  </div>
                  {t.lastError && <div className="text-[11px] text-rose-500">{t.lastError}</div>}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <div className="w-28">
                    <RadixSelect
                      size="sm"
                      ariaLabel={`Schedule for ${t.name}`}
                      value={t.schedule || 'manual'}
                      onValueChange={(v) =>
                        void handleChangeSyncSchedule(
                          t.id,
                          v as 'manual' | 'daily' | 'weekly'
                        )
                      }
                      options={[
                        { value: 'manual', label: 'Manual' },
                        { value: 'daily', label: 'Daily' },
                        { value: 'weekly', label: 'Weekly' },
                      ]}
                    />
                  </div>
                  <MotionButton
                    type="button"
                    disabled={runningSyncId === t.id}
                    onClick={() => handleRunSync(t.id)}
                    className="min-h-9 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                  >
                    {runningSyncId === t.id ? 'Backing up...' : 'Back Up Now'}
                  </MotionButton>
                  <button
                    type="button"
                    aria-label={`Delete ${t.name}`}
                    onClick={() => handleDeleteSync(t.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <DataHealthPanel />

      {/* About FinSight & Support */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Info className="h-5 w-5 shrink-0 text-sky-500" />
            <div>
              <h2 className="text-base font-semibold">About FinSight &amp; Support</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                App overview, release version, and direct support options.
              </p>
            </div>
          </div>
          <span className="rounded-lg bg-sky-100 px-2.5 py-1 text-xs font-bold text-sky-700 dark:bg-sky-950 dark:text-sky-300">
            Version v{APP_VERSION}
          </span>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          FinSight is your multi-account personal finance workspace for tracking everyday spending,
          monthly budgets, statement reconciliation, loans &amp; debt payoff, net worth, receipts
          vault, and optional AI insights — isolated per Google account in PostgreSQL.
        </p>

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Support Email
          </div>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <a
              href={`mailto:${supportEmail}?subject=${encodeURIComponent(`FinSight Support (v${APP_VERSION})`)}`}
              className="inline-flex min-h-11 items-center gap-2 break-all text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400 sm:min-h-0"
            >
              <Mail className="h-4 w-4 shrink-0" />
              <span>{supportEmail}</span>
            </a>
            <button
              type="button"
              onClick={() => void handleCopySupportEmail()}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:min-h-9"
            >
              {copiedSupportEmail ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Email
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <MotionButton
            type="button"
            onClick={openChangelog}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:min-h-10"
          >
            <Sparkles className="h-4 w-4 text-sky-500" />
            What&apos;s New
          </MotionButton>
          <MotionButton
            type="button"
            onClick={openBugReport}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70 sm:min-h-10"
          >
            <Bug className="h-4 w-4" />
            Report a Bug
          </MotionButton>
          <MotionButton
            type="button"
            onClick={openFeatureRequest}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70 sm:min-h-10"
          >
            <Lightbulb className="h-4 w-4" />
            Request a Feature
          </MotionButton>
          {user?.isAdmin && (
            <Link
              href="/admin/bugs"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500 dark:hover:bg-sky-500 sm:min-h-10"
            >
              <ShieldAlert className="h-4 w-4" />
              Open Admin Feedback Inbox
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
