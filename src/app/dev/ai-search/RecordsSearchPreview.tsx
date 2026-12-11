'use client';

import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { RecordsSearch } from '@/components/RecordsSearch';
import { AnimatedModal } from '@/components/MotionPrimitives';
import { TransactionModal } from '@/components/TransactionModal';
import { useFinance } from '@/components/FinanceContext';
import { NyButton, NyCard, NyPageHeader } from '@/components/ny/ui';
import { emptyRecordFilters, type RecordFilters, type RecordMatch } from '@/lib/records-search/interpretation';
import { spendingCategoryParts } from '@/lib/finance/spending-category';

const categories = [
  { value: '1', label: 'Books & Hobbies' },
  { value: '2', label: 'Work Travel' },
  { value: '3', label: 'Client Income' },
];
const accounts = [{ value: '1', label: 'Everyday IDR' }, { value: '2', label: 'Travel USD' }];

function sample(id: number, description: string, amount: number, date: string, categoryId: number | null, accountId: number, type: RecordMatch['type'] = 'expense'): RecordMatch {
  return {
    id, description, amount, date, categoryId, accountId, type, notes: '', tags: [],
    toAccountId: type === 'transfer' ? 1 : null, loanId: null, goalId: null,
    accountCurrency: accountId === 1 ? 'IDR' : 'USD',
    categoryName: categories.find((item) => item.value === String(categoryId))?.label ?? 'Uncategorized',
    accountName: accounts.find((item) => item.value === String(accountId))!.label,
  };
}

const samples = [
  sample(11, 'Pandan Bookshop', 14_500_000, '2026-11-24', 1, 1),
  sample(12, 'Airport shuttle', 2600, '2026-11-23', 2, 2),
  { ...sample(13, 'Studio train fare', 8_500_000, '2026-11-22', 2, 1), isTaxDeductible: true },
  sample(14, 'November illustration', 12_500, '2026-11-21', 3, 2, 'income'),
  sample(15, 'Travel wallet transfer', 3500, '2026-11-19', null, 2, 'transfer'),
  { ...sample(16, 'Bookshop adjustment', 2_000_000, '2026-11-25', null, 1, 'income'), refundOfTransactionId: 11 },
];
const receiptIds = new Set([11, 12]);

function searchSamples(filters: RecordFilters) {
  const search = filters.search.trim().toLowerCase();
  return samples.filter((row) => (
    (!filters.from || row.date >= filters.from) &&
    (!filters.to || row.date <= filters.to) &&
    (!search || row.description.toLowerCase().includes(search)) &&
    (filters.type === 'all' || row.type === filters.type) &&
    (filters.accountId === 'all' || String(row.accountId) === filters.accountId || String(row.toAccountId) === filters.accountId) &&
    spendingCategoryParts(row, row.splits ?? [], filters.categoryId).length > 0 &&
    (filters.receiptFilter === 'all' || (filters.receiptFilter === 'has_receipt'
      ? receiptIds.has(row.id) : row.isTaxDeductible && !receiptIds.has(row.id))) &&
    (!filters.previewPartialRefund || row.id === 11)
  )).sort((a, b) => b.date.localeCompare(a.date));
}

const examples = [
  'Show purchases and payments from November',
  'Find work travel missing a tax receipt',
  'Show partially refunded purchases',
];

export function RecordsSearchPreview() {
  const { openCommandPalette } = useFinance();
  const [scenario, setScenario] = useState('automatic');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RecordMatch | null>(null);
  const resultFocus = useRef<HTMLElement | null>(null);
  const close = () => setOpen(false);

  const preview = {
    accounts, categories, examples, records: searchSamples,
    async interpret(question: string, _signal: AbortSignal) {
      // The slow fixture deliberately finishes even after cancellation.
      await new Promise((resolve) => setTimeout(resolve, scenario === 'slow' ? 2200 : 220));
      const text = question.toLowerCase();
      if (scenario === 'error') throw new Error('Simulated interpretation failure');
      if (scenario === 'unavailable') return { kind: 'unavailable' } as const;
      if (scenario === 'empty') return { kind: 'intent', filters: { ...emptyRecordFilters, search: 'no sample matches' } } as const;
      if (text.includes('partial')) return { kind: 'intent', filters: { ...emptyRecordFilters, type: 'expense', previewPartialRefund: true } } as const;
      if (scenario === 'clarify' || text.includes('receipt')) return {
        kind: 'clarify',
        prompt: 'Which receipt status do you mean?',
        choices: [
          { label: 'Missing receipt (tax-deductible)', filters: { ...emptyRecordFilters, categoryId: '2', receiptFilter: 'missing_tax_receipt' } },
          { label: 'Has receipt', filters: { ...emptyRecordFilters, categoryId: '2', receiptFilter: 'has_receipt' } },
        ],
      } as const satisfies Awaited<ReturnType<import('@/lib/records-search/interpretation').InterpretRecordsQuestion>>;
      return { kind: 'intent', filters: { ...emptyRecordFilters, from: '2026-11-01', to: '2026-11-30' } } as const;
    },
  } satisfies import('@/components/RecordsSearch').RecordsSearchPreviewData;

  return (
    <div className="space-y-4">
      <NyPageHeader title="AI Search preview" subtitle="Development only. Sample records are separate from your Peeko ledger." />
      <NyCard>
        <label className="block max-w-xs text-sm font-semibold">
          Preview scenario
          <select value={scenario} onChange={(event) => setScenario(event.target.value)}
            className="mt-1 block min-h-11 w-full rounded-xl border border-ny-field bg-ny-card px-2">
            <option value="automatic">Choose from the example questions</option>
            <option value="slow">Slow response</option>
            <option value="clarify">Clarification</option>
            <option value="empty">No results</option>
            <option value="error">Error</option>
            <option value="unavailable">AI unavailable</option>
          </select>
        </label>
        <NyButton type="button" className="mt-3" onClick={() => setOpen(true)}>Open Ask my records preview</NyButton>
      </NyCard>
      <AnimatedModal open={open} onClose={close} maxWidthClass="max-w-lg" label="Ask my records preview" manageFocus suspended={editing !== null}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold">Ask my records</h2>
            <p className="text-xs text-ny-muted">Development preview · Sample records</p>
          </div>
          <button type="button" aria-label="Close preview" onClick={close} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-ny-track"><X className="size-5" /></button>
        </div>
        <RecordsSearch preview={preview} onBack={() => { close(); openCommandPalette(); }}
          onOpenRecord={(record) => {
            resultFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            setEditing(record);
          }} />
      </AnimatedModal>
      {editing && <TransactionModal open initialTx={editing} entryCurrency={editing.accountCurrency} previewOnly manageFocus onClose={() => {
        setEditing(null);
        requestAnimationFrame(() => resultFocus.current?.focus({ preventScroll: true }));
      }} />}
    </div>
  );
}
