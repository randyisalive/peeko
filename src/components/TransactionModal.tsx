'use client';

import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Camera, Paperclip, Plus, Trash2, X } from 'lucide-react';
import {
  calculateTransferCreditMinor,
  formatMoney,
  fromMinor,
  resolveTransactionCurrency,
  toMinor,
} from '@/lib/finance/currency';
import { enqueueOfflineTransaction } from '@/lib/offline/queue';
import { fetchJson, queryKeys } from '@/lib/query/keys';
import { useFinance } from './FinanceContext';
import { CategoryIcon } from './FinanceIcons';
import { AnimatedModal, MotionButton } from './MotionPrimitives';
import {
  CurrencyInput,
  DateInput,
  FormField,
  RadixSegmentedControl,
  RadixSelect,
  RadixSwitch,
  TagInput,
} from './form';

export interface TxOptionItem {
  id: number;
  name: string;
  type?: string;
  color?: string;
  icon?: string;
  currency?: string;
}

export interface EditableSplit {
  categoryId: number | null;
  amount: number;
  note?: string;
}

export interface EditableTransaction {
  id?: number;
  date: string;
  amount: number;
  type: 'income' | 'expense' | 'transfer';
  description: string;
  notes: string;
  tags: string[];
  isTaxDeductible?: boolean;
  categoryId: number | null;
  accountId: number | null;
  toAccountId: number | null;
  loanId: number | null;
  goalId: number | null;
  splits?: EditableSplit[];
}

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  initialTx?: EditableTransaction | null;
  entryCurrency?: string;
  entryProfileId?: number;
  onSaved?: () => void;
}

interface SplitDraftRow {
  categoryId: string;
  amount: string;
  note: string;
}

export function TransactionModal({ open, onClose, initialTx, entryCurrency, entryProfileId, onSaved }: TransactionModalProps) {
  const { bumpDataVersion, currency: workspaceCurrency, refreshOfflineCount } = useFinance();

  const { data: catData } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => fetchJson<{ categories: TxOptionItem[] }>('/api/categories'),
    enabled: open,
  });
  const { data: accData } = useQuery({
    queryKey: queryKeys.accounts,
    queryFn: () => fetchJson<{ accounts: TxOptionItem[] }>('/api/accounts'),
    enabled: open,
  });
  const { data: loanData } = useQuery({
    queryKey: queryKeys.loans,
    queryFn: () =>
      fetchJson<{ loans: Array<TxOptionItem & { currentBalance: number }> }>('/api/loans'),
    enabled: open,
  });
  const { data: goalData } = useQuery({
    queryKey: queryKeys.goals,
    queryFn: () => fetchJson<{ goals: TxOptionItem[] }>('/api/goals'),
    enabled: open,
  });

  const categories = catData?.categories ?? [];
  const accounts = accData?.accounts ?? [];
  const loans = (loanData?.loans ?? []).filter((l) => l.currentBalance > 0);
  const goals = goalData?.goals ?? [];

  const [type, setType] = useState<'income' | 'expense' | 'transfer'>('expense');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [isTaxDeductible, setIsTaxDeductible] = useState(false);
  const [categoryId, setCategoryId] = useState<string>('');
  const [accountId, setAccountId] = useState<string>('');
  const [toAccountId, setToAccountId] = useState<string>('');
  const [loanId, setLoanId] = useState<string>('');
  const [goalId, setGoalId] = useState<string>('');
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitRows, setSplitRows] = useState<SplitDraftRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [scanningReceipt, setScanningReceipt] = useState(false);
  const [pendingReceiptFile, setPendingReceiptFile] = useState<File | null>(null);
  const [ocrStatus, setOcrStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: fxData } = useQuery({
    queryKey: queryKeys.fxRates,
    queryFn: () =>
      fetchJson<{ rates: Array<{ currency: string; rateToBase: number }> }>('/api/fx-rates'),
    enabled: open && type === 'transfer',
  });

  const selectedFromAccount = accounts.find((a) => String(a.id) === accountId);
  const selectedToAccount = accounts.find((a) => String(a.id) === toAccountId);
  const fromCurrency = resolveTransactionCurrency({
    accountCurrency: selectedFromAccount?.currency,
    entryCurrency,
    workspaceCurrency,
  });
  const toCurrency = resolveTransactionCurrency({
    accountCurrency: selectedToAccount?.currency,
    workspaceCurrency,
  });
  const currency = fromCurrency;
  const format = (amount: number) => formatMoney(amount, currency);
  const fxRatesMap = Object.fromEntries(
    (fxData?.rates ?? []).map((r) => [r.currency.toUpperCase(), r.rateToBase])
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    setOcrStatus(null);
    setPendingReceiptFile(null);
    if (initialTx) {
      setType(initialTx.type);
      setDate(initialTx.date);
      setAmountInput(String(fromMinor(initialTx.amount)));
      setDescription(initialTx.description);
      setNotes(initialTx.notes || '');
      setTags(initialTx.tags || []);
      setIsTaxDeductible(Boolean(initialTx.isTaxDeductible));
      setCategoryId(initialTx.categoryId ? String(initialTx.categoryId) : '');
      setAccountId(initialTx.accountId ? String(initialTx.accountId) : '');
      setToAccountId(initialTx.toAccountId ? String(initialTx.toAccountId) : '');
      setLoanId(initialTx.loanId ? String(initialTx.loanId) : '');
      setGoalId(initialTx.goalId ? String(initialTx.goalId) : '');
      if (initialTx.splits && initialTx.splits.length > 0) {
        setSplitEnabled(true);
        setSplitRows(
          initialTx.splits.map((s) => ({
            categoryId: s.categoryId ? String(s.categoryId) : '',
            amount: String(fromMinor(s.amount)),
            note: s.note || '',
          }))
        );
      } else {
        setSplitEnabled(false);
        setSplitRows([]);
      }
    } else {
      setType('expense');
      setDate(new Date().toISOString().slice(0, 10));
      setAmountInput('');
      setDescription('');
      setNotes('');
      setTags([]);
      setIsTaxDeductible(false);
      setCategoryId('');
      setAccountId('');
      setToAccountId('');
      setLoanId('');
      setGoalId('');
      setSplitEnabled(false);
      setSplitRows([]);
    }
  }, [open, initialTx]);

  const filteredCategories = categories.filter((c) =>
    type === 'income' ? c.type === 'income' : c.type === 'expense'
  );

  const totalMinor = toMinor(amountInput);
  const splitSumMinor = splitRows.reduce((s, r) => s + Math.max(0, toMinor(r.amount)), 0);
  const remainingMinor = totalMinor - splitSumMinor;

  const isCrossCurrencyTransfer =
    type === 'transfer' &&
    Boolean(selectedFromAccount) &&
    Boolean(selectedToAccount) &&
    fromCurrency !== toCurrency;
  const transferPreview = isCrossCurrencyTransfer
    ? calculateTransferCreditMinor({
        amountMinor: totalMinor,
        fromCurrency,
        toCurrency,
        fxRates: fxRatesMap,
      })
    : null;

  function enableSplitMode(checked: boolean) {
    setSplitEnabled(checked);
    if (checked && splitRows.length === 0) {
      const half = totalMinor > 0 ? fromMinor(Math.floor(totalMinor / 2)) : 0;
      const rest = totalMinor > 0 ? fromMinor(totalMinor - Math.floor(totalMinor / 2)) : 0;
      setSplitRows([
        { categoryId, amount: half ? String(half) : '', note: '' },
        { categoryId: '', amount: rest ? String(rest) : '', note: '' },
      ]);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (totalMinor <= 0) {
      setError('Please enter an amount greater than 0.');
      return;
    }
    if (!description.trim()) {
      setError('Description is required.');
      return;
    }
    if (type === 'transfer' && accountId && toAccountId && accountId === toAccountId) {
      setError('From Account and To Account must be different.');
      return;
    }

    let preparedSplits: Array<{ categoryId: number | null; amount: number; note: string }> = [];
    if (type === 'expense' && splitEnabled) {
      preparedSplits = splitRows
        .map((r) => ({
          categoryId: r.categoryId ? parseInt(r.categoryId, 10) : null,
          amount: toMinor(r.amount),
          note: r.note.trim(),
        }))
        .filter((r) => r.amount > 0);

      if (preparedSplits.length < 2) {
        setError('Add at least two split rows with amounts greater than 0.');
        return;
      }
      const sum = preparedSplits.reduce((s, r) => s + r.amount, 0);
      if (sum !== totalMinor) {
        setError(
          `Your splits (${format(sum)}) need to add up to the total (${format(totalMinor)}).`
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        date,
        profileId: entryProfileId,
        amount: totalMinor,
        type,
        description: description.trim(),
        notes: notes.trim(),
        tags,
        isTaxDeductible,
        categoryId: categoryId ? parseInt(categoryId, 10) : null,
        accountId: accountId ? parseInt(accountId, 10) : null,
        toAccountId: type === 'transfer' && toAccountId ? parseInt(toAccountId, 10) : null,
        loanId: type === 'expense' && loanId ? parseInt(loanId, 10) : null,
        goalId: goalId ? parseInt(goalId, 10) : null,
        splits: preparedSplits,
      };

      const isEdit = Boolean(initialTx?.id);

      if (!isEdit && typeof navigator !== 'undefined' && !navigator.onLine) {
        await enqueueOfflineTransaction(payload);
        await refreshOfflineCount();
        onSaved?.();
        onClose();
        return;
      }

      try {
        const res = await fetch(isEdit ? `/api/transactions/${initialTx!.id}` : '/api/transactions', {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          setError(errJson.error || 'Failed to save transaction.');
          return;
        }

        const savedJson = (await res.json().catch(() => ({}))) as {
          transaction?: { id: number };
        };
        const savedTxId = initialTx?.id ?? savedJson.transaction?.id;
        if (pendingReceiptFile && savedTxId) {
          const formData = new FormData();
          formData.append('file', pendingReceiptFile);
          formData.append('profileId', String(entryProfileId ?? 1));
          formData.append('transactionId', String(savedTxId));
          await fetch('/api/attachments', { method: 'POST', body: formData });
        }

        bumpDataVersion();
        onSaved?.();
        onClose();
      } catch (networkErr) {
        if (!isEdit) {
          await enqueueOfflineTransaction(payload);
          await refreshOfflineCount();
          onSaved?.();
          onClose();
          return;
        }
        throw networkErr;
      }
    } catch {
      setError('Network error while saving transaction.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReceiptUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingReceiptFile(file);
    setError(null);
    setOcrStatus(null);
    setScanningReceipt(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/ai/receipt-ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: dataUrl }),
      });
      const json = (await res.json()) as {
        error?: string;
        model?: string;
        receipt?: {
          merchant: string;
          date: string;
          totalAmount: number;
          categoryId: number | null;
          notes: string;
          lineItems: Array<{ name: string; amount: number; categoryId: number | null }>;
        };
      };

      if (!res.ok || !json.receipt) {
        setError(json.error || 'Failed to parse receipt via 9Router.');
        return;
      }

      const r = json.receipt;
      setType('expense');
      setDate(r.date);
      setDescription(r.merchant);
      if (r.totalAmount > 0) setAmountInput(String(r.totalAmount));
      if (r.categoryId) setCategoryId(String(r.categoryId));
      if (r.notes) setNotes(r.notes);
      setOcrStatus(
        `Filled in from your receipt photo (${json.model || 'AI'}). Check the details and save.`
      );
    } catch {
      setError('Failed to read or upload receipt image.');
    } finally {
      setScanningReceipt(false);
      e.target.value = '';
    }
  }

  return (
    <AnimatedModal open={open} onClose={onClose} maxWidthClass="max-w-lg">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          {initialTx?.id ? 'Edit Transaction' : 'New Transaction'}
        </h2>
        <div className="flex items-center gap-2">
          {!initialTx?.id && (
            <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/70">
              <Camera className="h-3.5 w-3.5" />
              {scanningReceipt ? 'Reading receipt...' : 'Scan Receipt Photo'}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleReceiptUpload}
                disabled={scanningReceipt}
                className="hidden"
              />
            </label>
          )}
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {ocrStatus && (
        <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
          {ocrStatus}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <RadixSegmentedControl
          layoutId="tx-type-seg"
          fullWidth
          ariaLabel="Transaction type"
          value={type}
          onValueChange={(t) => {
            setType(t);
            if (t !== 'expense') setSplitEnabled(false);
          }}
          options={[
            { value: 'expense', label: 'Expense' },
            { value: 'income', label: 'Income' },
            { value: 'transfer', label: 'Transfer' },
          ]}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-start">
          <FormField label={`Amount (${currency})`} required>
            <CurrencyInput
              currency={currency}
              required
              placeholder="0.00"
              value={amountInput}
              onChange={setAmountInput}
            />
          </FormField>

          <FormField label="Date" required>
            <DateInput required value={date} onChange={setDate} showQuickChips />
          </FormField>
        </div>

        <FormField label="Description" required>
          <input
            type="text"
            required
            placeholder="e.g., Trader Joes Groceries, Monthly Rent"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
          />
        </FormField>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
          {!splitEnabled && (
            <FormField label="Category">
              <RadixSelect
                value={categoryId}
                onValueChange={setCategoryId}
                placeholder="Uncategorized"
                options={[
                  { value: '', label: 'Uncategorized' },
                  ...filteredCategories.map((c) => ({
                    value: String(c.id),
                    label: c.name,
                    icon: <CategoryIcon name={c.name} icon={c.icon} />,
                  })),
                ]}
              />
            </FormField>
          )}
          <FormField
            label={type === 'transfer' ? 'From Account' : 'Account'}
            className={splitEnabled ? 'sm:col-span-2' : ''}
          >
            <RadixSelect
              value={accountId}
              onValueChange={setAccountId}
              placeholder="No account linked"
              options={[
                { value: '', label: 'No account linked' },
                ...accounts.map((a) => ({
                  value: String(a.id),
                  label: a.name,
                  badge: (a.currency || workspaceCurrency).toUpperCase(),
                })),
              ]}
            />
          </FormField>
        </div>

        {type === 'expense' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <RadixSwitch
                checked={splitEnabled}
                onCheckedChange={enableSplitMode}
                label="Split into multiple categories"
                className="flex-1"
              />
              {splitEnabled && (
                <span
                  className={`text-xs font-semibold ${
                    remainingMinor === 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  Left to assign: {format(remainingMinor)}
                </span>
              )}
            </div>

            {splitEnabled && (
              <div className="mt-3 space-y-2.5">
                {splitRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200/80 bg-white p-2.5 dark:border-slate-700/80 dark:bg-slate-900/50 sm:grid-cols-12 sm:items-center sm:border-0 sm:bg-transparent sm:p-0 sm:dark:bg-transparent"
                  >
                    <div className="sm:col-span-5">
                      <RadixSelect
                        size="sm"
                        value={row.categoryId}
                        onValueChange={(val) =>
                          setSplitRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, categoryId: val } : r))
                          )
                        }
                        placeholder="Category"
                        options={[
                          { value: '', label: 'Category' },
                          ...filteredCategories.map((c) => ({
                            value: String(c.id),
                            label: c.name,
                            icon: <CategoryIcon name={c.name} icon={c.icon} />,
                          })),
                        ]}
                      />
                    </div>
                    <div className="flex items-center gap-2 sm:contents">
                      <div className="w-1/2 sm:col-span-3 sm:w-full">
                        <CurrencyInput
                          size="sm"
                          currency={currency}
                          placeholder="Amount"
                          value={row.amount}
                          onChange={(val) =>
                            setSplitRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, amount: val } : r))
                            )
                          }
                        />
                      </div>
                      <input
                        type="text"
                        placeholder="Note"
                        value={row.note}
                        onChange={(e) =>
                          setSplitRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, note: e.target.value } : r))
                          )
                        }
                        className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-base text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:col-span-3 sm:w-full sm:text-xs"
                      />
                      <button
                        type="button"
                        aria-label="Remove split line"
                        onClick={() => setSplitRows((prev) => prev.filter((_, i) => i !== idx))}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/50 sm:col-span-1 sm:w-full"
                      >
                        <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setSplitRows((prev) => [...prev, { categoryId: '', amount: '', note: '' }])
                  }
                  className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add split line
                </button>
              </div>
            )}
          </div>
        )}

        {type === 'transfer' && (
          <div className="space-y-2">
            <FormField label="To Account">
              <RadixSelect
                value={toAccountId}
                onValueChange={setToAccountId}
                placeholder="Select destination account"
                options={[
                  { value: '', label: 'Select destination account' },
                  ...accounts.map((a) => ({
                    value: String(a.id),
                    label: a.name,
                    badge: (a.currency || workspaceCurrency).toUpperCase(),
                  })),
                ]}
              />
            </FormField>
            {isCrossCurrencyTransfer && transferPreview && (
              <div className="rounded-xl border border-sky-200 bg-sky-50/80 px-3 py-2 text-xs text-sky-800 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-200">
                {transferPreview.rateMissing ? (
                  <span>
                    No FX rate configured for <strong>{fromCurrency}</strong> →{' '}
                    <strong>{toCurrency}</strong>. Configure FX rates in Accounts/Settings to
                    auto-convert destination balance.
                  </span>
                ) : totalMinor > 0 ? (
                  <span>
                    Transfers <strong>{formatMoney(totalMinor, fromCurrency)}</strong> (
                    {fromCurrency}) →{' '}
                    <strong>{formatMoney(transferPreview.convertedMinor, toCurrency)}</strong> (
                    {toCurrency}) using saved FX rates.
                  </span>
                ) : (
                  <span>
                    Amount is entered in <strong>{fromCurrency}</strong> and will convert to{' '}
                    <strong>{toCurrency}</strong> on save.
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
          {type === 'expense' && (
            <FormField label="Counts toward a loan (lowers what you owe)">
              <RadixSelect
                value={loanId}
                onValueChange={setLoanId}
                placeholder="None"
                options={[
                  { value: '', label: 'None' },
                  ...loans.map((l) => ({
                    value: String(l.id),
                    label: l.name,
                  })),
                ]}
              />
            </FormField>
          )}
          <FormField
            label="Counts toward a savings goal"
            className={type === 'expense' ? '' : 'sm:col-span-2'}
          >
            <RadixSelect
              value={goalId}
              onValueChange={setGoalId}
              placeholder="None"
              options={[
                { value: '', label: 'None' },
                ...goals.map((g) => ({
                  value: String(g.id),
                  label: g.name,
                })),
              ]}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-start">
          <FormField label="Tags">
            <TagInput
              tags={tags}
              onChange={setTags}
              suggestions={['groceries', 'fixed', 'work', 'travel']}
            />
          </FormField>
          <FormField label="Private Note" hint="Never shared with AI">
            <input
              type="text"
              placeholder="Optional private note"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-sm"
            />
          </FormField>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex min-w-0 items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <Paperclip className="h-3.5 w-3.5 shrink-0 text-sky-500" />
            <span className="truncate">
              {pendingReceiptFile
                ? `Attached: ${pendingReceiptFile.name}`
                : 'Attach receipt or invoice to local vault'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {pendingReceiptFile && (
              <button
                type="button"
                onClick={() => setPendingReceiptFile(null)}
                className="text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
              >
                Remove
              </button>
            )}
            <label className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              <Paperclip className="h-3 w-3" />
              {pendingReceiptFile ? 'Change File' : 'Attach File'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setPendingReceiptFile(f);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
          <RadixSwitch
            accent="emerald"
            checked={isTaxDeductible}
            onCheckedChange={setIsTaxDeductible}
            label="Save for tax time or work reimbursement"
          />
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
            {error}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <MotionButton
            type="submit"
            disabled={submitting}
            className="min-h-11 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-60"
          >
            {submitting ? 'Saving...' : initialTx?.id ? 'Save Changes' : 'Add Transaction'}
          </MotionButton>
        </div>
      </form>
    </AnimatedModal>
  );
}
