'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useFinance } from '@/components/FinanceContext';
import { AnimatedTabPanel, AnimatedTabs, MotionButton } from '@/components/MotionPrimitives';
import { RadixCheckbox } from '@/components/form';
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

  async function handleApplyBudgetProposals() {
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">AI Money Coach</h1>
          <p className="break-words text-sm text-slate-500 dark:text-slate-400">
            Connected to <span className="break-all font-mono text-xs">{settings?.nineRouterBaseUrl || 'http://localhost:20128/v1'}</span> · AI Model:{' '}
            <span className="break-all font-mono text-xs">
              {settings?.nineRouterReasoningModel || settings?.nineRouterModel || 'Auto-detect'}
            </span>
          </p>
        </div>
        <Link
          href="/settings"
          className="inline-flex min-h-10 shrink-0 items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          AI Settings
        </Link>
      </div>

      {routerHealth.checked && !routerHealth.ok && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0">
            <div className="font-semibold">AI Assistant is currently offline</div>
            <p className="mt-0.5">
              {routerHealth.error} Start <code className="rounded bg-amber-100 px-1 py-0.5 dark:bg-amber-900">9router</code> on your computer and test the connection in Settings. You can still read past checkups below.
            </p>
          </div>
        </div>
      )}

      {/* Privacy Payload Preview Drawer */}
      <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setPreviewOpen(!previewOpen)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-xs font-semibold sm:px-5"
        >
          <span className="flex min-w-0 items-center gap-2 text-slate-700 dark:text-slate-200">
            <Eye className="h-4 w-4 shrink-0 text-sky-500" />
            <span className="min-w-0">
              See what data is shared with AI (notes &amp; bank names stay private · ~{estimatedTokens} tokens)
            </span>
          </span>
          {previewOpen ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
        </button>
        <AnimatePresence>
          {previewOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden border-t border-slate-100 dark:border-slate-800"
            >
              <div className="p-4">
                <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
                  Your private notes, bank names, and account numbers are never sent.
                </p>
                <pre className="max-h-72 overflow-auto rounded-xl bg-slate-950 p-4 text-[11px] text-emerald-300">
                  {previewJson}
                </pre>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatedTabs
        layoutId="ai-advisor-tabs"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { key: 'breakdown', label: 'Monthly Checkup' },
          { key: 'chat', label: 'Ask AI' },
          { key: 'reports', label: `Saved Checkups (${savedReports.length})` },
          { key: 'usage', label: `AI Activity (${usageData?.summary.totalCalls ?? 0})` },
        ]}
      />

      <AnimatedTabPanel panelKey={tab}>
        {tab === 'breakdown' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="min-w-0">
                <h2 className="text-base font-semibold">Run {month} Money Checkup</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Gets personalized safe-to-spend limits, debt payoff advice, spending tips, and budget suggestions.
                </p>
              </div>
              <MotionButton
                type="button"
                onClick={handleGenerateBreakdown}
                disabled={analyzing}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                {analyzing ? 'Thinking...' : 'Run AI Checkup'}
              </MotionButton>
            </div>

            {analyzeError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
                {analyzeError}
              </div>
            )}

            {selectedReport && s && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 dark:border-sky-900 dark:bg-sky-950/30 sm:p-5">
                  <div className="mb-1 break-words text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                    Summary ({selectedReport.month} · {selectedReport.model})
                  </div>
                  <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                    {s.executiveSummary}
                  </p>
                  {s.varianceHighlights && s.varianceHighlights.length > 0 && (
                    <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
                      {s.varianceHighlights.map((v, i) => (
                        <li key={i}>{v}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                    <div className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                      Suggested Safe to Spend
                    </div>
                    <div className="mt-2 break-words text-xl font-bold sm:text-2xl">
                      {s.safeToSpendAdvice.recommendedMonthly} / mo
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Per week: {s.safeToSpendAdvice.recommendedWeekly} · Per day:{' '}
                      {s.safeToSpendAdvice.recommendedDaily}
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {s.safeToSpendAdvice.rationale}
                    </p>
                  </div>

                  <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                    <div className="text-xs font-semibold uppercase text-emerald-600 dark:text-emerald-400">
                      Suggested Savings
                    </div>
                    <div className="mt-2 break-words text-xl font-bold sm:text-2xl">
                      {s.savingsAllocation.recommendedMonthlySavings} / mo
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Emergency backup: {s.savingsAllocation.emergencyFundMonthly} / mo
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {s.savingsAllocation.goalsAllocationNote}
                    </p>
                  </div>

                  <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                    <div className="text-xs font-semibold uppercase text-rose-600 dark:text-rose-400">
                      Best Debt to Pay Extra ({s.debtPaydownStrategy.strategyName})
                    </div>
                    <div className="mt-2 break-words text-xl font-bold sm:text-2xl">
                      +{s.debtPaydownStrategy.recommendedExtraPayment} / mo
                    </div>
                    <div className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                      Focus on: {s.debtPaydownStrategy.priorityLoanName}
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {s.debtPaydownStrategy.rationale}
                    </p>
                  </div>
                </div>

                {/* Suggested Budget Limits */}
                {s.budgetProposals && s.budgetProposals.length > 0 && (
                  <div className="rounded-2xl border border-emerald-200 bg-white p-4 dark:border-emerald-900 dark:bg-slate-900 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold">
                          Suggested Budget Limits
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Pick which suggested monthly limits you want to save to your budgets.
                        </p>
                      </div>
                      <MotionButton
                        type="button"
                        disabled={applyingBudgets}
                        onClick={handleApplyBudgetProposals}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {applyingBudgets ? 'Saving...' : 'Apply Selected Limits'}
                      </MotionButton>
                    </div>

                    {budgetApplyMsg && (
                      <div className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        {budgetApplyMsg}
                      </div>
                    )}

                    <div className="mt-3 space-y-2">
                      {s.budgetProposals.map((prop) => {
                        const checkboxId = `budget-prop-${prop.categoryId}`;
                        return (
                          <div
                            key={prop.categoryId}
                            className="flex flex-col gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/70 sm:flex-row sm:items-start sm:justify-between sm:gap-3"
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
                                <div className="font-semibold">{prop.categoryName}</div>
                                <div className="text-slate-500 dark:text-slate-400">{prop.rationale}</div>
                              </label>
                            </div>
                            <div className="shrink-0 pl-7 font-mono font-semibold sm:pl-0 sm:text-right">
                              {prop.currentBudget} →{' '}
                              <span className="text-emerald-600 dark:text-emerald-400">
                                {prop.suggestedMonthlyBudget}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                    <h3 className="text-sm font-semibold">Where You Can Save Money</h3>
                    <ul className="mt-3 space-y-3">
                      {s.topSpendingLeaks.map((leak, idx) => (
                        <li
                          key={idx}
                          className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/70"
                        >
                          <div className="flex flex-wrap justify-between gap-1 font-semibold">
                            <span>{leak.category}</span>
                            <span className="text-emerald-600 dark:text-emerald-400">
                              Save ~{leak.estimatedMonthlySavings}/mo
                            </span>
                          </div>
                          <p className="mt-1 text-slate-600 dark:text-slate-300">{leak.actionTip}</p>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                    <h3 className="text-sm font-semibold">Spending Balance &amp; Next Steps</h3>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                      {s.frameworkComparison.summary} (Essentials {s.frameworkComparison.needsPct}% · Fun &amp; Extras{' '}
                      {s.frameworkComparison.wantsPct}% · Savings &amp; Debt{' '}
                      {s.frameworkComparison.savingsAndDebtPct}%)
                    </p>
                    <ol className="mt-4 list-decimal space-y-2 pl-4 text-xs text-slate-700 dark:text-slate-200">
                      {s.actionPlan.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </div>
                </div>
              </div>
            )}

            {selectedReport && !s && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                <div className="mb-2 text-xs text-slate-500 dark:text-slate-400">
                  AI Response ({selectedReport.model})
                </div>
                <pre className="whitespace-pre-wrap break-words text-xs leading-relaxed">
                  {selectedReport.rawMarkdown}
                </pre>
              </div>
            )}
          </div>
        )}

        {tab === 'chat' && (
          <div className="flex h-[62dvh] min-h-[420px] max-h-[600px] flex-col rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 sm:h-[560px]">
            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {chatHistory.length === 0 ? (
                <div className="space-y-4 py-6 text-center">
                  <Bot className="mx-auto h-10 w-10 text-sky-500" />
                  <div>
                    <h3 className="text-base font-semibold">Ask About Your Money</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Answers based on your {month} spending, loans, and savings goals.
                    </p>
                  </div>
                  <div className="mx-auto grid max-w-2xl gap-2 sm:grid-cols-2">
                    {starterPrompts.map((p, idx) => (
                      <MotionButton
                        key={idx}
                        type="button"
                        onClick={() => sendChatMessage(p)}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-xs font-medium hover:border-sky-400 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-sky-500"
                      >
                        {p}
                      </MotionButton>
                    ))}
                  </div>
                </div>
              ) : (
                chatHistory.map((msg, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16 }}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-xs leading-relaxed sm:max-w-[82%] sm:text-sm ${
                        msg.role === 'user'
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {msg.role === 'assistant'
                        ? renderChatContent(msg.content || (streaming && idx === chatHistory.length - 1 ? 'Thinking...' : ''))
                        : msg.content || (streaming && idx === chatHistory.length - 1 ? 'Thinking...' : '')}
                    </div>
                  </motion.div>
                ))
              )}
              {chatError && (
                <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                  {chatError}
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendChatMessage(chatInput);
              }}
              className="border-t border-slate-200 p-3 dark:border-slate-800 sm:p-4"
            >
              <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1.5 pl-3.5 transition focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800">
                <input
                  type="text"
                  placeholder={
                    purchaseExample
                      ? `Ask e.g. "Can I afford a ${purchaseExample} trip?" or "How can I save more?"`
                      : 'Ask e.g. "Can I afford a trip?" or "How can I save more?"'
                  }
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  disabled={streaming}
                  className="min-w-0 flex-1 bg-transparent py-1.5 text-base text-slate-900 outline-none placeholder:text-slate-400 dark:text-white sm:text-sm"
                />
                <MotionButton
                  type="submit"
                  disabled={streaming || !chatInput.trim()}
                  className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-50 sm:px-4"
                >
                  <Send className="h-4 w-4" />
                  <span>Send</span>
                </MotionButton>
              </div>
            </form>
          </div>
        )}

        {tab === 'reports' && (
          <div className="space-y-3">
            {savedReports.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                No saved checkups yet. Run a Monthly Checkup to save it on this device.
              </div>
            ) : (
              savedReports.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="break-words text-sm font-semibold">
                      {r.month} Money Checkup · {r.model || 'AI'}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Created {new Date(r.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <MotionButton
                      type="button"
                      onClick={() => {
                        setSelectedReport(r);
                        setTab('breakdown');
                      }}
                      className="min-h-10 rounded-xl bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/70"
                    >
                      View Checkup
                    </MotionButton>
                    <button
                      type="button"
                      aria-label={`Delete ${r.month} checkup`}
                      onClick={() => handleDeleteReport(r.id)}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'usage' && usageData && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-xs text-slate-500 dark:text-slate-400">Total AI Requests</div>
                <div className="mt-1 text-xl font-bold sm:text-2xl">{usageData.summary.totalCalls}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {usageData.summary.errorCount} failed
                </div>
              </div>
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-xs text-slate-500 dark:text-slate-400">Total Tokens Used</div>
                <div className="mt-1 break-words text-xl font-bold sm:text-2xl">
                  {usageData.summary.totalTokens.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Sent: {usageData.summary.totalPromptTokens.toLocaleString()} · Reply:{' '}
                  {usageData.summary.totalCompletionTokens.toLocaleString()}
                </div>
              </div>
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-xs text-slate-500 dark:text-slate-400">Average Speed</div>
                <div className="mt-1 text-xl font-bold sm:text-2xl">{usageData.summary.avgLatencyMs} ms</div>
              </div>
              <div className="col-span-2 flex items-center justify-start rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-1 lg:justify-end">
                <MotionButton
                  type="button"
                  onClick={handleClearUsageLogs}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/80"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear History
                </MotionButton>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3 text-xs font-semibold dark:border-slate-800">
                <Activity className="h-4 w-4 text-sky-500" />
                Recent AI Activity
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/50 dark:text-slate-300">
                    <tr>
                      <th className="whitespace-nowrap px-4 py-2.5">Task</th>
                      <th className="whitespace-nowrap px-4 py-2.5">Model</th>
                      <th className="whitespace-nowrap px-4 py-2.5 text-right">Tokens</th>
                      <th className="whitespace-nowrap px-4 py-2.5 text-right">Latency</th>
                      <th className="whitespace-nowrap px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {usageData.logs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">
                          No AI requests logged yet.
                        </td>
                      </tr>
                    ) : (
                      usageData.logs.map((log) => (
                        <tr key={log.id}>
                          <td className="whitespace-nowrap px-4 py-2 font-medium capitalize">
                            {log.task.replace('_', ' ')}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px]">{log.model}</td>
                          <td className="whitespace-nowrap px-4 py-2 text-right font-mono">
                            {log.totalTokens.toLocaleString()}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 text-right">{log.latencyMs} ms</td>
                          <td className="whitespace-nowrap px-4 py-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                log.status === 'ok'
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                  : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                              }`}
                            >
                              {log.status}
                            </span>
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
