'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
import {
  FileDropzone,
  FormField,
  PasswordInput,
  RadixSegmentedControl,
  RadixSelect,
  RadixSwitch,
} from '@/components/form';
import { useGlobalBurst } from '@/components/ny/BurstProvider';
import { PeekoMascot } from '@/components/ny/PeekoMascot';
import {
  NyBanner,
  NyButton,
  NyCard,
  NyPageHeader,
  NyPill,
} from '@/components/ny/ui';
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
  const burst = useGlobalBurst();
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
  const [dailySpendingEnabled, setDailySpendingEnabled] = useState(true);
  const [incomeRecognitionMode, setIncomeRecognitionMode] = useState<'planned' | 'received_only'>(
    'planned'
  );
  const [incomeSurplusBehavior, setIncomeSurplusBehavior] = useState<'savings' | 'safe_to_spend'>(
    'savings'
  );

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
  const [justSaved, setJustSaved] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [testShake, setTestShake] = useState(false);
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
  const [confirmDeleteSyncId, setConfirmDeleteSyncId] = useState<number | null>(null);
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
    setDailySpendingEnabled(settings.dailySpendingEnabled);
    setIncomeRecognitionMode(settings.incomeRecognitionMode || 'planned');
    setIncomeSurplusBehavior(settings.incomeSurplusBehavior || 'savings');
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
        setTestShake(true);
        setTimeout(() => setTestShake(false), 500);
      }
      await refreshRouterHealth();
    } catch {
      setTestResult({
        ok: false,
        message: 'Could not reach 9Router server.',
      });
      setTestShake(true);
      setTimeout(() => setTestShake(false), 500);
    } finally {
      setTesting(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setJustSaved(false);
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
          dailySpendingEnabled,
          incomeRecognitionMode,
          incomeSurplusBehavior,
        }),
      });
      if (res.ok) {
        await setThemePreference(theme);
        await refreshSettings();
        await refreshRouterHealth();
        bumpDataVersion();
        setSavedMsg('Settings saved.');
        setJustSaved(true);
        burst();
        setTimeout(() => setJustSaved(false), 2500);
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
      ? `peeko-backup-${dateTag}.enc.json`
      : `peeko-backup-${dateTag}.json`;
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
    const response = await fetch(`/api/sync/${id}`, { method: 'DELETE' });
    if (response.ok) {
      setConfirmDeleteSyncId(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.syncTargets });
    }
  }

  const totalSplitPct = needsPct + wantsPct + savingsPct;
  const splitDenominator = Math.max(100, totalSplitPct, 1);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <NyPageHeader
        title="Settings"
        subtitle="Choose your currency and theme, set your money goals, connect Peeko Assistant, and back up your data."
        actions={
          <NyButton
            type="submit"
            form="settings-main-form"
            variant="primary"
            disabled={saving}
          >
            {saving ? (
              <span className="ny-spinner h-4 w-4 rounded-full border-2 border-ny-ink border-t-transparent" />
            ) : justSaved ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {saving ? 'Saving...' : justSaved ? 'Saved' : 'Save Settings'}
          </NyButton>
        }
      />

      {savedMsg && (
        <div className="ny-fade-down">
          <NyBanner tone="mint">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-ny-mint-text" />
              <span>{savedMsg}</span>
            </div>
          </NyBanner>
        </div>
      )}

      <form id="settings-main-form" onSubmit={handleSaveSettings} className="space-y-6">
        {/* General Preferences */}
        <NyCard className="p-4 sm:p-6">
          <h2 className="font-display text-base font-semibold text-ny-text">Currency, Theme &amp; Money Goals</h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-3 sm:items-start">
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
              <div className="flex h-11 items-center gap-1.5 rounded-[14px] border-[1.5px] border-ny-field bg-ny-card p-1 transition focus-within:border-ny-guava">
                <button
                  type="button"
                  aria-label="Decrease emergency backup months"
                  disabled={efMonths <= 1}
                  onClick={() => setEfMonths((v) => Math.max(1, v - 1))}
                  className="ny-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ny-track text-sm font-bold text-ny-text transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text disabled:cursor-not-allowed disabled:opacity-40"
                >
                  −
                </button>
                <div className="flex min-w-0 flex-1 items-center justify-center gap-1">
                  <input
                    type="number"
                    inputMode="numeric"
                    aria-label="Emergency Backup Goal Months input"
                    min={1}
                    max={36}
                    value={efMonths}
                    onChange={(e) => setEfMonths(Number(e.target.value))}
                    className="w-12 bg-transparent text-center font-display text-base font-semibold tabular-nums text-ny-text outline-none sm:text-sm"
                  />
                  <span className="text-xs font-semibold text-ny-muted">mo</span>
                </div>
                <button
                  type="button"
                  aria-label="Increase emergency backup months"
                  disabled={efMonths >= 36}
                  onClick={() => setEfMonths((v) => Math.min(36, v + 1))}
                  className="ny-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ny-track text-sm font-bold text-ny-text transition-colors hover:bg-ny-mint-soft hover:text-ny-mint-text disabled:cursor-not-allowed disabled:opacity-40"
                >
                  +
                </button>
              </div>
            </FormField>
          </div>

          <div className="mt-5 border-t border-ny-line pt-4 space-y-4">
            <RadixSwitch
              checked={dailySpendingEnabled}
              onCheckedChange={setDailySpendingEnabled}
              label="Daily spending review"
              description="Show day-by-day spending summaries and transaction review on the Spending page."
              accent="indigo"
            />

            <div className="grid gap-4 border-t border-ny-line pt-4 sm:grid-cols-2">
              <FormField
                label="Monthly Income Recognition"
                hint="Planned counts scheduled salary from day 1 so Safe-to-Spend stays accurate before payday."
              >
                <RadixSegmentedControl
                  layoutId="settings-income-mode-seg"
                  fullWidth
                  value={incomeRecognitionMode}
                  onValueChange={(v) => setIncomeRecognitionMode(v as 'planned' | 'received_only')}
                  options={[
                    { value: 'planned', label: 'Planned (Day 1)' },
                    { value: 'received_only', label: 'Received Only' },
                  ]}
                />
              </FormField>

              <FormField
                label="When Income Exceeds Plan (Bonus / Extra)"
                hint="Choose whether extra or unplanned income goes to savings or expands Safe-to-Spend."
              >
                <RadixSegmentedControl
                  layoutId="settings-surplus-seg"
                  fullWidth
                  value={incomeSurplusBehavior}
                  onValueChange={(v) => setIncomeSurplusBehavior(v as 'savings' | 'safe_to_spend')}
                  options={[
                    { value: 'savings', label: 'Allocate to Savings' },
                    { value: 'safe_to_spend', label: 'Add to Safe to Spend' },
                  ]}
                />
              </FormField>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-3 sm:items-end">
            <FormField label="Essentials Goal (%)">
              <div className="flex h-11 items-center gap-1.5 rounded-[14px] border-[1.5px] border-ny-field bg-ny-card p-1 transition focus-within:border-ny-guava">
                <button
                  type="button"
                  aria-label="Decrease Essentials percentage"
                  disabled={needsPct <= 0}
                  onClick={() => setNeedsPct((v) => Math.max(0, v - 5))}
                  className="ny-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ny-track text-sm font-bold text-ny-text transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text disabled:cursor-not-allowed disabled:opacity-40"
                >
                  −
                </button>
                <div className="flex min-w-0 flex-1 items-center justify-center gap-0.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    aria-label="Essentials Goal percentage"
                    min={0}
                    max={100}
                    value={needsPct}
                    onChange={(e) =>
                      setNeedsPct(Math.min(100, Math.max(0, parseInt(e.target.value || '0', 10) || 0)))
                    }
                    className="w-12 bg-transparent text-center font-display text-base font-semibold tabular-nums text-ny-text outline-none sm:text-sm"
                  />
                  <span className="text-xs font-semibold text-ny-muted">%</span>
                </div>
                <button
                  type="button"
                  aria-label="Increase Essentials percentage"
                  disabled={needsPct >= 100}
                  onClick={() => setNeedsPct((v) => Math.min(100, v + 5))}
                  className="ny-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ny-track text-sm font-bold text-ny-text transition-colors hover:bg-ny-mint-soft hover:text-ny-mint-text disabled:cursor-not-allowed disabled:opacity-40"
                >
                  +
                </button>
              </div>
            </FormField>
            <FormField label="Fun & Extras Goal (%)">
              <div className="flex h-11 items-center gap-1.5 rounded-[14px] border-[1.5px] border-ny-field bg-ny-card p-1 transition focus-within:border-ny-guava">
                <button
                  type="button"
                  aria-label="Decrease Fun and Extras percentage"
                  disabled={wantsPct <= 0}
                  onClick={() => setWantsPct((v) => Math.max(0, v - 5))}
                  className="ny-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ny-track text-sm font-bold text-ny-text transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text disabled:cursor-not-allowed disabled:opacity-40"
                >
                  −
                </button>
                <div className="flex min-w-0 flex-1 items-center justify-center gap-0.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    aria-label="Fun and Extras Goal percentage"
                    min={0}
                    max={100}
                    value={wantsPct}
                    onChange={(e) =>
                      setWantsPct(Math.min(100, Math.max(0, parseInt(e.target.value || '0', 10) || 0)))
                    }
                    className="w-12 bg-transparent text-center font-display text-base font-semibold tabular-nums text-ny-text outline-none sm:text-sm"
                  />
                  <span className="text-xs font-semibold text-ny-muted">%</span>
                </div>
                <button
                  type="button"
                  aria-label="Increase Fun and Extras percentage"
                  disabled={wantsPct >= 100}
                  onClick={() => setWantsPct((v) => Math.min(100, v + 5))}
                  className="ny-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ny-track text-sm font-bold text-ny-text transition-colors hover:bg-ny-mint-soft hover:text-ny-mint-text disabled:cursor-not-allowed disabled:opacity-40"
                >
                  +
                </button>
              </div>
            </FormField>
            <FormField label="Savings & Debt Goal (%)">
              <div className="flex h-11 items-center gap-1.5 rounded-[14px] border-[1.5px] border-ny-field bg-ny-card p-1 transition focus-within:border-ny-guava">
                <button
                  type="button"
                  aria-label="Decrease Savings and Debt percentage"
                  disabled={savingsPct <= 0}
                  onClick={() => setSavingsPct((v) => Math.max(0, v - 5))}
                  className="ny-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ny-track text-sm font-bold text-ny-text transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text disabled:cursor-not-allowed disabled:opacity-40"
                >
                  −
                </button>
                <div className="flex min-w-0 flex-1 items-center justify-center gap-0.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    aria-label="Savings and Debt Goal percentage"
                    min={0}
                    max={100}
                    value={savingsPct}
                    onChange={(e) =>
                      setSavingsPct(Math.min(100, Math.max(0, parseInt(e.target.value || '0', 10) || 0)))
                    }
                    className="w-12 bg-transparent text-center font-display text-base font-semibold tabular-nums text-ny-text outline-none sm:text-sm"
                  />
                  <span className="text-xs font-semibold text-ny-muted">%</span>
                </div>
                <button
                  type="button"
                  aria-label="Increase Savings and Debt percentage"
                  disabled={savingsPct >= 100}
                  onClick={() => setSavingsPct((v) => Math.min(100, v + 5))}
                  className="ny-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ny-track text-sm font-bold text-ny-text transition-colors hover:bg-ny-mint-soft hover:text-ny-mint-text disabled:cursor-not-allowed disabled:opacity-40"
                >
                  +
                </button>
              </div>
            </FormField>
          </div>

          {/* Live 50/30/20 split visualizer */}
          <div className="mt-5 rounded-[16px] border border-ny-line bg-ny-bg/60 p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3 font-medium text-ny-muted">
                <span className="inline-flex items-center gap-1.5 text-ny-text">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: 'var(--ny-guava)' }} />
                  Essentials {needsPct}%
                </span>
                <span className="inline-flex items-center gap-1.5 text-ny-text">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: 'var(--ny-lilac)' }} />
                  Fun &amp; Extras {wantsPct}%
                </span>
                <span className="inline-flex items-center gap-1.5 text-ny-text">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: 'var(--ny-mint)' }} />
                  Savings &amp; Debt {savingsPct}%
                </span>
              </div>
              <NyPill tone={totalSplitPct === 100 ? 'mint' : 'pink'}>
                Total {totalSplitPct}%
              </NyPill>
            </div>
            <div
              role="img"
              aria-label={`Income goal split: ${needsPct}% Essentials, ${wantsPct}% Fun and Extras, ${savingsPct}% Savings and Debt (Total ${totalSplitPct}%)`}
              className="flex h-3.5 w-full gap-0.5 overflow-hidden rounded-full border border-ny-line bg-ny-card p-0.5"
            >
              {needsPct > 0 && (
                <div
                  className="ny-bar h-full rounded-l-full transition-[width] duration-300"
                  style={{ width: `${(needsPct / splitDenominator) * 100}%`, backgroundColor: 'var(--ny-guava)' }}
                />
              )}
              {wantsPct > 0 && (
                <div
                  className="ny-bar h-full transition-[width] duration-300"
                  style={{ width: `${(wantsPct / splitDenominator) * 100}%`, backgroundColor: 'var(--ny-lilac)' }}
                />
              )}
              {savingsPct > 0 && (
                <div
                  className="ny-bar h-full rounded-r-full transition-[width] duration-300"
                  style={{ width: `${(savingsPct / splitDenominator) * 100}%`, backgroundColor: 'var(--ny-mint)' }}
                />
              )}
            </div>
          </div>
        </NyCard>

        {/* Peeko Assistant Connection (9Router) */}
        <NyCard className={`p-4 sm:p-6 ${testShake ? 'ny-shake' : ''}`}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <PeekoMascot variant="icon" size={24} rimTone="card" label="" className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-base font-semibold text-ny-text">
                  Peeko Assistant Connection (9Router)
                </h2>
                <p className="text-xs text-ny-muted">
                  Connect your local 9Router service to power Peeko&apos;s money checkups, chat, auto-sorting, and receipt scanning.
                </p>
              </div>
            </div>
            <NyButton
              type="button"
              variant="outline"
              size="sm"
              onClick={handleTestConnection}
              disabled={testing}
              className="shrink-0 self-start"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${testing ? 'animate-spin' : ''}`} />
              {testing ? 'Testing...' : 'Test Connection'}
            </NyButton>
          </div>

          {testResult && (
            <div className="mt-4">
              <NyBanner tone={testResult.ok ? 'mint' : 'pink'}>
                <div className="flex items-center gap-2 text-xs font-medium">
                  {testResult.ok ? <Wifi className="h-4 w-4 shrink-0" /> : <WifiOff className="h-4 w-4 shrink-0" />}
                  <span className="min-w-0 break-words">{testResult.message}</span>
                </div>
              </NyBanner>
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
                  className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 font-mono text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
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
              <FormField label="Choose an Available Model">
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

            <FormField label="Default Peeko Model">
              <input
                type="text"
                placeholder="e.g., combo-smart"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="min-h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 font-mono text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
              />
            </FormField>

            <div className="border-t border-ny-line pt-3">
              <button
                type="button"
                onClick={() => setShowAdvancedAi((v) => !v)}
                className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-ny-muted hover:text-ny-text"
              >
                {showAdvancedAi ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
                Advanced Peeko model settings
              </button>

              {showAdvancedAi && (
                <div className="mt-3 grid gap-3 sm:grid-cols-3 sm:items-end">
                  <FormField label="Quick Model (for sorting transactions)">
                    <input
                      type="text"
                      placeholder="Uses default model"
                      value={fastModel}
                      onChange={(e) => setFastModel(e.target.value)}
                      className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 font-mono text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
                    />
                  </FormField>
                  <FormField label="Smart Model (for checkups & chat)">
                    <input
                      type="text"
                      placeholder="Uses default model"
                      value={reasoningModel}
                      onChange={(e) => setReasoningModel(e.target.value)}
                      className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 font-mono text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
                    />
                  </FormField>
                  <FormField label="Photo Model (for scanning receipts)">
                    <input
                      type="text"
                      placeholder="Uses default model"
                      value={visionModel}
                      onChange={(e) => setVisionModel(e.target.value)}
                      className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 font-mono text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
                    />
                  </FormField>
                </div>
              )}
            </div>
          </div>
        </NyCard>

        <div className="flex justify-end">
          <NyButton
            type="submit"
            variant="primary"
            disabled={saving}
            className="w-full sm:w-auto"
          >
            {saving ? (
              <span className="ny-spinner h-4 w-4 rounded-full border-2 border-ny-ink border-t-transparent" />
            ) : justSaved ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {saving ? 'Saving...' : justSaved ? 'Saved' : 'Save Settings'}
          </NyButton>
        </div>
      </form>

      {/* Account & Session */}
      <NyCard className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <UserCheck className="h-5 w-5 shrink-0 text-ny-guava" />
            <div>
              <h2 className="font-display text-base font-semibold text-ny-text">Account &amp; Session</h2>
              <p className="text-xs text-ny-muted">
                Your financial ledger is private and tied to your Google account.
              </p>
            </div>
          </div>
          <NyPill tone="mint">Signed in with Google</NyPill>
        </div>

        {user && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-ny-line bg-ny-bg/60 p-3.5">
            <div className="flex min-w-0 items-center gap-3">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  referrerPolicy="no-referrer"
                  className="h-10 w-10 shrink-0 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ny-guava text-sm font-bold text-ny-ink">
                  {(user.name || user.email).charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-ny-text">
                  {user.name}
                </div>
                <div className="truncate text-xs text-ny-muted">
                  {user.email}
                </div>
              </div>
            </div>

            <NyButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void signOut()}
              className="border-ny-guava/40 bg-ny-pink-soft/60 text-ny-pink-text hover:bg-ny-pink-soft"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </NyButton>
          </div>
        )}
      </NyCard>

      {/* Backups & Sample Data */}
      <NyCard className="space-y-4 p-4 sm:p-6">
        <div>
          <h2 className="font-display text-base font-semibold text-ny-text">Backups &amp; Sample Data</h2>
          <p className="mt-1 text-xs text-ny-muted">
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

        <div className="rounded-[14px] border border-ny-line bg-ny-bg/60 px-3 py-2">
          <RadixSwitch
            accent="sky"
            checked={includeAttachments}
            onCheckedChange={setIncludeAttachments}
            label="Include receipt attachments in backup"
            description="Embeds local receipt photos and PDFs inside the backup file (increases file size)"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <NyButton
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportBackup}
          >
            <Download className="h-4 w-4" />
            {backupPassphrase.trim() ? 'Download Locked Backup' : 'Download Backup'}
          </NyButton>

          {!confirmReset ? (
            <NyButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmReset(true)}
              className="border-ny-guava/40 bg-ny-pink-soft/60 text-ny-pink-text hover:bg-ny-pink-soft"
            >
              <Trash2 className="h-4 w-4" />
              Clear All Data
            </NyButton>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <NyButton
                type="button"
                variant="primary"
                size="sm"
                disabled={seedBusy}
                onClick={handleResetAllData}
              >
                Yes, Erase Everything
              </NyButton>
              <NyButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmReset(false)}
              >
                Cancel
              </NyButton>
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
      </NyCard>

      {/* Guided Setup */}
      <NyCard className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 shrink-0 text-ny-guava" />
            <div>
              <h2 className="font-display text-base font-semibold text-ny-text">Guided Setup</h2>
              <p className="text-xs text-ny-muted">
                Re-run the 3-step setup wizard to adjust your starter accounts or budget template.
              </p>
            </div>
          </div>
          <NyButton
            type="button"
            variant="outline"
            size="sm"
            onClick={openOnboarding}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Run 1-Minute Setup Wizard
          </NyButton>
        </div>
      </NyCard>

      {/* Auto-Backup Folders & Cloud Sync */}
      <section
        ref={syncSectionRef}
        className="ny-rise rounded-[22px] border border-ny-line bg-ny-card p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CloudUpload className="h-5 w-5 shrink-0 text-ny-lilac" />
            <div>
              <h2 className="font-display text-base font-semibold text-ny-text">Auto-Backup Folders &amp; Cloud Sync</h2>
              <p className="text-xs text-ny-muted">
                Save backup copies to a synced folder on your computer or your own cloud storage (WebDAV or S3).
              </p>
            </div>
          </div>
          {syncTargets.length > 0 && (
            <NyButton
              type="button"
              variant="outline"
              size="sm"
              disabled={checkingDueSync}
              onClick={() => void handleCheckDueSync()}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingDueSync ? 'animate-spin' : ''}`} />
              {checkingDueSync ? 'Running...' : 'Run Due Backups Now'}
            </NyButton>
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
              className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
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
                <div className="space-y-2 rounded-[14px] border border-ny-line bg-ny-bg/60 p-3 text-xs text-ny-muted sm:col-span-2">
                  {gdriveStatusLoading ? (
                    <p className="text-ny-muted">
                      Checking Google Drive OAuth configuration...
                    </p>
                  ) : gdriveStatusError ? (
                    <p className="font-semibold text-ny-pink-text">
                      Could not check Google Drive OAuth status. Refresh the page or use Service Account JSON.
                    </p>
                  ) : gdriveStatus?.oauthConfigured ? (
                    <p className="text-ny-text">
                      Google OAuth is ready. Clicking <strong>Connect Google Drive</strong> grants
                      access only to backup files created by Peeko (<code>drive.file</code> scope).
                    </p>
                  ) : (
                    <p className="font-semibold text-ny-pink-text">
                      Add <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> to your <code>.env</code> to enable browser sign-in (or switch to Service Account JSON).
                    </p>
                  )}

                  {gdriveStatus?.redirectUri && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-ny-line bg-ny-card px-2.5 py-1.5 text-[11px]">
                      <div className="min-w-0 flex-1">
                        <span className="font-medium text-ny-muted">
                          Authorized redirect URI:{' '}
                        </span>
                        <code className="break-all text-ny-text">
                          {gdriveStatus.redirectUri}
                        </code>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyGdriveRedirect(gdriveStatus.redirectUri)}
                        className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-ny-line bg-ny-bg px-3 py-1 text-[11px] font-medium text-ny-text hover:bg-ny-bg/80 sm:min-h-8"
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
                  className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 font-mono text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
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
                    className="w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card p-3 font-mono text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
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
                <div className="flex min-h-11 w-full items-center rounded-[14px] border border-ny-line bg-ny-bg/60 px-3 py-1">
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
                  <NyButton
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={
                      connectingGdrive || gdriveStatusLoading || !gdriveStatus?.oauthConfigured
                    }
                  >
                    <CloudUpload className="h-3.5 w-3.5" />
                    {connectingGdrive ? 'Connecting...' : 'Connect Google Drive'}
                  </NyButton>
                ) : (
                  <NyButton
                    type="submit"
                    variant="primary"
                    size="sm"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Google Drive Destination
                  </NyButton>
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
                  className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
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
                  className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
                />
              </FormField>

              <FormField label={syncType === 's3' ? 'Access Key ID' : 'Username (optional)'}>
                <input
                  type="text"
                  placeholder={syncType === 's3' ? 'Access Key ID' : 'Username'}
                  value={syncUser}
                  onChange={(e) => setSyncUser(e.target.value)}
                  className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-xs"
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
                <div className="flex min-h-11 w-full items-center rounded-[14px] border border-ny-line bg-ny-bg/60 px-3 py-1">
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
                <NyButton
                  type="submit"
                  variant="primary"
                  size="sm"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Backup Destination
                </NyButton>
              </div>
            </>
          )}
        </form>

        {syncMsg && (
          <div className="mt-3">
            <NyBanner tone={syncMsg.ok ? 'mint' : 'pink'}>
              <span className="text-xs font-medium">{syncMsg.text}</span>
            </NyBanner>
          </div>
        )}

        {syncTargets.length > 0 && (
          <div className="mt-4 space-y-2">
            {syncTargets.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-ny-line bg-ny-bg/60 p-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 font-semibold text-ny-text">
                    <span>{t.name}</span>
                    <NyPill tone="neutral">{t.targetType.replace('_', ' ')}</NyPill>
                    {t.encryptBackup && <NyPill tone="mint">Password Locked</NyPill>}
                  </div>
                  <div className="mt-0.5 break-all text-[11px] text-ny-muted">
                    {t.endpointUrl ? `${t.endpointUrl} / ` : ''}
                    {t.bucketOrPath} · Last: {t.lastStatus}{' '}
                    {t.lastSyncedAt ? `(${new Date(t.lastSyncedAt).toLocaleString()})` : ''}
                  </div>
                  {t.lastError && <div className="text-[11px] text-ny-pink-text">{t.lastError}</div>}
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
                  <NyButton
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={runningSyncId === t.id}
                    onClick={() => handleRunSync(t.id)}
                  >
                    {runningSyncId === t.id ? 'Backing up...' : 'Back Up Now'}
                  </NyButton>
                  {confirmDeleteSyncId === t.id ? (
                    <div className="flex items-center gap-2" role="group" aria-label={`Confirm deletion of ${t.name}`}>
                      <span className="text-xs font-semibold text-ny-pink-text">Remove this backup account?</span>
                      <NyButton type="button" variant="primary" size="sm" onClick={() => void handleDeleteSync(t.id)}>
                        Confirm
                      </NyButton>
                      <NyButton type="button" variant="outline" size="sm" onClick={() => setConfirmDeleteSyncId(null)}>
                        Cancel
                      </NyButton>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Delete ${t.name}`}
                      onClick={() => setConfirmDeleteSyncId(t.id)}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <DataHealthPanel />

      {/* About Peeko & Support */}
      <NyCard className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Info className="h-5 w-5 shrink-0 text-ny-guava" />
            <div>
              <h2 className="font-display text-base font-semibold text-ny-text">About Peeko &amp; Support</h2>
              <p className="text-xs text-ny-muted">
                App overview, release version, and direct support options.
              </p>
            </div>
          </div>
          <NyPill tone="mint">Version v{APP_VERSION}</NyPill>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-ny-muted">
          Peeko helps you peek at what&apos;s left to spend — a multi-account personal finance workspace for everyday spending,
          monthly budgets, statement reconciliation, loans &amp; debt payoff, net worth, receipts
          vault, and optional Peeko Assistant insights — isolated per Google account in PostgreSQL.
        </p>

        <div className="mt-4 rounded-[16px] border border-ny-line bg-ny-bg/60 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-ny-muted">
            Support Email
          </div>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <a
              href={`mailto:${supportEmail}?subject=${encodeURIComponent(`Peeko Support (v${APP_VERSION})`)}`}
              className="inline-flex min-h-11 items-center gap-2 break-all text-xs font-semibold text-ny-text underline decoration-ny-guava underline-offset-2 sm:min-h-0"
            >
              <Mail className="h-4 w-4 shrink-0 text-ny-guava" />
              <span>{supportEmail}</span>
            </a>
            <NyButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopySupportEmail()}
            >
              {copiedSupportEmail ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-ny-mint-text" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Email
                </>
              )}
            </NyButton>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <NyButton
            type="button"
            variant="outline"
            size="sm"
            onClick={openChangelog}
          >
            <Sparkles className="h-4 w-4 text-ny-guava" />
            What&apos;s New
          </NyButton>
          <NyButton
            type="button"
            variant="outline"
            size="sm"
            onClick={openBugReport}
            className="border-ny-guava/40 bg-ny-pink-soft/60 text-ny-pink-text hover:bg-ny-pink-soft"
          >
            <Bug className="h-4 w-4" />
            Report a Bug
          </NyButton>
          <NyButton
            type="button"
            variant="outline"
            size="sm"
            onClick={openFeatureRequest}
          >
            <Lightbulb className="h-4 w-4 text-ny-guava" />
            Request a Feature
          </NyButton>
          {user?.isAdmin && (
            <Link
              href="/admin/bugs"
              className="ny-press inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ny-guava px-4 py-2 text-xs font-bold text-ny-ink hover:brightness-95"
            >
              <ShieldAlert className="h-4 w-4" />
              Open Admin Feedback Inbox
            </Link>
          )}
        </div>
      </NyCard>
    </div>
  );
}
