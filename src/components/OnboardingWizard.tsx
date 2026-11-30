'use client';

import React, { useState } from 'react';
import { Check, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { CURRENCIES, toMinor } from '@/lib/finance/currency';
import { useFinance } from './FinanceContext';
import { AnimatedModal, MotionButton } from './MotionPrimitives';
import {
  CurrencyInput,
  FormField,
  RadixSegmentedControl,
  RadixSelect,
} from './form';

interface StarterAccountDraft {
  name: string;
  type: 'checking' | 'savings' | 'cash' | 'credit_card';
  balance: string;
}

export function OnboardingWizard() {
  const {
    isOnboardingOpen,
    closeOnboarding,
    currency: initialCurrency,
    bumpDataVersion,
    refreshSettings,
  } = useFinance();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedCurrency, setSelectedCurrency] = useState(initialCurrency || 'USD');
  const [accountsDraft, setAccountsDraft] = useState<StarterAccountDraft[]>([
    { name: 'Main Checking', type: 'checking', balance: '' },
    { name: 'Savings Account', type: 'savings', balance: '' },
  ]);
  const [template, setTemplate] = useState<'solo' | 'family' | 'freelancer' | 'skip'>('solo');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFinish(skip = false) {
    setError(null);
    setSaving(true);
    try {
      const cleanedAccounts = skip
        ? []
        : accountsDraft
            .filter((a) => a.name.trim().length > 0)
            .map((a) => ({
              name: a.name.trim(),
              type: a.type,
              balance: toMinor(a.balance || '0'),
            }));

      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currency: selectedCurrency,
          accounts: cleanedAccounts,
          template: skip ? 'skip' : template,
        }),
      });

      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setError(j.error || 'Could not save setup preferences.');
        return;
      }

      await refreshSettings();
      bumpDataVersion();
      setStep(1);
      closeOnboarding();
    } finally {
      setSaving(false);
    }
  }

  return (
    <AnimatedModal open={isOnboardingOpen} onClose={closeOnboarding} maxWidthClass="max-w-lg">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-sky-600" />
          <h2 className="text-lg font-semibold">1-Minute Money Setup</h2>
        </div>
        <button
          type="button"
          aria-label="Close setup wizard"
          onClick={closeOnboarding}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Step progress */}
      <div className="mb-5 grid grid-cols-3 gap-2 text-center text-xs font-medium">
        {[
          { num: 1, label: '1. Currency' },
          { num: 2, label: '2. Accounts' },
          { num: 3, label: '3. Budget Style' },
        ].map((item) => (
          <div
            key={item.num}
            className={`rounded-xl border px-2 py-2 ${
              step === item.num
                ? 'border-sky-500 bg-sky-50 text-sky-700 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                : step > item.num
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-slate-200 text-slate-400 dark:border-slate-800'
            }`}
          >
            {item.label}
          </div>
        ))}
      </div>

      {step === 1 && (
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Pick the main currency you spend and earn in. You can also track accounts in other currencies later.
          </p>
          <FormField label="Home Currency">
            <RadixSelect
              value={selectedCurrency}
              onValueChange={setSelectedCurrency}
              options={Object.values(CURRENCIES).map((c) => ({
                value: c.code,
                label: `${c.code} (${c.symbol}) — ${c.name}`,
              }))}
            />
          </FormField>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Add your starting bank accounts or wallets (optional — you can skip or adjust balances anytime).
          </p>
          <div className="space-y-2.5">
            {accountsDraft.map((acc, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/40 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-5">
                  <FormField label="Account Name">
                    <input
                      type="text"
                      placeholder="Checking"
                      value={acc.name}
                      onChange={(e) =>
                        setAccountsDraft((prev) =>
                          prev.map((a, i) => (i === idx ? { ...a, name: e.target.value } : a))
                        )
                      }
                      className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-base text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:text-xs"
                    />
                  </FormField>
                </div>
                <div className="sm:col-span-3">
                  <FormField label="Type">
                    <RadixSelect
                      size="sm"
                      value={acc.type}
                      onValueChange={(v) =>
                        setAccountsDraft((prev) =>
                          prev.map((a, i) =>
                            i === idx
                              ? { ...a, type: v as StarterAccountDraft['type'] }
                              : a
                          )
                        )
                      }
                      options={[
                        { value: 'checking', label: 'Checking' },
                        { value: 'savings', label: 'Savings' },
                        { value: 'cash', label: 'Cash' },
                        { value: 'credit_card', label: 'Card' },
                      ]}
                    />
                  </FormField>
                </div>
                <div className="flex items-end gap-1.5 sm:col-span-4">
                  <FormField label="Balance" className="min-w-0 flex-1">
                    <CurrencyInput
                      size="sm"
                      currency={selectedCurrency}
                      allowNegative
                      placeholder="0.00"
                      value={acc.balance}
                      onChange={(v) =>
                        setAccountsDraft((prev) =>
                          prev.map((a, i) => (i === idx ? { ...a, balance: v } : a))
                        )
                      }
                    />
                  </FormField>
                  {accountsDraft.length > 1 && (
                    <button
                      type="button"
                      aria-label="Remove starter account"
                      onClick={() =>
                        setAccountsDraft((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          {accountsDraft.length < 5 && (
            <button
              type="button"
              onClick={() =>
                setAccountsDraft((prev) => [
                  ...prev,
                  { name: '', type: 'cash', balance: '' },
                ])
              }
              className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Add another account
            </button>
          )}
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Choose a starter goal split between Essentials, Fun &amp; Extras, and Savings &amp; Debt:
          </p>
          <RadixSegmentedControl
            layoutId="onboarding-template-seg"
            fullWidth
            value={template}
            onValueChange={setTemplate}
            options={[
              { value: 'solo', label: 'Solo (50/30/20)' },
              { value: 'family', label: 'Family (60/20/20)' },
              { value: 'freelancer', label: 'Freelancer (50/20/30)' },
            ]}
          />
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
            {template === 'solo' && 'Balanced 50% essentials, 30% fun & extras, 20% savings/debt.'}
            {template === 'family' &&
              'Prioritizes household essentials (60%) and boosts grocery/housing starting limits.'}
            {template === 'freelancer' &&
              'Sets aside 30% for savings & irregular income, and adds a rollover-enabled Tax Reserve category.'}
          </div>
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
          {error}
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => void handleFinish(true)}
          disabled={saving}
          className="min-h-10 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        >
          Skip for now
        </button>

        <div className="flex items-center gap-2">
          {step > 1 && (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="min-h-10 rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Back
            </button>
          )}
          {step < 3 ? (
            <MotionButton
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="min-h-10 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              Next
            </MotionButton>
          ) : (
            <MotionButton
              type="button"
              disabled={saving}
              onClick={() => void handleFinish(false)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Finish Setup'}
            </MotionButton>
          )}
        </div>
      </div>
    </AnimatedModal>
  );
}
