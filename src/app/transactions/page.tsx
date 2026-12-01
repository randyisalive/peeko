'use client';

import React, { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Download,
  Paperclip,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BudgetOverridesPanel } from '@/components/BudgetOverridesPanel';
import { CategoryIcon, TransactionIcon } from '@/components/FinanceIcons';
import { ReceiptVaultModal } from '@/components/ReceiptVaultModal';
import { StatementReview } from '@/components/StatementReview';
import { TrashDrawer } from '@/components/TrashDrawer';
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
  RadixCheckbox,
  RadixSegmentedControl,
  RadixSelect,
  RadixSwitch,
  SearchInput,
  TagInput,
} from '@/components/form';
import { formatMoney, fromMinor, toMinor } from '@/lib/finance/currency';
import type { MonthlyBudgetSuggestion, MonthlyBudgetSuggestionResponse } from '@/lib/ai/prompts';
import { parseCsv } from '@/lib/finance/csv';
import {
  computeNextDynamicDueDate,
  formatRecurringRuleLabel,
  previewUpcomingRecurringDates,
  type RecurringDateRule,
} from '@/lib/finance/recurring-dates';
import { calculatePaycheckAllocation } from '@/lib/finance/rollover';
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
  accountName: string;
  accountCurrency?: string;
  toAccountName?: string | null;
  toAccountCurrency?: string;
  attachmentCount?: number;
}

interface CategoryRow {
  id: number;
  name: string;
  type: 'expense' | 'income';
  bucket: 'needs' | 'wants' | 'savings' | 'debt' | 'income';
  isFixed: boolean;
  rolloverEnabled?: boolean;
  monthlyBudget: number;
  baseBudgetMinor?: number;
  overrideBudgetMinor?: number | null;
  isOverridden?: boolean;
  carryOverMinor?: number;
  effectiveBudgetMinor?: number;
  color: string;
  icon?: string;
}

interface RuleRow {
  id: number;
  pattern: string;
  matchType: 'contains' | 'starts_with' | 'exact';
  txType: 'any' | 'expense' | 'income';
  categoryId: number | null;
  accountId: number | null;
  tags: string[];
  priority: number;
  isActive: boolean;
}

interface RecurringRow {
  id: number;
  name: string;
  amount: number;
  type: 'income' | 'expense';
  frequency: 'weekly' | 'biweekly' | 'monthly' | 'yearly';
  dayOfMonth: number;
  dateRule?: RecurringDateRule;
  businessDayOffset?: number;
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
  const { month, format, bumpDataVersion, currency, activeProfileId } = useFinance();
  const formatTxAmount = (amount: number, txCurrency?: string) =>
    formatMoney(amount, txCurrency || currency);
  const [tab, setTab] = useState<'transactions' | 'budgets' | 'recurring' | 'rules' | 'review'>('transactions');

  // Bulk select & actions
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkCategoryId, setBulkCategoryId] = useState('');
  const [bulkTagInput, setBulkTagInput] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterCat, setFilterCat] = useState('all');
  const [filterAcc, setFilterAcc] = useState('all');
  const [receiptFilter, setReceiptFilter] = useState<'all' | 'has_receipt' | 'missing_tax_receipt'>('all');
  const [monthScope, setMonthScope] = useState<'month' | 'all'>('month');

  // Modals & Phase 8 Drawers
  const [editTx, setEditTx] = useState<EditableTransaction | null>(null);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [receiptVaultTx, setReceiptVaultTx] = useState<{ id: number; description: string } | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [undoDeleteState, setUndoDeleteState] = useState<{
    ids: number[];
    label: string;
    impactedStatementReviews?: Array<{ accountName: string; month: string }>;
  } | null>(null);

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
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [selectedImportFile, setSelectedImportFile] = useState<string | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('');
  const [importing, setImporting] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [categorizing, setCategorizing] = useState(false);

  // Budget & Category Manager state
  const [budgetDrafts, setBudgetDrafts] = useState<Record<number, string>>({});
  const [budgetSuggestionData, setBudgetSuggestionData] = useState<{
    scope: string;
    suggestions: Record<number, MonthlyBudgetSuggestion>;
  } | null>(null);
  const [suggestingBudgets, setSuggestingBudgets] = useState(false);
  const [applyingBudgetSuggestions, setApplyingBudgetSuggestions] = useState(false);
  const [budgetFeedback, setBudgetFeedback] = useState<{
    scope: string;
    message: string;
    isError?: boolean;
  } | null>(null);
  const [editCat, setEditCat] = useState<CategoryRow | null>(null);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<'expense' | 'income'>('expense');
  const [catBucket, setCatBucket] = useState<'needs' | 'wants' | 'savings' | 'debt' | 'income'>('wants');
  const [catFixed, setCatFixed] = useState(false);
  const [catRollover, setCatRollover] = useState(false);
  const [catBudget, setCatBudget] = useState('0');
  const [catColor, setCatColor] = useState('#0ea5e9');
  const [paycheckInput, setPaycheckInput] = useState('2500');

  // Auto-categorization Rule builder state
  const [rulePattern, setRulePattern] = useState('');
  const [ruleMatchType, setRuleMatchType] = useState<'contains' | 'starts_with' | 'exact'>('contains');
  const [ruleTxType, setRuleTxType] = useState<'any' | 'expense' | 'income'>('expense');
  const [ruleCatId, setRuleCatId] = useState('');
  const [ruleAccId, setRuleAccId] = useState('');
  const [ruleTags, setRuleTags] = useState<string[]>([]);

  // Recurring modal state
  const [editRec, setEditRec] = useState<RecurringRow | null>(null);
  const [recName, setRecName] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recType, setRecType] = useState<'income' | 'expense'>('expense');
  const [recFreq, setRecFreq] = useState<'weekly' | 'biweekly' | 'monthly' | 'yearly'>('monthly');
  const [recDateRule, setRecDateRule] = useState<RecurringDateRule>('fixed_day');
  const [recBusinessOffset, setRecBusinessOffset] = useState<number>(2);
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
    receiptFilter,
    profileId: String(activeProfileId),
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
      if (receiptFilter !== 'all') params.set('receiptFilter', receiptFilter);
      params.set('profileId', activeProfileId > 0 ? String(activeProfileId) : 'all');
      return fetchJson<{ transactions: TxRow[] }>(`/api/transactions?${params.toString()}`);
    },
    placeholderData: keepPreviousData,
  });

  const { data: trashData } = useQuery({
    queryKey: queryKeys.trash(activeProfileId),
    queryFn: () =>
      fetchJson<{ transactions: Array<{ id: number }> }>(
        `/api/transactions/trash?profileId=${activeProfileId}`
      ),
  });

  const { data: catData } = useQuery({
    queryKey: [...queryKeys.categories, month, activeProfileId],
    queryFn: () =>
      fetchJson<{ categories: CategoryRow[] }>(
        `/api/categories?month=${encodeURIComponent(month)}&profileId=${activeProfileId}`
      ),
  });

  const { data: rulesData } = useQuery({
    queryKey: queryKeys.rules,
    queryFn: () => fetchJson<{ rules: RuleRow[] }>('/api/rules'),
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
  const budgetScope = `${activeProfileId}:${month}:${currency}`;
  const budgetSuggestions = budgetSuggestionData?.scope === budgetScope
    ? budgetSuggestionData.suggestions
    : {};
  const availableBudgetSuggestions = categories.flatMap((category) => {
    const amount = budgetSuggestions[category.id]?.suggestedMonthlyBudget;
    return category.type === 'expense' && amount != null
      ? [{ categoryId: category.id, suggestedMonthlyBudget: toMinor(amount) }]
      : [];
  });
  const categoriesById = new Map<number | null, CategoryRow>(categories.map((category) => [category.id, category]));
  const rules = rulesData?.rules ?? [];
  const accounts = accData?.accounts ?? [];
  const recurring = recData?.recurring ?? [];
  const presets = presetData?.presets ?? [];

  const paycheckPlan = calculatePaycheckAllocation({
    paycheckMinor: toMinor(paycheckInput || '0'),
    fixedBillsMinor: categories
      .filter((c) => c.type === 'expense' && c.isFixed)
      .reduce((s, c) => s + Math.round(c.monthlyBudget / 2), 0),
    loanMinsMinor: categories
      .filter((c) => c.bucket === 'debt')
      .reduce((s, c) => s + Math.round(c.monthlyBudget / 2), 0),
    savingsTargetsMinor: categories
      .filter((c) => c.bucket === 'savings')
      .reduce((s, c) => s + Math.round(c.monthlyBudget / 2), 0),
  });

  const categorySpend: Record<number, number> = {};
  for (const item of dashData?.categoryBreakdown ?? []) {
    categorySpend[item.categoryId] = item.spent;
  }

  useEffect(() => {
    const drafts: Record<number, string> = {};
    catData?.categories.forEach((c) => {
      drafts[c.id] = String(fromMinor(c.monthlyBudget));
    });
    setBudgetDrafts(drafts);
  }, [catData, currency]);

  async function handleDeleteTx(id: number) {
    const res = await fetch(`/api/transactions/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const json = (await res.json().catch(() => ({}))) as {
        softDeletedIds?: number[];
        impactedStatementReviews?: Array<{ accountName: string; month: string }>;
      };
      setUndoDeleteState({
        ids: json.softDeletedIds?.length ? json.softDeletedIds : [id],
        label: 'Moved transaction to Trash.',
        impactedStatementReviews: json.impactedStatementReviews,
      });
      bumpDataVersion();
    }
  }

  async function handleUndoDelete() {
    if (!undoDeleteState || undoDeleteState.ids.length === 0) return;
    const res = await fetch('/api/transactions/trash/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: undoDeleteState.ids }),
    });
    if (res.ok) {
      setUndoDeleteState(null);
      bumpDataVersion();
    }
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

  async function handleSuggestMonthlyBudgets() {
    setSuggestingBudgets(true);
    setBudgetFeedback(null);
    try {
      const res = await fetch('/api/ai/budget-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || 'Could not generate budget suggestions.');
      }
      const json = (await res.json()) as MonthlyBudgetSuggestionResponse & {
        month: string;
        currency: string;
      };
      if (json.month !== month || json.currency !== currency) {
        throw new Error('Budget settings changed. Generate suggestions again.');
      }

      const byCategory = Object.fromEntries(
        json.suggestions.map((suggestion) => [suggestion.categoryId, suggestion])
      );
      const count = json.suggestions.filter((suggestion) => suggestion.suggestedMonthlyBudget !== null).length;
      setBudgetSuggestionData({ scope: budgetScope, suggestions: byCategory });
      let message = 'No limits to apply. Check the category cards for what to add.';
      if (json.suggestions.length === 0) {
        message = 'Add an expense category to get budget suggestions.';
      } else if (count > 0) {
        message = `${count} of ${json.suggestions.length} expense categories have a suggested limit. Review them before saving.`;
      }
      setBudgetFeedback({
        scope: budgetScope,
        message,
      });
    } catch (error) {
      setBudgetFeedback({
        scope: budgetScope,
        message: error instanceof Error ? error.message : 'Could not generate budget suggestions.',
        isError: true,
      });
    } finally {
      setSuggestingBudgets(false);
    }
  }

  async function handleApplyAllBudgetSuggestions() {
    if (availableBudgetSuggestions.length === 0) return;

    setApplyingBudgetSuggestions(true);
    setBudgetFeedback(null);
    try {
      const res = await fetch('/api/ai/apply-budgets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposals: availableBudgetSuggestions }),
      });
      const json = (await res.json().catch(() => ({}))) as { updatedCount?: number; error?: string };
      if (!res.ok) throw new Error(json.error || 'Could not apply budget suggestions.');

      bumpDataVersion();
      setBudgetFeedback({
        scope: budgetScope,
        message: `Saved ${json.updatedCount ?? availableBudgetSuggestions.length} monthly budgets.`,
      });
    } catch (error) {
      setBudgetFeedback({
        scope: budgetScope,
        message: error instanceof Error ? error.message : 'Could not apply budget suggestions.',
        isError: true,
      });
    } finally {
      setApplyingBudgetSuggestions(false);
    }
  }

  function toggleSelectTx(id: number, checked: boolean) {
    setSelectedIds((prev) =>
      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((x) => x !== id)
    );
  }

  function toggleSelectAllVisible(checked: boolean) {
    setSelectedIds(checked ? transactions.map((t) => t.id) : []);
  }

  async function handleBulkAction(
    action: 'categorize' | 'tag' | 'tax_deductible' | 'delete'
  ) {
    if (selectedIds.length === 0) return;
    if (action === 'tag' && !bulkTagInput.trim()) return;
    setBulkBusy(true);
    try {
      const res = await fetch('/api/transactions/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids: selectedIds,
          action,
          categoryId:
            action === 'categorize'
              ? bulkCategoryId
                ? parseInt(bulkCategoryId, 10)
                : null
              : undefined,
          tag: action === 'tag' ? bulkTagInput.trim() : undefined,
          isTaxDeductible: action === 'tax_deductible' ? true : undefined,
        }),
      });
      if (res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          softDeletedIds?: number[];
          impactedStatementReviews?: Array<{ accountName: string; month: string }>;
        };
        if (action === 'delete' && json.softDeletedIds?.length) {
          setUndoDeleteState({
            ids: json.softDeletedIds,
            label: `Moved ${json.softDeletedIds.length} transaction(s) to Trash.`,
            impactedStatementReviews: json.impactedStatementReviews,
          });
        }
        setSelectedIds([]);
        setBulkTagInput('');
        bumpDataVersion();
      }
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleCreateRule(e: React.FormEvent) {
    e.preventDefault();
    if (!rulePattern.trim()) return;
    const res = await fetch('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pattern: rulePattern.trim(),
        matchType: ruleMatchType,
        txType: ruleTxType,
        categoryId: ruleCatId ? parseInt(ruleCatId, 10) : null,
        accountId: ruleAccId ? parseInt(ruleAccId, 10) : null,
        tags: ruleTags,
      }),
    });
    if (res.ok) {
      setRulePattern('');
      setRuleCatId('');
      setRuleAccId('');
      setRuleTags([]);
      bumpDataVersion();
    }
  }

  async function handleToggleRule(r: RuleRow) {
    await fetch(`/api/rules/${r.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !r.isActive }),
    });
    bumpDataVersion();
  }

  async function handleDeleteRule(id: number) {
    await fetch(`/api/rules/${id}`, { method: 'DELETE' });
    bumpDataVersion();
  }

  function openCategoryModal(existing?: CategoryRow) {
    if (existing) {
      setEditCat(existing);
      setCatName(existing.name);
      setCatType(existing.type);
      setCatBucket(existing.bucket);
      setCatFixed(existing.isFixed);
      setCatRollover(Boolean(existing.rolloverEnabled));
      setCatBudget(String(fromMinor(existing.monthlyBudget)));
      setCatColor(existing.color);
    } else {
      setEditCat(null);
      setCatName('');
      setCatType('expense');
      setCatBucket('wants');
      setCatFixed(false);
      setCatRollover(false);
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
      rolloverEnabled: catRollover,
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
        body: JSON.stringify({ skipDuplicates, rows: normalized }),
      });
      if (res.ok) {
        const importRes = (await res.json()) as {
          importedCount?: number;
          skippedDuplicates?: number;
          ruleMatchedCount?: number;
        };
        setImportModalOpen(false);
        setCsvHeaders([]);
        setCsvRows([]);
        setStatementRows([]);
        setSelectedImportFile(null);
        setSelectedPresetId('');
        setAiMessage(
          `Imported ${importRes.importedCount ?? 0} row(s)` +
            (importRes.skippedDuplicates ? `, skipped ${importRes.skippedDuplicates} duplicate(s)` : '') +
            (importRes.ruleMatchedCount ? `, auto-sorted ${importRes.ruleMatchedCount} via rules.` : '.')
        );
        bumpDataVersion();
      }
    } finally {
      setImporting(false);
    }
  }

  function openRecurringModal(existing?: RecurringRow) {
    if (existing) {
      setEditRec(existing);
      setRecName(existing.name);
      setRecAmount(String(fromMinor(existing.amount)));
      setRecType(existing.type);
      setRecFreq(existing.frequency);
      setRecDateRule(existing.dateRule ?? 'fixed_day');
      setRecBusinessOffset(existing.businessDayOffset ?? 2);
      setRecNextDue(existing.nextDueDate);
      setRecCatId(existing.categoryId ? String(existing.categoryId) : '');
      setRecAccId(existing.accountId ? String(existing.accountId) : '');
      setRecAutoPost(existing.autoPost);
    } else {
      setEditRec(null);
      setRecName('');
      setRecAmount('');
      setRecType('expense');
      setRecFreq('monthly');
      setRecDateRule('fixed_day');
      setRecBusinessOffset(2);
      setRecNextDue(new Date().toISOString().slice(0, 10));
      setRecCatId('');
      setRecAccId('');
      setRecAutoPost(false);
    }
    setRecModalOpen(true);
  }

  async function handleSaveRecurring(e: React.FormEvent) {
    e.preventDefault();
    const minor = toMinor(recAmount);
    if (minor <= 0 || !recName.trim()) return;
    const effectiveRule: RecurringDateRule = recFreq === 'monthly' ? recDateRule : 'fixed_day';
    const day = parseInt(recNextDue.slice(8, 10), 10) || 1;
    const res = await fetch(editRec ? `/api/recurring/${editRec.id}` : '/api/recurring', {
      method: editRec ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: recName.trim(),
        amount: minor,
        type: recType,
        frequency: recFreq,
        dayOfMonth: day,
        dateRule: effectiveRule,
        businessDayOffset: recBusinessOffset,
        nextDueDate: recNextDue,
        categoryId: recCatId ? parseInt(recCatId, 10) : null,
        accountId: recAccId ? parseInt(recAccId, 10) : null,
        autoPost: recAutoPost,
      }),
    });
    if (res.ok) {
      setRecModalOpen(false);
      setEditRec(null);
      setRecName('');
      setRecAmount('');
      setRecDateRule('fixed_day');
      setRecBusinessOffset(2);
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
      <div className="flex flex-col gap-3">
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
          <MotionButton
            type="button"
            onClick={() => setTrashOpen(true)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Trash
            {(trashData?.transactions.length ?? 0) > 0 && (
              <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-800 dark:bg-slate-700 dark:text-slate-100">
                {trashData?.transactions.length}
              </span>
            )}
          </MotionButton>
        </div>
      </div>

      {undoDeleteState && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-100"
        >
          <div className="min-w-0">
            <span>{undoDeleteState.label}</span>
            {undoDeleteState.impactedStatementReviews &&
              undoDeleteState.impactedStatementReviews.length > 0 && (
                <span className="ml-2 text-amber-700 dark:text-amber-300">
                  Impacted statement review:{' '}
                  {undoDeleteState.impactedStatementReviews
                    .map((r) => `${r.accountName} (${r.month})`)
                    .join(', ')}
                </span>
              )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleUndoDelete()}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-500"
            >
              <RotateCcw className="h-3 w-3" />
              Undo
            </button>
            <button
              type="button"
              aria-label="Dismiss undo notice"
              onClick={() => setUndoDeleteState(null)}
              className="rounded-lg p-1 hover:bg-amber-100 dark:hover:bg-amber-900/60"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {aiMessage && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-sky-800 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-200">
          <span className="min-w-0 break-words">{aiMessage}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setAiMessage(null)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-sky-100 dark:hover:bg-sky-900/60 sm:h-8 sm:w-8"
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
          { key: 'rules', label: 'Auto-Sort Rules' },
          { key: 'review', label: 'Statement Review' },
        ]}
      />

      <AnimatedTabPanel panelKey={tab}>
        {tab === 'review' && (
          <StatementReview
            key={`${activeProfileId}-${month}`}
            profileId={activeProfileId}
            month={month}
            onViewTransactions={(accountId) => {
              setFilterAcc(String(accountId));
              setFilterType('all');
              setFilterCat('all');
              setSearch('');
              setMonthScope('all');
              setTab('transactions');
            }}
          />
        )}
        {tab === 'transactions' && (
          <div className="space-y-4">
            <div className="grid items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 sm:p-4 lg:grid-cols-6">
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
                    icon: <CategoryIcon name={c.name} icon={c.icon} />,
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

              <RadixSelect
                size="sm"
                ariaLabel="Filter by receipt"
                value={receiptFilter}
                onValueChange={(v) =>
                  setReceiptFilter(v as 'all' | 'has_receipt' | 'missing_tax_receipt')
                }
                options={[
                  { value: 'all', label: 'All Receipts' },
                  { value: 'has_receipt', label: 'Has Receipt' },
                  { value: 'missing_tax_receipt', label: 'Missing Receipt (Tax)' },
                ]}
              />
            </div>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-sky-50/90 p-3 dark:border-sky-900 dark:bg-sky-950/50">
                <div className="flex items-center gap-2 text-xs font-semibold text-sky-900 dark:text-sky-100">
                  <span>{selectedIds.length} selected</span>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="rounded-lg px-2 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-100 dark:text-sky-300 dark:hover:bg-sky-900/60"
                  >
                    Clear
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-40">
                    <RadixSelect
                      size="sm"
                      ariaLabel="Bulk assign category"
                      value={bulkCategoryId}
                      onValueChange={setBulkCategoryId}
                      placeholder="Set category..."
                      options={[
                        { value: '', label: 'Uncategorized' },
                        ...categories.map((c) => ({
                          value: String(c.id),
                          label: c.name,
                          icon: <CategoryIcon name={c.name} icon={c.icon} />,
                        })),
                      ]}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkAction('categorize')}
                    className="h-9 rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                  >
                    Apply Category
                  </button>
                  <input
                    type="text"
                    placeholder="Add tag..."
                    value={bulkTagInput}
                    onChange={(e) => setBulkTagInput(e.target.value)}
                    className="h-9 w-28 rounded-xl border border-slate-200 bg-white px-2.5 text-base text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
                  />
                  <button
                    type="button"
                    disabled={bulkBusy || !bulkTagInput.trim()}
                    onClick={() => void handleBulkAction('tag')}
                    className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    Add Tag
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkAction('tax_deductible')}
                    className="h-9 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                  >
                    Mark Tax
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkAction('delete')}
                    className="h-9 rounded-xl bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            )}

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
                        <div className="pt-0.5">
                          <RadixCheckbox
                            checked={selectedIds.includes(tx.id)}
                            onCheckedChange={(c) => toggleSelectTx(tx.id, c)}
                            ariaLabel={`Select ${tx.description}`}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-slate-900 dark:text-white">
                            <span className="inline-flex min-w-0 max-w-full items-start gap-1.5">
                              <TransactionIcon
                                description={tx.description}
                                type={tx.type}
                                categoryName={tx.categoryName}
                                categoryIcon={categoriesById.get(tx.categoryId)?.icon}
                              />
                              <span className="min-w-0 [overflow-wrap:anywhere]">{tx.description}</span>
                            </span>
                            {tx.isTaxDeductible && (
                              <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                                Tax
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            <span className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                              <CategoryIcon
                                name={tx.categoryName}
                                icon={categoriesById.get(tx.categoryId)?.icon}
                                split={tx.splits.length > 0}
                              />
                              <span className="truncate">{tx.categoryName}</span>
                            </span>
                            <span>{tx.date}</span>
                            {tx.accountName && (
                              <span>
                                ·{' '}
                                {tx.type === 'transfer' && tx.toAccountName
                                  ? `${tx.accountName} → ${tx.toAccountName}`
                                  : tx.accountName}
                              </span>
                            )}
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
                          {formatTxAmount(tx.amount, tx.accountCurrency)}
                        </div>
                      </div>

                      {tx.splits && tx.splits.length > 0 && (
                        <div className="space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {tx.splits.map((sp) => (
                            <div key={sp.id} className="flex items-start gap-1.5">
                              <CategoryIcon name={sp.categoryName} icon={categoriesById.get(sp.categoryId)?.icon} />
                              <span className="min-w-0 [overflow-wrap:anywhere]">
                                {sp.categoryName}: {formatTxAmount(sp.amount, tx.accountCurrency)}
                                {sp.note ? ` (${sp.note})` : ''}
                              </span>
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
                            aria-label="Receipts vault"
                            onClick={() =>
                              setReceiptVaultTx({ id: tx.id, description: tx.description })
                            }
                            className={`inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs ${
                              (tx.attachmentCount ?? 0) > 0
                                ? 'bg-sky-50 font-semibold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                            }`}
                            title="Receipts & Documents"
                          >
                            <Paperclip className="h-3.5 w-3.5" />
                            {(tx.attachmentCount ?? 0) > 0 && <span>{tx.attachmentCount}</span>}
                          </button>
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
                      <th className="w-10 px-4 py-3">
                        <RadixCheckbox
                          checked={
                            transactions.length > 0 &&
                            selectedIds.length === transactions.length
                          }
                          onCheckedChange={toggleSelectAllVisible}
                          ariaLabel="Select all visible transactions"
                        />
                      </th>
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
                        <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                          No transactions match your current filters.
                        </td>
                      </tr>
                    ) : (
                      transactions.map((tx) => (
                        <tr
                          key={tx.id}
                          className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3">
                            <RadixCheckbox
                              checked={selectedIds.includes(tx.id)}
                              onCheckedChange={(c) => toggleSelectTx(tx.id, c)}
                              ariaLabel={`Select ${tx.description}`}
                            />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                            {tx.date}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5 font-medium text-slate-900 dark:text-white">
                              <span className="inline-flex min-w-0 items-center gap-1.5">
                                <TransactionIcon
                                  description={tx.description}
                                  type={tx.type}
                                  categoryName={tx.categoryName}
                                  categoryIcon={categoriesById.get(tx.categoryId)?.icon}
                                />
                                <span>{tx.description}</span>
                              </span>
                              {tx.isTaxDeductible && (
                                <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                                  Tax
                                </span>
                              )}
                            </div>
                            {tx.splits && tx.splits.length > 0 && (
                              <div className="mt-1 space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {tx.splits.map((sp) => (
                                  <div key={sp.id} className="flex items-start gap-1.5">
                                    <CategoryIcon name={sp.categoryName} icon={categoriesById.get(sp.categoryId)?.icon} />
                                    <span className="min-w-0 [overflow-wrap:anywhere]">
                                      {sp.categoryName}: {formatTxAmount(sp.amount, tx.accountCurrency)}
                                      {sp.note ? ` (${sp.note})` : ''}
                                    </span>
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
                              <CategoryIcon
                                name={tx.categoryName}
                                icon={categoriesById.get(tx.categoryId)?.icon}
                                split={tx.splits.length > 0}
                              />
                              {tx.categoryName}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                            {tx.type === 'transfer' && tx.toAccountName
                              ? `${tx.accountName} → ${tx.toAccountName}`
                              : tx.accountName}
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
                            {formatTxAmount(tx.amount, tx.accountCurrency)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Receipts for ${tx.description}`}
                                onClick={() =>
                                  setReceiptVaultTx({ id: tx.id, description: tx.description })
                                }
                                className={`inline-flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-[11px] ${
                                  (tx.attachmentCount ?? 0) > 0
                                    ? 'bg-sky-50 font-semibold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                                }`}
                                title="Receipts & Documents"
                              >
                                <Paperclip className="h-3.5 w-3.5" />
                                {(tx.attachmentCount ?? 0) > 0 && <span>{tx.attachmentCount}</span>}
                              </button>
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
              <p className="max-w-2xl text-xs text-slate-500 dark:text-slate-400">
                AI uses recent spending, saved limits, and income to suggest monthly limits.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {availableBudgetSuggestions.length > 0 && (
                  <MotionButton
                    type="button"
                    onClick={() => void handleApplyAllBudgetSuggestions()}
                    disabled={applyingBudgetSuggestions || suggestingBudgets}
                    className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                  >
                    {applyingBudgetSuggestions ? 'Saving...' : 'Apply All Suggestions'}
                  </MotionButton>
                )}
                <MotionButton
                  type="button"
                  onClick={() => void handleSuggestMonthlyBudgets()}
                  disabled={suggestingBudgets || applyingBudgetSuggestions}
                  className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-60 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/70"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {suggestingBudgets
                    ? 'Generating...'
                    : Object.keys(budgetSuggestions).length > 0
                      ? 'Regenerate Suggestions'
                      : 'Suggest Budgets with AI'}
                </MotionButton>
                <MotionButton
                  type="button"
                  onClick={() => openCategoryModal()}
                  className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  <Plus className="h-4 w-4" />
                  New Category
                </MotionButton>
              </div>
            </div>

            {budgetFeedback?.scope === budgetScope && (
              <div
                role={budgetFeedback.isError ? 'alert' : 'status'}
                className={`rounded-xl px-4 py-2.5 text-xs font-medium ${
                  budgetFeedback.isError
                    ? 'bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {budgetFeedback.message}
              </div>
            )}

            <BudgetOverridesPanel month={month} categories={categories} />

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((cat) => {
                const spent = categorySpend[cat.id] ?? 0;
                const suggestion = budgetSuggestions[cat.id];
                const suggestedAmount = suggestion?.suggestedMonthlyBudget;
                const carryOver = cat.carryOverMinor ?? 0;
                const effectiveBudget = cat.effectiveBudgetMinor ?? cat.monthlyBudget;
                const pct =
                  effectiveBudget > 0 ? Math.round((spent / effectiveBudget) * 1000) / 10 : 0;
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
                          <CategoryIcon name={cat.name} icon={cat.icon} />
                          <h3 className="truncate text-sm font-semibold">{cat.name}</h3>
                          <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: cat.color }} />
                          {cat.isOverridden && (
                            <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                              Overridden
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] uppercase tracking-wider text-slate-400">
                          {cat.type === 'income' ? 'Income' : 'Expense'} · {formatBucketLabel(cat.bucket)} ·{' '}
                          {cat.isFixed ? 'Regular Bill' : 'Flexible'}
                          {cat.rolloverEnabled ? ' · Rollover On' : ''}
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
                          <span className="font-medium">
                            Spent: {format(spent)}
                            {carryOver > 0 && (
                              <span className="ml-1.5 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
                                +{format(carryOver)} rolled over
                              </span>
                            )}
                          </span>
                          {effectiveBudget > 0 && (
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

                        {suggestion && (
                          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 dark:border-emerald-900 dark:bg-emerald-950/30">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                                  AI suggested monthly limit
                                </div>
                                <div className="mt-0.5 break-words text-sm font-bold tabular-nums">
                                  {suggestedAmount == null ? 'No limit suggested' : format(toMinor(suggestedAmount))}
                                </div>
                              </div>
                              {suggestedAmount != null && (
                                <button
                                  type="button"
                                  aria-label={`Use AI budget suggestion for ${cat.name}`}
                                  disabled={applyingBudgetSuggestions}
                                  onClick={() =>
                                    setBudgetDrafts((prev) => ({
                                      ...prev,
                                      [cat.id]: String(suggestedAmount),
                                    }))
                                  }
                                  className="min-h-9 rounded-lg border border-emerald-300 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-800 dark:text-emerald-200 dark:hover:bg-emerald-900/50"
                                >
                                  Use suggestion
                                </button>
                              )}
                            </div>
                            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                              {suggestion.rationale}
                            </p>
                          </div>
                        )}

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
                            className="min-h-11 shrink-0 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-sky-600 dark:hover:bg-sky-500 sm:min-h-9"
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

            {/* Paycheck Planner Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="grid gap-4 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-4">
                  <FormField
                    label={`Next Paycheck Amount (${currency})`}
                    hint="Splits your paycheck using half of monthly fixed bills, loan limits, and savings budgets"
                  >
                    <CurrencyInput
                      size="sm"
                      currency={currency}
                      value={paycheckInput}
                      onChange={setPaycheckInput}
                    />
                  </FormField>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:col-span-8 sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Fixed Bills</div>
                    <div className="mt-0.5 text-sm font-bold">{format(paycheckPlan.bills)}</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Loans</div>
                    <div className="mt-0.5 text-sm font-bold">{format(paycheckPlan.loans)}</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Savings</div>
                    <div className="mt-0.5 text-sm font-bold">{format(paycheckPlan.savings)}</div>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/50">
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-300">Free to Spend</div>
                    <div
                      className={`mt-0.5 text-sm font-bold ${
                        paycheckPlan.isDeficit
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {format(paycheckPlan.freeToSpend)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'recurring' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <MotionButton
                type="button"
                onClick={() => openRecurringModal()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500"
              >
                <Plus className="h-4 w-4" />
                Add Regular Bill / Income
              </MotionButton>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recurring.map((r) => {
                const ruleLabel = formatRecurringRuleLabel(r.dateRule, r.businessDayOffset);
                return (
                <div
                  key={r.id}
                  className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
                          <TransactionIcon
                            description={r.name}
                            type={r.type}
                            categoryName={r.categoryName}
                            categoryIcon={categoriesById.get(r.categoryId)?.icon}
                          />
                          <span className="truncate">{r.name}</span>
                        </h3>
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
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Next due: {r.nextDueDate}
                    </div>
                    {ruleLabel && (
                      <div className="mt-1.5 inline-flex items-center rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                        {ruleLabel}
                      </div>
                    )}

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
                      className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/70 sm:min-h-9"
                    >
                      <Play className="h-3 w-3" />
                      Record Now
                    </MotionButton>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Edit ${r.name}`}
                        onClick={() => openRecurringModal(r)}
                        className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 sm:h-9 sm:w-9"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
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
                </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'rules' && (
          <div className="space-y-6">
            <form
              onSubmit={handleCreateRule}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5"
            >
              <div>
                <h2 className="text-base font-semibold">Zero-AI Auto-Sort Rules</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Match store names or keywords automatically whenever you add a transaction or import a bank file — instant and works offline without using AI tokens.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 sm:items-end">
                <FormField label="When description..." required>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Starbucks"
                    value={rulePattern}
                    onChange={(e) => setRulePattern(e.target.value)}
                    className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-base text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
                  />
                </FormField>
                <FormField label="Match style">
                  <RadixSelect
                    size="sm"
                    value={ruleMatchType}
                    onValueChange={(v) =>
                      setRuleMatchType(v as 'contains' | 'starts_with' | 'exact')
                    }
                    options={[
                      { value: 'contains', label: 'Contains text' },
                      { value: 'starts_with', label: 'Starts with' },
                      { value: 'exact', label: 'Exact match' },
                    ]}
                  />
                </FormField>
                <FormField label="For type">
                  <RadixSelect
                    size="sm"
                    value={ruleTxType}
                    onValueChange={(v) => setRuleTxType(v as 'any' | 'expense' | 'income')}
                    options={[
                      { value: 'expense', label: 'Expense' },
                      { value: 'income', label: 'Income' },
                      { value: 'any', label: 'Any' },
                    ]}
                  />
                </FormField>
                <FormField label="Assign Category">
                  <RadixSelect
                    size="sm"
                    value={ruleCatId}
                    onValueChange={setRuleCatId}
                    placeholder="Keep uncategorized"
                    options={[
                      { value: '', label: 'Keep uncategorized' },
                      ...categories.map((c) => ({
                        value: String(c.id),
                        label: c.name,
                        icon: <CategoryIcon name={c.name} icon={c.icon} />,
                      })),
                    ]}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
                <FormField label="Assign Account (optional)">
                  <RadixSelect
                    size="sm"
                    value={ruleAccId}
                    onValueChange={setRuleAccId}
                    placeholder="Optional"
                    options={[
                      { value: '', label: 'Do not change account' },
                      ...accounts.map((a) => ({ value: String(a.id), label: a.name })),
                    ]}
                  />
                </FormField>
                <FormField label="Auto-Add Tags (optional)">
                  <TagInput
                    size="sm"
                    tags={ruleTags}
                    onChange={setRuleTags}
                    placeholder="e.g., coffee, work"
                  />
                </FormField>
              </div>

              <div className="flex justify-end">
                <MotionButton
                  type="submit"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  <Plus className="h-4 w-4" />
                  Save Auto-Sort Rule
                </MotionButton>
              </div>
            </form>

            {rules.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                No auto-sort rules created yet. Add one above to automatically categorize everyday merchants.
              </div>
            ) : (
              <div className="space-y-2.5">
                {rules.map((r) => {
                  const cat = categories.find((c) => c.id === r.categoryId);
                  return (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                          <span>&ldquo;{r.pattern}&rdquo;</span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {r.matchType.replace('_', ' ')} · {r.txType}
                          </span>
                          {cat && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium dark:bg-slate-800">
                              <CategoryIcon name={cat.name} icon={cat.icon} />
                              {cat.name}
                            </span>
                          )}
                        </div>
                        {r.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {r.tags.map((t, idx) => (
                              <span
                                key={idx}
                                className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:bg-sky-950/70 dark:text-sky-300"
                              >
                                #{t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <RadixSwitch
                          checked={r.isActive}
                          onCheckedChange={() => void handleToggleRule(r)}
                          label={r.isActive ? 'On' : 'Paused'}
                        />
                        <button
                          type="button"
                          aria-label={`Delete rule ${r.pattern}`}
                          onClick={() => void handleDeleteRule(r.id)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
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

              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                <RadixSwitch
                  checked={catFixed}
                  onCheckedChange={setCatFixed}
                  label="Regular monthly bill"
                />
                <RadixSwitch
                  checked={catRollover}
                  onCheckedChange={setCatRollover}
                  label="Roll over unused limit to next month"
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

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                <RadixSwitch
                  checked={skipDuplicates}
                  onCheckedChange={setSkipDuplicates}
                  label="Skip likely duplicate rows"
                  description="Ignores rows matching existing amount, merchant, and +/- 1 day"
                />
              </div>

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

      {/* New / Edit Recurring Modal */}
      <AnimatedModal
        open={recModalOpen}
        onClose={() => {
          setRecModalOpen(false);
          setEditRec(null);
        }}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">
            {editRec ? 'Edit Regular Bill or Income' : 'New Regular Bill or Income'}
          </h2>
          <button
            type="button"
            aria-label="Close recurring modal"
            onClick={() => {
              setRecModalOpen(false);
              setEditRec(null);
            }}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSaveRecurring} className="space-y-4">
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
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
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
              onValueChange={(nextFreq) => {
                setRecFreq(nextFreq);
                if (nextFreq !== 'monthly') {
                  setRecDateRule('fixed_day');
                }
              }}
              options={[
                { value: 'weekly', label: 'Weekly' },
                { value: 'biweekly', label: 'Biweekly' },
                { value: 'monthly', label: 'Monthly' },
                { value: 'yearly', label: 'Yearly' },
              ]}
            />
          </FormField>

          {recFreq === 'monthly' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
              <div
                className={`grid grid-cols-1 gap-3 ${
                  recDateRule === 'working_days_before_month_end' ? 'sm:grid-cols-2 sm:items-end' : ''
                }`}
              >
                <FormField label="Payment Day Rule">
                  <RadixSelect
                    size="sm"
                    value={recDateRule}
                    onValueChange={(val) => {
                      const nextRule = val as RecurringDateRule;
                      setRecDateRule(nextRule);
                      if (nextRule !== 'fixed_day') {
                        const todayIso = new Date().toISOString().slice(0, 10);
                        setRecNextDue(
                          computeNextDynamicDueDate(nextRule, todayIso, recBusinessOffset)
                        );
                      }
                    }}
                    options={[
                      { value: 'fixed_day', label: 'Fixed date (same day each month)' },
                      {
                        value: 'working_days_before_month_end',
                        label: 'Working days before next month (e.g. Salary)',
                      },
                      { value: 'last_day_of_month', label: 'Last day of every month' },
                    ]}
                  />
                </FormField>

                {recDateRule === 'working_days_before_month_end' && (
                  <FormField label="Working days before next month">
                    <RadixSelect
                      size="sm"
                      value={String(recBusinessOffset)}
                      onValueChange={(val) => {
                        const n = parseInt(val, 10) || 2;
                        setRecBusinessOffset(n);
                        const todayIso = new Date().toISOString().slice(0, 10);
                        setRecNextDue(
                          computeNextDynamicDueDate('working_days_before_month_end', todayIso, n)
                        );
                      }}
                      options={[
                        { value: '1', label: '1 (Last working day)' },
                        { value: '2', label: '2 working days before' },
                        { value: '3', label: '3 working days before' },
                        { value: '4', label: '4 working days before' },
                        { value: '5', label: '5 working days before' },
                        { value: '7', label: '7 working days before' },
                        { value: '10', label: '10 working days before' },
                      ]}
                    />
                  </FormField>
                )}
              </div>

              {recDateRule !== 'fixed_day' && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                  <span className="font-semibold">Next 3 dates:</span>
                  {previewUpcomingRecurringDates(recDateRule, recBusinessOffset, 3).map((dt) => (
                    <span
                      key={dt}
                      className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] text-sky-700 shadow-2xs dark:bg-slate-800 dark:text-sky-300"
                    >
                      {dt}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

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
                    icon: <CategoryIcon name={c.name} icon={c.icon} />,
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

      <ReceiptVaultModal
        open={Boolean(receiptVaultTx)}
        onClose={() => setReceiptVaultTx(null)}
        transactionId={receiptVaultTx?.id ?? null}
        title={receiptVaultTx ? `Receipts: ${receiptVaultTx.description}` : undefined}
      />

      <TrashDrawer
        open={trashOpen}
        onClose={() => setTrashOpen(false)}
      />
    </div>
  );
}
