'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useFinance } from '@/components/FinanceContext';
import { AnimatedTabPanel, AnimatedTabs } from '@/components/MotionPrimitives';
import { RadixCheckbox } from '@/components/form';
import { useGlobalBurst } from '@/components/ny/BurstProvider';
import { PeekoMascot } from '@/components/ny/PeekoMascot';
import {
  NyBanner,
  NyButton,
  NyCard,
  NyEmptyState,
  NyPageHeader,
  NyPill,
  NyStatCard,
} from '@/components/ny/ui';
import type { StructuredBreakdownResponse } from '@/lib/ai/prompts';
import type { SanitizedFinancialSummary } from '@/lib/ai/summary-builder';
import { toMinor } from '@/lib/finance/currency';
import { fetchJson, queryKeys } from '@/lib/query/keys';

interface SavedReport {
  id: number;
  month: string;
  model: string;
  payloadJson: string;
  rawMarkdown: string;
  structured: StructuredBreakdownResponse | null;
  createdAt: string;
}

interface UsageLogRow {
  id: number;
  task: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
  status: string;
  errorMessage: string;
  createdAt: string;
}

interface UsagePayload {
  summary: {
    totalCalls: number;
    errorCount: number;
    totalPromptTokens: number;
    totalCompletionTokens: number;
    totalTokens: number;
    avgLatencyMs: number;
    byTask: Array<{ task: string; calls: number; totalTokens: number; avgLatencyMs: number }>;
  };
  logs: UsageLogRow[];
}

interface ChatItem {
  role: 'user' | 'assistant';
  content: string;
}

function renderChatContent(content: string): React.ReactNode {
  const parts: React.ReactNode[] = [];
  const boldPattern = /\*\*(.+?)\*\*/gs;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = boldPattern.exec(content)) !== null) {
    if (match.index > cursor) parts.push(content.slice(cursor, match.index));
    parts.push(<strong key={`bold-${match.index}`} className="font-semibold">{match[1]}</strong>);
    cursor = boldPattern.lastIndex;
  }

  if (cursor < content.length) parts.push(content.slice(cursor));
  return parts;
}

export default function AiAdvisorPage() {
  const queryClient = useQueryClient();
  const burst = useGlobalBurst();
  const { month, currency, settings, format, routerHealth, refreshRouterHealth, bumpDataVersion } = useFinance();
  const [tab, setTab] = useState<'breakdown' | 'chat' | 'reports' | 'usage'>('breakdown');

  const [previewOpen, setPreviewOpen] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<SavedReport | null>(null);

  const [selectedProposals, setSelectedProposals] = useState<Record<number, boolean>>({});
  const [applyingBudgets, setApplyingBudgets] = useState(false);
  const [budgetApplyMsg, setBudgetApplyMsg] = useState<string | null>(null);

  const [chatHistory, setChatHistory] = useState<ChatItem[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const { data: previewData } = useQuery({
    queryKey: queryKeys.aiPayloadPreview(month, currency),
    queryFn: () =>
      fetchJson<{ summary: SanitizedFinancialSummary; estimatedTokens: number }>(
        `/api/ai/payload-preview?month=${encodeURIComponent(month)}`
      ),
  });

  const { data: reportsData } = useQuery({
    queryKey: queryKeys.aiReports,
    queryFn: () => fetchJson<{ reports: SavedReport[] }>('/api/ai/reports'),
  });

  const { data: usageData } = useQuery({
    queryKey: queryKeys.aiUsage,
    queryFn: () => fetchJson<UsagePayload>('/api/ai/usage'),
  });

  const previewJson = JSON.stringify(previewData?.summary ?? {}, null, 2);
  const estimatedTokens = previewData?.estimatedTokens ?? 0;
  const savedReports = reportsData?.reports ?? [];
  const monthlyIncome = previewData?.summary.cashFlow.projectedMonthlyIncome ?? 0;
  const sampleAmount = (incomePct: number) => format(toMinor(Math.round((monthlyIncome * incomePct) / 100)));
  const purchaseExample = monthlyIncome > 0 ? sampleAmount(10) : null;
  const starterPrompts =
    monthlyIncome > 0
      ? [
          `Can I afford a ${sampleAmount(10)} purchase next month without hurting my goals?`,
          'How should I split my extra cash between my high-APR debt and emergency fund?',
          `What 3 expenses should I trim first to free up about ${sampleAmount(5)} per month?`,
          `How many months faster can I pay off my loans if I add ${sampleAmount(5)} per month?`,
        ]
      : [
          'Can I afford a purchase next month without hurting my goals?',
          'How should I split my extra cash between my high-APR debt and emergency fund?',
          'What 3 expenses should I trim first to save more each month?',
          'How can I pay off my loans faster?',
        ];

  useEffect(() => {
    if (!selectedReport && savedReports.length > 0) {
      const matchForMonth = savedReports.find((r) => r.month === month) || savedReports[0];
      setSelectedReport(matchForMonth);
    }
  }, [savedReports, month, selectedReport]);

  useEffect(() => {
    const props = selectedReport?.structured?.budgetProposals ?? [];
    const next: Record<number, boolean> = {};
    props.forEach((p) => {
      next[p.categoryId] = true;
    });
    setSelectedProposals(next);
    setBudgetApplyMsg(null);
  }, [selectedReport]);

  async function handleGenerateBreakdown() {
    setAnalyzing(true);
    setAnalyzeError(null);
    setBudgetApplyMsg(null);
    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAnalyzeError(json.error || 'Failed to generate analysis from 9Router.');
        await queryClient.invalidateQueries({ queryKey: queryKeys.aiUsage });
        return;
      }
      setSelectedReport(json.report);
      await queryClient.invalidateQueries({ queryKey: queryKeys.aiReports });
      await queryClient.invalidateQueries({ queryKey: queryKeys.aiUsage });
      await refreshRouterHealth();
    } catch {
      setAnalyzeError('Network error reaching backend /api/ai/analyze.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleApplyBudgetProposals(e?: React.MouseEvent<HTMLElement>) {
    const proposals = (selectedReport?.structured?.budgetProposals ?? []).filter(
      (p) => selectedProposals[p.categoryId]
    );
    if (proposals.length === 0) return;

    setApplyingBudgets(true);
    setBudgetApplyMsg(null);
    try {
      const res = await fetch('/api/ai/apply-budgets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          proposals: proposals.map((p) => ({
            categoryId: p.categoryId,
            suggestedMonthlyBudget: Math.max(0, toMinor(p.suggestedMonthlyBudget)),
          })),
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { updatedCount: number };
        setBudgetApplyMsg(`Applied ${json.updatedCount} category budget cap(s).`);
        burst(e);
        bumpDataVersion();
      }
    } finally {
      setApplyingBudgets(false);
    }
  }

  async function handleDeleteReport(id: number) {
    await fetch(`/api/ai/reports/${id}`, { method: 'DELETE' });
    if (selectedReport?.id === id) setSelectedReport(null);
    await queryClient.invalidateQueries({ queryKey: queryKeys.aiReports });
  }

  async function handleClearUsageLogs() {
    await fetch('/api/ai/usage', { method: 'DELETE' });
    await queryClient.invalidateQueries({ queryKey: queryKeys.aiUsage });
  }

  async function sendChatMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || streaming) return;

    const nextHistory: ChatItem[] = [...chatHistory, { role: 'user', content: trimmed }];
    setChatHistory([...nextHistory, { role: 'assistant', content: '' }]);
    setChatInput('');
    setChatError(null);
    setStreaming(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month, messages: nextHistory }),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setChatError(err.error || '9Router failed to respond.');
        setChatHistory(nextHistory);
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) {
        setChatError('No stream body received.');
        return;
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let assembled = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const clean = line.trim();
          if (!clean.startsWith('data:')) continue;
          const dataStr = clean.slice(5).trim();
          if (dataStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(dataStr) as {
              choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
            };
            const chunk =
              parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content ?? '';
            if (chunk) {
              assembled += chunk;
              setChatHistory([...nextHistory, { role: 'assistant', content: assembled }]);
            }
          } catch {
            // ignore non-JSON SSE keepalive lines
          }
        }
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.aiUsage });
    } catch {
      setChatError('Connection interrupted while streaming from 9Router.');
    } finally {
      setStreaming(false);
    }
  }

  const s = selectedReport?.structured;
  const isOffline = routerHealth.checked && !routerHealth.ok;

  return (
    <div className="space-y-6">
      <NyPageHeader
        title="Peeko Assistant"
        subtitle={
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-ny-track px-2.5 py-0.5 text-[11px] font-medium text-ny-text">
              <span className="text-ny-muted">Server</span>
              <code className="truncate font-mono">{settings?.nineRouterBaseUrl || 'http://localhost:20128/v1'}</code>
            </span>
            <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-ny-track px-2.5 py-0.5 text-[11px] font-medium text-ny-text">
              <span className="text-ny-muted">Model</span>
              <code className="truncate font-mono">
                {settings?.nineRouterReasoningModel || settings?.nineRouterModel || 'Auto-detect'}
              </code>
            </span>
          </span>
        }
        actions={
          <div className="flex items-center gap-3">
            {!isOffline && <PeekoMascot variant="icon" size={40} rimTone="surface" label="" />}
            <Link
              href="/settings"
              className={`ny-press min-h-10 shrink-0 items-center rounded-full border-[1.5px] border-ny-field bg-ny-card px-4 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink ${
                isOffline ? 'hidden sm:inline-flex' : 'inline-flex'
              }`}
            >
              Peeko Settings
            </Link>
          </div>
        }
      />

      {isOffline && (
        <NyBanner tone="pink">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <PeekoMascot
                variant="stage"
                perched={false}
                mood="shy"
                width={72}
                trackCursor={false}
                className="shrink-0"
              />
              <div className="min-w-0 text-xs">
                <div className="font-display text-sm font-semibold text-ny-text">
                  Peeko is currently napping (offline)
                </div>
                <p className="mt-0.5 text-ny-muted">
                  {routerHealth.error} Start{' '}
                  <code className="rounded bg-ny-card px-1.5 py-0.5 font-mono text-ny-text">9router</code>{' '}
                  on your computer and test the connection in Settings to wake Peeko up. You can still read past checkups below.
                </p>
              </div>
            </div>
            <Link
              href="/settings"
              className="ny-press inline-flex min-h-10 shrink-0 items-center justify-center self-start rounded-full bg-ny-card px-4 py-2 text-xs font-bold text-ny-text shadow-xs transition-colors hover:bg-ny-ink hover:text-ny-milk sm:self-center"
            >
              Open Peeko Settings →
            </Link>
          </div>
        </NyBanner>
      )}

      {/* Privacy Payload Preview Drawer */}
      <div className="ny-rise rounded-[22px] border border-ny-line bg-ny-card">
        <button
          type="button"
          onClick={() => setPreviewOpen(!previewOpen)}
          className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-semibold sm:px-5"
        >
          <span className="flex min-w-0 items-center gap-2 text-ny-text">
            <Eye className="h-4 w-4 shrink-0 text-ny-guava" />
            <span className="min-w-0">
              See what data Peeko sees (notes &amp; bank names stay private · ~{estimatedTokens} tokens)
            </span>
          </span>
          {previewOpen ? <ChevronUp className="h-4 w-4 shrink-0 text-ny-muted" /> : <ChevronDown className="h-4 w-4 shrink-0 text-ny-muted" />}
        </button>
        <div
          className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
            previewOpen ? 'grid-rows-[1fr] border-t border-ny-line opacity-100' : 'grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="overflow-hidden">
            {previewOpen && (
              <div className="p-4">
                <p className="mb-2 text-xs text-ny-muted">
                  Your private notes, bank names, and account numbers are never sent to Peeko.
                </p>
                <pre className="max-h-72 overflow-auto rounded-[16px] bg-ny-ink p-4 text-[11px] text-ny-mint">
                  {previewJson}
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>

      <AnimatedTabs
        layoutId="ai-advisor-tabs"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { key: 'breakdown', label: 'Monthly Checkup' },
          { key: 'chat', label: 'Chat with Peeko' },
          { key: 'reports', label: `Saved Checkups (${savedReports.length})` },
          { key: 'usage', label: `Peeko Activity (${usageData?.summary.totalCalls ?? 0})` },
        ]}
      />

      <AnimatedTabPanel panelKey={tab}>
        {tab === 'breakdown' && (
          <div className="space-y-5">
            <NyCard className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <PeekoMascot variant="icon" size={40} rimTone="card" label="" />
                <div className="min-w-0">
                  <h2 className="font-display text-base font-semibold text-ny-text">
                    Run {month} Peeko Checkup
                  </h2>
                  <p className="text-xs text-ny-muted">
                    Peeko reviews your month for personalized safe-to-spend limits, debt payoff advice, spending tips, and budget caps.
                  </p>
                </div>
              </div>
              <NyButton
                type="button"
                variant="primary"
                onClick={handleGenerateBreakdown}
                disabled={analyzing}
              >
                {analyzing ? (
                  <span className="ny-spinner h-4 w-4 rounded-full border-2 border-ny-ink border-t-transparent" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {analyzing ? 'Peeko is thinking...' : 'Run Peeko Checkup'}
              </NyButton>
            </NyCard>

            {analyzeError && (
              <NyBanner tone="pink">
                <span className="text-xs font-medium">{analyzeError}</span>
              </NyBanner>
            )}

            {!selectedReport && !analyzing && (
              <NyEmptyState
                perchedMascot
                title="Ready for a quick money peek?"
                description={`Run a ${month} checkup and Peeko will review your safe-to-spend balance, loans, and savings goals.`}
              />
            )}

            {selectedReport && s && (
              <div className="space-y-4">
                <NyCard className="border-ny-guava/40 bg-ny-pink-soft/30">
                  <div className="mb-1.5 flex items-center gap-2">
                    <PeekoMascot variant="icon" size={22} rimTone="card" label="" />
                    <div className="break-words text-xs font-bold uppercase tracking-wider text-ny-pink-text">
                      Peeko&apos;s Summary ({selectedReport.month})
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-ny-text">
                    {s.executiveSummary}
                  </p>
                  {s.varianceHighlights && s.varianceHighlights.length > 0 && (
                    <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-ny-muted">
                      {s.varianceHighlights.map((v, i) => (
                        <li key={i}>{v}</li>
                      ))}
                    </ul>
                  )}
                </NyCard>

                <div className="grid gap-4 md:grid-cols-3">
                  <NyCard lift>
                    <div className="text-xs font-bold uppercase text-ny-muted">
                      Suggested Safe to Spend
                    </div>
                    <div className="mt-2 break-words font-display text-xl font-bold text-ny-text sm:text-2xl">
                      {s.safeToSpendAdvice.recommendedMonthly} / mo
                    </div>
                    <div className="mt-1 text-xs text-ny-muted">
                      Per week: {s.safeToSpendAdvice.recommendedWeekly} · Per day:{' '}
                      {s.safeToSpendAdvice.recommendedDaily}
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-ny-muted">
                      {s.safeToSpendAdvice.rationale}
                    </p>
                  </NyCard>

                  <NyCard lift>
                    <div className="text-xs font-bold uppercase text-ny-mint-text">
                      Suggested Savings
                    </div>
                    <div className="mt-2 break-words font-display text-xl font-bold text-ny-text sm:text-2xl">
                      {s.savingsAllocation.recommendedMonthlySavings} / mo
                    </div>
                    <div className="mt-1 text-xs text-ny-muted">
                      Emergency backup: {s.savingsAllocation.emergencyFundMonthly} / mo
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-ny-muted">
                      {s.savingsAllocation.goalsAllocationNote}
                    </p>
                  </NyCard>

                  <NyCard lift>
                    <div className="text-xs font-bold uppercase text-ny-pink-text">
                      Best Debt to Pay Extra ({s.debtPaydownStrategy.strategyName})
                    </div>
                    <div className="mt-2 break-words font-display text-xl font-bold text-ny-text sm:text-2xl">
                      +{s.debtPaydownStrategy.recommendedExtraPayment} / mo
                    </div>
                    <div className="mt-1 text-xs font-semibold text-ny-text">
                      Focus on: {s.debtPaydownStrategy.priorityLoanName}
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-ny-muted">
                      {s.debtPaydownStrategy.rationale}
                    </p>
                  </NyCard>
                </div>

                {/* Suggested Budget Limits */}
                {s.budgetProposals && s.budgetProposals.length > 0 && (
                  <NyCard className="border-ny-mint/50">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-semibold text-ny-text">
                          Suggested Budget Limits
                        </h3>
                        <p className="text-xs text-ny-muted">
                          Pick which suggested monthly limits you want to save to your budgets.
                        </p>
                      </div>
                      <NyButton
                        type="button"
                        variant="mint"
                        size="sm"
                        disabled={applyingBudgets}
                        onClick={(e) => void handleApplyBudgetProposals(e)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {applyingBudgets ? 'Saving...' : 'Apply Selected Limits'}
                      </NyButton>
                    </div>

                    {budgetApplyMsg && (
                      <div className="mt-3">
                        <NyBanner tone="mint">
                          <span className="text-xs font-semibold">{budgetApplyMsg}</span>
                        </NyBanner>
                      </div>
                    )}

                    <div className="mt-3 space-y-2">
                      {s.budgetProposals.map((prop) => {
                        const checkboxId = `budget-prop-${prop.categoryId}`;
                        return (
                          <div
                            key={prop.categoryId}
                            className="flex flex-col gap-2 rounded-[16px] border border-ny-line bg-ny-bg/60 p-3 text-xs sm:flex-row sm:items-start sm:justify-between sm:gap-3"
                          >
                            <div className="flex min-w-0 items-start gap-2.5">
                              <RadixCheckbox
                                id={checkboxId}
                                accent="emerald"
                                checked={Boolean(selectedProposals[prop.categoryId])}
                                onCheckedChange={(checked) =>
                                  setSelectedProposals((prev) => ({
                                    ...prev,
                                    [prop.categoryId]: checked,
                                  }))
                                }
                                className="mt-0.5"
                              />
                              <label htmlFor={checkboxId} className="min-w-0 cursor-pointer">
                                <div className="font-semibold text-ny-text">{prop.categoryName}</div>
                                <div className="text-ny-muted">{prop.rationale}</div>
                              </label>
                            </div>
                            <div className="shrink-0 pl-7 font-mono font-semibold text-ny-text sm:pl-0 sm:text-right">
                              {prop.currentBudget} →{' '}
                              <span className="text-ny-mint-text">
                                {prop.suggestedMonthlyBudget}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </NyCard>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                  <NyCard>
                    <h3 className="font-display text-sm font-semibold text-ny-text">Where You Can Save Money</h3>
                    <ul className="mt-3 space-y-3">
                      {s.topSpendingLeaks.map((leak, idx) => (
                        <li
                          key={idx}
                          className="rounded-[16px] border border-ny-line bg-ny-bg/60 p-3 text-xs"
                        >
                          <div className="flex flex-wrap justify-between gap-1 font-semibold text-ny-text">
                            <span>{leak.category}</span>
                            <NyPill tone="mint">
                              Save ~{leak.estimatedMonthlySavings}/mo
                            </NyPill>
                          </div>
                          <p className="mt-1.5 text-ny-muted">{leak.actionTip}</p>
                        </li>
                      ))}
                    </ul>
                  </NyCard>

                  <NyCard>
                    <h3 className="font-display text-sm font-semibold text-ny-text">Spending Balance &amp; Next Steps</h3>
                    <p className="mt-2 text-xs text-ny-muted">
                      {s.frameworkComparison.summary} (Essentials {s.frameworkComparison.needsPct}% · Fun &amp; Extras{' '}
                      {s.frameworkComparison.wantsPct}% · Savings &amp; Debt{' '}
                      {s.frameworkComparison.savingsAndDebtPct}%)
                    </p>
                    <ol className="mt-4 list-decimal space-y-2 pl-4 text-xs text-ny-text">
                      {s.actionPlan.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </NyCard>
                </div>
              </div>
            )}

            {selectedReport && !s && (
              <NyCard>
                <div className="mb-2 text-xs text-ny-muted">
                  Peeko Response
                </div>
                <pre className="whitespace-pre-wrap break-words text-xs leading-relaxed text-ny-text">
                  {selectedReport.rawMarkdown}
                </pre>
              </NyCard>
            )}
          </div>
        )}

        {tab === 'chat' && (
          <div className="ny-rise flex h-[62dvh] min-h-[420px] max-h-[600px] flex-col rounded-[22px] border border-ny-line bg-ny-card sm:h-[560px]">
            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {chatHistory.length === 0 ? (
                <div className="space-y-4 py-6 text-center">
                  <div className="flex justify-center">
                    <PeekoMascot
                      variant="stage"
                      perched={false}
                      mood={isOffline ? 'shy' : 'curious'}
                      width={120}
                    />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-ny-text">
                      Ask Peeko About Your Money
                    </h3>
                    <p className="text-xs text-ny-muted">
                      Peeko answers using your {month} spending, loans, and savings goals.
                    </p>
                  </div>
                  <div className="mx-auto grid max-w-2xl gap-2 sm:grid-cols-2">
                    {starterPrompts.map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => sendChatMessage(p)}
                        className="ny-press min-h-11 rounded-[16px] border border-ny-line bg-ny-bg/60 p-3 text-left text-xs font-medium text-ny-text transition-colors hover:border-ny-guava"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                chatHistory.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`ny-fade-up flex items-start gap-2.5 ${
                      msg.role === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {msg.role === 'assistant' && (
                      <PeekoMascot
                        variant="icon"
                        size={30}
                        rimTone="card"
                        label=""
                        className="mt-1 shrink-0"
                      />
                    )}
                    <div
                      className={`max-w-[88%] whitespace-pre-wrap break-words rounded-[18px] px-4 py-3 text-xs leading-relaxed sm:max-w-[82%] sm:text-sm ${
                        msg.role === 'user'
                          ? 'bg-ny-guava font-medium text-ny-ink'
                          : 'border border-ny-line bg-ny-bg text-ny-text'
                      }`}
                    >
                      {msg.role === 'assistant'
                        ? renderChatContent(
                            msg.content ||
                              (streaming && idx === chatHistory.length - 1
                                ? 'Peeko is thinking...'
                                : '')
                          )
                        : msg.content ||
                          (streaming && idx === chatHistory.length - 1
                            ? 'Peeko is thinking...'
                            : '')}
                    </div>
                  </div>
                ))
              )}
              {chatError && (
                <NyBanner tone="pink">
                  <span className="text-xs">{chatError}</span>
                </NyBanner>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendChatMessage(chatInput);
              }}
              className="border-t border-ny-line p-3 sm:p-4"
            >
              <div className="flex items-center gap-2 rounded-full border-[1.5px] border-ny-field bg-ny-bg/60 p-1.5 pl-4 transition focus-within:border-ny-guava">
                <input
                  type="text"
                  placeholder={
                    purchaseExample
                      ? `Ask Peeko e.g. "Can I afford a ${purchaseExample} trip?" or "How can I save more?"`
                      : 'Ask Peeko e.g. "Can I afford a trip?" or "How can I save more?"'
                  }
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  disabled={streaming}
                  className="min-w-0 flex-1 bg-transparent py-1.5 text-base text-ny-text outline-none placeholder:text-ny-muted sm:text-sm"
                />
                <NyButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={streaming || !chatInput.trim()}
                >
                  <Send className="h-4 w-4" />
                  <span>Send</span>
                </NyButton>
              </div>
            </form>
          </div>
        )}

        {tab === 'reports' && (
          <div className="space-y-3">
            {savedReports.length === 0 ? (
              <NyCard className="border-dashed p-8 text-center text-sm text-ny-muted">
                No saved checkups yet. Run a Monthly Checkup with Peeko to save it on this device.
              </NyCard>
            ) : (
              savedReports.map((r) => (
                <NyCard
                  key={r.id}
                  className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="break-words font-display text-sm font-semibold text-ny-text">
                      {r.month} Money Checkup
                    </div>
                    <div className="mt-0.5 text-xs text-ny-muted">
                      Created {new Date(r.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <NyButton
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelectedReport(r);
                        setTab('breakdown');
                      }}
                    >
                      View Checkup
                    </NyButton>
                    <button
                      type="button"
                      aria-label={`Delete ${r.month} checkup`}
                      onClick={() => handleDeleteReport(r.id)}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </NyCard>
              ))
            )}
          </div>
        )}

        {tab === 'usage' && usageData && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              <NyStatCard
                label="Total Peeko Requests"
                value={String(usageData.summary.totalCalls)}
                sub={`${usageData.summary.errorCount} failed`}
                className="col-span-2 sm:col-span-1"
              />
              <NyStatCard
                label="Total Tokens Used"
                value={usageData.summary.totalTokens.toLocaleString()}
                sub={`Sent: ${usageData.summary.totalPromptTokens.toLocaleString()} · Reply: ${usageData.summary.totalCompletionTokens.toLocaleString()}`}
              />
              <NyStatCard
                label="Average Speed"
                value={`${usageData.summary.avgLatencyMs} ms`}
              />
            </div>

            <div className="ny-rise overflow-hidden rounded-[22px] border border-ny-line bg-ny-card shadow-(--ny-shadow-card)">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ny-line px-4 py-3">
                <div className="flex items-center gap-2 font-display text-xs font-semibold text-ny-text">
                  <Activity className="h-4 w-4 text-ny-guava" />
                  Recent Peeko Activity
                </div>
                {usageData.logs.length > 0 && (
                  <NyButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleClearUsageLogs}
                    className="border-ny-blush bg-ny-pink-soft/60 text-ny-pink-text hover:bg-ny-pink-soft"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear History
                  </NyButton>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-ny-line bg-ny-bg/70 text-ny-muted">
                    <tr>
                      <th className="whitespace-nowrap px-4 py-2.5">Task</th>
                      <th className="whitespace-nowrap px-4 py-2.5">Model</th>
                      <th className="whitespace-nowrap px-4 py-2.5 text-right">Tokens</th>
                      <th className="whitespace-nowrap px-4 py-2.5 text-right">Latency</th>
                      <th className="whitespace-nowrap px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ny-line">
                    {usageData.logs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-ny-muted">
                          No Peeko requests logged yet.
                        </td>
                      </tr>
                    ) : (
                      usageData.logs.map((log) => (
                        <tr key={log.id} className="transition-colors hover:bg-ny-bg/40">
                          <td className="whitespace-nowrap px-4 py-2 font-medium capitalize text-ny-text">
                            {log.task.replace('_', ' ')}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px] text-ny-muted">{log.model}</td>
                          <td className="whitespace-nowrap px-4 py-2 text-right font-mono text-ny-text">
                            {log.totalTokens.toLocaleString()}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums text-ny-text">{log.latencyMs} ms</td>
                          <td className="whitespace-nowrap px-4 py-2">
                            <NyPill tone={log.status === 'ok' ? 'mint' : 'pink'}>
                              {log.status}
                            </NyPill>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </AnimatedTabPanel>
    </div>
  );
}
