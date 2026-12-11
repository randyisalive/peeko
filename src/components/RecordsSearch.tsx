'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Search, Sparkles } from 'lucide-react';
import { formatMoney } from '@/lib/finance/currency';
import { isRefund } from '@/lib/finance/daily-spending';
import {
  emptyRecordFilters, interpretRecordsQuestion, type Interpretation, type InterpretRecordsQuestion,
  type RecordFilters, type RecordMatch,
} from '@/lib/records-search/interpretation';
import { SearchInput } from './form';
import { DailyActivityIcon } from './FinanceIcons';
import { NyButton } from './ny/ui';

type Choice = { value: string; label: string };

export type RecordsSearchPreviewData = {
  interpret: InterpretRecordsQuestion;
  records: (filters: RecordFilters) => RecordMatch[];
  categories: Choice[];
  accounts: Choice[];
  examples: string[];
};

type State = { kind: 'start' | 'loading' | 'error' | 'cancelled' } | Interpretation;

const examples = ['Show bookstore purchases from last week', 'Find travel expenses missing a tax receipt', 'Show my income this month'];
const receiptOptions = [
  { value: 'all', label: 'Any receipt status' },
  { value: 'has_receipt', label: 'Has receipt' },
  { value: 'missing_tax_receipt', label: 'Missing receipt (tax-deductible)' },
];
const typeOptions = [
  { value: 'all', label: 'Any type' },
  { value: 'expense', label: 'Expenses' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfers' },
];

export function RecordsSearch({
  initialQuestion, onBack, onOpenRecord, preview,
}: {
  initialQuestion?: string;
  onBack: () => void;
  onOpenRecord: (match: RecordMatch) => void;
  preview?: RecordsSearchPreviewData;
}) {
  const inputId = useId();
  const [question, setQuestion] = useState(initialQuestion ?? '');
  const [state, setState] = useState<State>({ kind: 'start' });
  const [chip, setChip] = useState<keyof RecordFilters | null>(null);
  const request = useRef<AbortController | null>(null);
  const lastQuestion = useRef('');
  const interpret = preview?.interpret ?? interpretRecordsQuestion;

  async function ask(value: string) {
    const text = value.trim();
    if (!text) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    lastQuestion.current = text;
    setQuestion(text);
    setChip(null);
    setState({ kind: 'loading' });
    try {
      const result = await interpret(text, controller.signal);
      if (!controller.signal.aborted) setState(result);
    } catch {
      if (!controller.signal.aborted) setState({ kind: 'error' });
    }
  }

  useEffect(() => {
    if (initialQuestion) void ask(initialQuestion);
    return () => request.current?.abort();
    // An entry suggestion submits once when this mode mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function cancel() {
    request.current?.abort();
    setState({ kind: 'cancelled' });
    document.getElementById(inputId)?.focus();
  }

  function back() {
    request.current?.abort();
    onBack();
  }

  const filters = state.kind === 'intent' ? state.filters : null;
  const invalidDates = !!(filters?.from && filters.to && filters.from > filters.to);
  const matches = filters && !invalidDates ? preview?.records(filters) ?? [] : [];
  const totals = new Map<string, { currency: string; kind: string; amount: number }>();
  for (const row of matches) {
    if (row.type === 'transfer') continue;
    const kind = row.type === 'expense' ? 'Spending' : isRefund(row) ? 'Refunds' : 'Income';
    const key = `${row.accountCurrency}:${kind}`;
    totals.set(key, { currency: row.accountCurrency, kind, amount: (totals.get(key)?.amount ?? 0) + row.amount });
  }

  const fields: Array<{ key: Exclude<keyof RecordFilters, 'previewPartialRefund'>; label: string; options?: Choice[]; date?: boolean }> = [
    { key: 'search', label: 'Text' },
    { key: 'from', label: 'From', date: true },
    { key: 'to', label: 'Through', date: true },
    { key: 'accountId', label: 'Account', options: [{ value: 'all', label: 'Any account' }, ...preview?.accounts ?? []] },
    { key: 'categoryId', label: 'Category', options: [{ value: 'all', label: 'Any category' }, { value: 'uncategorized', label: 'Uncategorized' }, ...preview?.categories ?? []] },
    { key: 'type', label: 'Type', options: typeOptions },
    { key: 'receiptFilter', label: 'Receipt', options: receiptOptions },
  ];

  return (
    <div className="space-y-3">
      <form className="flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); void ask(question); }}>
        <SearchInput id={inputId} ariaLabel="Question about your records" placeholder="Ask about your records…" value={question} onChange={setQuestion} size="md" className="min-w-0" />
        <NyButton type="submit" size="sm" disabled={!question.trim()}>Ask</NyButton>
      </form>

      {(state.kind === 'start' || state.kind === 'cancelled') && (
        <section className="space-y-3 rounded-2xl border border-ny-line bg-ny-bg p-3">
          <div className="flex items-center gap-2">
            <Sparkles aria-hidden="true" className="size-4 text-ny-pink-text" />
            <h2 className="font-display text-base font-semibold">Ask about your records</h2>
          </div>
          <p className="text-sm text-ny-muted">Peeko turns your question into filters you can check and change.</p>
          {state.kind === 'cancelled' && <p role="status" className="text-sm">Search canceled.</p>}
          <div className="flex flex-wrap gap-2">
            {(preview?.examples ?? examples).map((example) => (
              <NyButton key={example} type="button" variant="outline" size="sm" className="whitespace-normal text-left" onClick={() => void ask(example)}>{example}</NyButton>
            ))}
          </div>
        </section>
      )}

      {state.kind === 'loading' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-ny-track p-3">
          <p role="status" className="text-sm">Reading your question…</p>
          <NyButton type="button" variant="outline" size="sm" onClick={cancel}>Cancel</NyButton>
        </div>
      )}

      {state.kind === 'clarify' && (
        <section className="space-y-2 rounded-2xl border border-ny-line bg-ny-bg p-3">
          <h2 className="font-display font-semibold" role="status">{state.prompt}</h2>
          <div className="flex flex-wrap gap-2">
            {state.choices.map(({ label, filters }) => (
              <NyButton key={label} type="button" variant="outline" size="sm" className="whitespace-normal text-left" onClick={() => setState({ kind: 'intent', filters })}>{label}</NyButton>
            ))}
          </div>
        </section>
      )}

      {(state.kind === 'unavailable' || state.kind === 'error') && (
        <section className="space-y-2 rounded-2xl border border-ny-line bg-ny-bg p-3">
          <h2 role="alert" className="font-display font-semibold">{state.kind === 'unavailable' ? 'AI Search is unavailable' : 'Peeko couldn’t read that question'}</h2>
          <p className="text-sm text-ny-muted">{state.kind === 'unavailable' ? 'You can still find your records with regular search.' : 'Try your question again or return to regular search.'}</p>
          {state.kind === 'error' && <NyButton type="button" size="sm" onClick={() => void ask(lastQuestion.current)}>Try again</NyButton>}
        </section>
      )}

      {filters && (
        <section aria-label="Records results" className="space-y-2">
          <h2 className="font-display font-semibold">Peeko read this as</h2>
          <div className="flex flex-wrap gap-1.5">
            {fields.map(({ key, label, options }) => {
              const value = filters[key];
              const active = !!value && value !== 'all';
              const display = options?.find((item) => item.value === value)?.label ?? value;
              return (
                <button type="button" key={key} aria-pressed={chip === key} onClick={() => setChip(chip === key ? null : key)}
                  className={`max-w-full break-words rounded-full border border-ny-field px-2.5 py-2 text-left text-xs font-semibold ${active ? 'bg-ny-mint-soft text-ny-mint-text' : 'bg-ny-card text-ny-muted'}`}>
                  {label}{active ? `: ${display}` : ''}
                </button>
              );
            })}
            {preview && filters.previewPartialRefund && (
              <button type="button" className="rounded-full bg-ny-lilac/20 px-2.5 py-2 text-xs font-semibold" onClick={() => setState({ kind: 'intent', filters: { ...filters, previewPartialRefund: undefined } })}>
                Partial refund (preview) · Remove
              </button>
            )}
          </div>
          {fields.filter(({ key }) => key === chip).map(({ key, label, options, date }) => (
            <label key={key} className="block max-w-full rounded-xl border border-ny-line bg-ny-bg p-2 text-xs font-bold">
              {label}
              {options ? (
                <select autoFocus value={filters[key]} onChange={(event) => setState({ kind: 'intent', filters: { ...filters, [key]: event.target.value } })}
                  className="mt-1 block min-h-10 w-full rounded-lg border border-ny-field bg-ny-card px-2">{options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}</select>
              ) : (
                <input autoFocus type={date ? 'date' : 'text'} value={filters[key]} onChange={(event) => setState({ kind: 'intent', filters: { ...filters, [key]: event.target.value } })}
                  className="mt-1 block min-h-10 w-full min-w-0 rounded-lg border border-ny-field bg-ny-card px-2" />
              )}
            </label>
          ))}
          {invalidDates && <p role="alert" className="text-sm text-ny-pink-text">Choose an end date on or after the start date.</p>}
          <p role="status" aria-live="polite" aria-atomic="true" className="text-xs font-bold text-ny-muted">
            {matches.length} {matches.length === 1 ? 'matching transaction' : 'matching transactions'}
          </p>
          <ul aria-label="Totals by currency and type" className="flex flex-wrap gap-1.5">
            {[...totals.entries()].map(([key, { currency, kind, amount }]) => (
              <li key={key} className="rounded-xl bg-ny-track px-2.5 py-1.5 text-xs"><strong>{kind}</strong> {formatMoney(amount, currency)} {currency}</li>
            ))}
          </ul>

          {matches.length ? (
            <ul aria-label="Matching transactions" className="max-h-[min(38dvh,20rem)] divide-y divide-ny-line overflow-y-auto rounded-2xl border border-ny-line">
              {matches.map((row) => (
                <li key={row.id}>
                  <button type="button" onClick={() => onOpenRecord(row)} className="flex min-h-14 w-full items-start justify-between gap-2 px-2.5 py-2 text-left hover:bg-ny-track">
                    <DailyActivityIcon categoryName={row.categoryName} transaction={row} />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-bold">{row.description}</span>
                      <span className="block break-words text-xs text-ny-muted">{row.date} · {row.categoryName} · {row.accountName}</span>
                    </span>
                    <span className="shrink-0 text-xs font-bold tabular-nums">
                      {row.type === 'expense' ? '−' : row.type === 'income' ? '+' : '↔ '}
                      {formatMoney(row.amount, row.accountCurrency)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-2xl bg-ny-bg p-3">
              <h3 className="font-bold">No matching transactions</h3>
              <NyButton type="button" variant="outline" size="sm" className="mt-2" onClick={() => { setChip(null); setState({ kind: 'intent', filters: { ...emptyRecordFilters } }); }}>Clear all filters</NyButton>
            </div>
          )}
        </section>
      )}

      {state.kind !== 'start' && (
        <NyButton type="button" variant="outline" size="sm" onClick={back}>
          <Search aria-hidden="true" className="size-3.5" /> Back to regular search
        </NyButton>
      )}
    </div>
  );
}
