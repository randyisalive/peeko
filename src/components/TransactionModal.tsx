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
import { TransactionRefundPanel } from './TransactionRefundPanel';
import { CategoryIcon } from './FinanceIcons';
import { AnimatedModal, MotionButton } from './MotionPrimitives';
import { useGlobalBurst } from './ny/BurstProvider';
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
  defaultDate?: string;
  entryCurrency?: string;
  entryProfileId?: number;
  showRefundLinks?: boolean;
  previewOnly?: boolean;
  manageFocus?: boolean;
  onSaved?: () => void;
}

interface SplitDraftRow {
  categoryId: string;
  amount: string;
  note: string;
}

export function TransactionModal({ open, onClose, initialTx, defaultDate, entryCurrency, entryProfileId, showRefundLinks, previewOnly = false, manageFocus = false, onSaved }: TransactionModalProps) {
  const { bumpDataVersion, currency: workspaceCurrency, refreshOfflineCount } = useFinance();
  const burst = useGlobalBurst();

  const { data: catData } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => fetchJson<{ categories: TxOptionItem[] }>('/api/categories'),
    enabled: open && !previewOnly,
  });
  const { data: accData } = useQuery({
    queryKey: queryKeys.accounts,
    queryFn: () => fetchJson<{ accounts: TxOptionItem[] }>('/api/accounts'),
    enabled: open && !previewOnly,
  });
  const { data: loanData } = useQuery({
    queryKey: queryKeys.loans,
    queryFn: () =>
      fetchJson<{ loans: Array<TxOptionItem & { currentBalance: number }> }>('/api/loans'),
    enabled: open && !previewOnly,
  });
  const { data: goalData } = useQuery({
    queryKey: queryKeys.goals,
    queryFn: () => fetchJson<{ goals: TxOptionItem[] }>('/api/goals'),
    enabled: open && !previewOnly,
  });

  const categories = catData?.categories ?? [];
  const accounts = accData?.accounts ?? [];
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

  const loans = (loanData?.loans ?? []).filter(
    (l) => l.currentBalance > 0 || String(l.id) === loanId
  );

  const { data: fxData } = useQuery({
    queryKey: queryKeys.fxRates,
    queryFn: () =>
      fetchJson<{ rates: Array<{ currency: string; rateToBase: number }> }>('/api/fx-rates'),
    enabled:
      open && (type === 'transfer' || (type === 'expense' && Boolean(loanId)) || Boolean(goalId)),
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
      setDate(defaultDate || new Date().toISOString().slice(0, 10));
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
  }, [open, initialTx, defaultDate]);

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

  const baseWorkspaceCurrency = workspaceCurrency.toUpperCase();
  const hasBaseCurrencyTarget = (type === 'expense' && Boolean(loanId)) || Boolean(goalId);
  const isCrossCurrencyBaseEffect =
    hasBaseCurrencyTarget &&
    Boolean(selectedFromAccount) &&
    fromCurrency !== baseWorkspaceCurrency;
  const baseEffectPreview = isCrossCurrencyBaseEffect
    ? calculateTransferCreditMinor({
        amountMinor: totalMinor,
        fromCurrency,
        toCurrency: baseWorkspaceCurrency,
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
    if (previewOnly) return;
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
        'Filled in from your receipt photo. Check the details and save.'
      );
    } catch {
      setError('Failed to read or upload receipt image.');
    } finally {
      setScanningReceipt(false);
      e.target.value = '';
    }
  }

  return (
    <AnimatedModal open={open} onClose={onClose} maxWidthClass="max-w-lg" manageFocus={manageFocus}
      label={initialTx?.id ? 'Edit Transaction' : 'New Transaction'}>
      <div className="mb-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-ny-text">
            {initialTx?.id ? 'Edit Transaction' : 'New Transaction'}
          </h2>
          <div className="flex items-center gap-2">
            {!initialTx?.id && (
              <label className="hidden min-h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] border-ny-field bg-ny-card px-3 py-1.5 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink sm:inline-flex">
                <Camera className="h-3.5 w-3.5 text-ny-guava" />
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
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        {!initialTx?.id && (
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] border-ny-field bg-ny-card px-3.5 py-1.5 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink sm:hidden">
            <Camera className="h-3.5 w-3.5 text-ny-guava" />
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
      </div>

      {ocrStatus && (
        <div className="mb-3 rounded-[14px] border border-ny-mint bg-ny-mint-soft px-3 py-2 text-xs font-semibold text-ny-mint-text">
          {ocrStatus}
        </div>
      )}

      {previewOnly && <p className="mb-3 text-sm text-ny-muted">Sample transaction. Changes are disabled in this preview.</p>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <fieldset disabled={previewOnly} className="min-w-0 space-y-4">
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
            className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none transition focus:border-ny-guava sm:text-sm"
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
          <div className="rounded-[16px] border border-ny-line bg-ny-bg/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <RadixSwitch
                checked={splitEnabled}
                onCheckedChange={enableSplitMode}
                label="Split into multiple categories"
                className="flex-1"
              />
              {splitEnabled && (
                <span
                  className={`text-xs font-bold tabular-nums ${
                    remainingMinor === 0
                      ? 'text-ny-mint-text'
                      : 'text-ny-pink-text'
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
                    className="grid grid-cols-1 gap-2 rounded-[14px] border border-ny-line bg-ny-card p-2.5 sm:grid-cols-12 sm:items-center sm:border-0 sm:bg-transparent sm:p-0"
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
                        className="h-11 min-w-0 flex-1 rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-2.5 py-1.5 text-base text-ny-text outline-none focus:border-ny-guava sm:col-span-3 sm:h-9 sm:w-full sm:text-xs"
                      />
                      <button
                        type="button"
                        aria-label="Remove split line"
                        onClick={() => setSplitRows((prev) => prev.filter((_, i) => i !== idx))}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text sm:col-span-1 sm:w-full"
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
                  className="inline-flex min-h-10 items-center gap-1 text-xs font-bold text-ny-pink-text hover:underline"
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
              <div className="rounded-[14px] border border-ny-mint bg-ny-mint-soft px-3 py-2 text-xs text-ny-mint-text">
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

        {isCrossCurrencyBaseEffect && baseEffectPreview && (
          <div className="rounded-[14px] border border-ny-mint bg-ny-mint-soft px-3 py-2 text-xs text-ny-mint-text">
            {baseEffectPreview.rateMissing ? (
              <span>
                No FX rate configured for <strong>{fromCurrency}</strong> →{' '}
                <strong>{baseWorkspaceCurrency}</strong>. Configure FX rates in Accounts/Settings to
                convert linked loan or goal progress automatically.
              </span>
            ) : totalMinor > 0 ? (
              <span>
                Converts <strong>{formatMoney(totalMinor, fromCurrency)}</strong> ({fromCurrency}) →{' '}
                <strong>{formatMoney(baseEffectPreview.convertedMinor, baseWorkspaceCurrency)}</strong>{' '}
                ({baseWorkspaceCurrency}) toward your linked{' '}
                {loanId && type === 'expense' ? 'loan' : 'savings goal'} using saved FX rates.
              </span>
            ) : (
              <span>
                Amount is entered in <strong>{fromCurrency}</strong> and will convert to{' '}
                <strong>{baseWorkspaceCurrency}</strong> for your linked{' '}
                {loanId && type === 'expense' ? 'loan' : 'savings goal'} on save.
              </span>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-start">
          <FormField label="Tags">
            <TagInput
              tags={tags}
              onChange={setTags}
              suggestions={['groceries', 'fixed', 'work', 'travel']}
            />
          </FormField>
          <FormField label="Private Note" hint="Never shared with Peeko">
            <input
              type="text"
              placeholder="Optional private note"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-3 py-2 text-base text-ny-text outline-none transition focus:border-ny-guava sm:text-sm"
            />
          </FormField>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-ny-line bg-ny-bg/60 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2 text-xs text-ny-muted">
            <Paperclip className="h-3.5 w-3.5 shrink-0 text-ny-guava" />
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
                className="text-xs font-bold text-ny-pink-text hover:underline"
              >
                Remove
              </button>
            )}
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-full border-[1.5px] border-ny-field bg-ny-card px-3.5 py-1.5 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink">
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

        <div className="rounded-[14px] border border-ny-line bg-ny-bg/60 px-3 py-2">
          <RadixSwitch
            accent="emerald"
            checked={isTaxDeductible}
            onCheckedChange={setIsTaxDeductible}
            label="Save for tax time or work reimbursement"
          />
        </div>

        {open && showRefundLinks && initialTx?.id && (initialTx.type === 'income' || initialTx.type === 'expense') && (
          <TransactionRefundPanel key={initialTx.id} transactionId={initialTx.id} type={initialTx.type} />
        )}
        {error && (
          <div className="rounded-[14px] bg-ny-pink-soft px-3 py-2 text-xs font-semibold text-ny-pink-text">
            {error}
          </div>
        )}

        </fieldset>
        <div className="sticky -bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex flex-col-reverse gap-2 border-t border-ny-line bg-ny-card/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-xs sm:-bottom-4 sm:-mx-6 sm:flex-row sm:justify-end sm:px-6 sm:pb-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-full border-[1.5px] border-ny-field bg-ny-card px-5 py-2 text-sm font-bold text-ny-text transition-colors hover:border-ny-ink"
          >
            Cancel
          </button>
          <MotionButton
            type="submit"
            disabled={submitting || previewOnly}
            onClick={(e) => {
              if (!submitting) burst(e);
            }}
            className="ny-press min-h-11 rounded-full bg-ny-guava px-5 py-2 text-sm font-bold text-ny-ink disabled:opacity-60"
          >
            {submitting ? 'Saving...' : initialTx?.id ? 'Save Changes' : 'Add Transaction'}
          </MotionButton>
        </div>
      </form>
    </AnimatedModal>
  );
}
