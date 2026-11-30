'use client';

import React, { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Download,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useFinance } from '@/components/FinanceContext';
import { EditableTransaction, TransactionModal } from '@/components/TransactionModal';
import {
  AnimatedModal,
  AnimatedProgressBar,
  AnimatedTabPanel,
  AnimatedTabs,
  MotionButton,
} from '@/components/MotionPrimitives';
import {
  CurrencyInput,
  DateInput,
  FileDropzone,
  FormField,
  RadixSegmentedControl,
  RadixSelect,
  RadixSwitch,
  SearchInput,
} from '@/components/form';
import { fromMinor, toMinor } from '@/lib/finance/currency';
import { parseCsv } from '@/lib/finance/csv';
import { parseOfx, parseQif, type ParsedStatementRow } from '@/lib/finance/statement-parsers';
import { fetchJson, queryKeys } from '@/lib/query/keys';

interface SplitItem {
  id: number;
  categoryId: number | null;
  categoryName: string;
  amount: number;
  note: string;
}

interface TxRow {
  id: number;
  date: string;
  amount: number;
  type: 'income' | 'expense' | 'transfer';
  description: string;
  notes: string;
  tags: string[];
  isTaxDeductible: boolean;
  categoryId: number | null;
  accountId: number | null;
  toAccountId: number | null;
  loanId: number | null;
  goalId: number | null;
  splits: SplitItem[];
  categoryName: string;
  categoryColor: string;
  accountName: string;
}

interface CategoryRow {
  id: number;
  name: string;
  type: 'expense' | 'income';
  bucket: 'needs' | 'wants' | 'savings' | 'debt' | 'income';
  isFixed: boolean;
  monthlyBudget: number;
  color: string;
}

interface RecurringRow {
  id: number;
  name: string;
  amount: number;
  type: 'income' | 'expense';
  frequency: 'weekly' | 'biweekly' | 'monthly' | 'yearly';
  dayOfMonth: number;
  nextDueDate: string;
  categoryId: number | null;
  accountId: number | null;
  categoryName: string;
  accountName: string;
  autoPost: boolean;
  isActive: boolean;
  isOverdue: boolean;
}

interface CsvPresetRow {
  id: number;
  name: string;
  dateCol: number;
  descCol: number;
  amountCol: number;
}

interface AccountRow {
  id: number;
  name: string;
}

const COLOR_SWATCHES = ['#0ea5e9', '#10b981', '#f59e0b', '#f43f5e', '#a855f7', '#ec4899', '#6366f1', '#14b8a6'];

function formatBucketLabel(bucket: string): string {
  if (bucket === 'needs') return 'Essentials';
  if (bucket === 'wants') return 'Fun & Extras';
  if (bucket === 'savings') return 'Savings';
  if (bucket === 'debt') return 'Debt';
  return 'Income';
}

export default function TransactionsPage() {
  const { month, format, bumpDataVersion, currency } = useFinance();
  const [tab, setTab] = useState<'transactions' | 'budgets' | 'recurring'>('transactions');

  // Filters
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterCat, setFilterCat] = useState('all');
  const [filterAcc, setFilterAcc] = useState('all');
  const [monthScope, setMonthScope] = useState<'month' | 'all'>('month');

  // Modals
  const [editTx, setEditTx] = useState<EditableTransaction | null>(null);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [catModalOpen, setCatModalOpen] = useState(false);

  // Import state (CSV + OFX/QIF)
  const [importKind, setImportKind] = useState<'csv' | 'statement'>('csv');
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<string[][]>([]);
  const [statementRows, setStatementRows] = useState<ParsedStatementRow[]>([]);
  const [colDate, setColDate] = useState(0);
  const [colDesc, setColDesc] = useState(1);
  const [colAmount, setColAmount] = useState(2);
  const [presetName, setPresetName] = useState('');
  const [importAccountId, setImportAccountId] = useState<string>('');
  const [selectedImportFile, setSelectedImportFile] = useState<string | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('');
  const [importing, setImporting] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [categorizing, setCategorizing] = useState(false);

  // Budget & Category Manager state
  const [budgetDrafts, setBudgetDrafts] = useState<Record<number, string>>({});
  const [editCat, setEditCat] = useState<CategoryRow | null>(null);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<'expense' | 'income'>('expense');
  const [catBucket, setCatBucket] = useState<'needs' | 'wants' | 'savings' | 'debt' | 'income'>('wants');
  const [catFixed, setCatFixed] = useState(false);
  const [catBudget, setCatBudget] = useState('0');
  const [catColor, setCatColor] = useState('#0ea5e9');

  // Recurring modal state
  const [recName, setRecName] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recType, setRecType] = useState<'income' | 'expense'>('expense');
  const [recFreq, setRecFreq] = useState<'weekly' | 'biweekly' | 'monthly' | 'yearly'>('monthly');
  const [recNextDue, setRecNextDue] = useState(() => new Date().toISOString().slice(0, 10));
  const [recCatId, setRecCatId] = useState('');
  const [recAccId, setRecAccId] = useState('');
  const [recAutoPost, setRecAutoPost] = useState(false);

  const txFilterParams = {
    month: monthScope === 'month' ? month : 'all',
    search: search.trim(),
    type: filterType,
    categoryId: filterCat,
    accountId: filterAcc,
  };

  const { data: txData } = useQuery({
    queryKey: queryKeys.transactions(txFilterParams),
    queryFn: () => {
      const params = new URLSearchParams();
      if (monthScope === 'month') params.set('month', month);
      if (search.trim()) params.set('search', search.trim());
      if (filterType !== 'all') params.set('type', filterType);
      if (filterCat !== 'all') params.set('categoryId', filterCat);
      if (filterAcc !== 'all') params.set('accountId', filterAcc);
      return fetchJson<{ transactions: TxRow[] }>(`/api/transactions?${params.toString()}`);
    },
    placeholderData: keepPreviousData,
  });

  const { data: catData } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => fetchJson<{ categories: CategoryRow[] }>('/api/categories'),
  });

  const { data: accData } = useQuery({
    queryKey: queryKeys.accounts,
    queryFn: () => fetchJson<{ accounts: AccountRow[] }>('/api/accounts'),
  });

  const { data: recData } = useQuery({
    queryKey: queryKeys.recurring,
    queryFn: () => fetchJson<{ recurring: RecurringRow[] }>('/api/recurring'),
  });

  const { data: dashData } = useQuery({
    queryKey: queryKeys.dashboard(month),
    queryFn: () =>
      fetchJson<{ categoryBreakdown?: Array<{ categoryId: number; spent: number }> }>(
        `/api/dashboard?month=${encodeURIComponent(month)}`
      ),
  });

  const { data: presetData } = useQuery({
    queryKey: queryKeys.csvPresets,
    queryFn: () => fetchJson<{ presets: CsvPresetRow[] }>('/api/csv-presets'),
  });

  const transactions = txData?.transactions ?? [];
  const categories = catData?.categories ?? [];
  const accounts = accData?.accounts ?? [];
  const recurring = recData?.recurring ?? [];
  const presets = presetData?.presets ?? [];

  const categorySpend: Record<number, number> = {};
  for (const item of dashData?.categoryBreakdown ?? []) {
    categorySpend[item.categoryId] = item.spent;
  }

  useEffect(() => {
    const drafts: Record<number, string> = {};
    categories.forEach((c) => {
      drafts[c.id] = String(fromMinor(c.monthlyBudget));
    });
    setBudgetDrafts(drafts);
  }, [categories]);

  async function handleDeleteTx(id: number) {
    await fetch(`/api/transactions/${id}`, { method: 'DELETE' });
    bumpDataVersion();
  }

  async function handleSaveBudget(catId: number) {
    const minor = toMinor(budgetDrafts[catId] || '0');
    await fetch(`/api/categories/${catId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ monthlyBudget: Math.max(0, minor) }),
    });
    bumpDataVersion();
  }

  function openCategoryModal(existing?: CategoryRow) {
    if (existing) {
      setEditCat(existing);
      setCatName(existing.name);
      setCatType(existing.type);
      setCatBucket(existing.bucket);
      setCatFixed(existing.isFixed);
      setCatBudget(String(fromMinor(existing.monthlyBudget)));
      setCatColor(existing.color);
    } else {
      setEditCat(null);
      setCatName('');
      setCatType('expense');
      setCatBucket('wants');
      setCatFixed(false);
      setCatBudget('0');
      setCatColor('#0ea5e9');
    }
    setCatModalOpen(true);
  }

  async function handleSaveCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catName.trim()) return;
    const payload = {
      name: catName.trim(),
      type: catType,
      bucket: catType === 'income' ? 'income' : catBucket,
      isFixed: catFixed,
      monthlyBudget: Math.max(0, toMinor(catBudget || '0')),
      color: catColor,
    };

    const res = await fetch(editCat ? `/api/categories/${editCat.id}` : '/api/categories', {
      method: editCat ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setCatModalOpen(false);
      bumpDataVersion();
    }
  }

  async function handleDeleteCategory(id: number) {
    await fetch(`/api/categories/${id}`, { method: 'DELETE' });
    bumpDataVersion();
  }

  async function handleAutoCategorizeDb() {
    setCategorizing(true);
    setAiMessage(null);
    try {
      const res = await fetch('/api/ai/categorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applyToDb: true }),
      });
      const json = (await res.json()) as { updatedCount?: number; error?: string };
      if (!res.ok) {
        setAiMessage(json.error || 'Could not sort transactions via AI.');
      } else {
        setAiMessage(`Sorted ${json.updatedCount ?? 0} uncategorized item(s) automatically.`);
        bumpDataVersion();
      }
    } finally {
      setCategorizing(false);
    }
  }

  function handleStatementFile(file: File) {
    setSelectedImportFile(file.name);
    setSelectedPresetId('');
    const lowerName = file.name.toLowerCase();
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      if (lowerName.endsWith('.ofx') || lowerName.endsWith('.qfx') || text.includes('<STMTTRN>')) {
        setImportKind('statement');
        setStatementRows(parseOfx(text));
        setCsvHeaders([]);
        setCsvRows([]);
      } else if (lowerName.endsWith('.qif') || text.trimStart().startsWith('!Type:')) {
        setImportKind('statement');
        setStatementRows(parseQif(text));
        setCsvHeaders([]);
        setCsvRows([]);
      } else {
        setImportKind('csv');
        setStatementRows([]);
        const parsed = parseCsv(text);
        setCsvHeaders(parsed.headers);
        setCsvRows(parsed.rows);
        const dateIdx = parsed.headers.findIndex((h) => /date/i.test(h));
        const descIdx = parsed.headers.findIndex((h) => /desc|memo|merchant|name/i.test(h));
        const amtIdx = parsed.headers.findIndex((h) => /amount|value|total/i.test(h));
        setColDate(dateIdx >= 0 ? dateIdx : 0);
        setColDesc(descIdx >= 0 ? descIdx : Math.min(1, parsed.headers.length - 1));
        setColAmount(amtIdx >= 0 ? amtIdx : Math.min(2, parsed.headers.length - 1));
      }
    };
    reader.readAsText(file);
  }

  async function handleSavePreset() {
    if (!presetName.trim()) return;
    const res = await fetch('/api/csv-presets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: presetName.trim(),
        dateCol: colDate,
        descCol: colDesc,
        amountCol: colAmount,
      }),
    });
    if (res.ok) {
      setPresetName('');
      bumpDataVersion();
    }
  }

  async function handleConfirmImport() {
    setImporting(true);
    try {
      let normalized: Array<{
        date: string;
        amount: number;
        type: 'income' | 'expense';
        description: string;
        accountId: number | null;
        categoryId: null;
      }> = [];

      if (importKind === 'statement') {
        normalized = statementRows.map((r) => ({
          date: r.date,
          amount: r.amount,
          type: r.type,
          description: r.description.slice(0, 180),
          accountId: importAccountId ? parseInt(importAccountId, 10) : null,
          categoryId: null,
        }));
      } else {
        normalized = csvRows
          .map((r) => {
            const rawDate = (r[colDate] || '').trim();
            const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
              ? rawDate
              : (() => {
                  const d = new Date(rawDate);
                  return Number.isNaN(d.getTime())
                    ? new Date().toISOString().slice(0, 10)
                    : d.toISOString().slice(0, 10);
                })();
            const rawAmt = toMinor(r[colAmount] || '0');
            const type: 'income' | 'expense' = rawAmt < 0 ? 'expense' : 'income';
            return {
              date: parsedDate,
              amount: Math.abs(rawAmt),
              type,
              description: (r[colDesc] || 'Imported Transaction').slice(0, 180),
              accountId: importAccountId ? parseInt(importAccountId, 10) : null,
              categoryId: null,
            };
          })
          .filter((row) => row.amount > 0);
      }

      if (normalized.length === 0) return;

      const res = await fetch('/api/transactions/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: normalized }),
      });
      if (res.ok) {
        setImportModalOpen(false);
        setCsvHeaders([]);
        setCsvRows([]);
        setStatementRows([]);
        setSelectedImportFile(null);
        setSelectedPresetId('');
        bumpDataVersion();
      }
    } finally {
      setImporting(false);
    }
  }

  async function handleCreateRecurring(e: React.FormEvent) {
    e.preventDefault();
    const minor = toMinor(recAmount);
    if (minor <= 0 || !recName.trim()) return;
    const day = parseInt(recNextDue.slice(8, 10), 10) || 1;
    const res = await fetch('/api/recurring', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: recName.trim(),
        amount: minor,
        type: recType,
        frequency: recFreq,
        dayOfMonth: day,
        nextDueDate: recNextDue,
        categoryId: recCatId ? parseInt(recCatId, 10) : null,
        accountId: recAccId ? parseInt(recAccId, 10) : null,
        autoPost: recAutoPost,
      }),
    });
    if (res.ok) {
      setRecModalOpen(false);
      setRecName('');
      setRecAmount('');
      setRecAutoPost(false);
      bumpDataVersion();
    }
  }

  async function handleToggleAutoPost(item: RecurringRow) {
    await fetch(`/api/recurring/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ autoPost: !item.autoPost }),
    });
    bumpDataVersion();
  }

  async function handleLogRecurring(id: number) {
    await fetch(`/api/recurring/${id}/log`, { method: 'POST' });
    bumpDataVersion();
  }

  async function handleDeleteRecurring(id: number) {
    await fetch(`/api/recurring/${id}`, { method: 'DELETE' });
    bumpDataVersion();
  }

  const exportUrl =
    monthScope === 'month'
      ? `/api/transactions/export?month=${encodeURIComponent(month)}`
      : '/api/transactions/export';

  const importCount = importKind === 'statement' ? statementRows.length : csvRows.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Spending, Budgets &amp; Bills</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track everyday spending, set monthly budget limits, manage repeat bills, and import bank files.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <MotionButton
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Upload className="h-3.5 w-3.5" />
            Import Bank File
          </MotionButton>
          <a
            href={exportUrl}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Download CSV
          </a>
          <MotionButton
            type="button"
            onClick={handleAutoCategorizeDb}
            disabled={categorizing}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-60 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/70"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {categorizing ? 'Sorting...' : 'AI Auto-Sort'}
          </MotionButton>
        </div>
      </div>

      {aiMessage && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-sky-800 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-200">
          <span className="min-w-0 break-words">{aiMessage}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setAiMessage(null)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-sky-100 dark:hover:bg-sky-900/60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <AnimatedTabs
        layoutId="transactions-tabs"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { key: 'transactions', label: 'Transactions' },
          { key: 'budgets', label: 'Monthly Budgets' },
          { key: 'recurring', label: 'Bills & Subscriptions' },
        ]}
      />

      <AnimatedTabPanel panelKey={tab}>
        {tab === 'transactions' && (
          <div className="space-y-4">
            <div className="grid items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 sm:p-4 lg:grid-cols-5">
              <SearchInput
                placeholder="Search description, tag..."
                value={search}
                onChange={setSearch}
                className="sm:col-span-2 lg:col-span-1"
              />

              <RadixSelect
                size="sm"
                ariaLabel="Filter date range"
                value={monthScope}
                onValueChange={(v) => setMonthScope(v as 'month' | 'all')}
                options={[
                  { value: 'month', label: `Selected Month (${month})` },
                  { value: 'all', label: 'All Dates' },
                ]}
              />

              <RadixSelect
                size="sm"
                ariaLabel="Filter by type"
                value={filterType}
                onValueChange={setFilterType}
                options={[
                  { value: 'all', label: 'All Types' },
                  { value: 'expense', label: 'Expenses' },
                  { value: 'income', label: 'Income' },
                  { value: 'transfer', label: 'Transfers' },
                ]}
              />

              <RadixSelect
                size="sm"
                ariaLabel="Filter by category"
                value={filterCat}
                onValueChange={setFilterCat}
                options={[
                  { value: 'all', label: 'All Categories' },
                  { value: 'uncategorized', label: 'Uncategorized' },
                  ...categories.map((c) => ({
                    value: String(c.id),
                    label: c.name,
                    color: c.color,
                  })),
                ]}
              />

              <RadixSelect
                size="sm"
                ariaLabel="Filter by account"
                value={filterAcc}
                onValueChange={setFilterAcc}
                options={[
                  { value: 'all', label: 'All Accounts' },
                  ...accounts.map((a) => ({
                    value: String(a.id),
                    label: a.name,
                  })),
                ]}
              />
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              {/* Mobile Card List */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800 md:hidden">
                {transactions.length === 0 ? (
                  <div className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    No transactions match your current filters.
                  </div>
                ) : (
                  transactions.map((tx) => (
                    <div key={tx.id} className="space-y-2 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-slate-900 dark:text-white">
                            <span className="break-words">{tx.description}</span>
                            {tx.isTaxDeductible && (
                              <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                                Tax
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: tx.categoryColor }}
                              />
                              {tx.categoryName}
                            </span>
                            <span>{tx.date}</span>
                            {tx.accountName && <span>· {tx.accountName}</span>}
                          </div>
                        </div>

                        <div
                          className={`shrink-0 text-right text-sm font-semibold ${
                            tx.type === 'income'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : tx.type === 'transfer'
                                ? 'text-sky-600 dark:text-sky-400'
                                : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : '⇄ '}
                          {format(tx.amount)}
                        </div>
                      </div>

                      {tx.splits && tx.splits.length > 0 && (
                        <div className="space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {tx.splits.map((sp) => (
                            <div key={sp.id}>
                              • {sp.categoryName}: {format(sp.amount)}
                              {sp.note ? ` (${sp.note})` : ''}
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap gap-1">
                          {tx.tags.map((tag, idx) => (
                            <span
                              key={idx}
                              className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            aria-label="Edit transaction"
                            onClick={() => {
                              setEditTx(tx);
                              setTxModalOpen(true);
                            }}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            title="Edit"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete transaction"
                            onClick={() => handleDeleteTx(tx.id)}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/50"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Desktop Table View */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Account</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {transactions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                          No transactions match your current filters.
                        </td>
                      </tr>
                    ) : (
                      transactions.map((tx) => (
                        <tr
                          key={tx.id}
                          className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                        >
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                            {tx.date}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5 font-medium text-slate-900 dark:text-white">
                              <span>{tx.description}</span>
                              {tx.isTaxDeductible && (
                                <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                                  Tax
                                </span>
                              )}
                            </div>
                            {tx.splits && tx.splits.length > 0 && (
                              <div className="mt-1 space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {tx.splits.map((sp) => (
                                  <div key={sp.id}>
                                    • {sp.categoryName}: {format(sp.amount)}
                                    {sp.note ? ` (${sp.note})` : ''}
                                  </div>
                                ))}
                              </div>
                            )}
                            {tx.tags.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {tx.tags.map((tag, idx) => (
                                  <span
                                    key={idx}
                                    className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                  >
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium dark:bg-slate-800">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: tx.categoryColor }}
                              />
                              {tx.categoryName}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                            {tx.accountName}
                          </td>
                          <td
                            className={`whitespace-nowrap px-4 py-3 text-right font-semibold ${
                              tx.type === 'income'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : tx.type === 'transfer'
                                  ? 'text-sky-600 dark:text-sky-400'
                                  : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : '⇄ '}
                            {format(tx.amount)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                aria-label="Edit transaction"
                                onClick={() => {
                                  setEditTx(tx);
                                  setTxModalOpen(true);
                                }}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                title="Edit"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label="Delete transaction"
                                onClick={() => handleDeleteTx(tx.id)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                                title="Delete"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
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

        {tab === 'budgets' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Set a monthly spending limit for each category and group them into Essentials, Fun &amp; Extras, Savings, or Debt.
              </p>
              <MotionButton
                type="button"
                onClick={() => openCategoryModal()}
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500"
              >
                <Plus className="h-4 w-4" />
                New Category
              </MotionButton>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((cat) => {
                const spent = categorySpend[cat.id] ?? 0;
                const pct =
                  cat.monthlyBudget > 0 ? Math.round((spent / cat.monthlyBudget) * 1000) / 10 : 0;
                const barColor =
                  pct >= 100 ? 'bg-rose-500' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-500';
                const badgeText =
                  pct >= 100 ? 'Over Limit' : pct >= 80 ? 'Almost Full (80%+)' : 'On Track';

                return (
                  <div
                    key={cat.id}
                    className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                          <h3 className="truncate text-sm font-semibold">{cat.name}</h3>
                        </div>
                        <div className="mt-0.5 text-[11px] uppercase tracking-wider text-slate-400">
                          {cat.type === 'income' ? 'Income' : 'Expense'} · {formatBucketLabel(cat.bucket)} ·{' '}
                          {cat.isFixed ? 'Regular Bill' : 'Flexible'}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Edit ${cat.name}`}
                          onClick={() => openCategoryModal(cat)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          title="Edit category"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${cat.name}`}
                          onClick={() => handleDeleteCategory(cat.id)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                          title="Delete category"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {cat.type === 'expense' && (
                      <>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-medium">Spent: {format(spent)}</span>
                          {cat.monthlyBudget > 0 && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                pct >= 100
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                  : pct >= 80
                                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              }`}
                            >
                              {badgeText}
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5">
                          <AnimatedProgressBar pct={pct} colorClass={barColor} />
                        </div>

                        <div className="mt-4 flex items-center gap-2">
                          <CurrencyInput
                            size="sm"
                            currency={currency}
                            ariaLabel={`Monthly limit for ${cat.name}`}
                            value={budgetDrafts[cat.id] ?? '0'}
                            onChange={(val) =>
                              setBudgetDrafts((prev) => ({ ...prev, [cat.id]: val }))
                            }
                            className="flex-1"
                          />
                          <MotionButton
                            type="button"
                            onClick={() => handleSaveBudget(cat.id)}
                            className="min-h-9 shrink-0 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-sky-600 dark:hover:bg-sky-500"
                          >
                            Save Limit
                          </MotionButton>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'recurring' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <MotionButton
                type="button"
                onClick={() => setRecModalOpen(true)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500"
              >
                <Plus className="h-4 w-4" />
                Add Regular Bill / Income
              </MotionButton>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recurring.map((r) => (
                <div
                  key={r.id}
                  className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold">{r.name}</h3>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {r.categoryName} · {r.accountName}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                            r.type === 'income'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {r.frequency}
                        </span>
                        {r.isOverdue && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            Due Now
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 break-words text-xl font-bold">{format(r.amount)}</div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Next due: {r.nextDueDate}</div>

                    <div className="mt-3">
                      <RadixSwitch
                        checked={r.autoPost}
                        onCheckedChange={() => handleToggleAutoPost(r)}
                        label="Add automatically when due"
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                    <MotionButton
                      type="button"
                      onClick={() => handleLogRecurring(r.id)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/70"
                    >
                      <Play className="h-3 w-3" />
                      Record Now
                    </MotionButton>
                    <button
                      type="button"
                      aria-label={`Delete ${r.name}`}
                      onClick={() => handleDeleteRecurring(r.id)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </AnimatedTabPanel>

      {/* Edit Transaction Modal */}
      <TransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setEditTx(null);
        }}
        initialTx={editTx}
      />

      {/* Category Create/Edit Modal */}
      <AnimatedModal open={catModalOpen} onClose={() => setCatModalOpen(false)}>
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">
            {editCat ? 'Edit Category' : 'New Category'}
          </h2>
          <button
            type="button"
            aria-label="Close category modal"
            onClick={() => setCatModalOpen(false)}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <FormField label="Category Name" required>
            <input
              type="text"
              required
              placeholder="Category name"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
            />
          </FormField>

          <FormField label="Type">
            <RadixSegmentedControl
              layoutId="cat-type-seg"
              fullWidth
              disabled={Boolean(editCat)}
              value={catType}
              onValueChange={setCatType}
              options={[
                { value: 'expense', label: 'Expense' },
                { value: 'income', label: 'Income' },
              ]}
            />
          </FormField>

          {catType === 'expense' && (
            <>
              <FormField label="Spending Group">
                <RadixSegmentedControl
                  layoutId="cat-bucket-seg"
                  size="sm"
                  fullWidth
                  value={catBucket === 'income' ? 'wants' : catBucket}
                  onValueChange={(b) => setCatBucket(b)}
                  options={[
                    { value: 'needs', label: 'Essentials' },
                    { value: 'wants', label: 'Fun & Extras' },
                    { value: 'savings', label: 'Savings' },
                    { value: 'debt', label: 'Debt' },
                  ]}
                />
              </FormField>

              <FormField label={`Monthly Limit (${currency})`}>
                <CurrencyInput
                  currency={currency}
                  placeholder="0.00"
                  value={catBudget}
                  onChange={setCatBudget}
                />
              </FormField>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                <RadixSwitch
                  checked={catFixed}
                  onCheckedChange={setCatFixed}
                  label="Regular monthly bill"
                />
              </div>
            </>
          )}
          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">Badge Color</div>
            <div className="flex flex-wrap gap-2.5">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Select color ${swatch}`}
                  onClick={() => setCatColor(swatch)}
                  className={`h-8 w-8 rounded-full ${
                    catColor === swatch ? 'ring-2 ring-sky-500 ring-offset-2 dark:ring-offset-slate-900' : ''
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="min-h-10 rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <MotionButton
              type="submit"
              className="min-h-10 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              Save Category
            </MotionButton>
          </div>
        </form>
      </AnimatedModal>

      {/* Statement Import Modal */}
      <AnimatedModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        maxWidthClass="max-w-xl"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Import Bank File</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Supports CSV, OFX, and QIF files downloaded from your bank.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close import modal"
            onClick={() => setImportModalOpen(false)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-4">
          <FileDropzone
            accept=".csv,.ofx,.qfx,.qif,text/csv"
            onFileSelect={handleStatementFile}
            selectedFileName={selectedImportFile}
            label="Drop or tap to choose bank file"
            hint="Accepts .csv, .ofx, .qfx, or .qif"
          />

          {importKind === 'csv' && csvHeaders.length > 0 && (
            <>
              {presets.length > 0 && (
                <FormField label="Use Saved Bank Format">
                  <RadixSelect
                    size="sm"
                    value={selectedPresetId}
                    onValueChange={(val) => {
                      setSelectedPresetId(val);
                      const p = presets.find((item) => item.id === Number(val));
                      if (p) {
                        setColDate(Math.min(p.dateCol, csvHeaders.length - 1));
                        setColDesc(Math.min(p.descCol, csvHeaders.length - 1));
                        setColAmount(Math.min(p.amountCol, csvHeaders.length - 1));
                      }
                    }}
                    placeholder="Choose a saved format..."
                    options={[
                      { value: '', label: 'Choose a saved format...' },
                      ...presets.map((p) => ({ value: String(p.id), label: p.name })),
                    ]}
                  />
                </FormField>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
                <FormField label="Date Column">
                  <RadixSelect
                    size="sm"
                    value={String(colDate)}
                    onValueChange={(v) => setColDate(Number(v))}
                    options={csvHeaders.map((h, i) => ({ value: String(i), label: h || `Column ${i + 1}` }))}
                  />
                </FormField>
                <FormField label="Description Column">
                  <RadixSelect
                    size="sm"
                    value={String(colDesc)}
                    onValueChange={(v) => setColDesc(Number(v))}
                    options={csvHeaders.map((h, i) => ({ value: String(i), label: h || `Column ${i + 1}` }))}
                  />
                </FormField>
                <FormField label="Amount Column">
                  <RadixSelect
                    size="sm"
                    value={String(colAmount)}
                    onValueChange={(v) => setColAmount(Number(v))}
                    options={csvHeaders.map((h, i) => ({ value: String(i), label: h || `Column ${i + 1}` }))}
                  />
                </FormField>
              </div>

              <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
                <input
                  type="text"
                  placeholder="Save this format for next time (e.g. Chase Checking)"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-base text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
                />
                <button
                  type="button"
                  onClick={handleSavePreset}
                  className="h-9 shrink-0 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Save Format
                </button>
              </div>
            </>
          )}

          {importCount > 0 && (
            <>
              <FormField label="Add to Account">
                <RadixSelect
                  size="sm"
                  value={importAccountId}
                  onValueChange={setImportAccountId}
                  placeholder="None"
                  options={[
                    { value: '', label: 'None' },
                    ...accounts.map((a) => ({ value: String(a.id), label: a.name })),
                  ]}
                />
              </FormField>

              <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 p-2 text-xs dark:border-slate-800">
                <div className="mb-1 font-semibold text-slate-500 dark:text-slate-400">
                  Preview ({importCount} items)
                </div>
                {importKind === 'statement'
                  ? statementRows.slice(0, 5).map((r, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 py-1">
                        <span className="shrink-0">{r.date}</span>
                        <span className="min-w-0 flex-1 truncate">{r.description}</span>
                        <span className="shrink-0 font-mono">
                          {r.type === 'expense' ? '-' : '+'}
                          {fromMinor(r.amount).toFixed(2)}
                        </span>
                      </div>
                    ))
                  : csvRows.slice(0, 5).map((r, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 py-1">
                        <span className="shrink-0">{r[colDate]}</span>
                        <span className="min-w-0 flex-1 truncate">{r[colDesc]}</span>
                        <span className="shrink-0 font-mono">{r[colAmount]}</span>
                      </div>
                    ))}
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="min-h-10 rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <MotionButton
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={importing}
                  className="min-h-10 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  {importing ? 'Importing...' : `Import ${importCount} Rows`}
                </MotionButton>
              </div>
            </>
          )}
        </div>
      </AnimatedModal>

      {/* New Recurring Modal */}
      <AnimatedModal open={recModalOpen} onClose={() => setRecModalOpen(false)}>
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">New Regular Bill or Income</h2>
          <button
            type="button"
            aria-label="Close recurring modal"
            onClick={() => setRecModalOpen(false)}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleCreateRecurring} className="space-y-4">
          <RadixSegmentedControl
            layoutId="rec-type-seg"
            fullWidth
            value={recType}
            onValueChange={setRecType}
            options={[
              { value: 'expense', label: 'Expense' },
              { value: 'income', label: 'Income' },
            ]}
          />

          <FormField label="Name" required>
            <input
              type="text"
              required
              placeholder="Name (e.g., Apartment Rent, Salary)"
              value={recName}
              onChange={(e) => setRecName(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
            />
          </FormField>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
            <FormField label={`Amount (${currency})`} required>
              <CurrencyInput
                currency={currency}
                required
                placeholder="0.00"
                value={recAmount}
                onChange={setRecAmount}
              />
            </FormField>
            <FormField label="Next Due Date" required>
              <DateInput required value={recNextDue} onChange={setRecNextDue} />
            </FormField>
          </div>

          <FormField label="How Often">
            <RadixSegmentedControl
              layoutId="rec-freq-seg"
              size="sm"
              fullWidth
              value={recFreq}
              onValueChange={setRecFreq}
              options={[
                { value: 'weekly', label: 'Weekly' },
                { value: 'biweekly', label: 'Biweekly' },
                { value: 'monthly', label: 'Monthly' },
                { value: 'yearly', label: 'Yearly' },
              ]}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
            <FormField label="Category">
              <RadixSelect
                value={recCatId}
                onValueChange={setRecCatId}
                placeholder="Category"
                options={[
                  { value: '', label: 'Category' },
                  ...categories.map((c) => ({
                    value: String(c.id),
                    label: c.name,
                    color: c.color,
                  })),
                ]}
              />
            </FormField>
            <FormField label="Account">
              <RadixSelect
                value={recAccId}
                onValueChange={setRecAccId}
                placeholder="Account"
                options={[
                  { value: '', label: 'Account' },
                  ...accounts.map((a) => ({
                    value: String(a.id),
                    label: a.name,
                  })),
                ]}
              />
            </FormField>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
            <RadixSwitch
              checked={recAutoPost}
              onCheckedChange={setRecAutoPost}
              label="Add automatically when due"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setRecModalOpen(false)}
              className="min-h-10 rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <MotionButton
              type="submit"
              className="min-h-10 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              Save
            </MotionButton>
          </div>
        </form>
      </AnimatedModal>
    </div>
  );
}
