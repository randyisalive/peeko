'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CreditCard,
  Globe,
  Pencil,
  Coins,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useFinance } from '@/components/FinanceContext';
import {
  AnimatedModal,
  MotionButton,
} from '@/components/MotionPrimitives';
import { useGlobalBurst } from '@/components/ny/BurstProvider';
import {
  NyButton,
  NyCard,
  NyInfoTooltip,
  NyPageHeader,
  NyPill,
  NyProgressBar,
} from '@/components/ny/ui';
import {
  CurrencyInput,
  DateInput,
  DayOfMonthPicker,
  FormField,
  PercentInput,
  RadixSegmentedControl,
  RadixSelect,
} from '@/components/form';
import {
  convertToBaseMinor,
  CURRENCIES,
  formatMoney,
  fromMinor,
  resolveTransactionCurrency,
  toMinor,
} from '@/lib/finance/currency';
import type { CreditCardUtilizationItem } from '@/lib/finance/metrics';
import { fetchJson, queryKeys } from '@/lib/query/keys';

interface GoalItem {
  id: number;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string | null;
  monthlyContribution: number;
  category: string;
  progressPct: number;
  remainingAmount: number;
  monthsRemaining: number | null;
  requiredMonthlyContribution: number | null;
  onTrack: boolean;
}

interface AccountItem {
  id: number;
  name: string;
  type: 'cash' | 'checking' | 'savings' | 'investment' | 'credit_card';
  balance: number;
  currency: string;
  creditLimit: number;
  statementClosingDay: number | null;
  paymentDueDay: number | null;
  isLiquid: boolean;
  institution: string;
}

interface HoldingItem {
  id: number;
  accountId: number | null;
  accountName: string;
  symbol: string;
  name: string;
  assetClass: string;
  quantity: number;
  costBasis: number;
  marketValue: number;
  targetAllocationPct: number;
  currency: string;
}

interface PortfolioSummary {
  totalCostBasis: number;
  totalMarketValue: number;
  unrealizedGain: number;
  unrealizedGainPct: number;
  allocationByClass: Array<{
    assetClass: string;
    marketValue: number;
    actualPct: number;
    targetPct: number;
    driftPct: number;
  }>;
}

interface FxRateRow {
  currency: string;
  rateToBase: number;
}

interface EmergencySummary {
  monthsCovered: number;
  targetAmount: number;
  shortfall: number;
  progressPct: number;
  status: string;
}

function formatGoalCategory(cat: string): string {
  if (cat === 'sinking_fund') return 'Planned Expense';
  if (cat === 'emergency') return 'Emergency Backup';
  if (cat === 'purchase') return 'Big Purchase';
  if (cat === 'investment') return 'Investing';
  return cat.replace('_', ' ');
}

export default function SavingsPage() {
  const { month, format, settings, refreshSettings, bumpDataVersion, currency } = useFinance();

  const { data: goalsData } = useQuery({
    queryKey: queryKeys.goals,
    queryFn: () => fetchJson<{ goals: GoalItem[] }>('/api/goals'),
  });
  const { data: accsData } = useQuery({
    queryKey: queryKeys.accounts,
    queryFn: () => fetchJson<{ accounts: AccountItem[] }>('/api/accounts'),
  });
  const { data: dashData } = useQuery({
    queryKey: queryKeys.dashboard(month),
    queryFn: () =>
      fetchJson<{
        netWorth?: {
          totalAssets: number;
          totalLiabilities: number;
          netWorth: number;
          liquidSavings: number;
        };
        emergencyFund?: EmergencySummary;
        creditUtilization?: {
          cards: CreditCardUtilizationItem[];
          overallPct: number;
          overallStatus: string;
        };
      }>(`/api/dashboard?month=${encodeURIComponent(month)}`),
  });
  const { data: holdData } = useQuery({
    queryKey: queryKeys.holdings,
    queryFn: () =>
      fetchJson<{ holdings: HoldingItem[]; summary: PortfolioSummary }>('/api/holdings'),
  });
  const { data: fxData } = useQuery({
    queryKey: queryKeys.fxRates,
    queryFn: () => fetchJson<{ rates: FxRateRow[] }>('/api/fx-rates'),
  });

  const goals = useMemo(() => goalsData?.goals ?? [], [goalsData?.goals]);
  const accounts = useMemo(() => accsData?.accounts ?? [], [accsData?.accounts]);
  const holdingsList = useMemo(() => holdData?.holdings ?? [], [holdData?.holdings]);
  const portfolioSummary = holdData?.summary ?? null;
  const fxRates = useMemo(() => fxData?.rates ?? [], [fxData?.rates]);
  const netWorth = dashData?.netWorth ?? {
    totalAssets: 0,
    totalLiabilities: 0,
    netWorth: 0,
    liquidSavings: 0,
  };
  const emergencyFund = dashData?.emergencyFund ?? {
    monthsCovered: 0,
    targetAmount: 0,
    shortfall: 0,
    progressPct: 0,
    status: 'building',
  };
  const creditUtil = dashData?.creditUtilization ?? {
    cards: [],
    overallPct: 0,
    overallStatus: 'healthy',
  };

  // Modals
  const burst = useGlobalBurst();
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('0');
  const [goalDate, setGoalDate] = useState('');
  const [goalMonthly, setGoalMonthly] = useState('');
  const [goalCat, setGoalCat] = useState('sinking_fund');

  const [contribGoal, setContribGoal] = useState<GoalItem | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribAccId, setContribAccId] = useState('');
  const selectedContribAccount = accounts.find((a) => String(a.id) === contribAccId);
  const contribCurrency = resolveTransactionCurrency({
    accountCurrency: selectedContribAccount?.currency,
    workspaceCurrency: currency,
  });

  const [accModalOpen, setAccModalOpen] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<number | null>(null);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<'checking' | 'savings' | 'cash' | 'investment' | 'credit_card'>('checking');
  const [accBalance, setAccBalance] = useState('');
  const [accCurrency, setAccCurrency] = useState('');
  const [accCreditLimit, setAccCreditLimit] = useState('');
  const [accClosingDay, setAccClosingDay] = useState('');
  const [accDueDay, setAccDueDay] = useState('');
  const [accInst, setAccInst] = useState('');

  const [holdingModalOpen, setHoldingModalOpen] = useState(false);
  const [hSymbol, setHSymbol] = useState('');
  const [hName, setHName] = useState('');
  const [hClass, setHClass] = useState('etf');
  const [hQty, setHQty] = useState('1');
  const [hCost, setHCost] = useState('');
  const [hValue, setHValue] = useState('');
  const [hTargetPct, setHTargetPct] = useState('25');
  const [hAccountId, setHAccountId] = useState('');

  const [fxModalOpen, setFxModalOpen] = useState(false);
  const [fxDrafts, setFxDrafts] = useState<Record<string, string>>({});
  const [balDrafts, setBalDrafts] = useState<Record<number, string>>({});

  useEffect(() => {
    const drafts: Record<number, string> = {};
    accounts.forEach((a) => {
      drafts[a.id] = String(fromMinor(a.balance));
    });
    setBalDrafts(drafts);
  }, [accounts]);

  useEffect(() => {
    const fd: Record<string, string> = {};
    fxRates.forEach((r) => {
      fd[r.currency] = String(r.rateToBase);
    });
    setFxDrafts(fd);
  }, [fxRates]);

  const fxMap = Object.fromEntries(fxRates.map((r) => [r.currency.toUpperCase(), r.rateToBase]));

  async function handleTargetMonthsChange(months: number) {
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emergencyFundTargetMonths: months }),
    });
    await refreshSettings();
    bumpDataVersion();
  }

  async function handleCreateGoal(e: React.FormEvent) {
    e.preventDefault();
    const target = toMinor(goalTarget);
    if (target <= 0 || !goalName.trim()) return;
    const res = await fetch('/api/goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: goalName.trim(),
        targetAmount: target,
        currentAmount: Math.max(0, toMinor(goalCurrent || '0')),
        targetDate: goalDate || null,
        monthlyContribution: Math.max(0, toMinor(goalMonthly || '0')),
        category: goalCat,
      }),
    });
    if (res.ok) {
      setGoalModalOpen(false);
      setGoalName('');
      setGoalTarget('');
      setGoalCurrent('0');
      setGoalDate('');
      setGoalMonthly('');
      bumpDataVersion();
    }
  }

  async function handleContribute(e: React.FormEvent) {
    e.preventDefault();
    if (!contribGoal) return;
    const minor = toMinor(contribAmount);
    if (minor <= 0) return;

    const res = await fetch(`/api/goals/${contribGoal.id}/contribute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: minor,
        date: new Date().toISOString().slice(0, 10),
        accountId: contribAccId ? parseInt(contribAccId, 10) : null,
      }),
    });
    if (res.ok) {
      setContribGoal(null);
      setContribAmount('');
      bumpDataVersion();
    }
  }

  async function handleDeleteGoal(id: number) {
    await fetch(`/api/goals/${id}`, { method: 'DELETE' });
    bumpDataVersion();
  }

  function resetAccountForm() {
    setEditingAccountId(null);
    setAccName('');
    setAccType('checking');
    setAccBalance('');
    setAccCurrency('');
    setAccCreditLimit('');
    setAccClosingDay('');
    setAccDueDay('');
    setAccInst('');
  }

  function openAddAccountModal() {
    resetAccountForm();
    setAccModalOpen(true);
  }

  function openEditAccountModal(acc: AccountItem) {
    setEditingAccountId(acc.id);
    setAccName(acc.name);
    setAccType(acc.type);
    setAccBalance(String(fromMinor(acc.balance)));
    setAccCurrency((acc.currency || currency).toUpperCase());
    setAccCreditLimit(acc.creditLimit > 0 ? String(fromMinor(acc.creditLimit)) : '');
    setAccClosingDay(acc.statementClosingDay ? String(acc.statementClosingDay) : '');
    setAccDueDay(acc.paymentDueDay ? String(acc.paymentDueDay) : '');
    setAccInst(acc.institution || '');
    setAccModalOpen(true);
  }

  function closeAccountModal() {
    setAccModalOpen(false);
    resetAccountForm();
  }

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!accName.trim()) return;
    const isEditing = editingAccountId !== null;
    const url = isEditing ? `/api/accounts/${editingAccountId}` : '/api/accounts';
    const method = isEditing ? 'PATCH' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: accName.trim(),
        type: accType,
        balance: toMinor(accBalance || '0'),
        currency: accCurrency || currency,
        creditLimit: accType === 'credit_card' ? Math.max(0, toMinor(accCreditLimit || '0')) : 0,
        statementClosingDay: accType === 'credit_card' && accClosingDay ? Number(accClosingDay) : null,
        paymentDueDay: accType === 'credit_card' && accDueDay ? Number(accDueDay) : null,
        institution: accInst.trim(),
      }),
    });
    if (res.ok) {
      closeAccountModal();
      bumpDataVersion();
    }
  }

  async function handleUpdateBalance(accId: number) {
    const minor = toMinor(balDrafts[accId] || '0');
    await fetch(`/api/accounts/${accId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ balance: minor }),
    });
    bumpDataVersion();
  }

  async function handleDeleteAccount(id: number) {
    await fetch(`/api/accounts/${id}`, { method: 'DELETE' });
    bumpDataVersion();
  }

  async function handleCreateHolding(e: React.FormEvent) {
    e.preventDefault();
    if (!hSymbol.trim() || !hName.trim()) return;
    const res = await fetch('/api/holdings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId: hAccountId ? parseInt(hAccountId, 10) : null,
        symbol: hSymbol.trim().toUpperCase(),
        name: hName.trim(),
        assetClass: hClass,
        quantity: parseFloat(hQty) || 1,
        costBasis: Math.max(0, toMinor(hCost || '0')),
        marketValue: Math.max(0, toMinor(hValue || '0')),
        targetAllocationPct: parseFloat(hTargetPct) || 0,
      }),
    });
    if (res.ok) {
      setHoldingModalOpen(false);
      setHSymbol('');
      setHName('');
      setHCost('');
      setHValue('');
      bumpDataVersion();
    }
  }

  async function handleDeleteHolding(id: number) {
    await fetch(`/api/holdings/${id}`, { method: 'DELETE' });
    bumpDataVersion();
  }

  async function handleSaveFxRates(e: React.FormEvent) {
    e.preventDefault();
    const payload = Object.entries(fxDrafts)
      .map(([code, val]) => ({ currency: code, rateToBase: parseFloat(val) || 1 }))
      .filter((r) => r.rateToBase > 0);
    const res = await fetch('/api/fx-rates', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rates: payload }),
    });
    if (res.ok) {
      setFxModalOpen(false);
      bumpDataVersion();
    }
  }

  const [syncingFx, setSyncingFx] = useState(false);
  const [syncPricesBusy, setSyncPricesBusy] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState<string | null>(null);

  async function handleRefreshLiveFx() {
    setSyncingFx(true);
    setSyncStatusMsg(null);
    try {
      const res = await fetch('/api/fx-rates/sync', { method: 'POST' });
      const json = (await res.json()) as {
        ok?: boolean;
        updatedCount?: number;
        rates?: Array<{ currency: string; rateToBase: number }>;
        error?: string;
      };
      if (!res.ok) {
        setSyncStatusMsg(json.error || 'Could not reach live FX service.');
        return;
      }
      if (Array.isArray(json.rates)) {
        const next: Record<string, string> = {};
        for (const r of json.rates) next[r.currency] = String(r.rateToBase);
        setFxDrafts((prev) => ({ ...prev, ...next }));
      }
      setSyncStatusMsg(`Updated ${json.updatedCount ?? 0} live currency rate(s).`);
      bumpDataVersion();
    } finally {
      setSyncingFx(false);
    }
  }

  async function handleRefreshLivePrices() {
    setSyncPricesBusy(true);
    setSyncStatusMsg(null);
    try {
      const res = await fetch('/api/holdings/sync-prices', { method: 'POST' });
      const json = (await res.json()) as {
        updated?: Array<{ symbol: string }>;
        skipped?: Array<{ symbol: string; reason: string }>;
        error?: string;
      };
      if (!res.ok) {
        setSyncStatusMsg(json.error || 'Could not fetch live investment prices.');
        return;
      }
      const uCount = json.updated?.length ?? 0;
      const sCount = json.skipped?.length ?? 0;
      setSyncStatusMsg(
        `Refreshed ${uCount} holding(s)${sCount > 0 ? `, ${sCount} skipped` : ''}.`
      );
      bumpDataVersion();
    } finally {
      setSyncPricesBusy(false);
    }
  }

  const targetMonths = settings?.emergencyFundTargetMonths ?? 6;
  const allocation = portfolioSummary?.allocationByClass ?? [];
  const allocationMaximum = Math.max(100, ...allocation.flatMap((item) => [item.actualPct, item.targetPct]));

  return (
    <div className="space-y-6">
      <NyPageHeader
        title="Savings, Accounts & Investments"
        subtitle="Track your emergency backup, savings goals, credit card usage, investments, and accounts in one place."
      />

      {/* Emergency Backup */}
      <NyCard className="sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-mint-soft text-ny-mint-text">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-display text-lg font-semibold text-ny-text">Emergency Backup</h2>
                <NyInfoTooltip
                  label="Emergency Backup"
                  text="Shows how many months your liquid cash and savings accounts can cover essential monthly bills and loan minimums."
                />
              </div>
              <p className="text-xs text-ny-muted">
                How many months your available cash could cover your essential bills (converted to {currency}).
              </p>
            </div>
          </div>

          <RadixSegmentedControl
            layoutId="ef-months-seg"
            size="sm"
            ariaLabel="Emergency backup months goal"
            value={String(targetMonths)}
            onValueChange={(v) => handleTargetMonthsChange(Number(v))}
            options={[
              { value: '3', label: '3 Months' },
              { value: '6', label: '6 Months' },
              { value: '12', label: '12 Months' },
            ]}
          />
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <div className="min-w-0 rounded-[16px] bg-ny-mint-soft p-3.5 sm:p-4">
            <div className="text-xs font-semibold text-ny-mint-text">Months Covered</div>
            <div className="mt-1 font-display text-lg font-semibold tabular-nums text-ny-mint-text sm:text-2xl">
              {emergencyFund.monthsCovered} mo
            </div>
          </div>
          <div className="min-w-0 rounded-[16px] bg-ny-bg/60 p-3.5 sm:p-4">
            <div className="text-xs font-semibold text-ny-muted">Available Cash</div>
            <div className="mt-1 break-words font-display text-lg font-semibold tabular-nums text-ny-text sm:text-2xl">{format(netWorth.liquidSavings)}</div>
          </div>
          <div className="min-w-0 rounded-[16px] bg-ny-bg/60 p-3.5 sm:p-4">
            <div className="text-xs font-semibold text-ny-muted">{targetMonths}-Month Goal</div>
            <div className="mt-1 break-words font-display text-lg font-semibold tabular-nums text-ny-text sm:text-2xl">{format(emergencyFund.targetAmount)}</div>
          </div>
          <div className="min-w-0 rounded-[16px] bg-ny-bg/60 p-3.5 sm:p-4">
            <div className="text-xs font-semibold text-ny-muted">Still Needed</div>
            <div className="mt-1 break-words font-display text-lg font-semibold tabular-nums text-ny-text sm:text-2xl">{format(emergencyFund.shortfall)}</div>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-xs font-semibold text-ny-muted">
            <span>Progress toward {targetMonths}-month safety net</span>
            <span className="text-ny-text">{emergencyFund.progressPct}%</span>
          </div>
          <NyProgressBar pct={emergencyFund.progressPct} fillTone="mint" />
        </div>
      </NyCard>

      {/* Credit Card Usage & Due Dates */}
      {creditUtil.cards.length > 0 && (
        <NyCard className="sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-pink-soft text-ny-pink-text">
                <CreditCard className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-start gap-1.5">
                  <h2 className="font-display text-lg leading-snug font-semibold text-ny-text">Credit Card Usage &amp; Due Dates</h2>
                  <NyInfoTooltip
                    label="Credit Card Usage & Due Dates"
                    text="Tracks how much of each credit card limit is used and upcoming payment due dates. Keeping usage under 30% helps credit health."
                    className="mt-0.5"
                  />
                </div>
                <p className="text-xs tabular-nums text-ny-muted">
                  Try to use under 30% of your card limit for a healthier credit score. Overall used: {creditUtil.overallPct}%
                </p>
              </div>
            </div>
            <NyPill
              tone={
                creditUtil.overallStatus === 'critical' || creditUtil.overallStatus === 'warning'
                  ? 'pink'
                  : 'mint'
              }
              className="shrink-0"
            >
              {creditUtil.overallStatus === 'critical'
                ? 'High'
                : creditUtil.overallStatus === 'warning'
                  ? 'Getting High'
                  : 'Healthy'}
            </NyPill>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {creditUtil.cards.map((card) => (
              <div
                key={card.accountId}
                className="min-w-0 rounded-[18px] border border-ny-line bg-ny-bg/50 p-4"
              >
                <div className="flex items-center justify-between gap-2 text-sm font-bold text-ny-text">
                  <span className="truncate">{card.name}</span>
                  <span className="shrink-0 tabular-nums">{card.utilizationPct}% used</span>
                </div>
                <div className="mt-1 flex flex-wrap justify-between gap-1 text-xs tabular-nums text-ny-muted">
                  <span>Owed: {format(card.balance)}</span>
                  <span>Limit: {card.creditLimit > 0 ? format(card.creditLimit) : 'Not set'}</span>
                </div>
                <div className="mt-2">
                  <NyProgressBar
                    pct={card.utilizationPct}
                    fillTone={
                      card.status === 'critical' || card.status === 'warning'
                        ? 'guava'
                        : 'mint'
                    }
                  />
                </div>
                <div className="mt-2 text-[11px] text-ny-muted">
                  {card.statementClosingDay ? `Bill closes day ${card.statementClosingDay}` : 'Closing day unset'} ·{' '}
                  {card.paymentDueDay ? `Due day ${card.paymentDueDay}` : 'Due day unset'}
                </div>
              </div>
            ))}
          </div>
        </NyCard>
      )}

      {/* Investments */}
      <NyCard className="sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-track text-ny-text">
              <TrendingUp className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-ny-text">Investments</h2>
              {portfolioSummary && (
                <p className="text-xs tabular-nums text-ny-muted">
                  Current Value: <span className="font-bold text-ny-text">{format(portfolioSummary.totalMarketValue)}</span> ·
                  Amount Invested: {format(portfolioSummary.totalCostBasis)} · Profit / Loss:{' '}
                  <span
                    className={`font-bold ${
                      portfolioSummary.unrealizedGain >= 0
                        ? 'text-ny-mint-text'
                        : 'text-ny-pink-text'
                    }`}
                  >
                    {format(portfolioSummary.unrealizedGain, { signed: true })} ({portfolioSummary.unrealizedGainPct}%)
                  </span>
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {holdingsList.length > 0 && (
              <NyButton
                variant="outline"
                size="sm"
                disabled={syncPricesBusy}
                onClick={() => void handleRefreshLivePrices()}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncPricesBusy ? 'animate-spin' : ''}`} />
                {syncPricesBusy ? 'Updating...' : 'Refresh Live Prices'}
              </NyButton>
            )}
            <NyButton
              variant="primary"
              size="sm"
              onClick={() => setHoldingModalOpen(true)}
            >
              <Plus className="h-4 w-4" />
              Add Investment
            </NyButton>
          </div>
        </div>

        {syncStatusMsg && (
          <p className="mt-2 rounded-[14px] bg-ny-mint-soft px-3 py-2 text-xs font-semibold text-ny-mint-text">
            {syncStatusMsg}
          </p>
        )}

        {holdingsList.length === 0 ? (
          <p className="mt-4 text-xs text-ny-muted">
            No investments added yet. Add stocks, ETFs, bonds, or crypto to track your total value.
          </p>
        ) : (
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            <div className="min-w-0 space-y-3">
              <ul aria-label="Investment chart legend" className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-ny-text">
                <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-ny-guava" /> Current Mix</li>
                <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-ny-lilac" /> Goal Mix</li>
              </ul>
              <ul aria-label="Current and goal investment mix" className="space-y-3">
                {allocation.map((item) => (
                  <li key={item.assetClass} className="space-y-1">
                    <div className="text-xs font-bold text-ny-text uppercase">{item.assetClass}</div>
                    {[
                      { label: 'Current Mix', percent: item.actualPct, color: 'bg-ny-guava' },
                      { label: 'Goal Mix', percent: item.targetPct, color: 'bg-ny-lilac' },
                    ].map(({ label, percent, color }) => (
                      <div key={label} className="flex min-w-0 items-center gap-2">
                        <div aria-hidden="true" className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-[9px] bg-ny-track">
                          <div className={`h-full rounded-[9px] ${color}`} style={{ width: `${percent / allocationMaximum * 100}%` }} />
                        </div>
                        <span className="w-14 shrink-0 text-right text-xs font-semibold tabular-nums text-ny-muted">
                          <span className="sr-only">{label} </span>{percent}%
                        </span>
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
            </div>

            <div className="min-w-0 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-ny-line text-ny-muted">
                  <tr>
                    <th className="py-2 pr-2">Investment</th>
                    <th className="px-2 py-2">Type</th>
                    <th className="whitespace-nowrap px-2 py-2 text-right">Current Value</th>
                    <th className="whitespace-nowrap px-2 py-2 text-right">Goal Mix %</th>
                    <th className="py-2 pl-2 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-ny-line">
                  {holdingsList.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2.5 pr-2">
                        <div className="font-bold text-ny-text">{h.symbol}</div>
                        <div className="text-[11px] text-ny-muted">{h.name}</div>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 uppercase text-ny-muted">
                        {h.assetClass}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right font-bold tabular-nums text-ny-text">
                        {format(h.marketValue)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-ny-text">{h.targetAllocationPct}%</td>
                      <td className="py-2.5 pl-2 text-right">
                        <button
                          type="button"
                          aria-label={`Delete ${h.symbol}`}
                          onClick={() => handleDeleteHolding(h.id)}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </NyCard>

      {/* Savings Goals */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-ny-pink-soft text-ny-pink-text">
              <Coins className="h-4 w-4" />
            </div>
            <h2 className="font-display text-lg font-semibold text-ny-text">Savings Goals</h2>
          </div>
          <NyButton
            variant="primary"
            size="sm"
            onClick={() => setGoalModalOpen(true)}
          >
            <Plus className="h-4 w-4" />
            Add Goal
          </NyButton>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {goals.map((g) => (
            <div
              key={g.id}
              className="ny-lift flex min-w-0 flex-col justify-between rounded-[22px] border border-ny-line bg-ny-card p-5 shadow-(--ny-shadow-card)"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-flex rounded-full bg-ny-track px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-ny-muted uppercase">
                      {formatGoalCategory(g.category)}
                    </span>
                    <h3 className="mt-1.5 truncate font-display text-base font-semibold text-ny-text">{g.name}</h3>
                  </div>
                  {g.progressPct >= 100 ? (
                    <NyPill tone="mint" className="shrink-0">Done</NyPill>
                  ) : (
                    <span className="shrink-0 font-display text-sm font-semibold tabular-nums text-ny-pink-text">
                      {g.progressPct}%
                    </span>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-baseline justify-between gap-1 text-sm tabular-nums">
                  <span className="font-display text-lg font-semibold text-ny-text">{format(g.currentAmount)}</span>
                  <span className="text-xs text-ny-muted">of {format(g.targetAmount)}</span>
                </div>

                <div className="mt-2">
                  <NyProgressBar pct={g.progressPct} fillTone={g.progressPct >= 100 ? 'mint' : 'guava'} />
                </div>

                <div className="mt-3 space-y-1 text-xs tabular-nums text-ny-muted">
                  {g.targetDate && <div>Target date: {g.targetDate}</div>}
                  {g.requiredMonthlyContribution !== null && (
                    <div>
                      Needed/mo:{' '}
                      <span className="font-bold text-ny-text">
                        {format(g.requiredMonthlyContribution)}
                      </span>{' '}
                      (planned {format(g.monthlyContribution)})
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-ny-line pt-3">
                <MotionButton
                  type="button"
                  onClick={() => {
                    setContribGoal(g);
                    setContribAmount(String(fromMinor(g.monthlyContribution || 10000)));
                    setContribAccId('');
                  }}
                  className="ny-press min-h-10 rounded-full bg-ny-mint-soft px-4 py-1.5 text-xs font-bold text-ny-mint-text hover:bg-ny-mint hover:text-ny-ink"
                >
                  + Contribute
                </MotionButton>
                <button
                  type="button"
                  aria-label={`Delete ${g.name}`}
                  onClick={() => handleDeleteGoal(g.id)}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Accounts & Total Wealth */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-ny-track text-ny-text">
              <Wallet className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-display text-lg font-semibold text-ny-text">Accounts &amp; Total Wealth ({currency})</h2>
                <NyInfoTooltip
                  label="Accounts & Total Wealth"
                  text="Combines checking, savings, investments, and property assets minus credit cards and loans, converted to your display currency."
                />
              </div>
              <p className="text-xs tabular-nums text-ny-muted">
                What you own {format(netWorth.totalAssets)} − What you owe {format(netWorth.totalLiabilities)} ={' '}
                <span className="font-bold text-ny-text">
                  {format(netWorth.netWorth)}
                </span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <NyButton
              variant="outline"
              size="sm"
              onClick={() => setFxModalOpen(true)}
            >
              <Globe className="h-3.5 w-3.5" />
              Currency Rates
            </NyButton>
            <NyButton
              variant="primary"
              size="sm"
              onClick={openAddAccountModal}
            >
              <Plus className="h-4 w-4" />
              Add Account
            </NyButton>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((acc) => {
            const accCurr = (acc.currency || currency).toUpperCase();
            const isForeign = accCurr !== currency.toUpperCase();
            const converted = convertToBaseMinor(acc.balance, accCurr, currency, fxMap);

            return (
              <div
                key={acc.id}
                className="ny-lift min-w-0 rounded-[22px] border border-ny-line bg-ny-card p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-ny-track px-2.5 py-0.5 text-[10px] font-bold text-ny-muted uppercase">
                        {acc.type.replace('_', ' ')}
                      </span>
                      <span className="rounded-full bg-ny-pink-soft px-2 py-0.5 text-[10px] font-bold text-ny-pink-text">
                        {accCurr}
                      </span>
                    </div>
                    <h3 className="mt-1.5 truncate font-display text-sm font-semibold text-ny-text">{acc.name}</h3>
                    <p className="truncate text-xs text-ny-muted">{acc.institution || 'Local Account'}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Edit ${acc.name}`}
                      onClick={() => openEditAccountModal(acc)}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${acc.name}`}
                      onClick={() => handleDeleteAccount(acc.id)}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 break-words font-display text-xl font-semibold tabular-nums text-ny-text">
                  {acc.type === 'credit_card'
                    ? `−${formatMoney(Math.abs(acc.balance), accCurr)}`
                    : formatMoney(acc.balance, accCurr)}
                </div>
                {isForeign && (
                  <div className="text-xs tabular-nums text-ny-muted">
                    ≈ {format(converted)} in {currency}
                  </div>
                )}

                <div className="mt-3 flex items-center gap-2">
                  <CurrencyInput
                    size="sm"
                    currency={accCurr}
                    allowNegative
                    ariaLabel={`Balance for ${acc.name}`}
                    value={balDrafts[acc.id] ?? '0'}
                    onChange={(val) =>
                      setBalDrafts((prev) => ({ ...prev, [acc.id]: val }))
                    }
                    className="flex-1"
                  />
                  <MotionButton
                    type="button"
                    onClick={() => handleUpdateBalance(acc.id)}
                    className="ny-press min-h-10 shrink-0 rounded-full bg-ny-ink px-4 py-1.5 text-xs font-bold text-ny-milk dark:bg-ny-guava dark:text-ny-ink"
                  >
                    Update
                  </MotionButton>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add Investment Modal */}
      <AnimatedModal open={holdingModalOpen} onClose={() => setHoldingModalOpen(false)}>
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-ny-text">Add Investment</h2>
          <button
            type="button"
            aria-label="Close add investment modal"
            onClick={() => setHoldingModalOpen(false)}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleCreateHolding} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
            <FormField label="Ticker / Symbol" required>
              <input
                type="text"
                required
                placeholder="e.g., VTI"
                value={hSymbol}
                onChange={(e) => setHSymbol(e.target.value)}
                className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
              />
            </FormField>
            <FormField label="Type">
              <RadixSelect
                value={hClass}
                onValueChange={setHClass}
                options={[
                  { value: 'etf', label: 'ETF' },
                  { value: 'stock', label: 'Stock' },
                  { value: 'bond', label: 'Bond' },
                  { value: 'crypto', label: 'Crypto' },
                  { value: 'property', label: 'Property' },
                  { value: 'cash', label: 'Cash' },
                ]}
              />
            </FormField>
          </div>
          <FormField label="Investment Name" required>
            <input
              type="text"
              required
              placeholder="e.g., Vanguard Total Stock ETF"
              value={hName}
              onChange={(e) => setHName(e.target.value)}
              className="min-h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
            />
          </FormField>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
            <FormField label="Shares / Units" required>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                required
                placeholder="1"
                value={hQty}
                onChange={(e) => setHQty(e.target.value)}
                className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
              />
            </FormField>
            <FormField label="Amount Invested" required>
              <CurrencyInput
                currency={currency}
                required
                placeholder="0.00"
                value={hCost}
                onChange={setHCost}
              />
            </FormField>
            <FormField label="Current Value" required>
              <CurrencyInput
                currency={currency}
                required
                placeholder="0.00"
                value={hValue}
                onChange={setHValue}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
            <FormField label="Goal Mix">
              <PercentInput placeholder="25" value={hTargetPct} onChange={setHTargetPct} />
            </FormField>
            <FormField label="Account (optional)">
              <RadixSelect
                value={hAccountId}
                onValueChange={setHAccountId}
                placeholder="Account (optional)"
                options={[
                  { value: '', label: 'None (optional)' },
                  ...accounts.map((a) => ({ value: String(a.id), label: a.name })),
                ]}
              />
            </FormField>
          </div>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setHoldingModalOpen(false)}
              className="min-h-10 rounded-full border-[1.5px] border-ny-field bg-ny-card px-5 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
            >
              Cancel
            </button>
            <MotionButton
              type="submit"
              className="ny-press min-h-10 rounded-full bg-ny-guava px-5 py-2 text-xs font-bold text-ny-ink"
            >
              Save Investment
            </MotionButton>
          </div>
        </form>
      </AnimatedModal>

      {/* Currency Exchange Rates Modal */}
      <AnimatedModal open={fxModalOpen} onClose={() => setFxModalOpen(false)}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-ny-text">Currency Exchange Rates</h2>
          <button
            type="button"
            aria-label="Close currency rates modal"
            onClick={() => setFxModalOpen(false)}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-ny-muted">
            Set how much 1 USD equals in each currency so foreign accounts convert cleanly into {currency}.
          </p>
          <MotionButton
            type="button"
            disabled={syncingFx}
            onClick={() => void handleRefreshLiveFx()}
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 self-start rounded-full border-[1.5px] border-ny-field bg-ny-card px-3.5 py-1.5 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink disabled:opacity-60 sm:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingFx ? 'animate-spin' : ''}`} />
            {syncingFx ? 'Refreshing...' : 'Refresh Live Rates'}
          </MotionButton>
        </div>
        {syncStatusMsg && (
          <div className="mb-3 rounded-[14px] bg-ny-mint-soft px-3 py-2 text-xs font-semibold text-ny-mint-text">
            {syncStatusMsg}
          </div>
        )}
        <form onSubmit={handleSaveFxRates} className="space-y-2.5">
          {Object.keys(CURRENCIES).map((code) => (
            <div key={code} className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-ny-text">{code}</span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={fxDrafts[code] ?? '1'}
                onChange={(e) =>
                  setFxDrafts((prev) => ({ ...prev, [code]: e.target.value }))
                }
                className="min-h-10 w-36 rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-1.5 text-base tabular-nums text-ny-text outline-none focus:border-ny-guava sm:w-44 sm:text-xs"
              />
            </div>
          ))}
          <div className="flex flex-col-reverse gap-2 pt-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setFxModalOpen(false)}
              className="min-h-10 rounded-full border-[1.5px] border-ny-field bg-ny-card px-5 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
            >
              Cancel
            </button>
            <MotionButton
              type="submit"
              className="ny-press min-h-10 rounded-full bg-ny-guava px-5 py-2 text-xs font-bold text-ny-ink"
            >
              Save Rates
            </MotionButton>
          </div>
        </form>
      </AnimatedModal>

      {/* Add Goal Modal */}
      <AnimatedModal open={goalModalOpen} onClose={() => setGoalModalOpen(false)}>
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-ny-text">New Savings Goal</h2>
          <button
            type="button"
            aria-label="Close add goal modal"
            onClick={() => setGoalModalOpen(false)}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleCreateGoal} className="space-y-4">
          <FormField label="Goal Name" required>
            <input
              type="text"
              required
              placeholder="e.g., Emergency Fund, Japan Trip"
              value={goalName}
              onChange={(e) => setGoalName(e.target.value)}
              className="min-h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
            />
          </FormField>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
            <FormField label={`Target (${currency})`} required>
              <CurrencyInput
                currency={currency}
                required
                placeholder="0.00"
                value={goalTarget}
                onChange={setGoalTarget}
              />
            </FormField>
            <FormField label={`Saved So Far (${currency})`}>
              <CurrencyInput
                currency={currency}
                placeholder="0.00"
                value={goalCurrent}
                onChange={setGoalCurrent}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
            <FormField label="Target Date">
              <DateInput value={goalDate} onChange={setGoalDate} />
            </FormField>
            <FormField label={`Monthly Plan (${currency})`}>
              <CurrencyInput
                currency={currency}
                placeholder="0.00"
                value={goalMonthly}
                onChange={setGoalMonthly}
              />
            </FormField>
          </div>
          <FormField label="Goal Type">
            <RadixSelect
              value={goalCat}
              onValueChange={setGoalCat}
              options={[
                { value: 'sinking_fund', label: 'Planned Expense' },
                { value: 'emergency', label: 'Emergency Backup' },
                { value: 'purchase', label: 'Big Purchase' },
                { value: 'investment', label: 'Investing' },
              ]}
            />
          </FormField>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setGoalModalOpen(false)}
              className="min-h-10 rounded-full border-[1.5px] border-ny-field bg-ny-card px-5 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
            >
              Cancel
            </button>
            <MotionButton
              type="submit"
              className="ny-press min-h-10 rounded-full bg-ny-guava px-5 py-2 text-xs font-bold text-ny-ink"
            >
              Save Goal
            </MotionButton>
          </div>
        </form>
      </AnimatedModal>

      {/* Contribute Modal */}
      <AnimatedModal
        open={Boolean(contribGoal)}
        onClose={() => setContribGoal(null)}
        maxWidthClass="max-w-sm"
      >
        {contribGoal && (
          <>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="truncate font-display text-base font-semibold text-ny-text">
                Contribute to {contribGoal.name}
              </h2>
              <button
                type="button"
                aria-label="Close contribute modal"
                onClick={() => setContribGoal(null)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleContribute} className="space-y-4">
              <FormField label={`Amount (${contribCurrency})`} required>
                <CurrencyInput
                  currency={contribCurrency}
                  required
                  value={contribAmount}
                  onChange={setContribAmount}
                />
              </FormField>
              <FormField label="Source Account (optional)">
                <RadixSelect
                  value={contribAccId}
                  onValueChange={setContribAccId}
                  placeholder="Optional"
                  options={[
                    { value: '', label: 'None (optional)' },
                    ...accounts.map((a) => ({
                      value: String(a.id),
                      label: a.name,
                      badge: (a.currency || currency).toUpperCase(),
                    })),
                  ]}
                />
              </FormField>
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setContribGoal(null)}
                  className="min-h-10 rounded-full border-[1.5px] border-ny-field bg-ny-card px-5 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
                >
                  Cancel
                </button>
                <MotionButton
                  type="submit"
                  onClick={(e) => burst(e)}
                  className="ny-press min-h-10 rounded-full bg-ny-mint px-5 py-2 text-xs font-bold text-ny-ink"
                >
                  Add Contribution
                </MotionButton>
              </div>
            </form>
          </>
        )}
      </AnimatedModal>

      {/* Add / Edit Account Modal */}
      <AnimatedModal open={accModalOpen} onClose={closeAccountModal}>
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-ny-text">
            {editingAccountId !== null ? 'Edit Account' : 'Add Account'}
          </h2>
          <button
            type="button"
            aria-label={editingAccountId !== null ? 'Close edit account modal' : 'Close add account modal'}
            onClick={closeAccountModal}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSaveAccount} className="space-y-4">
          <FormField label="Account Name" required>
            <input
              type="text"
              required
              placeholder="e.g., Main Checking, Wise EUR"
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              className="min-h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
            />
          </FormField>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
            <FormField label="Type">
              <RadixSelect
                size="sm"
                value={accType}
                onValueChange={(v) =>
                  setAccType(
                    v as 'checking' | 'savings' | 'cash' | 'investment' | 'credit_card'
                  )
                }
                options={[
                  { value: 'checking', label: 'Checking' },
                  { value: 'savings', label: 'Savings' },
                  { value: 'cash', label: 'Cash' },
                  { value: 'investment', label: 'Investment' },
                  { value: 'credit_card', label: 'Credit Card' },
                ]}
              />
            </FormField>
            <FormField label="Currency">
              <RadixSelect
                size="sm"
                value={accCurrency || currency}
                onValueChange={setAccCurrency}
                options={Object.keys(CURRENCIES).map((c) => ({ value: c, label: c }))}
              />
            </FormField>
            <FormField label="Balance" required>
              <CurrencyInput
                size="sm"
                currency={accCurrency || currency}
                allowNegative
                required
                placeholder="0.00"
                value={accBalance}
                onChange={setAccBalance}
              />
            </FormField>
          </div>

          {accType === 'credit_card' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
              <FormField label="Card Limit">
                <CurrencyInput
                  size="sm"
                  currency={accCurrency || currency}
                  placeholder="0.00"
                  value={accCreditLimit}
                  onChange={setAccCreditLimit}
                />
              </FormField>
              <FormField label="Closing Day">
                <DayOfMonthPicker
                  size="sm"
                  allowClear
                  value={accClosingDay}
                  onChange={setAccClosingDay}
                  placeholder="Optional"
                />
              </FormField>
              <FormField label="Due Day">
                <DayOfMonthPicker
                  size="sm"
                  allowClear
                  value={accDueDay}
                  onChange={setAccDueDay}
                  placeholder="Optional"
                />
              </FormField>
            </div>
          )}

          <FormField label="Bank / Institution (optional)">
            <input
              type="text"
              placeholder="e.g., Chase, BCA"
              value={accInst}
              onChange={(e) => setAccInst(e.target.value)}
              className="min-h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none focus:border-ny-guava sm:text-sm"
            />
          </FormField>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeAccountModal}
              className="min-h-10 rounded-full border-[1.5px] border-ny-field bg-ny-card px-5 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
            >
              Cancel
            </button>
            <MotionButton
              type="submit"
              className="ny-press min-h-10 rounded-full bg-ny-guava px-5 py-2 text-xs font-bold text-ny-ink"
            >
              {editingAccountId !== null ? 'Update Account' : 'Save Account'}
            </MotionButton>
          </div>
        </form>
      </AnimatedModal>
    </div>
  );
}
