'use client';

import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronRight, ClipboardList } from 'lucide-react';
import { CurrencyInput, DateInput, FileDropzone, FormField, RadixSelect } from '@/components/form';
import { TransactionModal, type EditableTransaction } from '@/components/TransactionModal';
import { fromMinor, formatMoney, toMinor } from '@/lib/finance/currency';
import type { ParsedCsv } from '@/lib/finance/csv';
import { parseReviewBankFile, parseReviewCsv, parseReviewCsvRows } from '@/lib/finance/review-import';
import type { Posting, StatementBalances, StatementEntry, StoredStatementEntry } from '@/lib/finance/statement-review';
import { fetchJson, queryKeys } from '@/lib/query/keys';

type ReviewRow = StoredStatementEntry & { matched: boolean; candidates: Posting[] };

interface AccountReview {
  id: number;
  name: string;
  currency: string;
  creditCard: boolean;
  currencyChanged: boolean;
  summary: { clearedBalance: number | null; difference: number | null; unmatched: number; changed: number } | null;
  review: (StatementBalances & { currency: string; statementRows: ReviewRow[]; completedAt: string | null }) | null;
}

const statusLabel = {
  not_started: 'To review',
  in_progress: 'In progress',
  needs_review: 'Needs another look',
  complete: 'Complete',
};

interface ReviewResponse {
  checklist: Array<{ id: number; name: string; status: keyof typeof statusLabel; unmatched: number }>;
  selected: AccountReview | null;
}

type Action = ({ action: 'save' } & StatementBalances)
  | { action: 'import'; rows: StatementEntry[] }
  | { action: 'match'; rowKey: string; transactionId: number | null }
  | { action: 'remove'; rowKey: string }
  | { action: 'complete' };

const panel = 'min-w-0 rounded-[22px] border border-ny-line bg-ny-card p-4 shadow-(--ny-shadow-card) sm:p-5';
const primaryButton = 'ny-press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-ny-guava px-4 py-2 text-sm font-bold text-ny-ink disabled:opacity-50';
const secondaryButton = 'inline-flex min-h-10 items-center justify-center rounded-full border-[1.5px] border-ny-field bg-ny-card px-3.5 py-2 text-xs font-bold text-ny-text transition-colors hover:border-ny-ink disabled:cursor-not-allowed disabled:border-ny-line disabled:bg-ny-bg/60 disabled:text-ny-muted';
const muted = 'text-sm text-ny-muted';

export function StatementReview({
  profileId,
  month,
  onViewTransactions,
}: {
  profileId: number;
  month: string;
  onViewTransactions: (accountId: number) => void;
}) {
  const [accountId, setAccountId] = useState<number>();
  const [linePage, setLinePage] = useState(0);
  const [draft, setDraft] = useState<EditableTransaction | null>(null);
  const [notice, setNotice] = useState('');
  const queryClient = useQueryClient();
  const key = queryKeys.statementReview(profileId, month, accountId);
  const { data, isPending, error, refetch } = useQuery({
    queryKey: key,
    queryFn: () => {
      const params = new URLSearchParams({ profileId: String(profileId), month });
      if (accountId !== undefined) params.set('accountId', String(accountId));
      return fetchJson<ReviewResponse>(`/api/statement-reviews?${params}`);
    },
    enabled: profileId > 0,
  });
  const selected = data?.selected;
  const mutation = useMutation({
    mutationFn: (action: Action) => fetchJson<{ ok: true; added?: number }>('/api/statement-reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...action, profileId, month, accountId: selected?.id }),
    }),
    onSuccess: async (result, action) => {
      await queryClient.invalidateQueries({ queryKey: ['statementReview', profileId] });
      if (action.action === 'import') {
        setNotice(result.added ? `Added ${result.added} statement lines.` : 'These statement lines are already in the review.');
      }
    },
  });
  const busy = mutation.isPending;
  function run(action: Action) {
    setNotice('');
    mutation.mutate(action);
  }

  if (profileId <= 0) return <p className={panel}>Switch to one workspace to review its accounts.</p>;
  if (isPending) return <p className={muted} role="status">Loading statement reviews…</p>;
  if (error) return (
    <div className={panel}>
      <p role="alert">{error.message}</p>
      <button type="button" className={secondaryButton} onClick={() => accountId ? setAccountId(undefined) : void refetch()}>
        {accountId ? 'Return to checklist' : 'Try again'}
      </button>
    </div>
  );

  const review = selected?.review;
  const summary = selected?.summary;
  const pageSize = 25;
  const lineCount = review?.statementRows.length ?? 0;
  const lastPage = Math.max(0, Math.ceil(lineCount / pageSize) - 1);
  const currentPage = Math.min(linePage, lastPage);
  const completed = Boolean(review?.completedAt && summary?.unmatched === 0 && summary.difference === 0 && !selected?.currencyChanged);

  function addMissing(row: ReviewRow) {
    if (!selected) return;
    setNotice('');
    setDraft({
      date: row.date,
      amount: Math.abs(row.signedAmount),
      type: row.signedAmount > 0 ? 'income' : 'expense',
      description: row.description,
      notes: '',
      tags: [],
      categoryId: null,
      accountId: selected.id,
      toAccountId: null,
      loanId: null,
      goalId: null,
    });
  }

  return (
    <div className="space-y-4">
      <section className={panel} aria-labelledby="review-checklist">
        <h2 id="review-checklist" className="flex items-center gap-2 font-display text-base font-semibold text-ny-text">
          <ClipboardList aria-hidden="true" className="size-5 shrink-0 text-ny-guava" />
          Month-end checklist
        </h2>
        <p className={`mt-1 ${muted}`}>Choose an account to check its statement for {month}.</p>
        {data?.checklist.length ? (
          <ul className="mt-3 divide-y divide-ny-line">
            {data.checklist.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={selected?.id === item.id}
                  onClick={() => { setAccountId(item.id); setLinePage(0); setNotice(''); mutation.reset(); }}
                  className="flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[14px] px-2.5 py-2 text-left transition-colors aria-pressed:bg-ny-pink-soft hover:bg-ny-track"
                >
                  <span className="min-w-0 break-words text-sm font-bold text-ny-text">{item.name}</span>
                  <span className="flex min-w-0 items-center gap-1 text-xs font-semibold text-ny-muted">
                    {statusLabel[item.status]}{item.unmatched > 0 && ` · ${item.unmatched} unmatched`}
                    <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className={`mt-3 ${muted}`}>Add an account in Savings to start reviewing statements.</p>}
      </section>

      {selected && (
        <section className={panel} aria-labelledby="selected-statement">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 id="selected-statement" className="min-w-0 break-words font-display text-base font-semibold text-ny-text">{selected.name}</h2>
            <button type="button" className={secondaryButton} onClick={() => onViewTransactions(selected.id)}>
              View account transactions
            </button>
          </div>
          {selected.currencyChanged ? (
            <p className={`mt-3 ${muted}`}>This review was saved in {review?.currency}. Change the account currency back to edit this review.</p>
          ) : (
            <StatementDetails
              key={JSON.stringify([selected.id, review?.startDate, review?.endDate, review?.openingBalance, review?.closingBalance])}
              account={selected}
              month={month}
              busy={busy}
              onSave={(details) => run({ action: 'save', ...details })}
            />
          )}
          {summary && (
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[16px] bg-ny-bg/80 p-3.5 text-sm text-ny-text">
              <span>Balance from matched lines <strong className="ml-1 tabular-nums">{summary.clearedBalance === null ? 'Outside supported range' : formatMoney(summary.clearedBalance, review?.currency ?? selected.currency)}</strong></span>
              <span>Balance difference <strong className="ml-1 tabular-nums">{summary.difference === null ? 'Outside supported range' : formatMoney(summary.difference, review?.currency ?? selected.currency)}</strong></span>
              <span className="tabular-nums">{summary.unmatched} unmatched{summary.changed > 0 && ` · ${summary.changed} changed or deleted`}</span>
              {completed ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-ny-mint-soft px-3 py-1 text-xs font-bold text-ny-mint-text"><Check aria-hidden="true" className="size-4" /> Review complete</span>
              ) : (
                <button type="button" className={primaryButton} disabled={busy || selected.currencyChanged || summary.unmatched > 0 || summary.difference !== 0} onClick={() => run({ action: 'complete' })}>
                  Mark review complete
                </button>
              )}
            </div>
          )}
          <div aria-live="polite" className="mt-2 text-sm text-ny-text">
            {mutation.error ? <p className="text-ny-pink-text">{mutation.error.message}</p> : notice}
          </div>
        </section>
      )}

      {selected && review && !selected.currencyChanged && (
        <>
          <section className={panel}>
            <h2 className="font-display text-base font-semibold text-ny-text">Import statement lines</h2>
            <p className={`mb-3 mt-1 ${muted}`}>Upload the statement for this account. Peeko suggests transactions with the same amount and a nearby date.</p>
            <StatementUpload
              key={`${selected.id}-${review.startDate}-${review.endDate}`}
              currency={selected.currency}
              busy={busy}
              onImport={(rows) => run({ action: 'import', rows })}
            />
          </section>
          {review.statementRows.length > 0 && (
            <section className={panel}>
              <h2 className="mb-2 font-display text-base font-semibold text-ny-text">Statement lines</h2>
              <ol className="divide-y divide-ny-line">
                {review.statementRows.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map((row) => (
                  <li key={row.key} className="py-3">
                    <ReviewLine
                      row={row}
                      currency={selected.currency}
                      busy={busy}
                      onMatch={(transactionId) => run({ action: 'match', rowKey: row.key, transactionId })}
                      onRemove={() => run({ action: 'remove', rowKey: row.key })}
                      onAdd={() => addMissing(row)}
                    />
                  </li>
                ))}
              </ol>
              {lastPage > 0 && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className={muted}>Lines {currentPage * pageSize + 1}–{Math.min((currentPage + 1) * pageSize, lineCount)} of {lineCount}</p>
                  <div className="flex gap-2">
                    <button type="button" className={secondaryButton} disabled={currentPage === 0} onClick={() => setLinePage(currentPage - 1)}>Previous lines</button>
                    <button type="button" className={secondaryButton} disabled={currentPage === lastPage} onClick={() => setLinePage(currentPage + 1)}>Next lines</button>
                  </div>
                </div>
              )}
            </section>
          )}
          <TransactionModal
            open={Boolean(draft)}
            initialTx={draft}
            entryCurrency={selected.currency}
            entryProfileId={profileId}
            onClose={() => setDraft(null)}
            onSaved={() => setNotice('When the transaction appears in the suggestions, select it and confirm the match.')}
          />
        </>
      )}
    </div>
  );
}

function StatementDetails({ account, month, busy, onSave }: {
  account: AccountReview;
  month: string;
  busy: boolean;
  onSave: (details: StatementBalances) => void;
}) {
  const id = useId();
  const review = account.review;
  const [year, monthNumber] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const [startDate, setStartDate] = useState(review?.startDate ?? `${month}-01`);
  const [endDate, setEndDate] = useState(review?.endDate ?? `${month}-${lastDay}`);
  const [opening, setOpening] = useState(review ? String(fromMinor(review.openingBalance)) : '');
  const [closing, setClosing] = useState(review ? String(fromMinor(review.closingBalance)) : '');
  const validAmount = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validAmount.test(opening) || !validAmount.test(closing)) return;
    onSave({ startDate, endDate, openingBalance: toMinor(opening), closingBalance: toMinor(closing) });
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3">
      <p className={muted}>Enter the dates and balances printed on your statement. {account.creditCard && 'For a credit card, enter the amount you owe as a positive balance.'}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
        <FormField label="Statement start date" htmlFor={`${id}-start`} required>
          <DateInput id={`${id}-start`} value={startDate} onChange={setStartDate} required />
        </FormField>
        <FormField label="Statement end date" htmlFor={`${id}-end`} required>
          <DateInput id={`${id}-end`} value={endDate} onChange={setEndDate} required />
        </FormField>
        <FormField label={`Opening balance (${account.currency})`} htmlFor={`${id}-opening`} required>
          <CurrencyInput id={`${id}-opening`} value={opening} onChange={setOpening} currency={account.currency} allowNegative required />
        </FormField>
        <FormField label={`Closing balance (${account.currency})`} htmlFor={`${id}-closing`} required>
          <CurrencyInput id={`${id}-closing`} value={closing} onChange={setClosing} currency={account.currency} allowNegative required />
        </FormField>
      </div>
      <button type="submit" className={secondaryButton} disabled={busy || !validAmount.test(opening) || !validAmount.test(closing)}>Save statement details</button>
    </form>
  );
}

function StatementUpload({ currency, busy, onImport }: {
  currency: string;
  busy: boolean;
  onImport: (rows: StatementEntry[]) => void;
}) {
  const [fileName, setFileName] = useState('');
  const [csv, setCsv] = useState<ParsedCsv | null>(null);
  const [bankRows, setBankRows] = useState<StatementEntry[]>([]);
  const [columns, setColumns] = useState({ date: 0, description: 1, amount: 2 });
  const [dayFirst, setDayFirst] = useState(currency === 'IDR');
  const [decimalComma, setDecimalComma] = useState(false);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);

  async function selectFile(file: File) {
    setError('');
    setCsv(null);
    setBankRows([]);
    setFileName('');
    setReading(true);
    try {
      if (!/\.(csv|ofx|qfx|qif)$/i.test(file.name)) throw new Error('Choose a CSV, OFX, QFX, or QIF file.');
      if (file.size > 4_000_000) throw new Error('Choose a statement file smaller than 4 MB.');
      const text = await file.text();
      if (/\.csv$/i.test(file.name)) {
        const parsed = parseReviewCsv(text);
        if (parsed.headers.length < 3 || parsed.rows.length === 0) throw new Error('The CSV needs a header and at least three columns.');
        const find = (pattern: RegExp, fallback: number) => {
          const index = parsed.headers.findIndex((name) => pattern.test(name));
          return index === -1 ? fallback : index;
        };
        setColumns({ date: find(/date|tanggal/i, 0), description: find(/desc|merchant|payee|keterangan/i, 1), amount: find(/amount|value|nominal/i, 2) });
        setCsv(parsed);
      } else {
        const rows = parseReviewBankFile(text, file.name);
        if (!rows.length) throw new Error('No statement lines were found in this file.');
        setBankRows(rows);
      }
      setFileName(file.name);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not read this statement.');
    } finally {
      setReading(false);
    }
  }

  function importRows() {
    setError('');
    try {
      const rows = csv ? parseReviewCsvRows(csv.rows, columns, dayFirst, decimalComma) : bankRows;
      if (rows.length > 5_000) throw new Error('Choose a file with up to 5,000 statement lines.');
      onImport(rows);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not read these statement lines.');
    }
  }

  const options = csv?.headers.map((label, index) => ({ label: label || `Column ${index + 1}`, value: String(index) })) ?? [];

  return (
    <div className="space-y-3">
      <FileDropzone accept=".csv,.ofx,.qfx,.qif" label="Choose a bank statement" className="min-w-0 [overflow-wrap:anywhere]" hint="CSV, OFX, QFX, or QIF" selectedFileName={fileName} busy={reading} disabled={busy} onFileSelect={(file) => void selectFile(file)} />
      {csv && (
        <>
          <p className={muted}>Choose the date, description, and amount columns. Use negative amounts for money out and positive amounts for money in.</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
            {([
              ['date', 'Date column'],
              ['description', 'Description column'],
              ['amount', 'Signed amount column'],
            ] as const).map(([field, label]) => (
              <FormField key={field} label={label}>
                <RadixSelect ariaLabel={label} value={String(columns[field])} options={options} onValueChange={(value) => setColumns((previous) => ({ ...previous, [field]: Number(value) }))} />
              </FormField>
            ))}
            <FormField label="Date order">
              <RadixSelect ariaLabel="Date order" value={dayFirst ? 'dmy' : 'mdy'} onValueChange={(value) => setDayFirst(value === 'dmy')} options={[{ value: 'dmy', label: 'Day / Month / Year' }, { value: 'mdy', label: 'Month / Day / Year' }]} />
            </FormField>
            <FormField label="Amount format">
              <RadixSelect ariaLabel="Amount format" value={decimalComma ? 'comma' : 'dot'} onValueChange={(value) => setDecimalComma(value === 'comma')} options={[{ value: 'dot', label: '1,234.56' }, { value: 'comma', label: '1.234,56' }]} />
            </FormField>
          </div>
        </>
      )}
      {fileName && <button type="button" className={primaryButton} disabled={busy || reading} onClick={importRows}>Import statement lines</button>}
      {error && <p role="alert" className="text-sm font-semibold text-ny-pink-text">{error}</p>}
    </div>
  );
}

function ReviewLine({ row, currency, busy, onMatch, onRemove, onAdd }: {
  row: ReviewRow;
  currency: string;
  busy: boolean;
  onMatch: (transactionId: number | null) => void;
  onRemove: () => void;
  onAdd: () => void;
}) {
  const [selection, setSelection] = useState('');
  const currentSelection = row.candidates.some((candidate) => String(candidate.id) === selection) ? selection : '';
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <span className="min-w-0 [overflow-wrap:anywhere] text-sm font-medium">{row.description}</span>
        <span className="text-sm font-semibold tabular-nums">{formatMoney(row.signedAmount, currency, { signed: true })}</span>
      </div>
      <p className={`${muted} [overflow-wrap:anywhere]`}>{row.date}{row.matched ? ` · Matched to ${row.match?.description}` : row.match ? ' · Matched transaction changed or was deleted' : ' · Unmatched'}</p>
      {!row.match && row.candidates.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <FormField label="Suggested transactions">
            <RadixSelect ariaLabel={`Suggested transactions for ${row.description}`} value={currentSelection} onValueChange={setSelection} options={[
              { value: '', label: 'Choose a transaction' },
              ...row.candidates.map((posting) => ({ value: String(posting.id), label: `${posting.date} · ${posting.description}` })),
            ]} />
          </FormField>
          <button type="button" className={primaryButton} disabled={busy || !currentSelection} onClick={() => onMatch(Number(currentSelection))}>Confirm match</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {row.match && <button type="button" className={secondaryButton} disabled={busy} onClick={() => onMatch(null)}>Undo match</button>}
        {!row.match && <button type="button" className={secondaryButton} disabled={busy} onClick={onAdd}>Add missing transaction</button>}
        {!row.match && <button type="button" className={secondaryButton} disabled={busy} onClick={onRemove}>Remove statement line</button>}
      </div>
    </div>
  );
}
