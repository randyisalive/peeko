'use client';

import React, { useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { CURRENCIES, toMinor } from '@/lib/finance/currency';
import { useFinance } from './FinanceContext';
import { AnimatedModal, MotionButton } from './MotionPrimitives';
import { PeekoMascot } from './ny/PeekoMascot';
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
        <div className="flex items-center gap-2.5">
          <PeekoMascot variant="icon" size={38} rimTone="card" label="" />
          <h2 className="font-display text-lg font-semibold text-ny-text">1-Minute Money Setup</h2>
        </div>
        <button
          type="button"
          aria-label="Close setup wizard"
          onClick={closeOnboarding}
          className="flex h-10 w-10 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-track hover:text-ny-text"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Step progress */}
      <div className="mb-5 grid grid-cols-3 gap-2 text-center text-xs font-bold">
        {[
          { num: 1, label: '1. Currency' },
          { num: 2, label: '2. Accounts' },
          { num: 3, label: '3. Budget Style' },
        ].map((item) => (
          <div
            key={item.num}
            className={`rounded-full border px-2 py-2 transition-colors ${
              step === item.num
                ? 'border-ny-ink bg-ny-ink text-ny-milk dark:border-ny-guava dark:bg-ny-guava dark:text-ny-ink'
                : step > item.num
                  ? 'border-ny-mint bg-ny-mint-soft text-ny-mint-text'
                  : 'border-ny-line bg-ny-bg text-ny-muted'
            }`}
          >
            {item.label}
          </div>
        ))}
      </div>

      {step === 1 && (
        <div className="space-y-4">
          <p className="text-sm text-ny-muted">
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
          <p className="text-sm text-ny-muted">
            Add your starting bank accounts or wallets (optional — you can skip or adjust balances anytime).
          </p>
          <div className="space-y-2.5">
            {accountsDraft.map((acc, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-[16px] border border-ny-line bg-ny-bg/60 p-2.5 sm:grid-cols-12 sm:items-end"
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
                      className="h-11 w-full rounded-[14px] border-[1.5px] border-ny-field bg-ny-card px-2.5 text-base text-ny-text outline-none focus:border-ny-guava sm:h-9 sm:text-xs"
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
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ny-muted transition-colors hover:bg-ny-pink-soft hover:text-ny-pink-text"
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
              className="inline-flex min-h-10 items-center gap-1 text-xs font-bold text-ny-pink-text hover:underline"
            >
              <Plus className="h-3.5 w-3.5" />
              Add another account
            </button>
          )}
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <p className="text-sm text-ny-muted">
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
          <div className="rounded-[16px] border border-ny-line bg-ny-bg/60 p-3 text-xs text-ny-muted">
            {template === 'solo' && 'Balanced 50% essentials, 30% fun & extras, 20% savings/debt.'}
            {template === 'family' &&
              'Prioritizes household essentials (60%) and boosts grocery/housing starting limits.'}
            {template === 'freelancer' &&
              'Sets aside 30% for savings & irregular income, and adds a rollover-enabled Tax Reserve category.'}
          </div>
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-[14px] bg-ny-pink-soft px-3 py-2 text-xs font-semibold text-ny-pink-text">
          {error}
        </div>
      )}

      <div className="sticky -bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 -mx-4 mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-ny-line bg-ny-card/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-xs sm:-bottom-4 sm:-mx-6 sm:px-6 sm:pb-4">
        <button
          type="button"
          onClick={() => void handleFinish(true)}
          disabled={saving}
          className="min-h-10 text-xs font-semibold text-ny-muted transition-colors hover:text-ny-text"
        >
          Skip for now
        </button>

        <div className="flex items-center gap-2">
          {step > 1 && (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="min-h-10 rounded-full border-[1.5px] border-ny-field bg-ny-card px-4 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink"
            >
              Back
            </button>
          )}
          {step < 3 ? (
            <MotionButton
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="ny-press min-h-10 rounded-full bg-ny-guava px-5 py-2 text-xs font-bold text-ny-ink"
            >
              Next
            </MotionButton>
          ) : (
            <MotionButton
              type="button"
              disabled={saving}
              onClick={() => void handleFinish(false)}
              className="ny-press inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ny-mint px-5 py-2 text-xs font-bold text-ny-ink disabled:opacity-60"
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
